import assert from 'node:assert/strict';
import test from 'node:test';
import { listFeaturedPackages } from '../src/controllers/public-package.controller.js';
import { listPublicCategories } from '../src/controllers/category.controller.js';

function response() {
  return {
    statusCode: 0,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('featured packages use active categories and published status', async () => {
  let filter;
  let sorting;
  let limit;
  const database = {
    collection(name) {
      if (name === 'categories') {
        return {
          find(query) {
            assert.deepEqual(query, { active: true });
            return { toArray: async () => [{ _id: 'category-1' }] };
          },
        };
      }
      assert.equal(name, 'packages');
      return {
        find(query) {
          filter = query;
          return {
            sort(value) { sorting = value; return this; },
            limit(value) { limit = value; return this; },
            toArray: async () => [{ _id: 'package-1', name: 'Lunch' }],
          };
        },
      };
    },
  };
  const res = response();
  await listFeaturedPackages(database)({}, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(filter, { status: 'published', categoryId: { $in: ['category-1'] } });
  assert.deepEqual(sorting, { createdAt: -1, _id: -1 });
  assert.equal(limit, 6);
  assert.equal(res.body.items[0].name, 'Lunch');
});

test('featured packages return an empty list without active categories', async () => {
  const database = {
    collection(name) {
      assert.equal(name, 'categories');
      return { find: () => ({ toArray: async () => [] }) };
    },
  };
  const res = response();
  await listFeaturedPackages(database)({}, res);
  assert.deepEqual(res.body, { items: [] });
});

test('popular categories are ranked by published package count', async () => {
  let pipeline;
  const database = {
    collection(name) {
      assert.equal(name, 'categories');
      return {
        aggregate(stages) {
          pipeline = stages;
          return { toArray: async () => [{ _id: 'c1', name: 'Wedding', packageCount: 3 }] };
        },
      };
    },
  };
  const res = response();
  await listPublicCategories(database)({ query: { sort: 'popular' } }, res);
  assert.deepEqual(pipeline[0], { $match: { active: true } });
  assert.equal(pipeline[1].$lookup.from, 'packages');
  assert.equal(pipeline[1].$lookup.pipeline[0].$match.status, 'published');
  assert.deepEqual(pipeline.at(-2), { $sort: { packageCount: -1, name: 1 } });
  assert.deepEqual(pipeline.at(-1), { $limit: 5 });
  assert.equal(res.body.items[0].packageCount, 3);
});
