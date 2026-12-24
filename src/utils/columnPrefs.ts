import { readSystemMetadata, writeSystemMetadata } from './systemMetadataStore';
import type { SystemSettings } from '../types/hr';

export interface ColumnDef {
  key: string;
  label: string;
  defaultVisible?: boolean;
}

export interface TableColumnPreference {
  order: string[];
  hidden: string[];
}

const STORAGE_KEY = 'labhr_table_cols_v1';

function readAllPrefs(): Record<string, TableColumnPreference> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = readSystemMetadata(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadTableColumnPref(
  tableId: string,
  columns: ColumnDef[]
): TableColumnPreference {
  const all = readAllPrefs();
  const saved = all[tableId];
  const validKeys = new Set(columns.map((c) => c.key));
  const defaultOrder = columns.map((c) => c.key);
  const defaultHidden = columns.filter((c) => c.defaultVisible === false).map((c) => c.key);

  if (!saved) {
    return { order: defaultOrder, hidden: defaultHidden };
  }
  const order = [
    ...(Array.isArray(saved.order) ? saved.order.filter((k) => validKeys.has(k)) : []),
    ...defaultOrder.filter((k) => !Array.isArray(saved.order) || !saved.order.includes(k)),
  ];
  const hidden = Array.isArray(saved.hidden)
    ? saved.hidden.filter((k) => validKeys.has(k))
    : defaultHidden;
  return { order, hidden };
}

export function saveTableColumnPref(tableId: string, pref: TableColumnPreference): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllPrefs();
    all[tableId] = pref;
    writeSystemMetadata(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore quota errors
  }
}

export function resetTableColumnPref(tableId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllPrefs();
    delete all[tableId];
    writeSystemMetadata(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function getVisibleOrderedColumns(
  columns: ColumnDef[],
  pref: TableColumnPreference
): ColumnDef[] {
  const map = new Map(columns.map((c) => [c.key, c]));
  const hiddenSet = new Set(pref.hidden);
  return pref.order
    .filter((k) => !hiddenSet.has(k) && map.has(k))
    .map((k) => map.get(k) as ColumnDef);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Prints the current filtered table view cleanly using an off-screen iframe
 * (never uses window.open so it works smoothly inside desktop wrappers and iframes).
 */
export function printCurrentTableHtml(options: {
  title: string;
  subtitle?: string;
  settings: SystemSettings;
  headers: string[];
  rows: Array<Array<string | number>>;
}): void {
  if (typeof document === 'undefined') return;
  const { title, subtitle, settings, headers, rows } = options;
  const today = new Date().toISOString().slice(0, 10);

  const logoHtml = settings.CompanyLogo
    ? `<img src="${escapeHtml(settings.CompanyLogo)}" alt="شعار" style="height:44px;width:44px;object-fit:contain;border-radius:6px;border:1px solid #cbd5e1;padding:2px;background:#fff;" />`
    : '';

  const thHtml = headers
    .map(
      (h) =>
        `<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f1f5f9;font-weight:700;text-align:right;font-size:11px;">${escapeHtml(h)}</th>`
    )
    .join('');

  const tbodyHtml =
    rows.length === 0
      ? `<tr><td colspan="${Math.max(1, headers.length)}" style="border:1px solid #cbd5e1;padding:18px;text-align:center;color:#64748b;font-size:12px;">لا توجد بيانات مطابقة لعوامل التصفية الحالية.</td></tr>`
      : rows
          .map(
            (row, idx) =>
              `<tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">${row
                .map(
                  (cell) =>
                    `<td style="border:1px solid #e2e8f0;padding:5px 8px;font-size:11px;vertical-align:top;">${escapeHtml(String(cell ?? '—'))}</td>`
                )
                .join('')}</tr>`
          )
          .join('');

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: "IBM Plex Sans Arabic", Tahoma, Arial, sans-serif; direction: rtl; color: #0f172a; margin: 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
</style>
</head>
<body>
  <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #0f766e;padding-bottom:8px;">
    <div style="display:flex;align-items:center;gap:10px;">
      ${logoHtml}
      <div>
        <div style="font-size:15px;font-weight:700;">${escapeHtml(settings.CompanyName || 'نظام شؤون أفراد المعمل')}</div>
        ${settings.CompanySubtitle ? `<div style="font-size:10px;color:#475569;">${escapeHtml(settings.CompanySubtitle)}</div>` : ''}
      </div>
    </div>
    <div style="text-align:left;font-size:10px;color:#475569;">
      <div><strong>تاريخ الطباعة:</strong> ${escapeHtml(today)}</div>
      <div><strong>عدد الصفوف:</strong> ${rows.length}</div>
    </div>
  </div>
  <div style="margin-top:8px;">
    <h1 style="font-size:14px;margin:0;">${escapeHtml(title)}</h1>
    ${subtitle ? `<p style="font-size:11px;color:#475569;margin:2px 0 0;">${escapeHtml(subtitle)}</p>` : ''}
  </div>
  <table>
    <thead><tr>${thHtml}</tr></thead>
    <tbody>${tbodyHtml}</tbody>
  </table>
  ${settings.ReportFooterText ? `<div style="margin-top:12px;font-size:10px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:6px;">${escapeHtml(settings.ReportFooterText)}</div>` : ''}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  if (!win) {
    document.body.removeChild(iframe);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 200);
}
