import * as XLSX from 'xlsx';
import { SCHEMA_TABLES } from '../data/schemaBlueprint';
import type { AttendanceRecord, AttendanceStatus, HRDatabase, SystemSettings } from '../types/hr';
import { getExportableTableRows } from './accessGenerator';
import type { DecisionAuditSummary, UnifiedDecisionRow } from './decisionReview';

function setRtlSheet(ws: XLSX.WorkSheet) {
  ws['!views'] = [{ rightToLeft: true }];
}

function autoFitColumns(headers: string[], rows: Array<Array<string | number | boolean>>) {
  return headers.map((h, colIdx) => {
    let maxLen = String(h ?? '').length;
    for (let i = 0; i < Math.min(rows.length, 200); i++) {
      const cellLen = String(rows[i]?.[colIdx] ?? '').length;
      if (cellLen > maxLen) maxLen = cellLen;
    }
    return { wch: Math.min(Math.max(maxLen + 4, 12), 42) };
  });
}

export function exportFullAccessWorkbook(db: HRDatabase): { sheetsCount: number; totalRows: number } {
  const wb = XLSX.utils.book_new();
  const indexHeaders = ['اسم الجدول (Access)', 'الاسم العربي', 'الوحدة', 'عدد السجلات', 'عدد الحقول'];
  const indexRows: Array<Array<string | number>> = [];
  let totalRows = 0;

  const tableSheets: Array<{ name: string; ws: XLSX.WorkSheet }> = [];

  for (const table of SCHEMA_TABLES) {
    const exported = getExportableTableRows(db, table.tableName);
    const headers = exported && exported.headers.length > 0 ? exported.headers : table.fields.map((f) => f.name);
    const rows = exported?.rows ?? [];
    totalRows += rows.length;
    indexRows.push([table.tableName, table.arabicTitle, table.module, rows.length, table.fields.length]);

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    setRtlSheet(ws);
    ws['!cols'] = autoFitColumns(headers, rows);
    // Excel sheet names max 31 chars
    tableSheets.push({ name: table.tableName.slice(0, 31), ws });
  }

  // Add tblSettings sheet too
  const settingsHeaders = Object.keys(db.settings);
  const settingsRow = settingsHeaders.map((k) => {
    const val = (db.settings as unknown as Record<string, unknown>)[k];
    return typeof val === 'boolean' || typeof val === 'number' || typeof val === 'string' ? val : String(val ?? '');
  });
  indexRows.push(['tblSettings', 'إعدادات النظام', '8. الأمان والإعدادات', 1, settingsHeaders.length]);
  const settingsWs = XLSX.utils.aoa_to_sheet([settingsHeaders, settingsRow]);
  setRtlSheet(settingsWs);
  settingsWs['!cols'] = autoFitColumns(settingsHeaders, [settingsRow]);
  tableSheets.push({ name: 'tblSettings', ws: settingsWs });

  const indexWs = XLSX.utils.aoa_to_sheet([indexHeaders, ...indexRows]);
  setRtlSheet(indexWs);
  indexWs['!cols'] = autoFitColumns(indexHeaders, indexRows);
  XLSX.utils.book_append_sheet(wb, indexWs, 'فهرس_الجداول');

  const usedNames = new Set<string>(['فهرس_الجداول']);
  for (const sh of tableSheets) {
    let sheetName = sh.name;
    let i = 1;
    while (usedNames.has(sheetName)) {
      sheetName = `${sh.name.slice(0, 28)}_${i++}`;
    }
    usedNames.add(sheetName);
    XLSX.utils.book_append_sheet(wb, sh.ws, sheetName);
  }

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `LabHR_Access_Workbook_${stamp}.xlsx`);
  return { sheetsCount: tableSheets.length + 1, totalRows: totalRows + 1 };
}

export function exportSingleTableExcel(db: HRDatabase, tableName: string): number {
  const exported = getExportableTableRows(db, tableName);
  if (!exported || exported.headers.length === 0) return 0;
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([exported.headers, ...exported.rows]);
  setRtlSheet(ws);
  ws['!cols'] = autoFitColumns(exported.headers, exported.rows);
  XLSX.utils.book_append_sheet(wb, ws, tableName.slice(0, 31));
  XLSX.writeFile(wb, `${tableName}.xlsx`);
  return exported.rows.length;
}

