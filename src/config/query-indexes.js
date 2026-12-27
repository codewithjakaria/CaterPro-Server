import { COLLECTIONS } from './collections.js';

// Indexes for common lists and filters. Payment uniqueness indexes live separately.
const QUERY_INDEXES = [
  { collection: COLLECTIONS.users, key: { email: 1 }, name: 'user_email_lookup' },
  { collection: COLLECTIONS.categories, key: { slug: 1 }, name: 'categories_slug_lookup' },
  {
    collection: COLLECTIONS.packages,
    key: { status: 1, categoryId: 1, pricePerPerson: 1 },
    name: 'packages_category_price',
  },
  {
    collection: COLLECTIONS.packages,
    key: { status: 1, createdAt: -1 },
    name: 'packages_newest',
  },
  {
    collection: COLLECTIONS.packages,
    key: { status: 1, pricePerPerson: 1 },
    name: 'packages_price',
  },
  {
    collection: COLLECTIONS.packages,
    key: { managerId: 1, status: 1, createdAt: -1 },
    name: 'packages_manager_list',
  },
  {
    collection: COLLECTIONS.bookings,
    key: { customerId: 1, createdAt: -1 },
    name: 'bookings_customer_list',
  },
  {
    collection: COLLECTIONS.bookings,
    key: { managerId: 1, status: 1, createdAt: -1 },
    name: 'bookings_manager_status',
  },
  {
    collection: COLLECTIONS.bookings,
    key: { status: 1, paymentStatus: 1, eventDate: -1 },
    name: 'bookings_status_payment_date',
  },
  {
    collection: COLLECTIONS.transactions,
    key: { bookingId: 1 },
    name: 'transactions_booking_lookup',
  },
];

function hasFullIndex(indexes, key) {
  const expectedKey = JSON.stringify(key);
  return indexes.some((index) => (
    JSON.stringify(index.key) === expectedKey
    && !index.partialFilterExpression
    && !index.sparse
  ));
}

async function readIndexes(collection) {
  try {
    return await collection.indexes();
  } catch (error) {
    // A new database may not have this collection yet.
    if (error.code === 26) return [];
    throw error;
  }
}

export async function ensureQueryIndexes(database) {
  const knownIndexes = new Map();

  for (const definition of QUERY_INDEXES) {
    const collection = database.collection(definition.collection);
    if (!knownIndexes.has(definition.collection)) {
      knownIndexes.set(definition.collection, await readIndexes(collection));
    }

    const indexes = knownIndexes.get(definition.collection);
    if (hasFullIndex(indexes, definition.key)) continue;

    await collection.createIndex(definition.key, { name: definition.name });
    indexes.push({ key: definition.key });
  }
}
