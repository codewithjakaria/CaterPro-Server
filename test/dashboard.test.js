import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';
import {
  getAdminDashboard,
  getCustomerDashboard,
  getManagerDashboard,
} from '../src/services/dashboard.service.js';

test('manager queries use the manager ID and count only paid revenue', async () => {
  const calls = [];
  const database = {
    collection(name) {
      return {
        aggregate(pipeline) {
          calls.push({ name, pipeline });
          return { toArray: async () => [] };
        },
      };
    },
  };

  const result = await getManagerDashboard(database, 'manager-a');
  assert.equal(result.totalBookings, 0);
  assert.equal(result.totalRevenue, 0);
  assert.deepEqual(result.monthlyRevenue, []);
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.equal(call.pipeline[0].$match.managerId, 'manager-a');
  }
  const revenue = calls.find((call) => call.name === 'transactions');
  assert.ok(revenue.pipeline.some((stage) => stage.$match?.status === 'paid'));
  const unpaid = calls.find((call) => stageIsUnpaid(call.pipeline[0]));
  assert.ok(unpaid);
});

function stageIsUnpaid(stage) {
  return stage.$match?.status === 'completed' && stage.$match?.paymentStatus === 'unpaid';
}

test('customer query uses the customer ID', async () => {
  let pipeline;
  const database = {
    collection() {
      return {
        aggregate(stages) {
          pipeline = stages;
          return { toArray: async () => [] };
        },
      };
    },
  };
  const result = await getCustomerDashboard(database, 'customer-a');
  assert.deepEqual(pipeline[0], { $match: { customerId: 'customer-a' } });
  assert.equal(result.totalBookings, 0);
});

// Use a separate test MongoDB instance. The test creates and removes its own database.
test('dashboard totals match sample records in MongoDB', {
  skip: !process.env.TEST_MONGODB_URI,
}, async () => {
  const client = new MongoClient(process.env.TEST_MONGODB_URI);
  const databaseName = 'caterpro_dashboard_test_' + randomUUID().replaceAll('-', '');
  const database = client.db(databaseName);
  let connected = false;
  try {
    await client.connect();
    connected = true;
    await database.collection('user').insertMany([
      { role: 'manager' }, { role: 'manager' },
      { role: 'customer' }, { role: 'customer' }, { role: 'admin' },
    ]);
    await database.collection('packages').insertMany([{ name: 'Lunch' }, { name: 'Dinner' }]);
    await database.collection('bookings').insertMany([
      { managerId: 'a', customerId: 'c1', packageId: 'p1', packageName: 'Lunch', status: 'completed', paymentStatus: 'paid' },
      { managerId: 'a', customerId: 'c1', packageId: 'p1', packageName: 'Lunch', status: 'completed', paymentStatus: 'unpaid' },
      { managerId: 'a', customerId: 'c2', packageId: 'p2', packageName: 'Dinner', status: 'pending', paymentStatus: 'unpaid' },
      { managerId: 'b', customerId: 'c2', packageId: 'p2', packageName: 'Dinner', status: 'completed', paymentStatus: 'paid' },
    ]);
    await database.collection('transactions').insertMany([
      { managerId: 'a', status: 'paid', currency: 'BDT', amount: 100, paidAt: new Date('2026-01-31T19:00:00Z') },
      { managerId: 'b', status: 'paid', currency: 'BDT', amount: 250, paidAt: new Date('2026-03-10T00:00:00Z') },
      { managerId: 'a', status: 'pending', currency: 'BDT', amount: 999 },
      { managerId: 'a', status: 'refunded', currency: 'BDT', amount: 40 },
    ]);

    const manager = await getManagerDashboard(database, 'a');
    assert.equal(manager.totalBookings, 3);
    assert.deepEqual(manager.bookingStatusCounts, [
      { status: 'completed', count: 2 }, { status: 'pending', count: 1 },
    ]);
    assert.deepEqual(manager.popularPackages, [
      { packageId: 'p1', name: 'Lunch', bookings: 2 },
      { packageId: 'p2', name: 'Dinner', bookings: 1 },
    ]);
    assert.equal(manager.completedUnpaidBookings, 1);
    assert.equal(manager.totalRevenue, 100);
    assert.deepEqual(manager.monthlyRevenue, [{ month: '2026-02', revenue: 100 }]);

    const admin = await getAdminDashboard(database);
    assert.equal(admin.totalUsers, 5);
    assert.equal(admin.totalCustomers, 2);
    assert.equal(admin.totalManagers, 2);
    assert.equal(admin.totalPackages, 2);
    assert.equal(admin.totalBookings, 4);
    assert.equal(admin.completedUnpaidBookings, 1);
    assert.equal(admin.completedUnpaidItems.length, 1);
    assert.equal(admin.completedUnpaidItems[0].packageName, 'Lunch');
    assert.equal(admin.totalRevenue, 350);
    assert.deepEqual(admin.monthlyRevenue, [
      { month: '2026-02', revenue: 100 }, { month: '2026-03', revenue: 250 },
    ]);

    const customer = await getCustomerDashboard(database, 'c1');
    assert.equal(customer.totalBookings, 2);
    assert.deepEqual(customer.paymentStatusCounts, [
      { status: 'paid', count: 1 }, { status: 'unpaid', count: 1 },
    ]);
    assert.equal((await getManagerDashboard(database, 'missing')).totalBookings, 0);
  } finally {
    try {
      if (connected) await database.dropDatabase();
    } finally {
      await client.close();
    }
  }
});
