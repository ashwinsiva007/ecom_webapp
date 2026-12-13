import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseClient, DbExecutor } from '../db/client.js';
import { attachOptionalUser, requireAdmin, requireAuth } from '../middleware/auth.js';
import type { OrderRow, OrderStatus } from '../types.js';
import { asyncHandler, HttpError } from '../utils/http.js';
import { calculateTotals } from './cart.js';

const createOrderSchema = z.object({
  shippingName: z.string().trim().min(2).max(120),
  shippingEmail: z.string().trim().email().max(120),
  shippingPhone: z.string().trim().min(6).max(30),
  shippingAddress: z.string().trim().min(4).max(240),
  shippingCity: z.string().trim().min(2).max(80),
  shippingPostalCode: z.string().trim().min(3).max(20),
  shippingCountry: z.string().trim().min(2).max(80),
  paymentMethod: z.enum(['UPI (GPay / PhonePe / Paytm)', 'Credit / Debit Card', 'Cash on Delivery']),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(99)
      })
    )
    .optional()
});

const updateStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']),
  note: z.string().trim().min(2).max(300).optional(),
  trackingNumber: z.string().trim().max(80).optional()
});

function serializeOrder(row: OrderRow & { customer_name?: string; customer_email?: string; item_count?: string | number }) {
  return {
    ...row,
    subtotal: Number(row.subtotal),
    tax: Number(row.tax),
    shipping_fee: Number(row.shipping_fee),
    total: Number(row.total),
    item_count: row.item_count !== undefined ? Number(row.item_count) : undefined
  };
}

async function fetchOrderDetails(db: DbExecutor, orderId: number) {
  const orderRes = await db.query<OrderRow & { customer_name?: string; customer_email?: string }>(
    `SELECT o.*, u.name AS customer_name, u.email AS customer_email
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE o.id = $1`,
    [orderId]
  );
  const order = orderRes.rows[0];
  if (!order) return null;

  const itemsRes = await db.query<{
    id: number;
    order_id: number;
    product_id: number;
    product_name: string;
    product_sku: string;
    unit_price: string | number;
    quantity: number;
    line_total: string | number;
    image_url: string | null;
  }>(
    `SELECT oi.*, p.image_url
     FROM order_items oi
     LEFT JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1
     ORDER BY oi.id ASC`,
    [orderId]
  );

  const historyRes = await db.query<{
    id: number;
    order_id: number;
    status: OrderStatus;
    note: string;
    changed_by: number | null;
    changed_by_name: string | null;
    created_at: string;
  }>(
    `SELECT h.*, u.name AS changed_by_name
     FROM order_status_history h
     LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.order_id = $1
     ORDER BY h.created_at ASC, h.id ASC`,
    [orderId]
  );

  return {
    ...serializeOrder(order),
    items: itemsRes.rows.map((item) => ({
      ...item,
      unit_price: Number(item.unit_price),
      quantity: Number(item.quantity),
      line_total: Number(item.line_total)
    })),
    history: historyRes.rows
  };
}

async function restoreOrderStock(tx: DbExecutor, orderId: number): Promise<void> {
  const items = await tx.query<{ product_id: number; quantity: number }>(
    'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
    [orderId]
  );
  for (const item of items.rows) {
    await tx.query(
      'UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2',
      [item.quantity, item.product_id]
    );
  }
}

function generateOrderNumber(): string {
  const stamp = Date.now().toString().slice(-6);
  const rand = Math.floor(100 + Math.random() * 900);
  return `ORD-2026-${stamp}${rand}`;
}

