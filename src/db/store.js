const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const env = require('../config/env');
const { buildSeedData } = require('./seedData');
const { AppError } = require('../middleware/errorHandler');

const ALLOWED_ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

class AsyncMutex {
  constructor() {
    this._queue = Promise.resolve();
  }
  runExclusive(fn) {
    const next = this._queue.then(fn, fn);
    this._queue = next.catch(() => {});
    return next;
  }
}

class JsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.mutex = new AsyncMutex();
    this.cache = null;
    this.initialized = false;
  }

  async init() {
    if (this.initialized && this.cache) return;
    await this.mutex.runExclusive(async () => {
      if (this.initialized && this.cache) return;
      try {
        const raw = await fsp.readFile(this.filePath, 'utf8');
        this.cache = JSON.parse(raw);
      } catch (err) {
        if (err.code !== 'ENOENT') {
          console.warn('[Store] Failed reading JSON store, re-seeding:', err.message);
        }
        this.cache = await buildSeedData(env.bcryptRounds);
        await this._persist();
      }
      this.initialized = true;
    });
  }

  async _persist() {
    const dir = path.dirname(this.filePath);
    await fsp.mkdir(dir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.tmp`;
    await fsp.writeFile(tmpPath, JSON.stringify(this.cache, null, 2), 'utf8');
    await fsp.rename(tmpPath, this.filePath);
  }

  async resetAndSeed() {
    await this.mutex.runExclusive(async () => {
      this.cache = await buildSeedData(env.bcryptRounds);
      this.initialized = true;
      await this._persist();
    });
  }

  async getUserByEmail(email) {
    await this.init();
    const normalized = String(email).trim().toLowerCase();
    return this.cache.users.find((u) => u.email.toLowerCase() === normalized) || null;
  }

  async getUserById(id) {
    await this.init();
    return this.cache.users.find((u) => u.id === id) || null;
  }

  async listUsers() {
    await this.init();
    return this.cache.users.map(({ passwordHash: _pw, ...safe }) => safe);
  }

  async createUser({ name, email, passwordHash, role = 'customer' }) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const normalized = String(email).trim().toLowerCase();
      if (this.cache.users.some((u) => u.email.toLowerCase() === normalized)) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
      }
      const user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name: String(name).trim(),
        email: normalized,
        passwordHash,
        role,
        createdAt: new Date().toISOString(),
      };
      this.cache.users.push(user);
      await this._persist();
      return user;
    });
  }

  async listProducts({ search, category, minPrice, maxPrice, inStock, sort } = {}) {
    await this.init();
    let items = [...this.cache.products];

    if (search) {
      const q = String(search).trim().toLowerCase();
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q))
      );
    }

    if (category && category !== 'All') {
      const cat = String(category).trim().toLowerCase();
      items = items.filter((p) => p.category.toLowerCase() === cat);
    }

    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      const min = Number(minPrice);
      items = items.filter((p) => p.price >= min);
    }

    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      const max = Number(maxPrice);
      items = items.filter((p) => p.price <= max);
    }

    if (inStock === true || inStock === 'true') {
      items = items.filter((p) => p.stock > 0);
    }

    switch (sort) {
      case 'price_asc':
        items.sort((a, b) => a.price - b.price);
        break;
      case 'price_desc':
        items.sort((a, b) => b.price - a.price);
        break;
      case 'name_asc':
        items.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'stock_asc':
        items.sort((a, b) => a.stock - b.stock);
        break;
      case 'newest':
      default:
        items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
    }

    const categories = [...new Set(this.cache.products.map((p) => p.category))].sort();
    return { products: items, categories };
  }

  async getProductById(id) {
    await this.init();
    return this.cache.products.find((p) => p.id === id) || null;
  }

  async createProduct({ name, description, price, category, stock, imageUrl, sku }) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const now = new Date().toISOString();
      const product = {
        id: `prod-${crypto.randomUUID().slice(0, 8)}`,
        sku: sku ? String(sku).trim() : `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        name: String(name).trim(),
        description: String(description || '').trim(),
        price: roundMoney(price),
        category: String(category).trim(),
        stock: Math.floor(Number(stock)),
        imageUrl: imageUrl ? String(imageUrl).trim() : '',
        createdAt: now,
        updatedAt: now,
      };
      this.cache.products.push(product);
      await this._persist();
      return product;
    });
  }

  async updateProduct(id, updates) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const idx = this.cache.products.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      const current = this.cache.products[idx];
      const updated = {
        ...current,
        ...(updates.name !== undefined ? { name: String(updates.name).trim() } : {}),
        ...(updates.description !== undefined
          ? { description: String(updates.description).trim() }
          : {}),
        ...(updates.price !== undefined ? { price: roundMoney(updates.price) } : {}),
        ...(updates.category !== undefined ? { category: String(updates.category).trim() } : {}),
        ...(updates.stock !== undefined ? { stock: Math.floor(Number(updates.stock)) } : {}),
        ...(updates.imageUrl !== undefined ? { imageUrl: String(updates.imageUrl).trim() } : {}),
        ...(updates.sku !== undefined ? { sku: String(updates.sku).trim() } : {}),
        updatedAt: new Date().toISOString(),
      };
      this.cache.products[idx] = updated;
      await this._persist();
      return updated;
    });
  }

  async deleteProduct(id) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const idx = this.cache.products.findIndex((p) => p.id === id);
      if (idx === -1) return false;
      this.cache.products.splice(idx, 1);
      // Remove deleted product from all carts
      for (const userId of Object.keys(this.cache.carts)) {
        this.cache.carts[userId] = this.cache.carts[userId].filter((i) => i.productId !== id);
      }
      await this._persist();
      return true;
    });
  }

  _hydrateCart(userId) {
    const rawItems = this.cache.carts[userId] || [];
    const items = [];
    let itemCount = 0;
    let totalAmount = 0;

    for (const entry of rawItems) {
      const product = this.cache.products.find((p) => p.id === entry.productId);
      if (!product) continue;
      const lineTotal = roundMoney(product.price * entry.quantity);
      items.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        category: product.category,
        price: product.price,
        stock: product.stock,
        imageUrl: product.imageUrl,
        quantity: entry.quantity,
        lineTotal,
        inStock: product.stock >= entry.quantity,
      });
      itemCount += entry.quantity;
      totalAmount = roundMoney(totalAmount + lineTotal);
    }

    return {
      userId,
      items,
      itemCount,
      subtotal: totalAmount,
      totalAmount,
      currency: 'INR',
    };
  }

  async getCart(userId) {
    await this.init();
    return this._hydrateCart(userId);
  }

  async addToCart(userId, productId, quantity = 1) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const product = this.cache.products.find((p) => p.id === productId);
      if (!product) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }
      if (product.stock <= 0) {
        throw new AppError(`${product.name} is currently out of stock`, 409, 'OUT_OF_STOCK');
      }

      if (!this.cache.carts[userId]) {
        this.cache.carts[userId] = [];
      }
      const existing = this.cache.carts[userId].find((i) => i.productId === productId);
      const desiredQty = (existing ? existing.quantity : 0) + quantity;

      if (desiredQty > product.stock) {
        throw new AppError(
          `Only ${product.stock} unit(s) of ${product.name} available in stock`,
          409,
          'INSUFFICIENT_STOCK',
          { availableStock: product.stock, requestedQuantity: desiredQty }
        );
      }

      if (existing) {
        existing.quantity = desiredQty;
      } else {
        this.cache.carts[userId].push({ productId, quantity });
      }
      await this._persist();
      return this._hydrateCart(userId);
    });
  }

  async updateCartItem(userId, productId, quantity) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const cart = this.cache.carts[userId] || [];
      const idx = cart.findIndex((i) => i.productId === productId);
      if (idx === -1) {
        throw new AppError('Item not found in cart', 404, 'CART_ITEM_NOT_FOUND');
      }

      if (quantity === 0) {
        cart.splice(idx, 1);
        this.cache.carts[userId] = cart;
        await this._persist();
        return this._hydrateCart(userId);
      }

      const product = this.cache.products.find((p) => p.id === productId);
      if (!product) {
        cart.splice(idx, 1);
        this.cache.carts[userId] = cart;
        await this._persist();
        throw new AppError('Product no longer exists', 404, 'PRODUCT_NOT_FOUND');
      }

      if (quantity > product.stock) {
        throw new AppError(
          `Only ${product.stock} unit(s) of ${product.name} available in stock`,
          409,
          'INSUFFICIENT_STOCK',
          { availableStock: product.stock, requestedQuantity: quantity }
        );
      }

      cart[idx].quantity = quantity;
      await this._persist();
      return this._hydrateCart(userId);
    });
  }

  async removeCartItem(userId, productId) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const cart = this.cache.carts[userId] || [];
      const idx = cart.findIndex((i) => i.productId === productId);
      if (idx === -1) {
        throw new AppError('Item not found in cart', 404, 'CART_ITEM_NOT_FOUND');
      }
      cart.splice(idx, 1);
      this.cache.carts[userId] = cart;
      await this._persist();
      return this._hydrateCart(userId);
    });
  }

  async clearCart(userId) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      this.cache.carts[userId] = [];
      await this._persist();
      return this._hydrateCart(userId);
    });
  }

  async placeOrder({ customerId, shippingAddress = '', notes = '' }) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const customer = this.cache.users.find((u) => u.id === customerId);
      if (!customer) {
        throw new AppError('Customer account not found', 404, 'USER_NOT_FOUND');
      }

      const cartItems = this.cache.carts[customerId] || [];
      if (cartItems.length === 0) {
        throw new AppError('Cannot place order with an empty cart', 400, 'CART_EMPTY');
      }

      const orderItems = [];
      const stockUpdates = [];
      let totalAmount = 0;

      // Step 1: Verify every product exists and has enough stock before modifying anything
      for (const cartEntry of cartItems) {
        const product = this.cache.products.find((p) => p.id === cartEntry.productId);
        if (!product) {
          throw new AppError(
            `Product ${cartEntry.productId} is no longer available`,
            404,
            'PRODUCT_NOT_FOUND'
          );
        }
        if (cartEntry.quantity <= 0) {
          throw new AppError('Invalid item quantity in cart', 400, 'INVALID_QUANTITY');
        }
        if (product.stock < cartEntry.quantity) {
          throw new AppError(
            `Insufficient stock for "${product.name}". Available: ${product.stock}, Requested: ${cartEntry.quantity}`,
            409,
            'INSUFFICIENT_STOCK',
            {
              productId: product.id,
              productName: product.name,
              availableStock: product.stock,
              requestedQuantity: cartEntry.quantity,
            }
          );
        }

        const lineTotal = roundMoney(product.price * cartEntry.quantity);
        totalAmount = roundMoney(totalAmount + lineTotal);
        orderItems.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          price: product.price,
          quantity: cartEntry.quantity,
          lineTotal,
        });
        stockUpdates.push({ product, decrement: cartEntry.quantity });
      }

      // Step 2: Reduce inventory atomically
      const now = new Date().toISOString();
      for (const { product, decrement } of stockUpdates) {
        product.stock -= decrement;
        product.updatedAt = now;
      }

      // Step 3: Persist order and clear cart
      const orderNum = this.cache.nextOrderNumber || 1085;
      this.cache.nextOrderNumber = orderNum + 1;
      const order = {
        id: `ORD-${orderNum}`,
        customerId: customer.id,
        customerName: customer.name,
        customerEmail: customer.email,
        items: orderItems,
        totalAmount,
        status: 'Pending',
        shippingAddress: String(shippingAddress || '').trim() || 'Default Shipping Address',
        notes: String(notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      };

      this.cache.orders.unshift(order);
      this.cache.carts[customerId] = [];
      await this._persist();
      return order;
    });
  }

  async getOrdersByCustomer(customerId) {
    await this.init();
    return this.cache.orders
      .filter((o) => o.customerId === customerId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async listAllOrders({ status } = {}) {
    await this.init();
    let orders = [...this.cache.orders];
    if (status && status !== 'All') {
      const normalized = String(status).trim().toLowerCase();
      orders = orders.filter((o) => o.status.toLowerCase() === normalized);
    }
    return orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async getOrderById(orderId) {
    await this.init();
    return this.cache.orders.find((o) => o.id === orderId) || null;
  }

  async updateOrderStatus(orderId, status) {
    await this.init();
    return this.mutex.runExclusive(async () => {
      const order = this.cache.orders.find((o) => o.id === orderId);
      if (!order) return null;

      const prevStatus = order.status;
      if (prevStatus !== 'Cancelled' && status === 'Cancelled') {
        // Restore stock when an active order is cancelled
        for (const item of order.items) {
          const prod = this.cache.products.find((p) => p.id === item.productId);
          if (prod) {
            prod.stock += item.quantity;
            prod.updatedAt = new Date().toISOString();
          }
        }
      }

      order.status = status;
      order.updatedAt = new Date().toISOString();
      await this._persist();
      return order;
    });
  }

  async getDashboardStats() {
    await this.init();
    const activeOrders = this.cache.orders.filter((o) => o.status !== 'Cancelled');
    const totalRevenue = roundMoney(activeOrders.reduce((acc, o) => acc + o.totalAmount, 0));
    const totalOrders = this.cache.orders.length;
    const activeProducts = this.cache.products.filter((p) => p.stock > 0).length;
    const totalProducts = this.cache.products.length;
    const pendingOrders = this.cache.orders.filter(
      (o) => o.status === 'Pending' || o.status === 'Processing'
    ).length;

    const recentOrders = [...this.cache.orders]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 6);

    const inventoryAlerts = [...this.cache.products]
      .filter((p) => p.stock <= 12)
      .sort((a, b) => a.stock - b.stock)
      .map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        stock: p.stock,
        level: p.stock <= 5 ? 'Low' : 'Medium',
      }));

    return {
      totalRevenue,
      totalOrders,
      activeProducts,
      totalProducts,
      pendingOrders,
      customersCount: this.cache.users.filter((u) => u.role === 'customer').length,
      recentOrders,
      inventoryAlerts,
    };
  }
}

