import { Router } from 'express';
import type { DatabaseClient } from '../db/client.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/http.js';

export function createAdminRouter(db: DatabaseClient): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get(
    '/stats',
    asyncHandler(async (_req, res) => {
      const revenueRes = await db.query<{
        total_revenue: string | number;
        total_orders: string | number;
        active_orders: string | number;
      }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN total ELSE 0 END), 0) AS total_revenue,
           COUNT(*) AS total_orders,
           COUNT(*) FILTER (WHERE status IN ('pending', 'confirmed', 'packed', 'shipped')) AS active_orders
         FROM orders`
      );

      const productRes = await db.query<{
        active_products: string | number;
        low_stock_count: string | number;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE is_active = TRUE) AS active_products,
           COUNT(*) FILTER (WHERE is_active = TRUE AND stock <= 10) AS low_stock_count
         FROM products`
      );

      const usersRes = await db.query<{ total_customers: string | number }>(
        `SELECT COUNT(*) FILTER (WHERE role = 'user') AS total_customers FROM users`
      );

      const statusRes = await db.query<{ status: string; count: string | number }>(
        `SELECT status, COUNT(*) AS count FROM orders GROUP BY status ORDER BY status`
      );

      const lowStockRes = await db.query<{
        id: number;
        sku: string;
        name: string;
        stock: number;
        category: string;
      }>(
        `SELECT id, sku, name, stock, category
         FROM products
         WHERE is_active = TRUE AND stock <= 10
         ORDER BY stock ASC, id ASC
         LIMIT 6`
      );

      res.json({
        totalRevenue: Number(revenueRes.rows[0]?.total_revenue ?? 0),
        totalOrders: Number(revenueRes.rows[0]?.total_orders ?? 0),
        activeOrders: Number(revenueRes.rows[0]?.active_orders ?? 0),
        activeProducts: Number(productRes.rows[0]?.active_products ?? 0),
        lowStockCount: Number(productRes.rows[0]?.low_stock_count ?? 0),
        totalCustomers: Number(usersRes.rows[0]?.total_customers ?? 0),
        ordersByStatus: statusRes.rows.map((r) => ({ status: r.status, count: Number(r.count) })),
        lowStockProducts: lowStockRes.rows
      });
    })
  );

  return router;
}
