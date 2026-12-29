import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function readPage(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw badRequest('Page must be positive and limit must be between 1 and 50.');
  }
  return { page, limit };
}

function readSearch(value) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > 120) throw badRequest('Search must be at most 120 characters.');
  const text = value.trim();
  if (!text) return null;
  return { $regex: text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
}

async function listPage(collection, filter, query, projection) {
  const { page, limit } = readPage(query);
  const [items, total] = await Promise.all([
    collection.find(filter, projection ? { projection } : {})
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    collection.countDocuments(filter),
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export function listAdminPackages(database) {
  return async (req, res) => {
    const search = readSearch(req.query.search);
    const filter = {};
    if (search) filter.name = search;
    if (req.query.status) {
      if (!['published', 'hidden', 'archived'].includes(req.query.status)) throw badRequest('Invalid package status.');
      filter.status = req.query.status;
    }
    res.json(await listPage(database.collection(COLLECTIONS.packages), filter, req.query));
  };
}

export function listAdminBookings(database) {
  return async (req, res) => {
    const search = readSearch(req.query.search);
    const filter = {};
    if (search) filter.$or = [{ packageName: search }, { eventType: search }, { location: search }];
    if (req.query.status) {
      if (!['pending', 'confirmed', 'rejected', 'preparation', 'in_progress', 'completed', 'cancelled'].includes(req.query.status)) {
        throw badRequest('Invalid booking status.');
      }
      filter.status = req.query.status;
    }
    res.json(await listPage(database.collection(COLLECTIONS.bookings), filter, req.query));
  };
}

export function listAdminPeople(database) {
  return async (req, res) => {
    const search = readSearch(req.query.search);
    const role = req.query.role;
    if (role && !['customer', 'manager'].includes(role)) throw badRequest('Invalid account type.');
    const filter = { role: role || { $in: ['customer', 'manager'] } };
    if (search) filter.$or = [{ name: search }, { email: search }, { businessName: search }];
    const projection = { name: 1, email: 1, role: 1, businessName: 1, createdAt: 1 };
    res.json(await listPage(database.collection(COLLECTIONS.users), filter, req.query, projection));
  };
}

export function setPackageVisibility(database) {
  return async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw badRequest('Invalid package ID.');
    const status = req.body?.status;
    if (!['published', 'hidden'].includes(status)) throw badRequest('Choose published or hidden.');
    const packages = database.collection(COLLECTIONS.packages);
    const id = new ObjectId(req.params.id);
    const result = await packages.updateOne(
      { _id: id, status: { $in: ['published', 'hidden'] } },
      { $set: { status, updatedAt: new Date() } },
    );
    if (!result.matchedCount) {
      const error = new Error('Package not found or already archived.');
      error.status = 404;
      throw error;
    }
    res.json({ package: await packages.findOne({ _id: id }) });
  };
}