export function downloadAttendanceImportTemplate(db: HRDatabase): void {
  const headers = [
    'FingerprintID',
    'EmployeeCode',
    'AttendanceDate',
    'CheckIn',
    'CheckOut',
    'Status',
    'Notes',
  ];
  const sampleRows = db.employees.slice(0, 3).map((emp, idx) => [
    emp.FingerprintID,
    emp.EmployeeCode,
    '2026-12-20',
    idx === 1 ? '08:25' : '08:00',
    idx === 2 ? '17:30' : '16:00',
    idx === 1 ? 'متأخر' : 'حاضر',
    'مستورد من جهاز البصمة',
  ]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  setRtlSheet(ws);
  ws['!cols'] = autoFitColumns(headers, sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'سجل_البصمة');
  XLSX.writeFile(wb, 'LabHR_Attendance_Fingerprint_Template.xlsx');
}

export interface StagedAttendanceRow {
  rowNum: number;
  rawRef: string;
  employeeId: number | null;
  employeeName: string;
  shiftId: number;
  attendanceDate: string;
  checkIn: string;
  checkOut: string;
  status: AttendanceStatus;
  lateMinutes: number;
  overtimeHours: number;
  notes: string;
  severity: 'valid' | 'warning' | 'error';
  message: string;
}

function normalizeHeader(h: string): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

function parseTimeToMinutes(hhmm: string): number | null {
  const m = String(hhmm ?? '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function parseIsoDate(val: unknown): string {
  if (typeof val === 'number' && val > 25000 && val < 70000) {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }
  const str = String(val ?? '').trim();
  const iso = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  return str;
}

export function parseAttendanceMatrix(
  db: HRDatabase,
  matrix: Array<Array<unknown>>
): {
  rows: StagedAttendanceRow[];
  summary: { total: number; valid: number; warning: number; error: number };
} {
  if (!matrix || matrix.length < 2) {
    return { rows: [], summary: { total: 0, valid: 0, warning: 0, error: 0 } };
  }
  const rawHeaders = matrix[0].map((c) => normalizeHeader(String(c ?? '')));

  const findCol = (aliases: string[]) => rawHeaders.findIndex((h) => aliases.includes(h));

  const fpCol = findCol(['fingerprintid', 'fp', 'biometricid', 'البصمة', 'رقمالجهاز', 'رقمالبصمة']);
  const codeCol = findCol(['employeecode', 'empcode', 'code', 'الرقمالوظيفي', 'كودالموظف']);
  const nameCol = findCol(['fullname', 'name', 'employeename', 'الاسم', 'اسمالوظف', 'اسمالموظف']);
  const dateCol = findCol(['attendancedate', 'date', 'التاريخ', 'تاريخالحضور']);
  const inCol = findCol(['checkin', 'in', 'timein', 'حضور', 'وقتحضور', 'الدخول', 'وقتالانضمام', 'وقتالحضور']);
  const outCol = findCol(['checkout', 'out', 'timeout', 'انصراف', 'وقتانصراف', 'الخروج', 'وقتالانصراف']);
  const statusCol = findCol(['status', 'الحالة']);
  const lateCol = findCol(['lateminutes', 'late', 'التأخير', 'دقائقتأخير', 'دقائقالتأخير']);
  const otCol = findCol(['overtimehours', 'overtime', 'ot', 'الإضافي', 'ساعاتإضافية']);
  const notesCol = findCol(['notes', 'note', 'ملاحظات']);

  const defaultShift = db.shifts[0] ?? {
    ShiftID: 1,
    ShiftName: 'الافتراضية',
    StartTime: '08:00',
    EndTime: '16:00',
    GraceMinutes: 15,
    WorkHoursPerDay: 8,
  };
  const shiftStartMin = parseTimeToMinutes(defaultShift.StartTime) ?? 480;
  const shiftEndMin = parseTimeToMinutes(defaultShift.EndTime) ?? 960;

  const existingKeys = new Set(
    db.attendance.map((a) => `${a.EmployeeID}|${a.AttendanceDate}`)
  );

  const rows: StagedAttendanceRow[] = [];
  let valid = 0;
  let warning = 0;
  let error = 0;

  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    if (!r || r.every((cell) => String(cell ?? '').trim() === '')) continue;

    const fpVal = fpCol >= 0 ? String(r[fpCol] ?? '').trim() : '';
    const codeVal = codeCol >= 0 ? String(r[codeCol] ?? '').trim() : '';
    const nameVal = nameCol >= 0 ? String(r[nameCol] ?? '').trim() : '';
    const dateVal = dateCol >= 0 ? parseIsoDate(r[dateCol]) : '';
    const inVal = inCol >= 0 ? String(r[inCol] ?? '').trim() : '';
    const outVal = outCol >= 0 ? String(r[outCol] ?? '').trim() : '';
    const statusRaw = statusCol >= 0 ? String(r[statusCol] ?? '').trim() : '';
    const lateRaw = lateCol >= 0 ? Number(r[lateCol]) : NaN;
    const otRaw = otCol >= 0 ? Number(r[otCol]) : NaN;
    const notesVal = notesCol >= 0 ? String(r[notesCol] ?? '').trim() : '';

    const matchedEmp =
      (fpVal ? db.employees.find((e) => e.FingerprintID === fpVal) : undefined) ??
      (codeVal ? db.employees.find((e) => e.EmployeeCode === codeVal) : undefined) ??
      (nameVal ? db.employees.find((e) => e.FullName.includes(nameVal)) : undefined);

    const rawRef = fpVal || codeVal || nameVal || `سطر ${i + 1}`;

    if (!matchedEmp) {
      error++;
      rows.push({
        rowNum: i + 1,
        rawRef,
        employeeId: null,
        employeeName: nameVal || 'غير مطابق',
        shiftId: defaultShift.ShiftID,
        attendanceDate: dateVal,
        checkIn: inVal,
        checkOut: outVal,
        status: (statusRaw || 'حاضر') as AttendanceStatus,
        lateMinutes: 0,
        overtimeHours: 0,
        notes: notesVal,
        severity: 'error',
        message: 'لم يُعثر على موظف مطابق لرقم البصمة أو الرقم الوظيفي.',
      });
      continue;
    }

    if (!dateVal || !/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      error++;
      rows.push({
        rowNum: i + 1,
        rawRef,
        employeeId: matchedEmp.EmployeeID,
        employeeName: matchedEmp.FullName,
        shiftId: defaultShift.ShiftID,
        attendanceDate: dateVal,
        checkIn: inVal,
        checkOut: outVal,
        status: (statusRaw || 'حاضر') as AttendanceStatus,
        lateMinutes: 0,
        overtimeHours: 0,
        notes: notesVal,
        severity: 'error',
        message: 'صيغة التاريخ غير صالحة (المطلوب YYYY-MM-DD).',
      });
      continue;
    }

    // Auto-calculate late minutes & overtime hours if not explicitly provided
    let computedLate = Number.isFinite(lateRaw) && lateRaw >= 0 ? Math.round(lateRaw) : 0;
    let computedOt = Number.isFinite(otRaw) && otRaw >= 0 ? Math.round(otRaw * 100) / 100 : 0;
    const inMin = parseTimeToMinutes(inVal);
    const outMin = parseTimeToMinutes(outVal);

    if (!Number.isFinite(lateRaw) && inMin !== null) {
      const diff = inMin - shiftStartMin;
      if (diff > defaultShift.GraceMinutes) computedLate = diff;
    }
    if (!Number.isFinite(otRaw) && outMin !== null && outMin > shiftEndMin + 15) {
      computedOt = Math.round(((outMin - shiftEndMin) / 60) * 2) / 2;
    }

    let finalStatus: AttendanceStatus = statusRaw || (inVal || outVal ? (computedLate > 0 ? 'متأخر' : 'حاضر') : 'غائب');
    let severity: StagedAttendanceRow['severity'] = 'valid';
    let message = 'جاهز للاستيراد';

    if (existingKeys.has(`${matchedEmp.EmployeeID}|${dateVal}`)) {
      severity = 'warning';
      message = 'يوجد سجل حضور لنفس الموظف بهذا التاريخ (سيُستبدل أو يُضاف).';
      warning++;
    } else {
      valid++;
    }

    rows.push({
      rowNum: i + 1,
      rawRef,
      employeeId: matchedEmp.EmployeeID,
      employeeName: matchedEmp.FullName,
      shiftId: defaultShift.ShiftID,
      attendanceDate: dateVal,
      checkIn: finalStatus === 'غائب' ? '' : inVal,
      checkOut: finalStatus === 'غائب' ? '' : outVal,
      status: finalStatus,
      lateMinutes: computedLate,
      overtimeHours: computedOt,
      notes: notesVal || 'مستورد من ملف البصمة/Excel',
      severity,
      message,
    });
  }

  return { rows, summary: { total: rows.length, valid, warning, error } };
}

export function parseAttendanceFileBuffer(
  db: HRDatabase,
  buffer: ArrayBuffer
): {
  rows: StagedAttendanceRow[];
  summary: { total: number; valid: number; warning: number; error: number };
} {
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json<Array<unknown>>(firstSheet, { header: 1, defval: '' });
  return parseAttendanceMatrix(db, matrix);
}

export function buildAttendanceRecordsFromStaged(
  staged: StagedAttendanceRow[],
  includeWarnings: boolean
): Array<Omit<AttendanceRecord, 'AttendanceID'>> {
  return staged
    .filter(
      (r) =>
        r.employeeId !== null &&
        (r.severity === 'valid' || (includeWarnings && r.severity === 'warning'))
    )
    .map((r) => ({
      EmployeeID: r.employeeId!,
      ShiftID: r.shiftId,
      AttendanceDate: r.attendanceDate,
      CheckIn: r.checkIn,
      CheckOut: r.checkOut,
      Status: r.status,
      LateMinutes: 0,
      OvertimeHours: 0,
      Source: 'بصمة',
      Notes: r.notes,
    }));
}

const DECISION_AUDIT_HEADERS = [
  'المرجع',
  'نوع الطلب',
  'النوع الفرعي',
  'الرقم الوظيفي',
  'اسم الموظف',
  'الإدارة',
  'التاريخ / الفترة',
  'المدة',
  'الوحدة',
  'الأثر المالي',
  'مبرر / سبب الطلب',
  'حالة القرار',
  'ملاحظات المراجعة',
  'المراجع / المعتمد',
  'تاريخ القرار',
];

function mapDecisionRowToAuditArray(r: UnifiedDecisionRow): Array<string | number> {
  return [
    r.refCode,
    r.kindLabel,
    r.subTypeLabel,
    r.employeeCode,
    r.employeeName,
    r.departmentName,
    r.periodLabel,
    r.durationValue,
    r.durationUnit,
    r.payrollEffect,
    r.reason || '—',
    r.status === 'معتمد' ? 'مقبول (معتمد)' : r.status === 'مرفوض' ? 'مرفوض' : 'معلق',
    r.decisionNotes || '—',
    r.approvedBy || '—',
    r.reviewedAt || '—',
  ];
}

function escapeCsvCell(value: string | number | boolean): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportDecisionAuditExcel(
  exportRows: UnifiedDecisionRow[],
  summary: DecisionAuditSummary,
  settings: SystemSettings,
  reviewerName: string
): void {
  const wb = XLSX.utils.book_new();
  const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const summaryHeaders = ['البند', 'القيمة'];
  const summaryRows: Array<Array<string | number>> = [
    ['اسم المؤسسة', settings.CompanyName],
    ['تاريخ ووقت التصدير', timestamp],
    ['المسؤول عن التصدير', reviewerName],
    ['إجمالي بنود التدقيق المصدّرة', summary.totalExported],
    ['عدد القرارات المقبولة (معتمد)', summary.approvedCount],
    ['عدد القرارات المرفوضة', summary.rejectedCount],
    ['بنود معلّقة تم استبعادها من ملخص التدقيق', summary.excludedPendingCount],
    ['عدد طلبات الإجازة المصدّرة', summary.leaveCount],
    ['عدد أذونات العمل الإضافي المصدّرة', summary.overtimeCount],
    ['عدد المأذونيات المصدّرة', summary.permissionCount],
    ['إجمالي أيام الإجازات المقبولة', summary.approvedLeaveDays],
    ['إجمالي ساعات العمل الإضافي المقبولة', summary.approvedOvertimeHours],
    ['إجمالي ساعات المأذونيات المقبولة', summary.approvedPermissionHours],
  ];

  const summaryWs = XLSX.utils.aoa_to_sheet([summaryHeaders, ...summaryRows]);
  setRtlSheet(summaryWs);
  summaryWs['!cols'] = autoFitColumns(summaryHeaders, summaryRows);
  XLSX.utils.book_append_sheet(wb, summaryWs, 'ملخص_التدقيق');

  const detailData = exportRows.map(mapDecisionRowToAuditArray);
  const detailWs = XLSX.utils.aoa_to_sheet([DECISION_AUDIT_HEADERS, ...detailData]);
  setRtlSheet(detailWs);
  detailWs['!cols'] = autoFitColumns(DECISION_AUDIT_HEADERS, detailData);
  XLSX.utils.book_append_sheet(wb, detailWs, 'تفاصيل_القرارات');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `LabHR_Decision_Audit_Summary_${stamp}.xlsx`);
}

export function buildDecisionAuditCsvContent(exportRows: UnifiedDecisionRow[]): string {
  const lines = [
    DECISION_AUDIT_HEADERS.map(escapeCsvCell).join(','),
    ...exportRows.map((r) => mapDecisionRowToAuditArray(r).map(escapeCsvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export function exportDecisionAuditCsv(exportRows: UnifiedDecisionRow[]): void {
  const csvContent = buildDecisionAuditCsvContent(exportRows);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `LabHR_Decision_Audit_Summary_${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