class PostgresStore {
  constructor(databaseUrl) {
    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    });
    this.initialized = false;
    this.initPromise = null;
  }

  async init() {
    if (this.initialized) return;
    if (!this.initPromise) {
      this.initPromise = this._setup();
    }
    await this.initPromise;
  }

  async _setup() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'customer',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        sku TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        price NUMERIC(12,2) NOT NULL,
        category TEXT NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0,
        image_url TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS cart_items (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        PRIMARY KEY (user_id, product_id)
      );
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL REFERENCES users(id),
        customer_name TEXT NOT NULL,
        customer_email TEXT NOT NULL,
        items JSONB NOT NULL,
        total_amount NUMERIC(12,2) NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending',
        shipping_address TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1085;
    `);

    const { rows } = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM users');
    if (rows[0].cnt === 0) {
      const seed = await buildSeedData(env.bcryptRounds);
      for (const u of seed.users) {
        await this.pool.query(
          `INSERT INTO users (id, name, email, password_hash, role, created_at)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (email) DO NOTHING`,
          [u.id, u.name, u.email, u.passwordHash, u.role, u.createdAt]
        );
      }
      for (const p of seed.products) {
        await this.pool.query(
          `INSERT INTO products (id, sku, name, description, price, category, stock, image_url, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (id) DO NOTHING`,
          [p.id, p.sku, p.name, p.description, p.price, p.category, p.stock, p.imageUrl, p.createdAt, p.updatedAt]
        );
      }
      for (const o of seed.orders) {
        await this.pool.query(
          `INSERT INTO orders (id, customer_id, customer_name, customer_email, items, total_amount, status, shipping_address, notes, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, '', $9, $10) ON CONFLICT (id) DO NOTHING`,
          [o.id, o.customerId, o.customerName, o.customerEmail, JSON.stringify(o.items), o.totalAmount, o.status, o.shippingAddress, o.createdAt, o.updatedAt]
        );
      }
      for (const [uid, entries] of Object.entries(seed.carts)) {
        for (const item of entries) {
          await this.pool.query(
            `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [uid, item.productId, item.quantity]
          );
        }
      }
    }
    this.initialized = true;
  }

  _mapUser(row) {
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  _mapProduct(row) {
    if (!row) return null;
    return {
      id: row.id,
      sku: row.sku,
      name: row.name,
      description: row.description,
      price: Number(row.price),
      category: row.category,
      stock: Number(row.stock),
      imageUrl: row.image_url,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  _mapOrder(row) {
    if (!row) return null;
    return {
      id: row.id,
      customerId: row.customer_id,
      customerName: row.customer_name,
      customerEmail: row.customer_email,
      items: row.items,
      totalAmount: Number(row.total_amount),
      status: row.status,
      shippingAddress: row.shipping_address,
      notes: row.notes || '',
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async getUserByEmail(email) {
    await this.init();
    const { rows } = await this.pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [
      String(email).trim(),
    ]);
    return this._mapUser(rows[0]);
  }

  async getUserById(id) {
    await this.init();
    const { rows } = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return this._mapUser(rows[0]);
  }

  async listUsers() {
    await this.init();
    const { rows } = await this.pool.query(
      'SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC'
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async createUser({ name, email, passwordHash, role = 'customer' }) {
    await this.init();
    const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    try {
      const { rows } = await this.pool.query(
        `INSERT INTO users (id, name, email, password_hash, role)
         VALUES ($1, $2, LOWER($3), $4, $5) RETURNING *`,
        [id, String(name).trim(), String(email).trim(), passwordHash, role]
      );
      return this._mapUser(rows[0]);
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
      }
      throw err;
    }
  }

  async listProducts({ search, category, minPrice, maxPrice, inStock, sort } = {}) {
    await this.init();
    const conditions = [];
    const values = [];

    if (search) {
      values.push(`%${String(search).trim()}%`);
      const idx = values.length;
      conditions.push(`(name ILIKE $${idx} OR description ILIKE $${idx} OR category ILIKE $${idx} OR sku ILIKE $${idx})`);
    }
    if (category && category !== 'All') {
      values.push(String(category).trim());
      conditions.push(`LOWER(category) = LOWER($${values.length})`);
    }
    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      values.push(Number(minPrice));
      conditions.push(`price >= $${values.length}`);
    }
    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      values.push(Number(maxPrice));
      conditions.push(`price <= $${values.length}`);
    }
    if (inStock === true || inStock === 'true') {
      conditions.push('stock > 0');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    let orderBy = 'created_at DESC';
    if (sort === 'price_asc') orderBy = 'price ASC';
    else if (sort === 'price_desc') orderBy = 'price DESC';
    else if (sort === 'name_asc') orderBy = 'name ASC';
    else if (sort === 'stock_asc') orderBy = 'stock ASC';

    const [{ rows }, { rows: catRows }] = await Promise.all([
      this.pool.query(`SELECT * FROM products ${whereClause} ORDER BY ${orderBy}`, values),
      this.pool.query('SELECT DISTINCT category FROM products ORDER BY category ASC'),
    ]);

    return {
      products: rows.map((r) => this._mapProduct(r)),
      categories: catRows.map((c) => c.category),
    };
  }

  async getProductById(id) {
    await this.init();
    const { rows } = await this.pool.query('SELECT * FROM products WHERE id = $1', [id]);
    return this._mapProduct(rows[0]);
  }

  async createProduct({ name, description, price, category, stock, imageUrl, sku }) {
    await this.init();
    const id = `prod-${crypto.randomUUID().slice(0, 8)}`;
    const productSku = sku ? String(sku).trim() : `SKU-${Math.floor(1000 + Math.random() * 9000)}`;
    const { rows } = await this.pool.query(
      `INSERT INTO products (id, sku, name, description, price, category, stock, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [id, productSku, String(name).trim(), String(description || '').trim(), roundMoney(price), String(category).trim(), Math.floor(Number(stock)), imageUrl ? String(imageUrl).trim() : '']
    );
    return this._mapProduct(rows[0]);
  }

  async updateProduct(id, updates) {
    await this.init();
    const existing = await this.getProductById(id);
    if (!existing) return null;
    const { rows } = await this.pool.query(
      `UPDATE products
       SET name = $2, description = $3, price = $4, category = $5, stock = $6, image_url = $7, sku = $8, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [
        id,
        updates.name !== undefined ? String(updates.name).trim() : existing.name,
        updates.description !== undefined ? String(updates.description).trim() : existing.description,
        updates.price !== undefined ? roundMoney(updates.price) : existing.price,
        updates.category !== undefined ? String(updates.category).trim() : existing.category,
        updates.stock !== undefined ? Math.floor(Number(updates.stock)) : existing.stock,
        updates.imageUrl !== undefined ? String(updates.imageUrl).trim() : existing.imageUrl,
        updates.sku !== undefined ? String(updates.sku).trim() : existing.sku,
      ]
    );
    return this._mapProduct(rows[0]);
  }

  async deleteProduct(id) {
    await this.init();
    const { rowCount } = await this.pool.query('DELETE FROM products WHERE id = $1', [id]);
    return rowCount > 0;
  }

  async getCart(userId) {
    await this.init();
    const { rows } = await this.pool.query(
      `SELECT c.quantity, p.*
       FROM cart_items c
       JOIN products p ON p.id = c.product_id
       WHERE c.user_id = $1
       ORDER BY p.name ASC`,
      [userId]
    );
    let itemCount = 0;
    let totalAmount = 0;
    const items = rows.map((r) => {
      const price = Number(r.price);
      const lineTotal = roundMoney(price * r.quantity);
      itemCount += r.quantity;
      totalAmount = roundMoney(totalAmount + lineTotal);
      return {
        productId: r.id,
        sku: r.sku,
        name: r.name,
        category: r.category,
        price,
        stock: Number(r.stock),
        imageUrl: r.image_url,
        quantity: r.quantity,
        lineTotal,
        inStock: Number(r.stock) >= r.quantity,
      };
    });

    return { userId, items, itemCount, subtotal: totalAmount, totalAmount, currency: 'INR' };
  }

  async addToCart(userId, productId, quantity = 1) {
    await this.init();
    const product = await this.getProductById(productId);
    if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    if (product.stock <= 0) throw new AppError(`${product.name} is currently out of stock`, 409, 'OUT_OF_STOCK');

    const { rows } = await this.pool.query(
      'SELECT quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
      [userId, productId]
    );
    const desiredQty = (rows[0]?.quantity || 0) + quantity;
    if (desiredQty > product.stock) {
      throw new AppError(
        `Only ${product.stock} unit(s) of ${product.name} available in stock`,
        409,
        'INSUFFICIENT_STOCK',
        { availableStock: product.stock, requestedQuantity: desiredQty }
      );
    }

    await this.pool.query(
      `INSERT INTO cart_items (user_id, product_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = $3`,
      [userId, productId, desiredQty]
    );
    return this.getCart(userId);
  }

  async updateCartItem(userId, productId, quantity) {
    await this.init();
    const { rows } = await this.pool.query(
      'SELECT quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
      [userId, productId]
    );
    if (!rows[0]) throw new AppError('Item not found in cart', 404, 'CART_ITEM_NOT_FOUND');

    if (quantity === 0) {
      await this.pool.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [
        userId,
        productId,
      ]);
      return this.getCart(userId);
    }

    const product = await this.getProductById(productId);
    if (!product) throw new AppError('Product no longer exists', 404, 'PRODUCT_NOT_FOUND');
    if (quantity > product.stock) {
      throw new AppError(
        `Only ${product.stock} unit(s) of ${product.name} available in stock`,
        409,
        'INSUFFICIENT_STOCK',
        { availableStock: product.stock, requestedQuantity: quantity }
      );
    }

    await this.pool.query(
      'UPDATE cart_items SET quantity = $3 WHERE user_id = $1 AND product_id = $2',
      [userId, productId, quantity]
    );
    return this.getCart(userId);
  }

  async removeCartItem(userId, productId) {
    await this.init();
    const { rowCount } = await this.pool.query(
      'DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2',
      [userId, productId]
    );
    if (rowCount === 0) throw new AppError('Item not found in cart', 404, 'CART_ITEM_NOT_FOUND');
    return this.getCart(userId);
  }

  async clearCart(userId) {
    await this.init();
    await this.pool.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);
    return this.getCart(userId);
  }

  async placeOrder({ customerId, shippingAddress = '', notes = '' }) {
    await this.init();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: userRows } = await client.query('SELECT * FROM users WHERE id = $1', [customerId]);
      const customer = userRows[0];
      if (!customer) throw new AppError('Customer account not found', 404, 'USER_NOT_FOUND');

      const { rows: cartRows } = await client.query(
        'SELECT product_id, quantity FROM cart_items WHERE user_id = $1',
        [customerId]
      );
      if (cartRows.length === 0) {
        throw new AppError('Cannot place order with an empty cart', 400, 'CART_EMPTY');
      }

      const orderItems = [];
      let totalAmount = 0;

      for (const entry of cartRows) {
        const { rows: prodRows } = await client.query(
          'SELECT * FROM products WHERE id = $1 FOR UPDATE',
          [entry.product_id]
        );
        const prod = prodRows[0];
        if (!prod) {
          throw new AppError(`Product ${entry.product_id} is no longer available`, 404, 'PRODUCT_NOT_FOUND');
        }
        if (Number(prod.stock) < entry.quantity) {
          throw new AppError(
            `Insufficient stock for "${prod.name}". Available: ${prod.stock}, Requested: ${entry.quantity}`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }
        const price = Number(prod.price);
        const lineTotal = roundMoney(price * entry.quantity);
        totalAmount = roundMoney(totalAmount + lineTotal);
        orderItems.push({
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          price,
          quantity: entry.quantity,
          lineTotal,
        });
        await client.query(
          'UPDATE products SET stock = stock - $2, updated_at = NOW() WHERE id = $1',
          [prod.id, entry.quantity]
        );
      }

      const { rows: seqRows } = await client.query("SELECT nextval('order_number_seq') AS num");
      const orderId = `ORD-${seqRows[0].num}`;
      const { rows: orderRows } = await client.query(
        `INSERT INTO orders (id, customer_id, customer_name, customer_email, items, total_amount, status, shipping_address, notes)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'Pending', $7, $8) RETURNING *`,
        [
          orderId,
          customer.id,
          customer.name,
          customer.email,
          JSON.stringify(orderItems),
          totalAmount,
          String(shippingAddress || '').trim() || 'Default Shipping Address',
          String(notes || '').trim(),
        ]
      );

      await client.query('DELETE FROM cart_items WHERE user_id = $1', [customerId]);
      await client.query('COMMIT');
      return this._mapOrder(orderRows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getOrdersByCustomer(customerId) {
    await this.init();
    const { rows } = await this.pool.query(
      'SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC',
      [customerId]
    );
    return rows.map((r) => this._mapOrder(r));
  }

  async listAllOrders({ status } = {}) {
    await this.init();
    if (status && status !== 'All') {
      const { rows } = await this.pool.query(
        'SELECT * FROM orders WHERE LOWER(status) = LOWER($1) ORDER BY created_at DESC',
        [String(status).trim()]
      );
      return rows.map((r) => this._mapOrder(r));
    }
    const { rows } = await this.pool.query('SELECT * FROM orders ORDER BY created_at DESC');
    return rows.map((r) => this._mapOrder(r));
  }

  async getOrderById(orderId) {
    await this.init();
    const { rows } = await this.pool.query('SELECT * FROM orders WHERE id = $1', [orderId]);
    return this._mapOrder(rows[0]);
  }

  async updateOrderStatus(orderId, status) {
    await this.init();
    const existing = await this.getOrderById(orderId);
    if (!existing) return null;

    if (existing.status !== 'Cancelled' && status === 'Cancelled') {
      for (const item of existing.items) {
        await this.pool.query(
          'UPDATE products SET stock = stock + $2, updated_at = NOW() WHERE id = $1',
          [item.productId, item.quantity]
        );
      }
    }

    const { rows } = await this.pool.query(
      'UPDATE orders SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
      [orderId, status]
    );
    return this._mapOrder(rows[0]);
  }

  async getDashboardStats() {
    await this.init();
    const [{ rows: statsRows }, { rows: recentRows }, { rows: alertRows }, { rows: custRows }] =
      await Promise.all([
        this.pool.query(`
          SELECT
            COALESCE((SELECT SUM(total_amount) FROM orders WHERE status <> 'Cancelled'), 0) AS total_revenue,
            (SELECT COUNT(*)::int FROM orders) AS total_orders,
            (SELECT COUNT(*)::int FROM products WHERE stock > 0) AS active_products,
            (SELECT COUNT(*)::int FROM products) AS total_products,
            (SELECT COUNT(*)::int FROM orders WHERE status IN ('Pending', 'Processing')) AS pending_orders
        `),
        this.pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 6'),
        this.pool.query('SELECT id, name, sku, stock FROM products WHERE stock <= 12 ORDER BY stock ASC'),
        this.pool.query("SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'customer'"),
      ]);

    const s = statsRows[0];
    return {
      totalRevenue: Number(s.total_revenue),
      totalOrders: s.total_orders,
      activeProducts: s.active_products,
      totalProducts: s.total_products,
      pendingOrders: s.pending_orders,
      customersCount: custRows[0].cnt,
      recentOrders: recentRows.map((r) => this._mapOrder(r)),
      inventoryAlerts: alertRows.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        stock: Number(p.stock),
        level: Number(p.stock) <= 5 ? 'Low' : 'Medium',
      })),
    };
  }
}

function createStore() {
  if (env.databaseUrl) {
    return {
      engine: 'postgres',
      instance: new PostgresStore(env.databaseUrl),
    };
  }
  return {
    engine: fs.existsSync('/tmp') && env.isVercel ? 'vercel-tmp-store' : 'json-file-store',
    instance: new JsonStore(env.dataFilePath),
  };
}

const { engine, instance: store } = createStore();

module.exports = {
  store,
  engine,
  ALLOWED_ORDER_STATUSES,
  JsonStore,
};
