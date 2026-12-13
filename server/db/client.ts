import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { SCHEMA_SQL } from './schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
}

export interface DatabaseClient extends DbExecutor {
  engine: 'postgresql-pg' | 'postgresql-pglite';
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export async function createDatabaseClient(options?: {
  databaseUrl?: string;
  pgDataDir?: string;
}): Promise<DatabaseClient> {
  const databaseUrl = options?.databaseUrl ?? process.env.DATABASE_URL;

  if (databaseUrl && databaseUrl.trim().length > 0) {
    const pool = new pg.Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30000
    });

    await pool.query('SELECT 1');

    return {
      engine: 'postgresql-pg',
      async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
        const res = await pool.query(sql, params);
        return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
      },
      async exec(sql: string): Promise<void> {
        await pool.query(sql);
      },
      async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const tx: DbExecutor = {
            async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<R>> {
              const res = await client.query(sql, params);
              return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
            },
            async exec(sql: string): Promise<void> {
              await client.query(sql);
            }
          };
          const result = await fn(tx);
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      async close(): Promise<void> {
        await pool.end();
      }
    };
  }

  const defaultDataDir = process.env.VERCEL
    ? '/tmp/novamart-pgdata'
    : path.resolve(process.cwd(), 'data/pgdata');
  const dataDir = options?.pgDataDir ?? process.env.PGDATA_DIR ?? defaultDataDir;

  let pglite: PGlite;
  if (dataDir === ':memory:' || dataDir.startsWith('memory://')) {
    pglite = new PGlite();
  } else {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      pglite = new PGlite(dataDir);
      await pglite.waitReady;
    } catch {
      // Fallback to in-memory PGlite if ephemeral filesystem is restricted
      pglite = new PGlite();
      await pglite.waitReady;
    }
  }
  await pglite.waitReady;

  return {
    engine: 'postgresql-pglite',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
      const res = await pglite.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string): Promise<void> {
      await pglite.exec(sql);
    },
    async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      return pglite.transaction(async (rawTx) => {
        const tx: DbExecutor = {
          async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<R>> {
            const res = await rawTx.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
          async exec(sql: string): Promise<void> {
            await rawTx.exec(sql);
          }
        };
        return fn(tx);
      });
    },
    async close(): Promise<void> {
      await pglite.close();
    }
  };
}

export async function initializeSchema(db: DatabaseClient): Promise<void> {
  const localSchemaPath = path.resolve(__dirname, 'schema.sql');
  const fallbackSchemaPath = path.resolve(process.cwd(), 'server/db/schema.sql');
  const schemaPath = fs.existsSync(localSchemaPath)
    ? localSchemaPath
    : fs.existsSync(fallbackSchemaPath)
      ? fallbackSchemaPath
      : null;
  const sql = schemaPath ? fs.readFileSync(schemaPath, 'utf-8') : SCHEMA_SQL;
  await db.exec(sql);
}
