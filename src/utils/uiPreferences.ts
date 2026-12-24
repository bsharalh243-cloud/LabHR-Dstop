import { readSystemMetadata, writeSystemMetadata } from './systemMetadataStore';

export type ColorMode = 'light' | 'dark';
export type FontScale = 'sm' | 'md' | 'lg';

export interface SavedFilterState {
  searchQuery?: string;
  departmentId?: string;
  requestType?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface SavedFilterPreset {
  id: string;
  name: string;
  state: SavedFilterState;
  createdAt: string;
}

const COLOR_MODE_KEY = 'labhr_color_mode_v1';
const FONT_SCALE_KEY = 'labhr_font_scale_v1';
const SAVED_FILTERS_KEY = 'labhr_saved_filters_v1';
const LAST_BACKUP_KEY = 'labhr_last_manual_backup_v1';
const BACKUP_SNOOZE_KEY = 'labhr_backup_snooze_until_v1';

function safeGet(key: string): string | null {
  try {
    return readSystemMetadata(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    writeSystemMetadata(key, value);
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

export function loadColorMode(): ColorMode {
  return safeGet(COLOR_MODE_KEY) === 'dark' ? 'dark' : 'light';
}

export function saveColorMode(mode: ColorMode): void {
  safeSet(COLOR_MODE_KEY, mode);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-color-mode', mode);
  }
}

export function loadFontScale(): FontScale {
  const v = safeGet(FONT_SCALE_KEY);
  return v === 'sm' || v === 'lg' ? v : 'md';
}

export function saveFontScale(scale: FontScale): void {
  safeSet(FONT_SCALE_KEY, scale);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-font-scale', scale);
  }
}

export function applyUiPreferences(mode: ColorMode, scale: FontScale): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-color-mode', mode);
    document.documentElement.setAttribute('data-font-scale', scale);
  }
}

function loadAllPresetBuckets(): Record<string, SavedFilterPreset[]> {
  try {
    const raw = safeGet(SAVED_FILTERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedFilterPreset[]>) : {};
  } catch {
    return {};
  }
}

export function listFilterPresets(bucketKey: string): SavedFilterPreset[] {
  if (!bucketKey) return [];
  const all = loadAllPresetBuckets();
  return Array.isArray(all[bucketKey]) ? all[bucketKey] : [];
}

export function saveFilterPreset(
  bucketKey: string,
  name: string,
  state: SavedFilterState
): SavedFilterPreset[] {
  const trimmed = name.trim();
  if (!bucketKey || !trimmed) return listFilterPresets(bucketKey);
  const all = loadAllPresetBuckets();
  const current = Array.isArray(all[bucketKey]) ? all[bucketKey] : [];
  const next: SavedFilterPreset[] = [
    {
      id: `fp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      state: { ...state },
      createdAt: new Date().toISOString(),
    },
    ...current.filter((p) => p.name !== trimmed),
  ].slice(0, 12);
  all[bucketKey] = next;
  safeSet(SAVED_FILTERS_KEY, JSON.stringify(all));
  return next;
}

export function deleteFilterPreset(bucketKey: string, id: string): SavedFilterPreset[] {
  if (!bucketKey) return [];
  const all = loadAllPresetBuckets();
  const next = (Array.isArray(all[bucketKey]) ? all[bucketKey] : []).filter((p) => p.id !== id);
  all[bucketKey] = next;
  safeSet(SAVED_FILTERS_KEY, JSON.stringify(all));
  return next;
}

export function getLastManualBackupAt(): string | null {
  return safeGet(LAST_BACKUP_KEY);
}

export function recordManualBackupNow(isoTimestamp: string = new Date().toISOString()): void {
  safeSet(LAST_BACKUP_KEY, isoTimestamp);
  safeSet(BACKUP_SNOOZE_KEY, '');
}

export function snoozeBackupReminder(hours: number = 24, nowMs: number = Date.now()): void {
  const until = new Date(nowMs + hours * 3600 * 1000).toISOString();
  safeSet(BACKUP_SNOOZE_KEY, until);
}

export function getBackupReminderStatus(options: {
  reminderDays: number;
  lastBackupIso: string | null;
  nowMs?: number;
  hasData: boolean;
  ignoreSnooze?: boolean;
}): { overdue: boolean; daysSinceBackup: number | null; snoozed: boolean } {
  const { reminderDays, lastBackupIso, nowMs = Date.now(), hasData, ignoreSnooze = false } = options;
  if (!hasData || reminderDays <= 0) {
    return { overdue: false, daysSinceBackup: null, snoozed: false };
  }
  const snoozeRaw = safeGet(BACKUP_SNOOZE_KEY);
  const snoozed = !ignoreSnooze && Boolean(snoozeRaw && Date.parse(snoozeRaw) > nowMs);

  if (!lastBackupIso) {
    return { overdue: !snoozed, daysSinceBackup: null, snoozed };
  }
  const parsedMs = Date.parse(lastBackupIso);
  if (!Number.isFinite(parsedMs)) {
    return { overdue: !snoozed, daysSinceBackup: null, snoozed };
  }
  const diffDays = Math.floor((nowMs - parsedMs) / (24 * 3600 * 1000));
  return {
    overdue: !snoozed && diffDays >= reminderDays,
    daysSinceBackup: Math.max(0, diffDays),
    snoozed,
  };
}
