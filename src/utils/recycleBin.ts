import { readSystemMetadata, writeSystemMetadata } from './systemMetadataStore';

export type RecycleEntityKind =
  | 'employee'
  | 'attendance'
  | 'leave'
  | 'permission'
  | 'contract'
  | 'gate_log'
  | 'visit'
  | 'debt'
  | 'remittance'
  | 'expense'
  | 'bonus'
  | 'penalty'
  | 'loan'
  | 'asset'
  | 'document';

export interface RecycleBinEntry {
  id: string;
  entityKind: RecycleEntityKind;
  entityLabelAr: string;
  recordRef: string;
  summary: string;
  deletedAt: string; // ISO
  expiresAt: string; // ISO (+30 days)
  payload: unknown;
}

const STORAGE_KEY = 'labhr_recycle_bin_v1';
const RETENTION_DAYS = 30;
const MAX_ITEMS = 250;

export function getRecycleRetentionDays(): number {
  return RETENTION_DAYS;
}

export function loadRecycleBin(nowIso = new Date().toISOString()): RecycleBinEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = readSystemMetadata(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const nowMs = Date.parse(nowIso);
    const active = parsed.filter((item): item is RecycleBinEntry => {
      if (!item || typeof item !== 'object') return false;
      const exp = Date.parse(String(item.expiresAt || ''));
      return Number.isFinite(exp) ? exp > nowMs : true;
    });
    if (active.length !== parsed.length) {
      saveRecycleBin(active);
    }
    return active;
  } catch {
    return [];
  }
}

export function saveRecycleBin(entries: RecycleBinEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    writeSystemMetadata(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ITEMS)));
  } catch {
    // ignore storage quota errors
  }
}

export function createRecycleEntry(
  params: {
    entityKind: RecycleEntityKind;
    entityLabelAr: string;
    recordRef: string;
    summary: string;
    payload: unknown;
  },
  nowIso = new Date().toISOString()
): RecycleBinEntry {
  const nowMs = Date.parse(nowIso);
  const expMs = nowMs + RETENTION_DAYS * 24 * 60 * 60 * 1000;
  return {
    id: `rb_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
    entityKind: params.entityKind,
    entityLabelAr: params.entityLabelAr,
    recordRef: params.recordRef,
    summary: params.summary,
    deletedAt: nowIso,
    expiresAt: new Date(expMs).toISOString(),
    payload: params.payload,
  };
}

export function pushRecycleEntry(
  entry: RecycleBinEntry,
  currentList?: RecycleBinEntry[]
): RecycleBinEntry[] {
  const list = currentList ?? loadRecycleBin();
  const next = [entry, ...list].slice(0, MAX_ITEMS);
  saveRecycleBin(next);
  return next;
}

export function removeRecycleEntry(
  id: string,
  currentList?: RecycleBinEntry[]
): RecycleBinEntry[] {
  const list = currentList ?? loadRecycleBin();
  const next = list.filter((e) => e.id !== id);
  saveRecycleBin(next);
  return next;
}

export function purgeAllRecycleEntries(): RecycleBinEntry[] {
  saveRecycleBin([]);
  return [];
}

export function daysUntilRecycleExpiry(expiresAt: string, nowIso = new Date().toISOString()): number {
  const diff = Date.parse(expiresAt) - Date.parse(nowIso);
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}
