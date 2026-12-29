import assert from 'node:assert/strict';
import test from 'node:test';
import { ObjectId } from 'mongodb';
import { listPublicPackages } from '../src/controllers/public-package.controller.js';
import { listPublicCategories } from '../src/controllers/category.controller.js';

function response() {
  return { body: null, status() { return this; }, json(body) { this.body = body; return this; } };
}

test('catalog sends guest and dish/kitchen search filters to MongoDB', async () => {
  const managerId = new ObjectId();
  let filter;
  const database = {
    collection(name) {
      if (name === 'user') return { find: () => ({ toArray: async () => [{ _id: managerId, businessName: 'Kitchen' }] }) };
      assert.equal(name, 'packages');
      return {
        find(query) {
          filter = query;
          return {
            sort() { return this; }, skip() { return this; }, limit() { return this; },
            toArray: async () => [{ _id: 'p1', managerId: managerId.toString() }],
          };
        },
        countDocuments: async () => 1,
      };
    },
  };
  const res = response();
  await listPublicPackages(database)({ query: { search: 'Kacchi', guests: '120', minPrice: '300', maxPrice: '2000' } }, res);
  assert.deepEqual(filter.minimumGuests, { $lte: 120 });
  assert.deepEqual(filter.pricePerPerson, { $gte: 300, $lte: 2000 });
  assert.equal(filter.$or[1]['menuItems.name'].$regex, 'Kacchi');
  assert.deepEqual(filter.$or[2].managerId.$in, [managerId.toString()]);
  assert.equal(res.body.items[0].businessName, 'Kitchen');
  assert.equal(res.body.pagination.total, 1);
});

test('guest count must be a positive integer', async () => {
  await assert.rejects(listPublicPackages({})({ query: { guests: '0' } }, response()), { status: 400 });
});

test('category counts can include all active occasions', async () => {
  let pipeline;
  const database = { collection: () => ({
    aggregate(stages) { pipeline = stages; return { toArray: async () => [] }; },
  }) };
  await listPublicCategories(database)({ query: { counts: 'true' } }, response());
  assert.ok(pipeline.some((stage) => stage.$lookup));
  assert.ok(!pipeline.some((stage) => stage.$limit));
});
