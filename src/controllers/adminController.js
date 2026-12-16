const { store } = require('../db/store');
const { asyncHandler } = require('../middleware/errorHandler');

const getDashboard = asyncHandler(async (_req, res) => {
  const stats = await store.getDashboardStats();
  res.json({
    success: true,
    dashboard: stats,
  });
});

const listCustomers = asyncHandler(async (_req, res) => {
  const users = await store.listUsers();
  const orders = await store.listAllOrders();

  const enriched = users.map((u) => {
    const userOrders = orders.filter((o) => o.customerId === u.id);
    const totalSpent = userOrders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    return {
      ...u,
      ordersCount: userOrders.length,
      totalSpent,
    };
  });

  res.json({
    success: true,
    count: enriched.length,
    users: enriched,
  });
});

module.exports = {
  getDashboard,
  listCustomers,
};
