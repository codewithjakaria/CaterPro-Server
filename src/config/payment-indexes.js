import { COLLECTIONS } from './collections.js';

export async function ensurePaymentIndexes(database) {
  const transactions = database.collection(COLLECTIONS.transactions);

  await transactions.createIndex(
    { transactionId: 1 },
    { unique: true, name: 'transactions_unique_transaction_id' },
  );
  await transactions.createIndex(
    { bookingId: 1 },
    {
      unique: true,
      partialFilterExpression: { status: 'paid' },
      name: 'transactions_one_paid_per_booking',
    },
  );
  await transactions.createIndex(
    { customerId: 1, createdAt: -1 },
    { name: 'transactions_customer_history' },
  );
  await transactions.createIndex(
    { managerId: 1, createdAt: -1 },
    { name: 'transactions_manager_history' },
  );
}
