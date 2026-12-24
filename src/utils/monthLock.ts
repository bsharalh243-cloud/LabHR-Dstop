import type { SystemSettings } from '../types/hr';

/**
 * Extracts YYYY-MM from an ISO date or month string.
 */
export function extractYearMonth(isoDateOrMonth: string | undefined | null): string {
  const s = (isoDateOrMonth ?? '').trim();
  return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : '';
}

export function getLockedMonths(settings: Partial<SystemSettings> | undefined): string[] {
  return Array.isArray(settings?.LockedMonths)
    ? [...new Set(settings.LockedMonths.filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort()
    : [];
}

export function isMonthLocked(
  settings: Partial<SystemSettings> | undefined,
  isoDateOrMonth: string | undefined | null
): boolean {
  const ym = extractYearMonth(isoDateOrMonth);
  if (!ym) return false;
  return getLockedMonths(settings).includes(ym);
}

const ARABIC_MONTH_NAMES = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export function formatMonthAr(yearMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec((yearMonth ?? '').trim());
  if (!match) return yearMonth || '';
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const label = ARABIC_MONTH_NAMES[monthIdx] ?? match[2];
  return `${label} ${year}`;
}
