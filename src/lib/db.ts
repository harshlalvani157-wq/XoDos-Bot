import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { drizzle as drizzleBetterSqlite } from 'drizzle-orm/better-sqlite3';
import { migrate as migrateBetterSqlite } from 'drizzle-orm/better-sqlite3/migrator';
import { drizzle as drizzleNodeSqlite } from 'drizzle-orm/node-sqlite';
import { migrate as migrateNodeSqlite } from 'drizzle-orm/node-sqlite/migrator';

const require = createRequire(import.meta.url);

export function getDbPath(): string {
    return resolve(process.env.DB_FILE_NAME?.trim() || './db.sqlite');
}

export function ensureDbDirectory(dbPath = getDbPath()): void {
    const dir = dirname(dbPath);
    if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
    }
}

interface RawSqliteClient {
    exec(sql: string): unknown;
    prepare(sql: string): {
        all(...args: unknown[]): unknown[];
        get(...args: unknown[]): unknown;
    };
    close(): void;
}

type SqliteDriver =
    | { kind: 'better-sqlite3'; raw: RawSqliteClient; db: ReturnType<typeof drizzleBetterSqlite> }
    | { kind: 'node-sqlite'; raw: RawSqliteClient; db: ReturnType<typeof drizzleNodeSqlite> };

let driverInstance: SqliteDriver | null = null;

function initDriver(): SqliteDriver {
    if (driverInstance) return driverInstance;

    const dbPath = getDbPath();
    ensureDbDirectory(dbPath);

    try {
        const Database = require('better-sqlite3') as new (path: string) => RawSqliteClient;
        const raw = new Database(dbPath);
        const created: SqliteDriver = {
            kind: 'better-sqlite3',
            raw,
            db: drizzleBetterSqlite({ client: raw as never })
        };
        driverInstance = created;
        return created;
    } catch (err) {
        const code = (err as NodeJS.ErrnoException | undefined)?.code;
        if (code !== 'ERR_DLOPEN_FAILED') {
            throw err;
        }
        // Fallback to built-in node:sqlite when native better-sqlite3 binary cannot load (e.g. older GLIBC)
        const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
        const raw = new DatabaseSync(dbPath);
        driverInstance = {
            kind: 'node-sqlite',
            raw: raw as unknown as RawSqliteClient,
            db: drizzleNodeSqlite({ client: raw })
        };
        return driverInstance;
    }
}

export const db = new Proxy({} as ReturnType<typeof drizzleBetterSqlite>, {
    get(_target, prop, receiver) {
        const instance = initDriver().db as unknown as Record<PropertyKey, unknown>;
        const value = Reflect.get(instance, prop, receiver);
        return typeof value === 'function' ? value.bind(instance) : value;
    }
});

export function runMigrations(migrationsFolder = 'drizzle'): void {
    const driver = initDriver();
    if (!existsSync(migrationsFolder)) {
        console.warn(`[db] Migrations folder "${migrationsFolder}" not found; skipping.`);
        return;
    }

    if (driver.kind === 'better-sqlite3') {
        migrateBetterSqlite(driver.db, { migrationsFolder });
    } else {
        migrateNodeSqlite(driver.db, { migrationsFolder });
    }
    console.log(`[db] Migrations applied (${driver.kind}) at ${getDbPath()}`);
}

export function createSafeBackupCopy(targetPath: string): void {
    const driver = initDriver();
    ensureDbDirectory(targetPath);
    if (existsSync(targetPath)) {
        rmSync(targetPath, { force: true });
    }

    const escaped = targetPath.replace(/'/g, "''");
    driver.raw.exec(`VACUUM INTO '${escaped}'`);
}

export function hasApplicationData(): boolean {
    const driver = initDriver();
    const tablesStmt = driver.raw.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != '__drizzle_migrations'"
    );
    const tables = tablesStmt.all() as Array<{ name: string }>;
    if (tables.length === 0) return false;

    for (const { name } of tables) {
        const safeName = name.replace(/"/g, '""');
        const row = driver.raw.prepare(`SELECT COUNT(*) AS cnt FROM "${safeName}"`).get() as { cnt: number } | undefined;
        if (row && Number(row.cnt) > 0) {
            return true;
        }
    }
    return false;
}

export function closeDatabase(): void {
    if (!driverInstance) return;
    driverInstance.raw.close();
    driverInstance = null;
}
