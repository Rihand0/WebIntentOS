import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { seedDatabase } from './seed';

declare global {
  // eslint-disable-next-line no-var
  var __webintentDb: Database.Database | undefined;
}

function resolveDbPath(): string {
  const configured = process.env.DATABASE_PATH;
  if (configured && configured.trim().length > 0) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }
  return path.resolve(process.cwd(), 'data', 'webintent.db');
}

function initSchema(db: Database.Database): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      fee_rate_bps INTEGER NOT NULL,
      settlement_hours INTEGER NOT NULL,
      uptime_sla TEXT NOT NULL,
      supported_currencies TEXT NOT NULL,
      fraud_protection_tier TEXT NOT NULL,
      stock_status TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      method TEXT NOT NULL,
      card_last4 TEXT NOT NULL,
      status TEXT NOT NULL,
      failure_code TEXT,
      failure_reason TEXT,
      failure_diagnosis TEXT,
      gateway_txn_id TEXT NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0,
      refunded_at TEXT,
      refund_reason TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      period TEXT NOT NULL,
      report_type TEXT NOT NULL,
      total_orders INTEGER NOT NULL,
      total_revenue_cents INTEGER NOT NULL,
      succeeded_payments INTEGER NOT NULL,
      failed_payments INTEGER NOT NULL,
      refunded_payments INTEGER NOT NULL,
      summary_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      user_name TEXT NOT NULL,
      role TEXT NOT NULL,
      intent TEXT NOT NULL,
      plan_json TEXT NOT NULL,
      step_id TEXT NOT NULL,
      action TEXT NOT NULL,
      params_json TEXT NOT NULL,
      status TEXT NOT NULL,
      error TEXT,
      before_state_json TEXT,
      after_state_json TEXT
    );

    CREATE TRIGGER IF NOT EXISTS prevent_audit_update
    BEFORE UPDATE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'audit_logs is append-only');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_audit_delete
    BEFORE DELETE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'audit_logs is append-only');
    END;
  `);
}

export function getDb(): Database.Database {
  if (globalThis.__webintentDb) {
    return globalThis.__webintentDb;
  }

  const dbPath = resolveDbPath();
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  initSchema(db);
  seedDatabase(db);

  globalThis.__webintentDb = db;
  return db;
}

export function resetDbForTests(dbPath = ':memory:'): Database.Database {
  if (globalThis.__webintentDb) {
    try {
      globalThis.__webintentDb.close();
    } catch {
      // ignore
    }
    globalThis.__webintentDb = undefined;
  }
  const db = new Database(dbPath);
  initSchema(db);
  seedDatabase(db);
  globalThis.__webintentDb = db;
  return db;
}
