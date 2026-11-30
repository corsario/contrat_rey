import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from '@capacitor-community/sqlite';
import type { DatabaseDriver, ExecuteResult, SqlParam } from '../types';

const DB_NAME = 'obrapago_db';

export class AndroidDriver implements DatabaseDriver {
  public readonly platform = 'android' as const;
  private sqlite: SQLiteConnection;
  private db: SQLiteDBConnection | null = null;
  private inTransaction = false;

  constructor() {
    this.sqlite = new SQLiteConnection(CapacitorSQLite);
  }

  async initialize(): Promise<void> {
    if (this.db) return;

    const consistency = await this.sqlite.checkConnectionsConsistency();
    const isConn = (await this.sqlite.isConnection(DB_NAME, false)).result;

    if (consistency.result && isConn) {
      this.db = await this.sqlite.retrieveConnection(DB_NAME, false);
    } else {
      this.db = await this.sqlite.createConnection(
        DB_NAME,
        false,
        'no-encryption',
        1,
        false,
      );
    }

    await this.db.open();
    await this.db.execute('PRAGMA foreign_keys = ON;', false);
  }

  private getDb(): SQLiteDBConnection {
    if (!this.db) {
      throw new Error('La base de datos Android SQLite no ha sido inicializada.');
    }
    return this.db;
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<ExecuteResult> {
    const db = this.getDb();
    const res = await db.run(sql, params as unknown[], !this.inTransaction);
    return {
      changes: res.changes?.changes ?? 0,
      lastInsertRowId: res.changes?.lastId,
    };
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T[]> {
    const db = this.getDb();
    const res = await db.query(sql, params as unknown[]);
    return (res.values ?? []) as T[];
  }

  async executeTransaction(
    statements: Array<{ sql: string; params?: SqlParam[] }>,
  ): Promise<void> {
    await this.runInTransaction(async () => {
      const db = this.getDb();
      for (const item of statements) {
        await db.run(item.sql, (item.params ?? []) as unknown[], false);
      }
    });
  }

  async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
    const db = this.getDb();
    if (this.inTransaction) {
      return fn();
    }
    this.inTransaction = true;
    await db.execute('BEGIN IMMEDIATE TRANSACTION;', false);
    try {
      const result = await fn();
      await db.execute('COMMIT;', false);
      this.inTransaction = false;
      return result;
    } catch (error) {
      try {
        await db.execute('ROLLBACK;', false);
      } catch {
        // Ignorar error secundario en rollback
      }
      this.inTransaction = false;
      throw error;
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      await this.sqlite.closeConnection(DB_NAME, false);
      this.db = null;
    }
  }
}
