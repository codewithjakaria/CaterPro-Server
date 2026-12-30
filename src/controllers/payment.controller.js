import { randomUUID } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';
import {
  createSslCommerzSession,
  querySslCommerzTransaction,
  validateSslCommerzPayment,
} from '../config/sslcommerz.js';

const PAYMENT_STATUS = Object.freeze({
  pending: 'pending',
  paid: 'paid',
  failed: 'failed',
  refunded: 'refunded',
});

const NON_PAYABLE_BOOKING_STATUSES = ['cancelled', 'rejected'];

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function readObjectId(value, label) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw createHttpError(400, `${label} is invalid.`);
  }
  return new ObjectId(value);
}

function readPhone(value) {
  if (typeof value !== 'string') {
    throw createHttpError(
      400,
      'Add a customer phone number for the payment receipt.',
    );
  }

  const phone = value.trim().replace(/[\s()-]/g, '');
  if (!/^\+?\d{8,15}$/.test(phone)) {
    throw createHttpError(400, 'Phone number must contain 8 to 15 digits.');
  }
  return phone;
}

async function resolveCustomerPhone(database, req, booking) {
  const candidate =
    req.body?.phone ||
    req.user?.phone ||
    booking?.customerPhone ||
    booking?.phone;

  if (typeof candidate === 'string' && candidate.trim()) {
    return readPhone(candidate);
  }

  if (COLLECTIONS.users && req.user?.id) {
    const filters = [{ id: req.user.id }, { userId: req.user.id }];
    if (/^[a-f\d]{24}$/i.test(req.user.id)) {
      filters.unshift({ _id: new ObjectId(req.user.id) });
    }
    const userDoc = await database
      .collection(COLLECTIONS.users)
      .findOne({ $or: filters }, { projection: { phone: 1, mobile: 1 } });

    const savedPhone = userDoc?.phone || userDoc?.mobile;
    if (typeof savedPhone === 'string' && savedPhone.trim()) {
      return readPhone(savedPhone);
    }
  }

  throw createHttpError(
    400,
    'Add a customer phone number for the payment receipt.',
  );
}

function getPublicApiUrl(env, route) {
  return new URL(route, `${env.betterAuthUrl}/`).toString();
}

function makeTransactionId() {
  return `CP-${randomUUID().replaceAll('-', '').slice(0, 24)}`;
}

function paymentSessionResponse(transaction) {
  return {
    transactionId: transaction.transactionId,
    amount: transaction.amount,
    currency: transaction.currency,
    status: transaction.status,
    gatewayPageURL: transaction.gatewayPageURL,
  };
}

async function unlockBookingAfterFailure(database, transaction) {
  await database.collection(COLLECTIONS.bookings).updateOne(
    {
      _id: transaction.bookingId,
      customerId: transaction.customerId,
      paymentStatus: 'pending',
      paymentTransactionId: transaction.transactionId,
    },
    {
      $set: { paymentStatus: 'unpaid', updatedAt: new Date() },
      $unset: { paymentTransactionId: '' },
    },
  );
}

