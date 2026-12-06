import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createPool, Db } from '../src/lib/db';
import { schemaSql } from '../src/lib/db/schema';
import { seedDatabase } from '../src/lib/db/seed';

const tableColumns = {
  products: 'id sku name category price_cents fee_rate_bps settlement_hours uptime_sla supported_currencies fraud_protection_tier stock_status description',
  orders: 'id customer_name customer_email product_id quantity total_cents status created_at',
  payments: 'id order_id customer_name amount_cents currency method card_last4 status failure_code failure_reason failure_diagnosis gateway_txn_id retry_count refunded_at refund_reason created_at',
  reports: 'id title period report_type total_orders total_revenue_cents succeeded_payments failed_payments refunded_payments summary_json created_by created_at',
  audit_logs: 'id run_id timestamp user_name role intent plan_json step_id action params_json status error before_state_json after_state_json',
} as const;

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 0 && !(args.length === 2 && args[0] === '--import')) {
    throw new Error('Usage: npm run db:setup -- [--import sqlite-export.json]');
  }
  const snapshot = args.length === 2 ? JSON.parse(await readFile(args[1], 'utf8')) : null;
  const pool = createPool(process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL || '');
  try {
    await new Db(pool).transaction(async (db) => {
      await db.run('SELECT pg_advisory_xact_lock(71400219)');
      await db.run(schemaSql);
      if (snapshot !== null) {
        if (snapshot.version !== 1 || !snapshot.tables) throw new Error('Invalid export format');
        for (const [table, specification] of Object.entries(tableColumns)) {
          const existing = await db.one<{ count: number }>('SELECT COUNT(*)::int AS count FROM ' + table);
          if (existing!.count !== 0) throw new Error('Import requires an empty database; ' + table + ' already contains data.');
          const rows = snapshot.tables[table];
          if (!Array.isArray(rows)) throw new Error('Missing export table: ' + table);
          const columns = specification.split(' ');
          const sql = 'INSERT INTO ' + table + ' (' + columns.join(', ') + ') VALUES (' +
            columns.map((_, i) => '$' + (i + 1)).join(', ') + ')';
          for (const row of rows) {
            for (const name of columns) {
              if (!Object.prototype.hasOwnProperty.call(row, name)) throw new Error('Missing column: ' + table + '.' + name);
            }
            await db.run(sql, columns.map((name) => row[name]));
          }
        }
        await db.run("SELECT setval(pg_get_serial_sequence('audit_logs', 'id'), COALESCE(MAX(id), 1), COUNT(*) > 0) FROM audit_logs");
      } else {
        await seedDatabase(db);
      }
      for (const table of Object.keys(tableColumns)) {
        const row = await db.one<{ count: number }>('SELECT COUNT(*)::int AS count FROM ' + table);
        console.log(table + ': ' + row!.count);
      }
    });
    console.log('PostgreSQL setup completed.');
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Database setup failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
