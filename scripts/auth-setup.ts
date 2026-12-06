import 'dotenv/config';
import { getMigrations } from 'better-auth/db/migration';
import { createPool } from '../src/lib/db';
import { makeAuth } from '../src/lib/auth/config';

async function main() {
  const pool = createPool(process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL || '');
  try {
    const auth = makeAuth(pool);
    const migration = await getMigrations(auth.options);
    await migration.runMigrations();
    console.log('Authentication schema ready. Existing business tables were not reseeded.');
  } finally { await pool.end(); }
}
main().catch(() => { console.error('Auth setup failed. Check database URL, permissions and auth configuration.'); process.exitCode = 1; });
