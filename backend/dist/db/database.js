import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { env } from '../config/env.js';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
function toPgPlaceholders(sql) {
    let idx = 0;
    return sql.replace(/\?/g, () => `$${++idx}`);
}
function normalizeSqliteParam(val) {
    if (typeof val === 'boolean')
        return val ? 1 : 0;
    return val;
}
class SqliteDbClient {
    dialect = 'sqlite';
    db;
    constructor(dbPath) {
        if (dbPath !== ':memory:') {
            fs.mkdirSync(path.dirname(dbPath), { recursive: true });
        }
        this.db = new DatabaseSync(dbPath);
        this.db.exec('PRAGMA foreign_keys = ON;');
        this.db.exec('PRAGMA journal_mode = WAL;');
        this.db.exec('PRAGMA busy_timeout = 5000;');
    }
    async query(sql, params = []) {
        const stmt = this.db.prepare(sql);
        const rows = stmt.all(...params.map(normalizeSqliteParam));
        return rows;
    }
    async queryOne(sql, params = []) {
        const stmt = this.db.prepare(sql);
        const row = stmt.get(...params.map(normalizeSqliteParam));
        return row;
    }
    async execute(sql, params = []) {
        const stmt = this.db.prepare(sql);
        const result = stmt.run(...params.map(normalizeSqliteParam));
        return {
            changes: Number(result.changes),
            lastInsertRowid: Number(result.lastInsertRowid),
        };
    }
    async transaction(fn) {
        this.db.exec('BEGIN IMMEDIATE;');
        try {
            const result = await fn(this);
            this.db.exec('COMMIT;');
            return result;
        }
        catch (err) {
            this.db.exec('ROLLBACK;');
            throw err;
        }
    }
    execRaw(sql) {
        this.db.exec(sql);
    }
    async close() {
        this.db.close();
    }
}
class PostgresDbClient {
    dialect = 'postgres';
    poolOrClient;
    isPool;
    constructor(poolOrClient, isPool = true) {
        this.poolOrClient = poolOrClient;
        this.isPool = isPool;
    }
    async query(sql, params = []) {
        const res = await this.poolOrClient.query(toPgPlaceholders(sql), params);
        return res.rows;
    }
    async queryOne(sql, params = []) {
        const res = await this.poolOrClient.query(toPgPlaceholders(sql), params);
        return res.rows[0];
    }
    async execute(sql, params = []) {
        const pgSql = toPgPlaceholders(sql);
        const isInsert = /^\s*INSERT\s+/i.test(pgSql) && !/\bRETURNING\b/i.test(pgSql);
        const finalSql = isInsert ? `${pgSql} RETURNING id` : pgSql;
        try {
            const res = await this.poolOrClient.query(finalSql, params);
            return {
                changes: res.rowCount ?? 0,
                lastInsertRowid: Number(res.rows?.[0]?.id ?? 0),
            };
        }
        catch {
            const res = await this.poolOrClient.query(pgSql, params);
            return {
                changes: res.rowCount ?? 0,
                lastInsertRowid: 0,
            };
        }
    }
    async transaction(fn) {
        if (!this.isPool) {
            return fn(this);
        }
        const client = await this.poolOrClient.connect();
        try {
            await client.query('BEGIN');
            const txClient = new PostgresDbClient(client, false);
            const result = await fn(txClient);
            await client.query('COMMIT');
            return result;
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }
    async close() {
        if (this.isPool) {
            await this.poolOrClient.end();
        }
    }
}
export async function createDatabase(options) {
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
//# sourceMappingURL=database.js.map