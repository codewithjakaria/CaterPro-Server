import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';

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

function readRequiredText(value, fieldName, minLength, maxLength) {
  if (typeof value !== 'string') {
    throw createHttpError(400, `${fieldName} is required.`);
  }

  const text = value.trim();
  if (text.length < minLength || text.length > maxLength) {
    throw createHttpError(400, `${fieldName} must be ${minLength} to ${maxLength} characters.`);
  }

  return text;
}

function readEventDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw createHttpError(400, 'Event date must use YYYY-MM-DD format.');
  }

  const eventDate = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(eventDate.getTime()) || eventDate.toISOString().slice(0, 10) !== value) {
    throw createHttpError(400, 'Event date is not a valid calendar date.');
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (eventDate < today) {
    throw createHttpError(400, 'Event date cannot be in the past.');
  }

  return eventDate;
}

function readBookingForm(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createHttpError(400, 'Send booking details as a JSON object.');
  }

  if (typeof body.packageId !== 'string' || !/^[a-f\d]{24}$/i.test(body.packageId)) {
    throw createHttpError(400, 'Select a valid catering package.');
  }

  if (typeof body.guestCount !== 'number' || !Number.isInteger(body.guestCount)) {
    throw createHttpError(400, 'Guest count must be a whole number.');
  }
  if (body.guestCount < 1 || body.guestCount > 10000) {
    throw createHttpError(400, 'Guest count must be between 1 and 10000.');
  }

  let specialInstruction = '';
  if (body.specialInstruction !== undefined && body.specialInstruction !== null) {
    if (typeof body.specialInstruction !== 'string') {
      throw createHttpError(400, 'Special instruction must be text.');
    }
    specialInstruction = body.specialInstruction.trim();
    if (specialInstruction.length > 1000) {
      throw createHttpError(400, 'Special instruction cannot exceed 1000 characters.');
    }
  }

  return {
    packageId: new ObjectId(body.packageId),
    eventType: readRequiredText(body.eventType, 'Event type', 2, 60),
    eventDate: readEventDate(body.eventDate),
    location: readRequiredText(body.location, 'Location', 5, 300),
    guestCount: body.guestCount,
    specialInstruction,
  };
}

export function listCustomerBookings(database) {
  return async function getMyBookings(req, res) {
    const items = await database.collection(COLLECTIONS.bookings)
      .find({ customerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({ items });
  };
}

export function createCustomerBooking(database) {
  return async function createBooking(req, res) {
    const form = readBookingForm(req.body);
    const packageItem = await database.collection(COLLECTIONS.packages).findOne({
      _id: form.packageId,
      status: 'published',
    });

    if (!packageItem) throw createHttpError(404, 'Published package not found.');
    if (form.guestCount < packageItem.minimumGuests) {
      throw createHttpError(400, `Guest count must be at least ${packageItem.minimumGuests} for this package.`);
    }

    const pricePerPerson = packageItem.pricePerPerson;
    const totalAmount = Number((pricePerPerson * form.guestCount).toFixed(2));
    const now = new Date();
    const booking = {
      customerId: req.user.id,
      managerId: packageItem.managerId,
      packageId: packageItem._id,
      packageName: packageItem.name,
      pricePerPerson,
      guestCount: form.guestCount,
      totalAmount,
      eventType: form.eventType,
      eventDate: form.eventDate,
      location: form.location,
      specialInstruction: form.specialInstruction,
      status: 'pending',
      paymentStatus: 'unpaid',
      createdAt: now,
      updatedAt: now,
    };

    const result = await database.collection(COLLECTIONS.bookings).insertOne(booking);
    res.status(201).json({ booking: { ...booking, _id: result.insertedId } });
  };
}

export function getCustomerBooking(database) {
  return async function getMyBooking(req, res) {
    const bookingId = readBookingId(req.params.id);
    const booking = await database.collection(COLLECTIONS.bookings).findOne({
      _id: bookingId,
      customerId: req.user.id,
    });

    if (!booking) throw createHttpError(404, 'Booking not found.');
    res.status(200).json({ booking });
  };
}

export function cancelCustomerBooking(database) {
  return async function cancelMyBooking(req, res) {
    const bookingId = readBookingId(req.params.id);
    const bookings = database.collection(COLLECTIONS.bookings);
    const result = await bookings.updateOne(
      { _id: bookingId, customerId: req.user.id, status: 'pending' },
      { $set: { status: 'cancelled', cancelledAt: new Date(), updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) {
      const booking = await bookings.findOne({ _id: bookingId, customerId: req.user.id });
      if (!booking) throw createHttpError(404, 'Booking not found.');
      throw createHttpError(409, 'Only a pending booking can be cancelled.');
    }

    const booking = await bookings.findOne({ _id: bookingId, customerId: req.user.id });
    res.status(200).json({ message: 'Booking cancelled.', booking });
  };
}
