import 'dotenv/config';
import { createApp } from './app.js';
import { createDatabaseClient, initializeSchema } from './db/client.js';
import { seedDatabase } from './db/seed.js';

async function main() {
  const port = Number(process.env.PORT || 3000);
  const db = await createDatabaseClient();
  await initializeSchema(db);
  await seedDatabase(db);

  const app = createApp(db);

  const server = app.listen(port, () => {
    console.log(`NovaMart E-Commerce server running at http://localhost:${port}`);
    console.log(`Database engine: ${db.engine}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