export function createCustomerPaymentSession(database, env) {
  return async function startPayment(req, res) {
    if (!env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
      throw createHttpError(
        503,
        'Add SSLCommerz store credentials before starting a payment.',
      );
    }

    const bookingId = readObjectId(req.params.bookingId, 'Booking ID');
    const booking = await database.collection(COLLECTIONS.bookings).findOne({
      _id: bookingId,
      customerId: req.user.id,
    });

    if (!booking) throw createHttpError(404, 'Booking not found.');
    if (NON_PAYABLE_BOOKING_STATUSES.includes(booking.status)) {
      throw createHttpError(
        409,
        'Payment is not available for cancelled or rejected bookings.',
      );
    }
    if (booking.paymentStatus === 'paid') {
      throw createHttpError(409, 'This booking has already been paid.');
    }

    const transactions = database.collection(COLLECTIONS.transactions);
    if (booking.paymentStatus === 'pending' && booking.paymentTransactionId) {
      const existingTransaction = await transactions.findOne({
        transactionId: booking.paymentTransactionId,
        customerId: req.user.id,
        status: PAYMENT_STATUS.pending,
      });

      if (existingTransaction?.gatewayPageURL) {
        return res
          .status(200)
          .json({ payment: paymentSessionResponse(existingTransaction) });
      }
      throw createHttpError(
        409,
        'A payment session is already being prepared for this booking.',
      );
    }
    if (booking.paymentStatus !== 'unpaid') {
      throw createHttpError(
        409,
        'This booking is not available for payment right now.',
      );
    }

    const customerName = String(req.user.name || 'CaterPro Customer').slice(
      0,
      50,
    );
    const customerEmail = String(req.user.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      throw createHttpError(
        400,
        'A valid customer email is required for the payment receipt.',
      );
    }
    const phone = await resolveCustomerPhone(database, req, booking);

    const amount = Number(booking.totalAmount);
    if (!Number.isFinite(amount) || amount < 10 || amount > 500000) {
      throw createHttpError(
        400,
        'SSLCommerz supports payment amounts from 10 to 500000 BDT.',
      );
    }

    const transactionId = makeTransactionId();
    const now = new Date();
    const transaction = {
      transactionId,
      bookingId: booking._id,
      customerId: req.user.id,
      managerId: booking.managerId,
      provider: 'sslcommerz',
      amount,
      currency: 'BDT',
      status: PAYMENT_STATUS.pending,
      createdAt: now,
      updatedAt: now,
    };

    const reservation = await database
      .collection(COLLECTIONS.bookings)
      .updateOne(
        {
          _id: booking._id,
          customerId: req.user.id,
          status: { $nin: NON_PAYABLE_BOOKING_STATUSES },
          paymentStatus: 'unpaid',
        },
        {
          $set: {
            paymentStatus: 'pending',
            paymentTransactionId: transactionId,
            updatedAt: now,
          },
        },
      );

    if (reservation.matchedCount === 0) {
      throw createHttpError(
        409,
        'Booking payment status changed. Refresh and try again.',
      );
    }

    try {
      await transactions.insertOne(transaction);
    } catch {
      await unlockBookingAfterFailure(database, transaction);
      throw createHttpError(
        500,
        'Could not save the payment attempt. Try again.',
      );
    }

    let session;
    try {
      session = await createSslCommerzSession(env, {
        total_amount: amount.toFixed(2),
        currency: 'BDT',
        tran_id: transactionId,
        success_url: getPublicApiUrl(env, '/api/payments/sslcommerz/success'),
        fail_url: getPublicApiUrl(env, '/api/payments/sslcommerz/fail'),
        cancel_url: getPublicApiUrl(env, '/api/payments/sslcommerz/cancel'),
        ipn_url: getPublicApiUrl(env, '/api/payments/sslcommerz/ipn'),
        cus_name: customerName,
        cus_email: customerEmail,
        cus_add1: String(booking.location || 'Bangladesh').slice(0, 50),
        cus_city: 'Dhaka',
        cus_postcode: '1000',
        cus_country: 'Bangladesh',
        cus_phone: phone,
        shipping_method: 'NO',
        product_name: String(booking.packageName || 'Catering service').slice(
          0,
          255,
        ),
        product_category: 'Catering',
        product_profile: 'general',
        value_a: booking._id.toString(),
        value_b: req.user.id,
      });
    } catch (error) {
      await transactions.updateOne(
        { transactionId, status: PAYMENT_STATUS.pending },
        {
          $set: {
            status: PAYMENT_STATUS.failed,
            failureReason: 'Could not create provider session.',
            updatedAt: new Date(),
          },
        },
      );
      await unlockBookingAfterFailure(database, transaction);
      throw error;
    }

    const updatedAt = new Date();
    const updateResult = await transactions.updateOne(
      { transactionId, status: PAYMENT_STATUS.pending },
      {
        $set: {
          gatewayPageURL: session.gatewayPageURL,
          sessionKey: session.sessionKey,
          updatedAt,
        },
      },
    );

    if (updateResult.matchedCount === 0) {
      throw createHttpError(
        409,
        'Payment session changed before it could be saved.',
      );
    }

    const savedTransaction = await transactions.findOne({ transactionId });
    res.status(201).json({ payment: paymentSessionResponse(savedTransaction) });
  };
}

function readCallbackText(body, fieldName, maxLength) {
  const value = body?.[fieldName];
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maxLength
  ) {
    throw createHttpError(400, `SSLCommerz callback is missing ${fieldName}.`);
  }
  return value.trim();
}

async function markTransactionFailed(database, transaction, providerStatus) {
  const result = await database.collection(COLLECTIONS.transactions).updateOne(
    {
      transactionId: transaction.transactionId,
      status: PAYMENT_STATUS.pending,
    },
    {
      $set: {
        status: PAYMENT_STATUS.failed,
        providerStatus,
        updatedAt: new Date(),
      },
    },
  );

  if (result.matchedCount > 0)
    await unlockBookingAfterFailure(database, transaction);
  return result.matchedCount > 0;
}

