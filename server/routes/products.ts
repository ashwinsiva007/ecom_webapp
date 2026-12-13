import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseClient } from '../db/client.js';
import { attachOptionalUser, requireAdmin, requireAuth } from '../middleware/auth.js';
import type { ProductRow } from '../types.js';
import { asyncHandler, HttpError, slugify } from '../utils/http.js';

const createProductSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().min(5).max(2000),
  category: z.string().trim().min(2).max(60),
  price: z.coerce.number().min(0).max(999999),
  stock: z.coerce.number().int().min(0).max(999999),
  image_url: z.string().trim().min(1).max(500).default('/images/hub.svg'),
  featured: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true)
});

const updateProductSchema = createProductSchema.partial();

function serializeProduct(row: ProductRow) {
  return {
    ...row,
    price: Number(row.price),
    stock: Number(row.stock)
  };
}

export function createProductsRouter(db: DatabaseClient): Router {
  const router = Router();

  router.get(
    '/categories',
    asyncHandler(async (_req, res) => {
      const result = await db.query<{ category: string; count: string | number }>(
        `SELECT category, COUNT(*) AS count
         FROM products
         WHERE is_active = TRUE
         GROUP BY category
         ORDER BY category ASC`
      );
      res.json({
        categories: result.rows.map((r) => ({
          name: r.category,
          count: Number(r.count)
        }))
      });
    })
  );

  router.get(
    '/',
    attachOptionalUser,
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const featured = req.query.featured === 'true';
      const includeInactive = req.query.includeInactive === 'true' && req.user?.role === 'admin';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (!includeInactive) {
        conditions.push('is_active = TRUE');
      }
      if (category && category !== 'All') {
        params.push(category);
        conditions.push(`category = $${params.length}`);
      }
      if (featured) {
        conditions.push('featured = TRUE');
      }
      if (search) {
        params.push(`%${search}%`);
        const idx = params.length;
        conditions.push(`(name ILIKE $${idx} OR description ILIKE $${idx} OR sku ILIKE $${idx} OR category ILIKE $${idx})`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      let orderBy = 'ORDER BY featured DESC, id ASC';
      if (sort === 'price_asc') orderBy = 'ORDER BY price ASC, id ASC';
      else if (sort === 'price_desc') orderBy = 'ORDER BY price DESC, id ASC';
      else if (sort === 'newest') orderBy = 'ORDER BY created_at DESC, id DESC';
      else if (sort === 'name_asc') orderBy = 'ORDER BY name ASC';

      const result = await db.query<ProductRow>(
        `SELECT * FROM products ${whereClause} ${orderBy}`,
        params
      );

      res.json({ products: result.rows.map(serializeProduct) });
    })
  );

  router.get(
    '/:id',
    attachOptionalUser,
    asyncHandler(async (req, res) => {
      const rawId = req.params.id;
      const numericId = Number(rawId);
      const isAdmin = req.user?.role === 'admin';

      const result = Number.isInteger(numericId) && numericId > 0
        ? await db.query<ProductRow>('SELECT * FROM products WHERE id = $1', [numericId])
        : await db.query<ProductRow>('SELECT * FROM products WHERE slug = $1', [rawId]);

      const product = result.rows[0];
      if (!product || (!product.is_active && !isAdmin)) {
        throw new HttpError(404, 'Product not found.');
      }

      res.json({ product: serializeProduct(product) });
    })
  );

  router.post(
    '/',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const data = createProductSchema.parse(req.body);
      const sku = data.sku.toUpperCase();

      const existingSku = await db.query<{ id: number }>('SELECT id FROM products WHERE sku = $1', [sku]);
      if (existingSku.rows.length > 0) {
        throw new HttpError(409, `A product with SKU "${sku}" already exists.`);
      }

      let baseSlug = slugify(data.name) || slugify(sku);
      const existingSlug = await db.query<{ id: number }>('SELECT id FROM products WHERE slug = $1', [baseSlug]);
      if (existingSlug.rows.length > 0) {
        baseSlug = `${baseSlug}-${Date.now().toString(36)}`;
      }

      const inserted = await db.query<ProductRow>(
        `INSERT INTO products (sku, name, slug, description, category, price, stock, image_url, featured, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          sku,
          data.name,
          baseSlug,
          data.description,
          data.category,
          data.price,
          data.stock,
          data.image_url,
          data.featured,
          data.is_active
        ]
      );

      res.status(201).json({ product: serializeProduct(inserted.rows[0]) });
    })
  );

  router.put(
    '/:id',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new HttpError(400, 'Invalid product ID.');
      }

      const existing = await db.query<ProductRow>('SELECT * FROM products WHERE id = $1', [id]);
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Product not found.');
      }

      const data = updateProductSchema.parse(req.body);
      const next = {
        sku: data.sku ? data.sku.toUpperCase() : existing.rows[0].sku,
        name: data.name ?? existing.rows[0].name,
        description: data.description ?? existing.rows[0].description,
        category: data.category ?? existing.rows[0].category,
        price: data.price ?? Number(existing.rows[0].price),
        stock: data.stock ?? existing.rows[0].stock,
        image_url: data.image_url ?? existing.rows[0].image_url,
        featured: data.featured ?? existing.rows[0].featured,
        is_active: data.is_active ?? existing.rows[0].is_active
      };

      if (next.sku !== existing.rows[0].sku) {
        const dup = await db.query<{ id: number }>('SELECT id FROM products WHERE sku = $1 AND id <> $2', [next.sku, id]);
        if (dup.rows.length > 0) {
          throw new HttpError(409, `SKU "${next.sku}" is already used by another product.`);
        }
      }

      const updated = await db.query<ProductRow>(
        `UPDATE products
         SET sku = $1,
             name = $2,
             description = $3,
             category = $4,
             price = $5,
             stock = $6,
             image_url = $7,
             featured = $8,
             is_active = $9,
             updated_at = NOW()
         WHERE id = $10
         RETURNING *`,
        [
          next.sku,
          next.name,
          next.description,
          next.category,
          next.price,
          next.stock,
          next.image_url,
          next.featured,
          next.is_active,
          id
        ]
      );

      res.json({ product: serializeProduct(updated.rows[0]) });
    })
  );

  router.delete(
    '/:id',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new HttpError(400, 'Invalid product ID.');
      }

      const existing = await db.query<ProductRow>('SELECT * FROM products WHERE id = $1', [id]);
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Product not found.');
      }

      const ref = await db.query<{ count: string | number }>(
        'SELECT COUNT(*) AS count FROM order_items WHERE product_id = $1',
        [id]
      );
      const usedInOrders = Number(ref.rows[0]?.count ?? 0) > 0;

      if (usedInOrders) {
        const archived = await db.query<ProductRow>(
          `UPDATE products SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING *`,
          [id]
        );
        res.json({
          deleted: false,
          archived: true,
          message: 'Product is linked to historical orders and has been archived.',
          product: serializeProduct(archived.rows[0])
        });
        return;
      }

      await db.query('DELETE FROM products WHERE id = $1', [id]);
      res.json({ deleted: true, archived: false, id });
    })
  );

  return router;
}
