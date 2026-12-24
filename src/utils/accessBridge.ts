import { SCHEMA_TABLES, generateAccessSQL } from '../data/schemaBlueprint';
import type { HRDatabase } from '../types/hr';
import { generateAccessQueries, getExportableTableRows } from './accessGenerator';

export type AccessStorageMode = 'access' | 'file' | 'browser';

export interface AccessBridgeStatus {
  available: boolean;
  mode: AccessStorageMode;
  engine: string;
  dbPath: string;
  dbExists: boolean;
  dbSizeKb: number;
  fileMirrorPath: string;
  updatedAt: string | null;
  version: number;
  tablesCount: number;
  queriesCount: number;
  schemaVersion: number;
  schemaSyncedAt: string | null;
  lastBackupFile: string | null;
  backupsCount: number;
  error?: string;
}

export interface AccessLoadResult {
  ok: boolean;
  source: AccessStorageMode;
  found: boolean;
  db: HRDatabase | null;
  version: number;
  updatedAt: string | null;
  error?: string;
}

export interface AccessSaveResult {
  ok: boolean;
  mode: AccessStorageMode;
  dbPath?: string;
  updatedAt?: string;
  version?: number;
  backupFile?: string | null;
  error?: string;
}

export interface AccessSyncRelationalResult {
  ok: boolean;
  tablesCreated: number;
  tablesSynced: number;
  rowsInserted: number;
  queriesCreated: number;
  constraintsApplied: number;
  warnings: string[];
  error?: string;
}

export interface AccessDiskBackupItem {
  name: string;
  kind: 'accdb' | 'json';
  sizeKb: number;
  modifiedAt: string;
}

export interface AccessRelationalSyncPayload {
  createTables: Array<{ tableName: string; sql: string }>;
  fkConstraints: string[];
  queries: Array<{ name: string; sql: string }>;
  tables: Array<{
    tableName: string;
    headers: string[];
    rows: Array<Array<string | number | boolean>>;
  }>;
}

const DEFAULT_STATUS: AccessBridgeStatus = {
  available: false,
  mode: 'browser',
  engine: '',
  dbPath: '',
  dbExists: false,
  dbSizeKb: 0,
  fileMirrorPath: '',
  updatedAt: null,
  version: 0,
  tablesCount: 0,
  queriesCount: 0,
  schemaVersion: 0,
  schemaSyncedAt: null,
  lastBackupFile: null,
  backupsCount: 0,
};

/**
 * Pure parser: converts canonical Access SQL DDL (Decisions 1–4 respected,
 * zero CHECK validation rules) into executable single SQL statements for ACE OLEDB.
 */
export function parseAccessDdlStatements(): {
  createTables: Array<{ tableName: string; sql: string }>;
  fkConstraints: string[];
} {
  const fullSql = generateAccessSQL();
  const cleanLines = fullSql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  const rawStatements = cleanLines
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  const createTables: Array<{ tableName: string; sql: string }> = [];
  const fkConstraints: string[] = [];

  for (const stmt of rawStatements) {
    const createMatch = stmt.match(/^CREATE\s+TABLE\s+\[([^\]]+)\]/i);
    if (createMatch) {
      // Ensure any TEXT(non-numeric) defaults safely to TEXT(255) for ACE OLEDB
      const normalizedSql = stmt.replace(/TEXT\(([^)]+)\)/gi, (_m, sizeRaw: string) => {
        const n = Number(String(sizeRaw).trim());
        if (!Number.isFinite(n) || n <= 0) return 'TEXT(255)';
        return `TEXT(${Math.min(255, Math.floor(n))})`;
      });
      createTables.push({
        tableName: createMatch[1],
        sql: normalizedSql,
      });
      continue;
    }
    if (/^ALTER\s+TABLE\s+/i.test(stmt)) {
      fkConstraints.push(stmt);
    }
  }

  return { createTables, fkConstraints };
}

/**
 * Builds the complete payload to materialize ALL 47 canonical Access tables
 * (46 schema tables + tblSettings), FK constraints, live rows, and ALL 34 saved
 * Access SQL queries directly inside data\LabHR_DB.accdb.
 */
