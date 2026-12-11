import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, query, withTransaction } from './pool.js';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(): Promise<string[]> {
  const migrationsDir = path.join(__dirname, 'migrations');
  const files = (await fs.readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedResult = await query<{ filename: string }>(
    'SELECT filename FROM schema_migrations ORDER BY filename ASC'
  );
  const appliedSet = new Set(appliedResult.rows.map((r) => r.filename));

  const newlyApplied: string[] = [];
  for (const filename of files) {
    if (appliedSet.has(filename)) {
      continue;
    }
    const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING',
        [filename]
      );
    });
    newlyApplied.push(filename);
    logger.info('Applied database migration', { filename });
  }

  return newlyApplied;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMain) {
  runMigrations()
    .then((applied) => {
      logger.info('Database migrations complete', { count: applied.length, applied });
      return closePool();
    })
    .catch(async (err: unknown) => {
      const msg =
        err instanceof AggregateError
          ? err.errors.map((e) => (e instanceof Error ? e.message : String(e))).join('; ')
          : err instanceof Error
            ? err.message
            : String(err);
      logger.error('Database migration failed', { error: msg });
      await closePool();
      process.exit(1);
    });
}
