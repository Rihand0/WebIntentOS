import 'dotenv/config';
import { createPool } from '../src/lib/db';
import { makeAuth } from '../src/lib/auth/config';

async function main() {
  const [mode, rawEmail, role, name] = process.argv.slice(2);
  const email = rawEmail?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !['viewer', 'analyst', 'admin'].includes(role) || !['create','role'].includes(mode)) {
    throw new Error('Usage: auth-user.ts create EMAIL ROLE NAME or auth-user.ts role EMAIL ROLE');
  }
  const pool = createPool(process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL || '');
  try {
    if (mode === 'create') {
      const password = process.env.AUTH_NEW_PASSWORD;
      if (!name?.trim() || !password || password.length < 12 || password.length > 128) {
        throw new Error('Name and a 12–128 character AUTH_NEW_PASSWORD are required');
      }
      const existing = await pool.query('SELECT id FROM "user" WHERE email = $1', [email]);
      if (existing.rowCount) throw new Error('Account already exists; use role command to change access');
      await makeAuth(pool).api.signUpEmail({ body: { email, name: name.trim(), password } });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query('UPDATE "user" SET role = $1 WHERE email = $2 RETURNING id', [role, email]);
      if (!result.rowCount) throw new Error('No account found');
      await client.query('DELETE FROM "session" WHERE "userId" = $1', [result.rows[0].id]);
      await client.query('COMMIT');
    } catch(e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
    console.log('Account ready; assigned role: ' + role + '. Existing sessions revoked.');
  } finally { await pool.end(); }
}
main().catch(() => { console.error('Account operation failed. Check inputs, schema, database and auth configuration.'); process.exitCode = 1; });
