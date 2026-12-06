import { Pool, type PoolClient, type QueryResultRow } from 'pg';

type Bindings = readonly unknown[] | object;

// Named parameters are only used in SQL templates authored in the application.
// All values are passed separately to PostgreSQL, never interpolated into SQL.
export function bindSql(sql: string, params: Bindings = []): [string, unknown[]] {
  if (Array.isArray(params)) return [sql, [...params]];
  const values: unknown[] = [];
  const slots = new Map<string, number>();
  const record = params as Record<string, unknown>;
  const text = sql.replace(/@([a-zA-Z_][a-zA-Z_0-9]*)/g, (_, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(record, name)) {
      throw new Error('Missing SQL parameter: ' + name);
    }
    if (!slots.has(name)) {
      values.push(record[name]);
      slots.set(name, values.length);
    }
    return '$' + slots.get(name);
  });
  return [text, values];
}

export class Db {
  constructor(private readonly connection: Pool | PoolClient) {}

  async all<T = QueryResultRow>(sql: string, params?: Bindings): Promise<T[]> {
    const [text, values] = bindSql(sql, params);
    const result = await this.connection.query(text, values);
    return result.rows as T[];
  }

  async one<T = QueryResultRow>(sql: string, params?: Bindings): Promise<T | undefined> {
    return (await this.all<T>(sql, params))[0];
  }

  async run(sql: string, params?: Bindings): Promise<void> {
    const [text, values] = bindSql(sql, params);
    await this.connection.query(text, values);
  }

  async transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    if (!(this.connection instanceof Pool)) {
      throw new Error('Nested transactions are not supported');
    }
    const client = await this.connection.connect();
    let discard = false;
    try {
      await client.query('BEGIN');
      const result = await fn(new Db(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { discard = true; }
      throw error;
    } finally {
      client.release(discard);
    }
  }
}

declare global {
  var __webintentPgPool: Pool | undefined;
}

export function createPool(connectionString: string): Pool {
  if (!connectionString) throw new Error('DATABASE_URL is not configured');
  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 20_000,
  });
  pool.on('error', () => console.error('Unexpected idle PostgreSQL connection error'));
  return pool;
}

export function getPool(): Pool {
  globalThis.__webintentPgPool ??= createPool(process.env.DATABASE_URL ?? '');
  return globalThis.__webintentPgPool;
}

export function getDb(): Db {
  return new Db(getPool());
}
