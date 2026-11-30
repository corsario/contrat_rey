import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { DatabaseDriver, ExecuteResult, SqlParam } from '../types';

const IDB_NAME = 'obrapago_sqlite_store';
const IDB_VERSION = 1;
const IDB_STORE = 'databases';
const IDB_KEY = 'obrapago_main_v1';

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error('No se pudo abrir el almacenamiento local IndexedDB.'));
  });
}

async function loadFromIDB(): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined') return null;
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(IDB_KEY);
    req.onsuccess = () => {
      const val = req.result;
      idb.close();
      if (val instanceof Uint8Array) {
        resolve(val);
      } else if (val instanceof ArrayBuffer) {
        resolve(new Uint8Array(val));
      } else {
        resolve(null);
      }
    };
    req.onerror = () => {
      idb.close();
      reject(new Error('Error al leer la base de datos desde IndexedDB.'));
    };
  });
}

async function saveToIDB(data: Uint8Array): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(data, IDB_KEY);
    req.onsuccess = () => {
      idb.close();
      resolve();
    };
    req.onerror = () => {
      idb.close();
      reject(new Error('Error al guardar la base de datos en IndexedDB.'));
    };
  });
}

export class WebDriver implements DatabaseDriver {
  public readonly platform = 'web' as const;
  private sqlJs: SqlJsStatic | null = null;
  private db: Database | null = null;
  private inTransaction = false;

  async initialize(): Promise<void> {
    if (this.db) return;

    this.sqlJs = await initSqlJs({
      locateFile: () => '/wasm/sql-wasm.wasm',
    });

    const savedBytes = await loadFromIDB();
    this.db = savedBytes ? new this.sqlJs.Database(savedBytes) : new this.sqlJs.Database();
    this.db.run('PRAGMA foreign_keys = ON;');
  }

  private getDb(): Database {
    if (!this.db) {
      throw new Error('La base de datos web no ha sido inicializada.');
    }
    return this.db;
  }

  private async persist(): Promise<void> {
    if (this.inTransaction) return;
    const data = this.getDb().export();
    await saveToIDB(data);
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<ExecuteResult> {
    const db = this.getDb();
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }

    const changesRes = db.exec('SELECT changes() AS changes, last_insert_rowid() AS lastId');
    let changes = 0;
    let lastInsertRowId: number | undefined;
    if (changesRes.length > 0 && changesRes[0].values.length > 0) {
      changes = Number(changesRes[0].values[0][0] ?? 0);
      lastInsertRowId = Number(changesRes[0].values[0][1] ?? 0);
    }

    await this.persist();
    return { changes, lastInsertRowId };
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T[]> {
    const db = this.getDb();
    const stmt = db.prepare(sql);
    const rows: T[] = [];
    try {
      stmt.bind(params);
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
    } finally {
      stmt.free();
    }
    return rows;
  }

  async executeTransaction(
    statements: Array<{ sql: string; params?: SqlParam[] }>,
  ): Promise<void> {
    await this.runInTransaction(async () => {
      for (const item of statements) {
        const db = this.getDb();
        const stmt = db.prepare(item.sql);
        try {
          stmt.bind(item.params ?? []);
          stmt.step();
        } finally {
          stmt.free();
        }
      }
    });
  }

  async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
    const db = this.getDb();
    if (this.inTransaction) {
      return fn();
    }
    this.inTransaction = true;
    db.run('BEGIN IMMEDIATE TRANSACTION;');
    try {
      const result = await fn();
      db.run('COMMIT;');
      this.inTransaction = false;
      await this.persist();
      return result;
    } catch (error) {
      try {
        db.run('ROLLBACK;');
      } catch {
        // Ignorar error secundario en rollback
      }
      this.inTransaction = false;
      throw error;
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      await this.persist();
      this.db.close();
      this.db = null;
    }
  }
}