export function buildAccessRelationalSyncPayload(db: HRDatabase): AccessRelationalSyncPayload {
  const { createTables, fkConstraints } = parseAccessDdlStatements();
  const queries = generateAccessQueries().map((q) => ({
    name: q.name,
    sql: q.sql.trim().replace(/;+$/, ''),
  }));

  const tables: AccessRelationalSyncPayload['tables'] = [];
  const seen = new Set<string>();

  for (const tDef of SCHEMA_TABLES) {
    seen.add(tDef.tableName);
    const exp = getExportableTableRows(db, tDef.tableName);
    if (exp && exp.headers.length > 0) {
      tables.push({
        tableName: tDef.tableName,
        headers: exp.headers,
        rows: exp.rows,
      });
    }
  }

  // Ensure tblSettings is materialized as well (47th canonical table)
  if (!seen.has('tblSettings')) {
    const settingsEntries = Object.entries(db.settings ?? {});
    const settingsHeaders = ['SettingID', ...settingsEntries.map(([k]) => k)];
    const settingsValues = [
      1,
      ...settingsEntries.map(([, v]) => {
        if (v === null || v === undefined) return '';
        if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return v;
        return JSON.stringify(v);
      }),
    ];
    createTables.push({
      tableName: 'tblSettings',
      sql: `CREATE TABLE [tblSettings] (\n    [SettingID] LONG PRIMARY KEY,\n${settingsEntries
        .map(([k]) => `    [${k}] MEMO`)
        .join(',\n')}\n)`,
    });
    tables.push({
      tableName: 'tblSettings',
      headers: settingsHeaders,
      rows: [settingsValues],
    });
  }

  return { createTables, fkConstraints, queries, tables };
}

async function fetchJsonSafe<T>(url: string, init?: RequestInit, timeoutMs = 4000): Promise<T | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchAccessBridgeStatus(): Promise<AccessBridgeStatus> {
  const data = await fetchJsonSafe<Partial<AccessBridgeStatus>>('/api/access/status', { method: 'GET' }, 3000);
  if (!data || typeof data.mode !== 'string') {
    return DEFAULT_STATUS;
  }
  return {
    ...DEFAULT_STATUS,
    ...data,
    available: Boolean(data.available),
  };
}

export async function loadStateFromAccessBridge(): Promise<AccessLoadResult> {
  const data = await fetchJsonSafe<AccessLoadResult>('/api/access/state', { method: 'GET' }, 6000);
  if (!data || !data.ok) {
    return { ok: false, source: 'browser', found: false, db: null, version: 0, updatedAt: null };
  }
  return data;
}

export async function saveStateToAccessBridge(
  db: HRDatabase,
  options?: { version?: number; reason?: string; createBackup?: boolean }
): Promise<AccessSaveResult> {
  const data = await fetchJsonSafe<AccessSaveResult>(
    '/api/access/state',
    {
      method: 'POST',
      body: JSON.stringify({
        db,
        version: options?.version ?? 1,
        reason: options?.reason ?? 'auto-save',
        createBackup: Boolean(options?.createBackup),
      }),
    },
    10000
  );
  if (!data) {
    return { ok: false, mode: 'browser', error: 'تعذر الوصول إلى جسر قاعدة البيانات المحلي.' };
  }
  return data;
}

export async function syncRelationalTablesToAccess(db: HRDatabase): Promise<AccessSyncRelationalResult> {
  const payload = buildAccessRelationalSyncPayload(db);
  const data = await fetchJsonSafe<AccessSyncRelationalResult>(
    '/api/access/sync-relational',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    60000
  );
  if (!data) {
    return {
      ok: false,
      tablesCreated: 0,
      tablesSynced: 0,
      rowsInserted: 0,
      queriesCreated: 0,
      constraintsApplied: 0,
      warnings: [],
      error: 'الجسر المحلي غير نشط — شغّل النظام عبر أيقونة النظام أو Start-LabHR-Offline.bat على Windows.',
    };
  }
  return data;
}

export async function triggerAccessDiskBackup(): Promise<{ ok: boolean; file?: string; sizeKb?: number; error?: string }> {
  const data = await fetchJsonSafe<{ ok: boolean; file?: string; sizeKb?: number; error?: string }>(
    '/api/access/backup',
    { method: 'POST', body: '{}' },
    10000
  );
  return data ?? { ok: false, error: 'تعذر إنشاء نسخة احتياطية على القرص.' };
}

export async function fetchAccessDiskBackups(): Promise<AccessDiskBackupItem[]> {
  const data = await fetchJsonSafe<{ ok: boolean; backups?: AccessDiskBackupItem[] }>(
    '/api/access/backups',
    { method: 'GET' },
    4000
  );
  return data?.ok && Array.isArray(data.backups) ? data.backups : [];
}

export async function openAccessDataFolder(): Promise<boolean> {
  const data = await fetchJsonSafe<{ ok: boolean }>(
    '/api/access/open-folder',
    { method: 'POST', body: '{}' },
    4000
  );
  return Boolean(data?.ok);
}
