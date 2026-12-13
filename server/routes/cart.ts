import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseClient } from '../db/client.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils/http.js';

const addItemSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(99).default(1)
});

const updateItemSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(99)
});

const mergeSchema = z.object({
  items: z.array(
    z.object({
      productId: z.coerce.number().int().positive(),
      quantity: z.coerce.number().int().min(1).max(99)
    })
  )
});

export function calculateTotals(items: Array<{ price: number; quantity: number }>) {
  const subtotal = Number(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
  );
  const tax = Number((subtotal * 0.08).toFixed(2));
  const shippingFee = subtotal === 0 || subtotal >= 150 ? 0 : 9.99;
  const total = Number((subtotal + tax + shippingFee).toFixed(2));
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  return { itemCount, subtotal, tax, shippingFee, total };
}

async function getFormattedCart(db: DatabaseClient, userId: number) {
  const rows = await db.query<{
    id: number;
    product_id: number;
    quantity: number;
    name: string;
    sku: string;
    category: string;
    price: string | number;
    stock: number;
    image_url: string;
    is_active: boolean;
  }>(
    `SELECT c.id, c.product_id, c.quantity,
            p.name, p.sku, p.category, p.price, p.stock, p.image_url, p.is_active
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.user_id = $1
     ORDER BY c.id ASC`,
    [userId]
  );

  const items = rows.rows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    quantity: Number(r.quantity),
    name: r.name,
    sku: r.sku,
    category: r.category,
    price: Number(r.price),
    stock: Number(r.stock),
    imageUrl: r.image_url,
    isActive: r.is_active
  }));

  return {
    items,
    summary: calculateTotals(items)
  };
}

export function createCartRouter(db: DatabaseClient): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const cart = await getFormattedCart(db, req.user!.userId);
      res.json(cart);
    })
  );

  router.post(
    '/items',
    asyncHandler(async (req, res) => {
      const { productId, quantity } = addItemSchema.parse(req.body);
      const userId = req.user!.userId;

      const productRes = await db.query<{ id: number; stock: number; is_active: boolean; name: string }>(
        'SELECT id, stock, is_active, name FROM products WHERE id = $1',
        [productId]
      );
      const product = productRes.rows[0];
      if (!product || !product.is_active) {
        throw new HttpError(404, 'Product is unavailable.');
      }
      if (product.stock <= 0) {
        throw new HttpError(409, `${product.name} is currently out of stock.`);
      }

      const existing = await db.query<{ quantity: number }>(
        'SELECT quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
        [userId, productId]
      );
      const nextQty = (existing.rows[0]?.quantity ?? 0) + quantity;
      if (nextQty > product.stock) {
        throw new HttpError(409, `Only ${product.stock} unit(s) of ${product.name} available in stock.`);
      }

      if (existing.rows.length > 0) {
        await db.query(
          'UPDATE cart_items SET quantity = $1, updated_at = NOW() WHERE user_id = $2 AND product_id = $3',
          [nextQty, userId, productId]
        );
      } else {
        await db.query(
          'INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3)',
          [userId, productId, nextQty]
        );
      }

      const cart = await getFormattedCart(db, userId);
      res.status(201).json(cart);
    })
  );

  router.patch(
    '/items/:productId',
    asyncHandler(async (req, res) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        throw new HttpError(400, 'Invalid product ID.');
      }
      const { quantity } = updateItemSchema.parse(req.body);
      const userId = req.user!.userId;

      if (quantity === 0) {
        await db.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [userId, productId]);
        const cart = await getFormattedCart(db, userId);
        res.json(cart);
        return;
      }

      const productRes = await db.query<{ stock: number; is_active: boolean; name: string }>(
        'SELECT stock, is_active, name FROM products WHERE id = $1',
        [productId]
      );
      const product = productRes.rows[0];
      if (!product || !product.is_active) {
        throw new HttpError(404, 'Product not found.');
      }
      if (quantity > product.stock) {
        throw new HttpError(409, `Only ${product.stock} unit(s) of ${product.name} available in stock.`);
      }

      await db.query(
        `INSERT INTO cart_items (user_id, product_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, product_id)
         DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()`,
        [userId, productId, quantity]
      );

      const cart = await getFormattedCart(db, userId);
      res.json(cart);
    })
  );

  router.delete(
    '/items/:productId',
    asyncHandler(async (req, res) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        throw new HttpError(400, 'Invalid product ID.');
      }
      await db.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [
        req.user!.userId,
        productId
      ]);
      const cart = await getFormattedCart(db, req.user!.userId);
      res.json(cart);
    })
  );

  router.post(
    '/merge',
    asyncHandler(async (req, res) => {
      const { items } = mergeSchema.parse(req.body);
      const userId = req.user!.userId;

      for (const entry of items) {
        const productRes = await db.query<{ id: number; stock: number; is_active: boolean }>(
          'SELECT id, stock, is_active FROM products WHERE id = $1',
          [entry.productId]
        );
        const product = productRes.rows[0];
        if (!product || !product.is_active || product.stock <= 0) continue;

        const existing = await db.query<{ quantity: number }>(
          'SELECT quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
          [userId, entry.productId]
        );
        const mergedQty = Math.min(product.stock, (existing.rows[0]?.quantity ?? 0) + entry.quantity);
        if (mergedQty <= 0) continue;

        await db.query(
          `INSERT INTO cart_items (user_id, product_id, quantity)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, product_id)
           DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()`,
          [userId, entry.productId, mergedQty]
        );
      }

      const cart = await getFormattedCart(db, userId);
      res.json(cart);
    })
  );

  router.delete(
    '/',
    asyncHandler(async (req, res) => {
      await db.query('DELETE FROM cart_items WHERE user_id = $1', [req.user!.userId]);
      const cart = await getFormattedCart(db, req.user!.userId);
      res.json(cart);
    })
  );

  return router;
}
