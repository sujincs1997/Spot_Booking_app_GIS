import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import pg from 'pg';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type SqlParam = string | number | boolean | null | Uint8Array;

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface DbClient {
  readonly dialect: 'sqlite' | 'postgres';
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  execute(sql: string, params?: SqlParam[]): Promise<RunResult>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function toPgPlaceholders(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function normalizeSqliteParam(val: SqlParam): SQLInputValue {
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val;
}

class SqliteDbClient implements DbClient {
  readonly dialect = 'sqlite' as const;
  private db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...params.map(normalizeSqliteParam));
    return rows as unknown as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T | undefined> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...params.map(normalizeSqliteParam));
    return row as unknown as T | undefined;
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const stmt = this.db.prepare(sql);
    const result = stmt.run(...params.map(normalizeSqliteParam));
    return {
      changes: Number(result.changes),
      lastInsertRowid: Number(result.lastInsertRowid),
    };
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = await fn(this);
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  execRaw(sql: string): void {
    this.db.exec(sql);
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresDbClient implements DbClient {
  readonly dialect = 'postgres' as const;
  private poolOrClient: pg.Pool | pg.PoolClient;
  private isPool: boolean;

  constructor(poolOrClient: pg.Pool | pg.PoolClient, isPool = true) {
    this.poolOrClient = poolOrClient;
    this.isPool = isPool;
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const res = await this.poolOrClient.query(toPgPlaceholders(sql), params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T | undefined> {
    const res = await this.poolOrClient.query(toPgPlaceholders(sql), params);
    return res.rows[0] as T | undefined;
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const pgSql = toPgPlaceholders(sql);
    const isInsert = /^\s*INSERT\s+/i.test(pgSql) && !/\bRETURNING\b/i.test(pgSql);
    const finalSql = isInsert ? `${pgSql} RETURNING id` : pgSql;
    try {
      const res = await this.poolOrClient.query(finalSql, params);
      return {
        changes: res.rowCount ?? 0,
        lastInsertRowid: Number(res.rows?.[0]?.id ?? 0),
      };
    } catch {
      const res = await this.poolOrClient.query(pgSql, params);
      return {
        changes: res.rowCount ?? 0,
        lastInsertRowid: 0,
      };
    }
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    if (!this.isPool) {
      return fn(this);
    }
    const client = await (this.poolOrClient as pg.Pool).connect();
    try {
      await client.query('BEGIN');
      const txClient = new PostgresDbClient(client, false);
      const result = await fn(txClient);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    if (this.isPool) {
      await (this.poolOrClient as pg.Pool).end();
    }
  }
}

export async function createDatabase(options?: {
  dialect?: 'sqlite' | 'postgres';
  sqlitePath?: string;
  databaseUrl?: string;
}): Promise<DbClient> {
  const dialect = options?.dialect ?? env.dbClient;
  if (dialect === 'postgres') {
    const pool = new pg.Pool({
      connectionString: options?.databaseUrl ?? env.databaseUrl,
    });
    const client = new PostgresDbClient(pool, true);
    const migrationPath = path.resolve(__dirname, '../../migrations/postgres/001_initial_schema.sql');
    const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
    await pool.query(migrationSql);
    return client;
  }

  const sqliteClient = new SqliteDbClient(options?.sqlitePath ?? env.sqlitePath);
  const migrationPath = path.resolve(__dirname, '../../migrations/sqlite/001_initial_schema.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  sqliteClient.execRaw(migrationSql);
  return sqliteClient;
}
