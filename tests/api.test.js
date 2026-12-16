const fs = require('fs');
const path = require('path');
const os = require('os');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

// Isolate test database in a temporary file so ./data/db.json is untouched
const tempDbPath = path.join(os.tmpdir(), `copper-test-${Date.now()}-${process.pid}.json`);
process.env.NODE_ENV = 'test';
process.env.DATA_FILE_PATH = tempDbPath;
process.env.BCRYPT_ROUNDS = '4';

const app = require('../src/app');
const { store } = require('../src/db/store');

describe('Copper E-Commerce Backend API (Assignment 2)', () => {
  let adminToken;
  let customerToken;
  let secondCustomerToken;
  let createdProductId;
  let placedOrderId;

  before(async () => {
    await store.resetAndSeed();
  });

  after(() => {
    if (fs.existsSync(tempDbPath)) {
      fs.unlinkSync(tempDbPath);
    }
  });

  it('GET /api/health returns healthy status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.status, 'healthy');
  });

  describe('Authentication & RBAC', () => {
    it('POST /api/auth/register hashes password with bcrypt, assigns customer role, and returns JWT', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Aarav Mehta',
        email: 'aarav@copper.store',
        password: 'StrongPassword123',
        role: 'admin', // should be ignored by server
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.ok(res.body.token);
      assert.equal(res.body.user.email, 'aarav@copper.store');
      assert.equal(res.body.user.role, 'customer');
      assert.equal(res.body.user.passwordHash, undefined);

      const stored = await store.getUserByEmail('aarav@copper.store');
      assert.ok(stored.passwordHash.startsWith('$2'));
      secondCustomerToken = res.body.token;
    });

    it('POST /api/auth/register rejects duplicate email with 409', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Duplicate User',
        email: 'aarav@copper.store',
        password: 'StrongPassword123',
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.success, false);
    });

    it('POST /api/auth/login authenticates seeded customer and admin', async () => {
      const custRes = await request(app).post('/api/auth/login').send({
        email: 'customer@copper.store',
        password: 'Customer@123',
      });
      assert.equal(custRes.status, 200);
      assert.equal(custRes.body.user.role, 'customer');
      customerToken = custRes.body.token;

      const adminRes = await request(app).post('/api/auth/login').send({
        email: 'admin@copper.store',
        password: 'Admin@123',
      });
      assert.equal(adminRes.status, 200);
      assert.equal(adminRes.body.user.role, 'admin');
      adminToken = adminRes.body.token;
    });

    it('POST /api/auth/login rejects wrong password with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'admin@copper.store',
        password: 'WrongPassword',
      });
      assert.equal(res.status, 401);
    });

    it('GET /api/auth/me returns authenticated user profile', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.user.email, 'customer@copper.store');
    });
  });

  describe('Product Management & Filtering', () => {
    it('POST /api/products forbids unauthenticated (401) and customer (403) callers', async () => {
      const payload = {
        name: 'Blocked Product',
        description: 'Should not create',
        price: 500,
        category: 'Test',
        stock: 5,
      };
      const noAuth = await request(app).post('/api/products').send(payload);
      assert.equal(noAuth.status, 401);

      const custAuth = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(payload);
      assert.equal(custAuth.status, 403);
    });

    it('POST /api/products allows admin to create a product', async () => {
      const res = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Copper Studio Dock',
          description: 'Thunderbolt 4 aluminum dock with 12 ports',
          price: 4999,
          category: 'Workspace',
          stock: 6,
          imageUrl: 'https://example.com/dock.png',
          sku: 'SKU-9001',
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.product.name, 'Copper Studio Dock');
      assert.equal(res.body.product.price, 4999);
      assert.equal(res.body.product.stock, 6);
      assert.equal(res.body.product.imageUrl, 'https://example.com/dock.png');
      createdProductId = res.body.product.id;
    });

    it('PUT /api/products/:id allows admin to edit a product', async () => {
      const res = await request(app)
        .put(`/api/products/${createdProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ price: 4599, stock: 5 });

      assert.equal(res.status, 200);
      assert.equal(res.body.product.price, 4599);
      assert.equal(res.body.product.stock, 5);
    });

    it('GET /api/products supports search, category, and price range filtering', async () => {
      const searchRes = await request(app).get('/api/products?search=Studio%20Dock');
      assert.equal(searchRes.status, 200);
      assert.ok(searchRes.body.products.some((p) => p.id === createdProductId));

      const filterRes = await request(app).get(
        '/api/products?category=Audio&minPrice=1000&maxPrice=2000'
      );
      assert.equal(filterRes.status, 200);
      assert.ok(filterRes.body.products.length >= 1);
      for (const p of filterRes.body.products) {
        assert.equal(p.category, 'Audio');
        assert.ok(p.price >= 1000 && p.price <= 2000);
      }
    });

    it('GET /api/products/:id returns product details and 404 for unknown ID', async () => {
      const ok = await request(app).get(`/api/products/${createdProductId}`);
      assert.equal(ok.status, 200);
      assert.equal(ok.body.product.id, createdProductId);

      const missing = await request(app).get('/api/products/nonexistent-id');
      assert.equal(missing.status, 404);
    });
  });

  describe('Shopping Cart (Server-Calculated Totals)', () => {
    it('POST /api/cart, PATCH /api/cart/:productId, DELETE /api/cart/:productId, and GET /api/cart', async () => {
      // Clear seeded cart first
      await request(app)
        .delete('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);

      // Add createdProduct (price 4599, stock 5) qty 2
      const addRes = await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: createdProductId, quantity: 2 });
      assert.equal(addRes.status, 201);
      assert.equal(addRes.body.cart.totalAmount, 4599 * 2);

      // Update quantity to 3
      const patchRes = await request(app)
        .patch(`/api/cart/${createdProductId}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ quantity: 3 });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.body.cart.itemCount, 3);
      assert.equal(patchRes.body.cart.totalAmount, 4599 * 3);

      // Reject quantity exceeding stock (stock is 5)
      const exceedRes = await request(app)
        .patch(`/api/cart/${createdProductId}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ quantity: 10 });
      assert.equal(exceedRes.status, 409);

      // Add another product and then remove it
      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ productId: 'prod-105', quantity: 1 });

      const delRes = await request(app)
        .delete('/api/cart/prod-105')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(delRes.status, 200);
      assert.equal(delRes.body.cart.items.length, 1);

      const viewRes = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(viewRes.status, 200);
      assert.equal(viewRes.body.cart.totalAmount, 4599 * 3);
    });
  });

  describe('Order Management & Inventory Deduction', () => {
    it('POST /api/orders verifies stock, places order, reduces inventory, and clears cart', async () => {
      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ shippingAddress: '100 MG Road, Bengaluru' });

      assert.equal(orderRes.status, 201);
      const order = orderRes.body.order;
      placedOrderId = order.id;
      assert.equal(order.status, 'Pending');
      assert.equal(order.totalAmount, 4599 * 3);
      assert.equal(order.items[0].quantity, 3);

      // Verify stock was reduced from 5 to 2
      const prodRes = await request(app).get(`/api/products/${createdProductId}`);
      assert.equal(prodRes.body.product.stock, 2);

      // Verify cart is now empty
      const cartRes = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(cartRes.body.cart.items.length, 0);
      assert.equal(cartRes.body.cart.totalAmount, 0);

      // Placing another order with empty cart fails
      const emptyOrderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({});
      assert.equal(emptyOrderRes.status, 400);
    });

    it('POST /api/orders rejects checkout if stock dropped below cart quantity', async () => {
      // Customer 2 adds 2 units (remaining stock is 2)
      await request(app)
        .post('/api/cart')
        .set('Authorization', `Bearer ${secondCustomerToken}`)
        .send({ productId: createdProductId, quantity: 2 });

      // Admin lowers stock to 1 before checkout
      await request(app)
        .patch(`/api/products/${createdProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ stock: 1 });

      const failedCheckout = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${secondCustomerToken}`)
        .send({});
      assert.equal(failedCheckout.status, 409);
    });

    it('GET /api/orders/my-orders returns customer orders and protects other users orders', async () => {
      const myOrdersRes = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${customerToken}`);
      assert.equal(myOrdersRes.status, 200);
      assert.ok(myOrdersRes.body.orders.some((o) => o.id === placedOrderId));

      const forbiddenRes = await request(app)
        .get(`/api/orders/${placedOrderId}`)
        .set('Authorization', `Bearer ${secondCustomerToken}`);
      assert.equal(forbiddenRes.status, 403);
    });

    it('PATCH /api/orders/:id/status allows admin to update status and forbids customer', async () => {
      const custAttempt = await request(app)
        .patch(`/api/orders/${placedOrderId}/status`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ status: 'Shipped' });
      assert.equal(custAttempt.status, 403);

      for (const nextStatus of ['Processing', 'Shipped', 'Delivered']) {
        const res = await request(app)
          .patch(`/api/orders/${placedOrderId}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: nextStatus });
        assert.equal(res.status, 200);
        assert.equal(res.body.order.status, nextStatus);
      }

      const badStatus = await request(app)
        .patch(`/api/orders/${placedOrderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'UnknownState' });
      assert.equal(badStatus.status, 400);
    });

    it('DELETE /api/products/:id deletes product and GET /api/admin/dashboard returns stats', async () => {
      const dashRes = await request(app)
        .get('/api/admin/dashboard')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(dashRes.status, 200);
      assert.ok(dashRes.body.dashboard.totalRevenue > 0);
      assert.ok(dashRes.body.dashboard.totalOrders >= 6);

      const delRes = await request(app)
        .delete(`/api/products/${createdProductId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(delRes.status, 200);
    });
  });
});
