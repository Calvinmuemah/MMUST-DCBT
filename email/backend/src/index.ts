import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { closePool } from './db/pool.js';
import { seedDatabase } from './db/seed.js';
import { resetStuckCampaignsOnBoot } from './services/emailCampaign.service.js';
import { logger } from './utils/logger.js';

async function bootstrap(): Promise<void> {
  const env = getEnv();

  await runMigrations();
  await seedDatabase();
  await resetStuckCampaignsOnBoot();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info('MOST DCBT backend server started', {
      port: env.PORT,
      nodeEnv: env.NODE_ENV,
      domain: env.APP_DOMAIN
    });
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info('Shutting down server', { signal });
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch(async (err: unknown) => {
  logger.error('Failed to start backend server', {
    error: err instanceof Error ? err.message : String(err)
  });
  await closePool();
  process.exit(1);
});
