import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';

const ALLOWED_NEXT_STATUSES = {
  pending: ['confirmed', 'rejected'],
  confirmed: ['preparation'],
  preparation: ['in_progress'],
  in_progress: ['completed'],
};

const MANAGER_STATUSES = new Set([
  'confirmed',
  'rejected',
  'preparation',
  'in_progress',
  'completed',
]);

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function readBookingId(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw createHttpError(400, 'Booking ID is invalid.');
  }
  return new ObjectId(value);
}

function safePaymentSummary(tx) {
  return {
    _id: tx._id,
    transactionId: tx.transactionId,
    provider: tx.provider,
    amount: tx.amount,
    currency: tx.currency,
    status: tx.status,
    validationId: tx.validationId ?? null,
    bankTransactionId: tx.bankTransactionId ?? null,
    paidAt: tx.paidAt ?? null,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  };
}

export function listManagerBookings(database) {
  return async function getMyBookings(req, res) {
    const bookings = await database
      .collection(COLLECTIONS.bookings)
      .find({ managerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();

    const bookingIds = bookings.map(b => b._id);
    const transactions = bookingIds.length
      ? await database
          .collection(COLLECTIONS.transactions)
          .find(
            { bookingId: { $in: bookingIds }, managerId: req.user.id },
            { projection: { gatewayPageURL: 0, sessionKey: 0 } },
          )
          .sort({ createdAt: -1 })
          .toArray()
      : [];

    const latestByBookingId = new Map();
    for (const tx of transactions) {
      const key = String(tx.bookingId);
      if (!latestByBookingId.has(key)) {
        latestByBookingId.set(key, safePaymentSummary(tx));
      }
    }

    const items = bookings.map(booking => ({
      ...booking,
      payment: latestByBookingId.get(String(booking._id)) ?? null,
    }));

    res.status(200).json({ items });
  };
}

export function getManagerBooking(database) {
  return async function getMyBooking(req, res) {
    const bookingId = readBookingId(req.params.id);
    const booking = await database.collection(COLLECTIONS.bookings).findOne({
      _id: bookingId,
      managerId: req.user.id,
    });

    if (!booking) throw createHttpError(404, 'Booking not found.');

    const transactions = await database
      .collection(COLLECTIONS.transactions)
      .find(
        { bookingId: booking._id, managerId: req.user.id },
        { projection: { gatewayPageURL: 0, sessionKey: 0 } },
      )
      .sort({ createdAt: -1 })
      .toArray();

    const payments = transactions.map(safePaymentSummary);

    res.status(200).json({
      booking,
      payment: payments[0] ?? null,
      payments,
    });
  };
}

export function updateManagerBookingStatus(database) {
  return async function changeBookingStatus(req, res) {
    const bookingId = readBookingId(req.params.id);
    const nextStatus = req.body?.status;

    if (typeof nextStatus !== 'string' || !MANAGER_STATUSES.has(nextStatus)) {
      throw createHttpError(
        400,
        'Status must be confirmed, rejected, preparation, in_progress, or completed.',
      );
    }

    const bookings = database.collection(COLLECTIONS.bookings);
    const ownerFilter = { _id: bookingId, managerId: req.user.id };
    const currentBooking = await bookings.findOne(ownerFilter);

    if (!currentBooking) throw createHttpError(404, 'Booking not found.');

    const allowedStatuses = ALLOWED_NEXT_STATUSES[currentBooking.status] || [];
    if (!allowedStatuses.includes(nextStatus)) {
      throw createHttpError(
        409,
        `Booking cannot move from ${currentBooking.status} to ${nextStatus}.`,
      );
    }

    const result = await bookings.updateOne(
      { ...ownerFilter, status: currentBooking.status },
      { $set: { status: nextStatus, updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) {
      throw createHttpError(
        409,
        'Booking status changed. Refresh and try again.',
      );
    }

    const booking = await bookings.findOne(ownerFilter);
    res.status(200).json({ booking });
  };
}
