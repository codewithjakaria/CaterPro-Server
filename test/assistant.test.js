import assert from 'node:assert/strict';
import test from 'node:test';
import { ObjectId } from 'mongodb';
import {
  readRecommendationRequest,
  recommendPackages,
} from '../src/services/assistant.service.js';

const categoryId = new ObjectId();
const packageId = new ObjectId();
const otherPackageId = new ObjectId();
const request = {
  eventType: 'Wedding',
  guestCount: 100,
  budget: 50000,
  foodPreference: 'Chicken',
};

function makeDatabase() {
  const packages = [
    {
      _id: packageId, categoryId, name: 'Wedding Chicken',
      description: 'Chicken wedding menu', categoryName: 'Wedding',
      pricePerPerson: 400, minimumGuests: 50, status: 'published',
      menuItems: [{ name: 'Chicken', category: 'Main' }],
    },
    {
      _id: otherPackageId, categoryId, name: 'Luxury',
      pricePerPerson: 900, minimumGuests: 50, status: 'published',
    },
  ];

  const database = {
    collection(name) {
      return {
        find(filter) {
          let rows;
          if (name === 'categories') {
            rows = [{ _id: categoryId }];
          } else {
            rows = packages.filter((item) => (
              item.status === filter.status
              && filter.categoryId.$in.some((id) => id.equals(item.categoryId))
              && item.minimumGuests >= filter.minimumGuests.$gte
              && item.minimumGuests <= filter.minimumGuests.$lte
              && item.pricePerPerson > filter.pricePerPerson.$gt
              && item.pricePerPerson <= filter.pricePerPerson.$lte
              && (!filter._id || filter._id.$in.some((id) => id.equals(item._id)))
            ));
          }
          // The fixture has one affordable package, so text ranking is not needed here.
          return {
            sort() { return this; },
            limit() { return this; },
            async toArray() { return rows; },
          };
        },
      };
    },
  };
  return { database, packages };
}

test('request fields are validated', () => {
  assert.deepEqual(readRecommendationRequest(request), request);
  assert.throws(() => readRecommendationRequest({ ...request, guestCount: 0 }));
  assert.throws(() => readRecommendationRequest({ ...request, budget: '50000' }));
  assert.throws(() => readRecommendationRequest({ ...request, foodPreference: '' }));
});

test('only database package IDs and current prices are returned', async () => {
  const { database, packages } = makeDatabase();
  const result = await recommendPackages(database, { geminiApiKey: 'test' }, request,
    async (_env, _request, candidates) => {
      assert.equal(candidates.length, 1);
      packages[0].pricePerPerson = 450;
      return [otherPackageId.toString(), packageId.toString(), packageId.toString()];
    });
  assert.deepEqual(result.recommendations, [{
    packageId: packageId.toString(), name: 'Wedding Chicken',
    pricePerPerson: 450, estimatedTotal: 45000, currency: 'BDT',
  }]);
});

test('a package that becomes too expensive is removed', async () => {
  const { database, packages } = makeDatabase();
  const result = await recommendPackages(database, { geminiApiKey: 'test' }, request,
    async () => {
      packages[0].pricePerPerson = 600;
      return [packageId.toString()];
    });
  assert.deepEqual(result.recommendations, []);
});

test('provider errors return a readable message', async () => {
  const { database } = makeDatabase();
  await assert.rejects(
    recommendPackages(database, { geminiApiKey: 'test' }, request, async () => {
      throw new Error('Provider detail');
    }),
    (error) => error.status === 502 && !error.message.includes('Provider detail'),
  );
});

test('no affordable packages returns an empty list without calling Gemini', async () => {
  const { database } = makeDatabase();
  const result = await recommendPackages(database, {}, { ...request, budget: 100 },
    async () => { throw new Error('Should not be called'); });
  assert.deepEqual(result.recommendations, []);
});
