const { store, ALLOWED_ORDER_STATUSES } = require('../db/store');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

const placeOrder = asyncHandler(async (req, res) => {
  const { shippingAddress, notes } = req.body || {};
  const order = await store.placeOrder({
    customerId: req.user.id,
    shippingAddress,
    notes,
  });

  res.status(201).json({
    success: true,
    message: 'Order placed successfully',
    order,
  });
});

const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await store.getOrdersByCustomer(req.user.id);
  res.json({
    success: true,
    count: orders.length,
    orders,
  });
});

const getAllOrders = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const orders = await store.listAllOrders({ status });
  res.json({
    success: true,
    count: orders.length,
    orders,
  });
});

const getOrderById = asyncHandler(async (req, res) => {
  const order = await store.getOrderById(req.params.id);
  if (!order) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  if (req.user.role !== 'admin' && order.customerId !== req.user.id) {
    throw new AppError('Access denied to this order', 403, 'FORBIDDEN');
  }

  res.json({
    success: true,
    order,
  });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!status) {
    throw new AppError('status is required', 400, 'VALIDATION_ERROR');
  }

  const matched = ALLOWED_ORDER_STATUSES.find(
    (s) => s.toLowerCase() === String(status).trim().toLowerCase()
  );
  if (!matched) {
    throw new AppError(
      `Invalid status. Allowed values: ${ALLOWED_ORDER_STATUSES.join(', ')}`,
      400,
      'INVALID_STATUS'
    );
  }

  const order = await store.updateOrderStatus(req.params.id, matched);
  if (!order) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  res.json({
    success: true,
    message: `Order status updated to ${matched}`,
    order,
  });
});

module.exports = {
  placeOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
};
