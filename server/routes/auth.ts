import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { DatabaseClient } from '../db/client.js';
import { AUTH_COOKIE_NAME, attachOptionalUser, requireAuth, signAuthToken } from '../middleware/auth.js';
import type { PublicUser } from '../types.js';
import { asyncHandler, HttpError } from '../utils/http.js';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128)
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required')
});

function setAuthCookie(res: Parameters<typeof AUTH_COOKIE_NAME.concat>[0] extends never ? never : any, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  });
}

export function createAuthRouter(db: DatabaseClient): Router {
  const router = Router();

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const parsed = registerSchema.parse(req.body);
      const email = parsed.email.toLowerCase();

      const existing = await db.query<{ id: number }>('SELECT id FROM users WHERE email = $1', [email]);
      if (existing.rows.length > 0) {
        throw new HttpError(409, 'An account with this email already exists.');
      }

      const passwordHash = await bcrypt.hash(parsed.password, 10);
      const inserted = await db.query<PublicUser>(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'user')
         RETURNING id, name, email, role, created_at`,
        [parsed.name, email, passwordHash]
      );

      const user = inserted.rows[0];
      const token = signAuthToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        name: user.name
      });

      setAuthCookie(res, token);
      res.status(201).json({ user, token });
    })
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.parse(req.body);
      const email = parsed.email.toLowerCase();

      const result = await db.query<PublicUser & { password_hash: string }>(
        `SELECT id, name, email, role, password_hash, created_at
         FROM users WHERE email = $1`,
        [email]
      );

      const row = result.rows[0];
      if (!row) {
        throw new HttpError(401, 'Invalid email or password.');
      }

      const valid = await bcrypt.compare(parsed.password, row.password_hash);
      if (!valid) {
        throw new HttpError(401, 'Invalid email or password.');
      }

      const user: PublicUser = {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        created_at: row.created_at
      };

      const token = signAuthToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        name: user.name
      });

      setAuthCookie(res, token);
      res.json({ user, token });
    })
  );

  router.post('/logout', (_req, res) => {
    res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  });

  router.get(
    '/me',
    attachOptionalUser,
    asyncHandler(async (req, res) => {
      if (!req.user) {
        res.json({ user: null });
        return;
      }

      const result = await db.query<PublicUser>(
        'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
        [req.user.userId]
      );
      res.json({ user: result.rows[0] ?? null });
    })
  );

  router.get(
    '/profile',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await db.query<PublicUser>(
        'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
        [req.user!.userId]
      );
      if (!result.rows[0]) {
        throw new HttpError(404, 'User not found');
      }
      res.json({ user: result.rows[0] });
    })
  );

  return router;
}