async function markTransactionPaid(database, transaction, validation) {
  const bookings = database.collection(COLLECTIONS.bookings);
  const bookingFilter = {
    _id: transaction.bookingId,
    customerId: transaction.customerId,
    status: { $nin: NON_PAYABLE_BOOKING_STATUSES },
    paymentStatus: 'pending',
    paymentTransactionId: transaction.transactionId,
  };

  const paidAt = new Date();
  const bookingUpdate = await bookings.updateOne(bookingFilter, {
    $set: { paymentStatus: 'paid', paidAt, updatedAt: paidAt },
  });

  if (bookingUpdate.matchedCount === 0) {
    const currentBooking = await bookings.findOne({
      _id: transaction.bookingId,
      customerId: transaction.customerId,
    });
    if (
      currentBooking?.paymentStatus !== 'paid' ||
      currentBooking.paymentTransactionId !== transaction.transactionId
    ) {
      throw createHttpError(
        409,
        'Booking is no longer waiting for this payment.',
      );
    }
  }

  await database.collection(COLLECTIONS.transactions).updateOne(
    {
      transactionId: transaction.transactionId,
      status: PAYMENT_STATUS.pending,
    },
    {
      $set: {
        status: PAYMENT_STATUS.paid,
        validationId: validation.val_id,
        bankTransactionId: validation.bank_tran_id || null,
        providerStatus: validation.status,
        riskLevel: Number(validation.risk_level || 0),
        paidAt,
        updatedAt: paidAt,
      },
    },
  );
}

function readProviderAmount(validation) {
  const amount = Number(validation.amount ?? validation.currency_amount);
  return Number.isFinite(amount) ? amount : null;
}

function readProviderCurrency(validation) {
  return String(
    validation.currency_type || validation.currency || '',
  ).toUpperCase();
}

async function verifySuccessfulCallback(database, env, body) {
  const transactionId = readCallbackText(body, 'tran_id', 30);
  const transactions = database.collection(COLLECTIONS.transactions);
  const transaction = await transactions.findOne({ transactionId });

  if (!transaction)
    throw createHttpError(404, 'Payment transaction was not found.');
  if (transaction.status === PAYMENT_STATUS.paid) {
    return { transactionId, status: PAYMENT_STATUS.paid, duplicate: true };
  }
  if (transaction.status !== PAYMENT_STATUS.pending) {
    throw createHttpError(409, 'This payment attempt is no longer pending.');
  }

  let validationId = typeof body.val_id === 'string' ? body.val_id.trim() : '';
  if (!validationId) {
    const providerResult = await querySslCommerzTransaction(env, transactionId);
    const providerTransaction = providerResult.element?.find(
      item => item.tran_id === transactionId,
    );
    const providerStatus = String(
      providerTransaction?.status || '',
    ).toUpperCase();

    if (providerStatus === 'FAILED' || providerStatus === 'CANCELLED') {
      await markTransactionFailed(database, transaction, providerStatus);
      return { transactionId, status: PAYMENT_STATUS.failed };
    }
    if (!providerTransaction?.val_id) {
      return { transactionId, status: PAYMENT_STATUS.pending };
    }
    validationId = providerTransaction.val_id;
  }

  const validation = await validateSslCommerzPayment(env, validationId);
  if (validation.APIConnect && validation.APIConnect !== 'DONE') {
    throw createHttpError(
      502,
      'SSLCommerz could not verify this payment right now.',
    );
  }
  const validationStatus = String(validation.status || '').toUpperCase();

  if (validation.tran_id !== transaction.transactionId) {
    throw createHttpError(
      400,
      'SSLCommerz transaction ID does not match this payment.',
    );
  }
  if (validation.val_id && validation.val_id !== validationId) {
    throw createHttpError(
      400,
      'SSLCommerz validation ID does not match this callback.',
    );
  }
  if (validationStatus === 'FAILED' || validationStatus === 'CANCELLED') {
    await markTransactionFailed(database, transaction, validationStatus);
    return { transactionId, status: PAYMENT_STATUS.failed };
  }
  if (!['VALID', 'VALIDATED'].includes(validationStatus)) {
    return { transactionId, status: PAYMENT_STATUS.pending };
  }

  const providerAmount = readProviderAmount(validation);
  if (
    providerAmount === null ||
    Math.abs(providerAmount - transaction.amount) >= 0.01
  ) {
    await transactions.updateOne(
      { transactionId, status: PAYMENT_STATUS.pending },
      {
        $set: {
          reviewRequired: true,
          reviewReason: 'amount_mismatch',
          updatedAt: new Date(),
        },
      },
    );
    return {
      transactionId,
      status: PAYMENT_STATUS.pending,
      reviewRequired: true,
    };
  }

  const providerCurrency = readProviderCurrency(validation);
  if (providerCurrency !== transaction.currency) {
    await transactions.updateOne(
      { transactionId, status: PAYMENT_STATUS.pending },
      {
        $set: {
          reviewRequired: true,
          reviewReason: 'currency_mismatch',
          updatedAt: new Date(),
        },
      },
    );
    return {
      transactionId,
      status: PAYMENT_STATUS.pending,
      reviewRequired: true,
    };
  }

  if (Number(validation.risk_level) === 1) {
    await transactions.updateOne(
      { transactionId, status: PAYMENT_STATUS.pending },
      { $set: { reviewRequired: true, riskLevel: 1, updatedAt: new Date() } },
    );
    return {
      transactionId,
      status: PAYMENT_STATUS.pending,
      reviewRequired: true,
    };
  }

  await markTransactionPaid(database, transaction, validation);
  return { transactionId, status: PAYMENT_STATUS.paid };
}

