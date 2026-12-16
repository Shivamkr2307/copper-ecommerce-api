const { store } = require('../db/store');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

const getCart = asyncHandler(async (req, res) => {
  const cart = await store.getCart(req.user.id);
  res.json({
    success: true,
    cart,
  });
});

const addToCart = asyncHandler(async (req, res) => {
  const { productId, quantity = 1 } = req.body || {};

  if (!productId) {
    throw new AppError('productId is required', 400, 'VALIDATION_ERROR');
  }

  const parsedQty = Number(quantity);
  if (!Number.isInteger(parsedQty) || parsedQty < 1) {
    throw new AppError('quantity must be a positive integer', 400, 'VALIDATION_ERROR');
  }

  const cart = await store.addToCart(req.user.id, productId, parsedQty);
  res.status(201).json({
    success: true,
    message: 'Item added to cart',
    cart,
  });
});

const updateCartItem = asyncHandler(async (req, res) => {
  const productId = req.params.productId || req.body?.productId;
  const { quantity } = req.body || {};

  if (!productId) {
    throw new AppError('productId is required', 400, 'VALIDATION_ERROR');
  }

  const parsedQty = Number(quantity);
  if (!Number.isInteger(parsedQty) || parsedQty < 0) {
    throw new AppError('quantity must be a non-negative integer', 400, 'VALIDATION_ERROR');
  }

  const cart = await store.updateCartItem(req.user.id, productId, parsedQty);
  res.json({
    success: true,
    message: parsedQty === 0 ? 'Item removed from cart' : 'Cart updated',
    cart,
  });
});

const removeCartItem = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const cart = await store.removeCartItem(req.user.id, productId);
  res.json({
    success: true,
    message: 'Item removed from cart',
    cart,
  });
});

const clearCart = asyncHandler(async (req, res) => {
  const cart = await store.clearCart(req.user.id);
  res.json({
    success: true,
    message: 'Cart cleared',
    cart,
  });
});

module.exports = {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart,
};
