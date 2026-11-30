import type { DatabaseDriver, Migration } from '../types';
import { migration001InitialSchema } from './001_initial_schema';
import { migration002SeedData } from './002_seed_data';

export const MIGRATIONS: Migration[] = [
  migration001InitialSchema,
  migration002SeedData,
];

export const CURRENT_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export async function runMigrations(db: DatabaseDriver): Promise<void> {
  await db.execute(
    `CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY,
      nombre TEXT NOT NULL,
      aplicada_en TEXT NOT NULL
    );`,
  );

  const applied = await db.query<{ version: number }>(
    `SELECT version FROM schema_version ORDER BY version ASC`,
  );
  const appliedSet = new Set(applied.map((r) => Number(r.version)));

  for (const migration of MIGRATIONS) {
    if (!appliedSet.has(migration.version)) {
      await db.runInTransaction(async () => {
        await migration.up(db);
        await db.execute(
          `INSERT INTO schema_version (version, nombre, aplicada_en) VALUES (?, ?, ?)`,
          [migration.version, migration.nombre, new Date().toISOString()],
        );
      });
    }
  }
}
