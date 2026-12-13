import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import type { DatabaseClient } from './db/client.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createCartRouter } from './routes/cart.js';
import { createOrdersRouter } from './routes/orders.js';
import { createProductsRouter } from './routes/products.js';
import { errorMiddleware } from './utils/http.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(db: DatabaseClient): Express {
  const app = express();

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({
        status: 'ok',
        database: db.engine,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      res.status(500).json({
        status: 'error',
        database: db.engine,
        error: err instanceof Error ? err.message : 'Database check failed'
      });
    }
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/products', createProductsRouter(db));
  app.use('/api/cart', createCartRouter(db));
  app.use('/api/orders', createOrdersRouter(db));
  app.use('/api/admin', createAdminRouter(db));

  // Serve public assets (including /images/*.svg) in both dev and prod
  const publicDir = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
  }

  // Serve built Vite client bundle if available
  const clientDistDir = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  } else {
    app.get('/api', (_req, res) => {
      res.json({ name: 'NovaMart E-Commerce API', version: '1.0.0' });
    });
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(errorMiddleware);

  return app;
}
