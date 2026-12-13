import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { createApp } from '../server/app.js';
import { createDatabaseClient, initializeSchema } from '../server/db/client.js';
import { seedDatabase } from '../server/db/seed.js';

let appPromise: Promise<Express> | null = null;

async function getApp(): Promise<Express> {
  if (!appPromise) {
    appPromise = (async () => {
      const db = await createDatabaseClient();
      await initializeSchema(db);
      await seedDatabase(db);
      return createApp(db);
    })();
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getApp();
  app(req as any, res as any);
}
