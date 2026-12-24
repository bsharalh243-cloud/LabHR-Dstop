import type { HRDatabase } from '../types/hr';
import { readAllSystemMetadata, readSystemMetadata, writeSystemMetadata } from './systemMetadataStore';

export const AUTO_BACKUP_STORAGE_KEY = 'lab_hr_autobackups_v1';
export const MAX_AUTO_BACKUPS = 15;
const ESTIMATED_QUOTA_KB = 5120; // ~5 MB typical localStorage budget

export interface AutoBackupSnapshot {
  id: string;
  createdAt: string;
  label: string;
  trigger: 'auto' | 'manual';
  employeesCount: number;
  payrollCount: number;
  attendanceCount: number;
  sizeKb: number;
  checksum: string;
  payload: string;
}

export function computeQuickChecksum(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function getLocalStorageUsageStats(): { usedKb: number; quotaKb: number; pct: number } {
  let totalBytes = 0;
  try {
    const metadata = JSON.stringify(Object.entries(readAllSystemMetadata()));
    totalBytes = metadata.length * 2;
  } catch {
    totalBytes = 0;
  }
  const usedKb = Math.round((totalBytes / 1024) * 10) / 10;
  const pct = Math.min(100, Math.round((usedKb / ESTIMATED_QUOTA_KB) * 100));
  return { usedKb, quotaKb: ESTIMATED_QUOTA_KB, pct };
}

export function readAutoBackups(): AutoBackupSnapshot[] {
  try {
    const raw = readSystemMetadata(AUTO_BACKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function buildAutoBackupSnapshot(
  db: HRDatabase,
  label: string,
  trigger: 'auto' | 'manual'
): AutoBackupSnapshot {
  const backupDb = { ...db, systemMetadata: undefined };
  const payload = JSON.stringify(backupDb);
  const sizeKb = Math.round(((payload.length * 2) / 1024) * 10) / 10;
  const checksum = computeQuickChecksum(payload);
  return {
    id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    label,
    trigger,
    employeesCount: db.employees.length,
    payrollCount: db.payroll.length,
    attendanceCount: db.attendance.length,
    sizeKb,
    checksum,
    payload,
  };
}

export function saveAutoBackupSnapshot(
  db: HRDatabase,
  label: string,
  trigger: 'auto' | 'manual'
): { saved: boolean; snapshots: AutoBackupSnapshot[]; latest?: AutoBackupSnapshot } {
  const existing = readAutoBackups();
  const next = buildAutoBackupSnapshot(db, label, trigger);

  // Skip exact duplicate auto snapshot to preserve storage quota
  if (trigger === 'auto' && existing[0]?.checksum === next.checksum) {
    return { saved: false, snapshots: existing, latest: existing[0] };
  }

  let list = [next, ...existing].slice(0, MAX_AUTO_BACKUPS);
  try {
    while (list.length > 0) {
      try {
        writeSystemMetadata(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(list));
        return { saved: true, snapshots: list, latest: next };
      } catch {
        // Drop oldest snapshot if serialization or storage fails.
        if (list.length === 1) break;
        list = list.slice(0, list.length - 1);
      }
    }
  } catch {
    // ignore storage errors
  }
  return { saved: false, snapshots: existing };
}

export function deleteAutoBackupSnapshot(snapshotId: string): AutoBackupSnapshot[] {
  const next = readAutoBackups().filter((s) => s.id !== snapshotId);
  try {
    writeSystemMetadata(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore serialization failures
  }
  return next;
}

export function downloadJsonBackup(db: HRDatabase): { filename: string; checksum: string } {
  const payload = JSON.stringify(db);
  const checksum = computeQuickChecksum(payload);
  const wrapper = {
    app: 'نظام شؤون أفراد المعمل',
    version: '2.0',
    exportedAt: new Date().toISOString(),
    checksum,
    counts: {
      employees: db.employees.length,
      departments: db.departments.length,
      attendance: db.attendance.length,
      payroll: db.payroll.length,
      deductions: (db.deductions ?? []).length,
    },
    data: db,
  };
  const blob = new Blob([JSON.stringify(wrapper, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const filename = `LabHR_Backup_${stamp}_${checksum.slice(0, 4)}.json`;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return { filename, checksum };
}
