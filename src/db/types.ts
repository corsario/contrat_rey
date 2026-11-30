export type SqlParam = string | number | null | Uint8Array;

export interface ExecuteResult {
  changes: number;
  lastInsertRowId?: number;
}

export interface DatabaseDriver {
  readonly platform: 'web' | 'android';
  initialize(): Promise<void>;
  execute(sql: string, params?: SqlParam[]): Promise<ExecuteResult>;
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  executeTransaction(
    statements: Array<{ sql: string; params?: SqlParam[] }>,
  ): Promise<void>;
  runInTransaction<T>(fn: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface Migration {
  version: number;
  nombre: string;
  up(db: DatabaseDriver): Promise<void>;
}
