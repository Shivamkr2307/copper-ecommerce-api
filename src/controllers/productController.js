const { store } = require('../db/store');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

function validateProductPayload(body, { partial = false } = {}) {
  const { name, description, price, category, stock, imageUrl, image_url, sku } = body || {};

  if (!partial || name !== undefined) {
    if (!name || String(name).trim().length < 2) {
      throw new AppError('Product name must be at least 2 characters', 400, 'VALIDATION_ERROR');
    }
  }

  if (!partial || price !== undefined) {
    const numPrice = Number(price);
    if (price === undefined || price === '' || Number.isNaN(numPrice) || numPrice < 0) {
      throw new AppError('Price must be a non-negative number', 400, 'VALIDATION_ERROR');
    }
  }

  if (!partial || category !== undefined) {
    if (!category || String(category).trim().length < 2) {
      throw new AppError('Product category is required', 400, 'VALIDATION_ERROR');
    }
  }

  if (!partial || stock !== undefined) {
    const numStock = Number(stock);
    if (stock === undefined || stock === '' || !Number.isInteger(numStock) || numStock < 0) {
      throw new AppError('Stock must be a non-negative integer', 400, 'VALIDATION_ERROR');
    }
  }

  const resolvedImageUrl = imageUrl !== undefined ? imageUrl : image_url;

  return {
    ...(name !== undefined ? { name } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(price !== undefined ? { price: Number(price) } : {}),
    ...(category !== undefined ? { category } : {}),
    ...(stock !== undefined ? { stock: Number(stock) } : {}),
    ...(resolvedImageUrl !== undefined ? { imageUrl: resolvedImageUrl } : {}),
    ...(sku !== undefined ? { sku } : {}),
  };
}

const listProducts = asyncHandler(async (req, res) => {
  const { search, q, category, minPrice, maxPrice, inStock, sort } = req.query;
  const { products, categories } = await store.listProducts({
    search: search || q,
    category,
    minPrice,
    maxPrice,
    inStock,
    sort,
  });

  res.json({
    success: true,
    count: products.length,
    categories,
    products,
  });
});

const getProduct = asyncHandler(async (req, res) => {
  const product = await store.getProductById(req.params.id);
  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }
  res.json({
    success: true,
    product,
  });
});

const createProduct = asyncHandler(async (req, res) => {
  const data = validateProductPayload(req.body, { partial: false });
  const product = await store.createProduct(data);
  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    product,
  });
});

const updateProduct = asyncHandler(async (req, res) => {
  const data = validateProductPayload(req.body, { partial: true });
  if (Object.keys(data).length === 0) {
    throw new AppError('Provide at least one valid field to update', 400, 'VALIDATION_ERROR');
  }
  const product = await store.updateProduct(req.params.id, data);
  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }
  res.json({
    success: true,
    message: 'Product updated successfully',
    product,
  });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const deleted = await store.deleteProduct(req.params.id);
  if (!deleted) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }
  res.json({
    success: true,
    message: 'Product deleted successfully',
  });
});

module.exports = {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
};
