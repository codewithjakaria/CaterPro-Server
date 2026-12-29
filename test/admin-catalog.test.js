import test from 'node:test';
import assert from 'node:assert/strict';
import { listAdminBookings, listAdminPackages, listAdminPeople, setPackageVisibility } from '../src/controllers/admin-catalog.controller.js';

function listDatabase(items, total = items.length) {
  const calls = {};
  const cursor = {
    sort(value) { calls.sort = value; return this; },
    skip(value) { calls.skip = value; return this; },
    limit(value) { calls.limit = value; return this; },
    async toArray() { return items; },
  };
  const collection = {
    find(filter, options) { calls.filter = filter; calls.options = options; return cursor; },
    async countDocuments(filter) { calls.countFilter = filter; return total; },
  };
  return { database: { collection: () => collection }, calls };
}

function response() {
  const result = {};
  return { result, json(body) { result.body = body; } };
}

test('package list returns filtered page metadata', async () => {
  const { database, calls } = listDatabase([{ name: 'Wedding menu' }], 23);
  const res = response();
  await listAdminPackages(database)({ query: { search: 'Wedding', status: 'published', page: '2', limit: '10' } }, res);
  assert.equal(calls.filter.status, 'published');
  assert.equal(calls.filter.name.$regex, 'Wedding');
  assert.equal(calls.skip, 10);
  assert.equal(calls.limit, 10);
  assert.deepEqual(res.result.body.pagination, { page: 2, limit: 10, total: 23, totalPages: 3 });
});

test('booking and account lists use the requested filters', async () => {
  const bookings = listDatabase([]);
  await listAdminBookings(bookings.database)({ query: { status: 'completed', search: 'Lunch' } }, response());
  assert.equal(bookings.calls.filter.status, 'completed');
  assert.equal(bookings.calls.filter.$or.length, 3);
  const people = listDatabase([]);
  await listAdminPeople(people.database)({ query: { role: 'manager' } }, response());
  assert.equal(people.calls.filter.role, 'manager');
});

test('package visibility changes the stored listing status', async () => {
  let update;
  const packageItem = { status: 'hidden' };
  const collection = {
    async updateOne(filter, changes) { update = { filter, changes }; return { matchedCount: 1 }; },
    async findOne() { return packageItem; },
  };
  const res = response();
  await setPackageVisibility({ collection: () => collection })({
    params: { id: '507f1f77bcf86cd799439011' }, body: { status: 'hidden' },
  }, res);
  assert.equal(update.changes.$set.status, 'hidden');
  assert.deepEqual(res.result.body.package, packageItem);
});
