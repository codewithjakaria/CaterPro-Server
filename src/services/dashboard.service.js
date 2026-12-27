import { COLLECTIONS } from '../config/collections.js';

// MongoDB returns an empty array when a count has no matching documents.
function readCount(result) {
  return result[0]?.count || 0;
}

function statusCounts() {
  return [
    { $group: { _id: '$status', count: { $sum: 1 } } },
    { $project: { _id: 0, status: '$_id', count: 1 } },
    { $sort: { status: 1 } },
  ];
}

function bookingStats() {
  return [
    {
      $facet: {
        total: [{ $count: 'count' }],
        byStatus: statusCounts(),
        popularPackages: [
          { $sort: { createdAt: -1, _id: -1 } },
          {
            $group: {
              _id: '$packageId',
              name: { $first: '$packageName' },
              bookings: { $sum: 1 },
            },
          },
          { $sort: { bookings: -1, _id: 1 } },
          { $limit: 5 },
          { $project: { _id: 0, packageId: '$_id', name: 1, bookings: 1 } },
        ],
      },
    },
  ];
}

function revenueStats() {
  return [
    // The payment flow sets paid only after provider verification.
    { $match: { status: 'paid', currency: 'BDT' } },
    {
      $facet: {
        total: [{ $group: { _id: null, amount: { $sum: '$amount' } } }],
        monthly: [
          { $match: { paidAt: { $type: 'date' } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: '$paidAt',
                  timezone: 'Asia/Dhaka',
                },
              },
              revenue: { $sum: '$amount' },
            },
          },
          { $sort: { _id: -1 } },
          { $limit: 12 },
          { $project: { _id: 0, month: '$_id', revenue: 1 } },
        ],
      },
    },
  ];
}

async function aggregateOne(collection, pipeline) {
  const results = await collection.aggregate(pipeline).toArray();
  return results[0] || {};
}

function readRevenue(stats) {
  return {
    currency: 'BDT',
    totalRevenue: stats.total?.[0]?.amount || 0,
    monthlyRevenue: [...(stats.monthly || [])].reverse(),
  };
}

export async function getManagerDashboard(database, managerId) {
  const bookings = database.collection(COLLECTIONS.bookings);
  const transactions = database.collection(COLLECTIONS.transactions);

  const [bookingStatsResult, revenueResult, unpaidResult] = await Promise.all([
    aggregateOne(bookings, [{ $match: { managerId } }, ...bookingStats()]),
    aggregateOne(transactions, [{ $match: { managerId } }, ...revenueStats()]),
    bookings.aggregate([
      { $match: { managerId, status: 'completed', paymentStatus: 'unpaid' } },
      { $count: 'count' },
    ]).toArray(),
  ]);

  return {
    totalBookings: readCount(bookingStatsResult.total || []),
    bookingStatusCounts: bookingStatsResult.byStatus || [],
    popularPackages: bookingStatsResult.popularPackages || [],
    completedUnpaidBookings: readCount(unpaidResult),
    ...readRevenue(revenueResult),
  };
}

export async function getAdminDashboard(database) {
  const bookings = database.collection(COLLECTIONS.bookings);
  const transactions = database.collection(COLLECTIONS.transactions);

  const [users, packages, bookingStatsResult, revenueResult, unpaidResult] = await Promise.all([
    database.collection(COLLECTIONS.users).aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]).toArray(),
    database.collection(COLLECTIONS.packages).aggregate([{ $count: 'count' }]).toArray(),
    aggregateOne(bookings, [
      {
        $facet: {
          total: [{ $count: 'count' }],
          byStatus: statusCounts(),
        },
      },
    ]),
    aggregateOne(transactions, revenueStats()),
    aggregateOne(bookings, [
      { $match: { status: 'completed', paymentStatus: 'unpaid' } },
      {
        $facet: {
          total: [{ $count: 'count' }],
          items: [
            { $sort: { eventDate: -1, _id: -1 } },
            { $limit: 20 },
            {
              $project: {
                _id: 1, customerId: 1, managerId: 1, packageName: 1,
                eventDate: 1, totalAmount: 1,
              },
            },
          ],
        },
      },
    ]),
  ]);

  return {
    totalUsers: users.reduce((total, item) => total + item.count, 0),
    totalCustomers: users.find((item) => item._id === 'customer')?.count || 0,
    totalManagers: users.find((item) => item._id === 'manager')?.count || 0,
    totalPackages: readCount(packages),
    totalBookings: readCount(bookingStatsResult.total || []),
    bookingStatusCounts: bookingStatsResult.byStatus || [],
    completedUnpaidBookings: readCount(unpaidResult.total || []),
    completedUnpaidItems: unpaidResult.items || [],
    ...readRevenue(revenueResult),
  };
}

export async function getCustomerDashboard(database, customerId) {
  const result = await aggregateOne(database.collection(COLLECTIONS.bookings), [
    { $match: { customerId } },
    {
      $facet: {
        total: [{ $count: 'count' }],
        byStatus: statusCounts(),
        byPaymentStatus: [
          { $group: { _id: '$paymentStatus', count: { $sum: 1 } } },
          { $project: { _id: 0, status: '$_id', count: 1 } },
          { $sort: { status: 1 } },
        ],
      },
    },
  ]);

  return {
    totalBookings: readCount(result.total || []),
    bookingStatusCounts: result.byStatus || [],
    paymentStatusCounts: result.byPaymentStatus || [],
  };
}