export function createOrdersRouter(db: DatabaseClient): Router {
  const router = Router();

  router.get(
    '/track/:orderNumber',
    attachOptionalUser,
    asyncHandler(async (req, res) => {
      const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
      const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';

      const found = await db.query<OrderRow>(
        'SELECT * FROM orders WHERE UPPER(order_number) = $1',
        [orderNumber]
      );
      const order = found.rows[0];
      if (!order) {
        throw new HttpError(404, `Order "${orderNumber}" was not found.`);
      }

      const isAdmin = req.user?.role === 'admin';
      const isOwner = req.user?.userId === order.user_id;
      const emailMatches = email.length > 0 && order.shipping_email.toLowerCase() === email;

      if (!isAdmin && !isOwner && !emailMatches) {
        throw new HttpError(
          403,
          'Please provide the checkout email address associated with this order to view tracking details.'
        );
      }

      const full = await fetchOrderDetails(db, order.id);
      res.json({ order: full });
    })
  );

  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const isAdmin = req.user!.role === 'admin';
      const scopeAll = isAdmin && req.query.scope === 'all';
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (!scopeAll) {
        params.push(req.user!.userId);
        conditions.push(`o.user_id = $${params.length}`);
      }
      if (statusFilter && statusFilter !== 'all') {
        params.push(statusFilter);
        conditions.push(`o.status = $${params.length}`);
      }
      if (search) {
        params.push(`%${search}%`);
        const idx = params.length;
        conditions.push(
          `(o.order_number ILIKE $${idx} OR o.shipping_name ILIKE $${idx} OR o.shipping_email ILIKE $${idx} OR COALESCE(o.tracking_number, '') ILIKE $${idx})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await db.query<
        OrderRow & { customer_name: string; customer_email: string; item_count: string | number }
      >(
        `SELECT o.*,
                u.name AS customer_name,
                u.email AS customer_email,
                COALESCE(SUM(oi.quantity), 0) AS item_count
         FROM orders o
         JOIN users u ON u.id = o.user_id
         LEFT JOIN order_items oi ON oi.order_id = o.id
         ${whereClause}
         GROUP BY o.id, u.name, u.email
         ORDER BY o.created_at DESC, o.id DESC`,
        params
      );

      res.json({ orders: rows.rows.map(serializeOrder) });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const data = createOrderSchema.parse(req.body);
      const userId = req.user!.userId;

      const createdOrderId = await db.transaction(async (tx) => {
        let requestedItems = data.items;
        if (!requestedItems || requestedItems.length === 0) {
          const cartRows = await tx.query<{ product_id: number; quantity: number }>(
            'SELECT product_id, quantity FROM cart_items WHERE user_id = $1 ORDER BY id ASC',
            [userId]
          );
          requestedItems = cartRows.rows.map((r) => ({
            productId: r.product_id,
            quantity: Number(r.quantity)
          }));
        }

        if (!requestedItems || requestedItems.length === 0) {
          throw new HttpError(400, 'Your cart is empty. Add items before checking out.');
        }

        // Consolidate duplicate product IDs if submitted explicitly
        const consolidated = new Map<number, number>();
        for (const item of requestedItems) {
          consolidated.set(item.productId, (consolidated.get(item.productId) ?? 0) + item.quantity);
        }

        const lineItems: Array<{
          productId: number;
          name: string;
          sku: string;
          price: number;
          quantity: number;
          lineTotal: number;
        }> = [];

        for (const [productId, quantity] of consolidated.entries()) {
          const productRes = await tx.query<{
            id: number;
            name: string;
            sku: string;
            price: string | number;
            stock: number;
            is_active: boolean;
          }>(
            'SELECT id, name, sku, price, stock, is_active FROM products WHERE id = $1 FOR UPDATE',
            [productId]
          );

          const product = productRes.rows[0];
          if (!product || !product.is_active) {
            throw new HttpError(404, `Product #${productId} is no longer available.`);
          }

          const decremented = await tx.query<{ id: number }>(
            `UPDATE products
             SET stock = stock - $1, updated_at = NOW()
             WHERE id = $2 AND stock >= $1
             RETURNING id`,
            [quantity, productId]
          );

          if (decremented.rows.length === 0) {
            throw new HttpError(
              409,
              `Insufficient stock for "${product.name}". Available: ${product.stock}, requested: ${quantity}.`
            );
          }

          const unitPrice = Number(product.price);
          lineItems.push({
            productId: product.id,
            name: product.name,
            sku: product.sku,
            price: unitPrice,
            quantity,
            lineTotal: Number((unitPrice * quantity).toFixed(2))
          });
        }

        const totals = calculateTotals(lineItems.map((l) => ({ price: l.price, quantity: l.quantity })));
        const orderNumber = generateOrderNumber();

        const insertedOrder = await tx.query<{ id: number }>(
          `INSERT INTO orders (
             order_number, user_id, status, subtotal, tax, shipping_fee, total,
             shipping_name, shipping_email, shipping_phone, shipping_address,
             shipping_city, shipping_postal_code, shipping_country, payment_method
           ) VALUES ($1, $2, 'pending', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           RETURNING id`,
          [
            orderNumber,
            userId,
            totals.subtotal,
            totals.tax,
            totals.shippingFee,
            totals.total,
            data.shippingName,
            data.shippingEmail.toLowerCase(),
            data.shippingPhone,
            data.shippingAddress,
            data.shippingCity,
            data.shippingPostalCode,
            data.shippingCountry,
            data.paymentMethod
          ]
        );

        const orderId = insertedOrder.rows[0].id;

        for (const item of lineItems) {
          await tx.query(
            `INSERT INTO order_items (order_id, product_id, product_name, product_sku, unit_price, quantity, line_total)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [orderId, item.productId, item.name, item.sku, item.price, item.quantity, item.lineTotal]
          );
        }

        await tx.query(
          `INSERT INTO order_status_history (order_id, status, note, changed_by)
           VALUES ($1, 'pending', $2, $3)`,
          [orderId, `Order placed (${data.paymentMethod}). Awaiting confirmation.`, userId]
        );

        await tx.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);

        return orderId;
      });

      const fullOrder = await fetchOrderDetails(db, createdOrderId);
      res.status(201).json({ order: fullOrder });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new HttpError(400, 'Invalid order ID.');
      }

      const fullOrder = await fetchOrderDetails(db, id);
      if (!fullOrder) {
        throw new HttpError(404, 'Order not found.');
      }

      if (req.user!.role !== 'admin' && fullOrder.user_id !== req.user!.userId) {
        throw new HttpError(403, 'You do not have permission to view this order.');
      }

      res.json({ order: fullOrder });
    })
  );

  router.patch(
    '/:id/status',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new HttpError(400, 'Invalid order ID.');
      }

      const { status, note, trackingNumber } = updateStatusSchema.parse(req.body);

      await db.transaction(async (tx) => {
        const existingRes = await tx.query<OrderRow>('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new HttpError(404, 'Order not found.');
        }

        if (existing.status === 'cancelled' && status !== 'cancelled') {
          throw new HttpError(409, 'Cancelled orders cannot be reopened.');
        }

        if (existing.status !== 'cancelled' && status === 'cancelled') {
          await restoreOrderStock(tx, id);
        }

        const nextTracking =
          trackingNumber !== undefined && trackingNumber.length > 0
            ? trackingNumber
            : status === 'shipped' && !existing.tracking_number
              ? `TRK-NV-${Math.floor(1000000 + Math.random() * 9000000)}`
              : existing.tracking_number;

        await tx.query(
          `UPDATE orders
           SET status = $1,
               tracking_number = $2,
               updated_at = NOW()
           WHERE id = $3`,
          [status, nextTracking, id]
        );

        const defaultNotes: Record<OrderStatus, string> = {
          pending: 'Order marked pending.',
          confirmed: 'Payment confirmed and inventory allocated.',
          packed: 'Order packed and ready for carrier pickup.',
          shipped: nextTracking ? `Shipped with tracking number ${nextTracking}.` : 'Dispatched with courier.',
          delivered: 'Package delivered to recipient.',
          cancelled: 'Order cancelled by administrator; stock restored.'
        };

        await tx.query(
          `INSERT INTO order_status_history (order_id, status, note, changed_by)
           VALUES ($1, $2, $3, $4)`,
          [id, status, note ?? defaultNotes[status], req.user!.userId]
        );
      });

      const fullOrder = await fetchOrderDetails(db, id);
      res.json({ order: fullOrder });
    })
  );

  router.post(
    '/:id/cancel',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new HttpError(400, 'Invalid order ID.');
      }

      await db.transaction(async (tx) => {
        const existingRes = await tx.query<OrderRow>('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new HttpError(404, 'Order not found.');
        }

        const isAdmin = req.user!.role === 'admin';
        if (!isAdmin && existing.user_id !== req.user!.userId) {
          throw new HttpError(403, 'You do not have permission to cancel this order.');
        }

        if (existing.status === 'cancelled') {
          throw new HttpError(409, 'Order is already cancelled.');
        }

        if (existing.status === 'delivered') {
          throw new HttpError(409, 'Delivered orders cannot be cancelled.');
        }

        if (!isAdmin && existing.status !== 'pending' && existing.status !== 'confirmed') {
          throw new HttpError(409, 'Orders that have already been packed or shipped can only be cancelled by an admin.');
        }

        await restoreOrderStock(tx, id);
        await tx.query("UPDATE orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1", [id]);

        const note = isAdmin
          ? 'Order cancelled by administrator; inventory restored.'
          : 'Order cancelled by customer; inventory restored.';

        await tx.query(
          `INSERT INTO order_status_history (order_id, status, note, changed_by)
           VALUES ($1, 'cancelled', $2, $3)`,
          [id, note, req.user!.userId]
        );
      });

      const fullOrder = await fetchOrderDetails(db, id);
      res.json({ order: fullOrder });
    })
  );

  return router;
}
