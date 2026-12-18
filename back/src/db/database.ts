import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

/** The injected database type (node-postgres on Neon; PGlite is cast to it in development and tests). */
export type Database = NodePgDatabase;

export const MIGRATIONS_FOLDER = resolve(import.meta.dirname, '../../drizzle');

/**
 * Opens the database named by DATABASE_URL:
 * - postgresql://... : Neon (or any PostgreSQL), through a pg pool;
 * - pglite:memory or pglite:<folder> : PGlite, PostgreSQL in-process, for development without Neon and for tests.
 */
/** migrationUrl: a direct connection for migrations (Neon's unpooled URL); the pooled one otherwise. */
export async function openDatabase(url: string, migrate: boolean, migrationUrl?: string): Promise<Database> {
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const target = url.slice('pglite:'.length);
    let client;
    if (target === 'memory' || target === '') {
      client = new PGlite();
    } else {
      mkdirSync(resolve(target), { recursive: true });
      client = new PGlite(resolve(target));
    }
    const db = drizzle({ client });
    if (migrate) {
      const { migrate: run } = await import('drizzle-orm/pglite/migrator');
      await run(db, { migrationsFolder: MIGRATIONS_FOLDER });
    }
    return db as unknown as Database;
  }

  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  // Neon needs TLS: its connection strings carry sslmode=require.
  const pool = new Pool({
    connectionString: url,
    max: 10,
    // Keep connections warm (each new TLS connection to Neon costs several round trips), but drop them
    // before Neon's pooler closes idle ones, which would surface as ECONNRESET on the next query.
    keepAlive: true,
    idleTimeoutMillis: 60_000,
    connectionTimeoutMillis: 10_000,
  });
  const db = drizzle({ client: pool });
  if (migrate) {
    const { migrate: run } = await import('drizzle-orm/node-postgres/migrator');
    if (migrationUrl && migrationUrl !== url) {
      const direct = new Pool({ connectionString: migrationUrl, max: 1, connectionTimeoutMillis: 10_000 });
      try {
        await run(drizzle({ client: direct }), { migrationsFolder: MIGRATIONS_FOLDER });
      } finally {
        await direct.end();
      }
    } else {
      await run(db, { migrationsFolder: MIGRATIONS_FOLDER });
    }
  }
  return db;
}

/** Drizzle wraps the driver's error: walk the causes. PostgreSQL's unique violation is 23505. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23505') return true;
  }
  return false;
}

/** Foreign key violation (23503): the referenced row does not exist. */
export function isForeignKeyViolation(error: unknown): boolean {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23503') return true;
  }
  return false;
}
