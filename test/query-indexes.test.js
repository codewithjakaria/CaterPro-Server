import assert from 'node:assert/strict';
import test from 'node:test';
import { ensureQueryIndexes } from '../src/config/query-indexes.js';

test('query indexes reuse existing full indexes and can run again', async () => {
  const existing = new Map([
    ['user', [{ key: { email: 1 }, unique: true }]],
    ['transactions', [{ key: { bookingId: 1 }, partialFilterExpression: { status: 'paid' } }]],
  ]);
  const created = [];
  const database = {
    collection(name) {
      return {
        async indexes() {
          if (!existing.has(name)) {
            const error = new Error('Collection not found.');
            error.code = 26;
            throw error;
          }
          return [...existing.get(name)];
        },
        async createIndex(key, options) {
          if (!existing.has(name)) existing.set(name, []);
          existing.get(name).push({ key, name: options.name });
          created.push({ name, key });
        },
      };
    },
  };

  await ensureQueryIndexes(database);
  assert.ok(!created.some((item) => item.name === 'user'));
  assert.ok(created.some((item) => item.name === 'transactions' && item.key.bookingId === 1));
  const firstRunCount = created.length;
  await ensureQueryIndexes(database);
  assert.equal(created.length, firstRunCount);
});