async function verifyFailureCallback(database, env, body) {
  const transactionId = readCallbackText(body, 'tran_id', 30);
  const transaction = await database
    .collection(COLLECTIONS.transactions)
    .findOne({ transactionId });

  if (!transaction)
    throw createHttpError(404, 'Payment transaction was not found.');
  if (transaction.status !== PAYMENT_STATUS.pending) {
    return { transactionId, status: transaction.status, duplicate: true };
  }

  const providerResult = await querySslCommerzTransaction(env, transactionId);
  const providerTransaction = providerResult.element?.find(
    item => item.tran_id === transactionId,
  );
  const providerStatus = String(
    providerTransaction?.status || '',
  ).toUpperCase();

  if (
    ['VALID', 'VALIDATED'].includes(providerStatus) &&
    providerTransaction.val_id
  ) {
    return verifySuccessfulCallback(database, env, {
      tran_id: transactionId,
      val_id: providerTransaction.val_id,
    });
  }
  if (providerStatus === 'FAILED' || providerStatus === 'CANCELLED') {
    await markTransactionFailed(database, transaction, providerStatus);
    return { transactionId, status: PAYMENT_STATUS.failed };
  }

  return { transactionId, status: PAYMENT_STATUS.pending };
}

function redirectPaymentReturn(res, env, payment) {
  const url = new URL('/dashboard/customer/payment-return', env.frontendUrl);
  if (payment.transactionId)
    url.searchParams.set('transactionId', payment.transactionId);
  return res.redirect(303, url.toString());
}

export function handleSslCommerzSuccess(database, env, browserReturn = false) {
  return async function acceptSuccessfulCallback(req, res) {
    const payment = await verifySuccessfulCallback(database, env, req.body);
    if (browserReturn) return redirectPaymentReturn(res, env, payment);
    res.status(payment.reviewRequired ? 202 : 200).json({ payment });
  };
}

export function handleSslCommerzFailure(database, env, browserReturn = false) {
  return async function acceptFailureCallback(req, res) {
    const payment = await verifyFailureCallback(database, env, req.body);
    if (browserReturn) return redirectPaymentReturn(res, env, payment);
    res
      .status(payment.status === PAYMENT_STATUS.pending ? 202 : 200)
      .json({ payment });
  };
}

function safeTransactionProjection() {
  return { gatewayPageURL: 0, sessionKey: 0 };
}

export function listCustomerPayments(database) {
  return async function getMyPayments(req, res) {
    const items = await database
      .collection(COLLECTIONS.transactions)
      .find(
        { customerId: req.user.id },
        { projection: safeTransactionProjection() },
      )
      .sort({ createdAt: -1 })
      .toArray();
    res.status(200).json({ items });
  };
}

export function listManagerPayments(database) {
  return async function getMyPayments(req, res) {
    const items = await database
      .collection(COLLECTIONS.transactions)
      .find(
        { managerId: req.user.id },
        { projection: safeTransactionProjection() },
      )
      .sort({ createdAt: -1 })
      .toArray();
    res.status(200).json({ items });
  };
}

export function listAdminPayments(database) {
  return async function getAllPayments(req, res) {
    const items = await database
      .collection(COLLECTIONS.transactions)
      .find({}, { projection: safeTransactionProjection() })
      .sort({ createdAt: -1 })
      .toArray();
    res.status(200).json({ items });
  };
}
