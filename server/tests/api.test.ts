import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { createDatabaseClient, initializeSchema, type DatabaseClient } from '../db/client.js';
import { seedDatabase } from '../db/seed.js';

let db: DatabaseClient;
let server: http.Server;
let baseUrl: string;

async function request(
  method: string,
  path: string,
  options?: { body?: unknown; token?: string }
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {};
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('NovaMart E-Commerce API & PostgreSQL Integration Tests', () => {
  let adminToken = '';
  let userToken = '';
  let createdProductId = 0;
  let createdOrderId = 0;
  let createdOrderNumber = '';

  before(async () => {
    db = await createDatabaseClient({ pgDataDir: ':memory:' });
    await initializeSchema(db);
    await seedDatabase(db);
    const app = createApp(db);

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (typeof addr === 'object' && addr) {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  });

  it('reports healthy PostgreSQL database connectivity', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
    assert.equal(res.data.database, 'postgresql-pglite');
  });

  it('serves seeded product catalog and categories', async () => {
    const prodRes = await request('GET', '/api/products');
    assert.equal(prodRes.status, 200);
    assert.equal(prodRes.data.products.length, 10);

    const catRes = await request('GET', '/api/products/categories');
    assert.equal(catRes.status, 200);
    assert.equal(catRes.data.categories.length, 4);
  });

  it('registers new customer with user role and authenticates admin', async () => {
    const reg = await request('POST', '/api/auth/register', {
      body: {
        name: 'Taylor QA',
        email: 'taylor@example.com',
        password: 'Password123!'
      }
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.role, 'user');
    assert.ok(reg.data.token);
    userToken = reg.data.token;

    const adminLogin = await request('POST', '/api/auth/login', {
      body: {
        email: 'admin@novamart.local',
        password: 'Admin@123'
      }
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.role, 'admin');
    adminToken = adminLogin.data.token;
  });

  it('enforces RBAC on admin endpoints', async () => {
    const unauth = await request('GET', '/api/admin/stats');
    assert.equal(unauth.status, 401);

    const userStats = await request('GET', '/api/admin/stats', { token: userToken });
    assert.equal(userStats.status, 403);

    const userCreateProd = await request('POST', '/api/products', {
      token: userToken,
      body: {
        sku: 'UNAUTH-1',
        name: 'Blocked Product',
        description: 'Should fail with 403',
        category: 'Audio',
        price: 50,
        stock: 5
      }
    });
    assert.equal(userCreateProd.status, 403);
  });

  it('allows admin to create, update, and delete a product', async () => {
    const created = await request('POST', '/api/products', {
      token: adminToken,
      body: {
        sku: 'NM-TST-900',
        name: 'Test Studio Stand',
        description: 'Machined aluminum desktop stand for studio headphones.',
        category: 'Accessories',
        price: 45,
        stock: 10,
        image_url: '/images/hub.svg',
        featured: false,
        is_active: true
      }
    });
    assert.equal(created.status, 201);
    createdProductId = created.data.product.id;

    const updated = await request('PUT', `/api/products/${createdProductId}`, {
      token: adminToken,
      body: { price: 2499, stock: 12 }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.product.price, 2499);
    assert.equal(updated.data.product.stock, 12);

    const deleted = await request('DELETE', `/api/products/${createdProductId}`, {
      token: adminToken
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.data.deleted, true);
  });

  it('supports cart management, atomic checkout, tracking timeline, and stock restoration on cancel', async () => {
    const catalog = await request('GET', '/api/products');
    const targetProduct = catalog.data.products.find((p: any) => p.sku === 'NM-ACC-403');
    assert.ok(targetProduct);
    const initialStock = targetProduct.stock;

    // Exceed stock check
    const tooMany = await request('POST', '/api/cart/items', {
      token: userToken,
      body: { productId: targetProduct.id, quantity: initialStock + 5 }
    });
    assert.equal(tooMany.status, 409);

    // Valid add to cart
    const added = await request('POST', '/api/cart/items', {
      token: userToken,
      body: { productId: targetProduct.id, quantity: 2 }
    });
    assert.equal(added.status, 201);
    assert.equal(added.data.summary.itemCount, 2);

    // Checkout
    const checkout = await request('POST', '/api/orders', {
      token: userToken,
      body: {
        shippingName: 'Taylor QA',
        shippingEmail: 'taylor@example.com',
        shippingPhone: '+91-98765-43210',
        shippingAddress: '100 MG Road',
        shippingCity: 'Bengaluru',
        shippingPostalCode: '560001',
        shippingCountry: 'India',
        paymentMethod: 'UPI (GPay / PhonePe / Paytm)'
      }
    });
    assert.equal(checkout.status, 201);
    createdOrderId = checkout.data.order.id;
    createdOrderNumber = checkout.data.order.order_number;
    assert.equal(checkout.data.order.status, 'pending');
    assert.equal(checkout.data.order.items.length, 1);
    assert.equal(checkout.data.order.history.length, 1);

    // Verify stock decremented & cart cleared
    const afterProd = await request('GET', `/api/products/${targetProduct.id}`);
    assert.equal(afterProd.data.product.stock, initialStock - 2);

    const emptyCart = await request('GET', '/api/cart', { token: userToken });
    assert.equal(emptyCart.data.items.length, 0);

    // Admin advances status to shipped
    const shipped = await request('PATCH', `/api/orders/${createdOrderId}/status`, {
      token: adminToken,
      body: {
        status: 'shipped',
        trackingNumber: 'TRK-QA-999',
        note: 'Left warehouse'
      }
    });
    assert.equal(shipped.status, 200);
    assert.equal(shipped.data.order.status, 'shipped');
    assert.equal(shipped.data.order.tracking_number, 'TRK-QA-999');
    assert.equal(shipped.data.order.history.length, 2);

    // Public tracking requires matching email
    const badTrack = await request('GET', `/api/orders/track/${createdOrderNumber}?email=wrong@example.com`);
    assert.equal(badTrack.status, 403);

    const goodTrack = await request('GET', `/api/orders/track/${createdOrderNumber}?email=taylor@example.com`);
    assert.equal(goodTrack.status, 200);
    assert.equal(goodTrack.data.order.status, 'shipped');

    // Admin cancels order and stock is restored
    const cancelled = await request('POST', `/api/orders/${createdOrderId}/cancel`, {
      token: adminToken
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.order.status, 'cancelled');

    const restoredProd = await request('GET', `/api/products/${targetProduct.id}`);
    assert.equal(restoredProd.data.product.stock, initialStock);
  });
});
