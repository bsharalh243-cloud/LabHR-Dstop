import * as XLSX from 'xlsx';
import { SCHEMA_TABLES } from '../data/schemaBlueprint';
import type { HRDatabase } from '../types/hr';
import { generateAccessQueries, getExportableTableRows } from './accessGenerator';
import { previewAccessQuery } from './accessLivePreview';
import { buildAllEmployees360Matrix, buildEmployee360Dossier } from './employee360';

export interface AccessWorkbookSheetData {
  name: string;
  objectType: 'Index' | 'Query' | 'Table';
  arabicTitle: string;
  headers: string[];
  rows: Array<Array<string | number | boolean>>;
}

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
    return { wch: Math.min(Math.max(maxLen + 4, 12), 44) };
  });
}

function safeUniqueSheetName(raw: string, used: Set<string>): string {
  const base = raw.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Sheet';
  let name = base;
  let i = 1;
  while (used.has(name)) {
    name = `${base.slice(0, 28)}_${i++}`;
  }
  used.add(name);
  return name;
}

function toPrimitiveRow(
  obj: Record<string, unknown>,
  headers: string[]
): Array<string | number | boolean> {
  return headers.map((h) => {
    const val = obj[h];
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean' || typeof val === 'number' || typeof val === 'string') return val;
    return String(val);
  });
}

function extractCanonicalSheet(
  name: string,
  arabicTitle: string,
  objectType: 'Table' | 'Query',
  records: Array<Record<string, unknown>>,
  fallbackHeaders: string[]
): AccessWorkbookSheetData {
  const headers = fallbackHeaders.length > 0
    ? fallbackHeaders
    : records.length > 0
      ? Object.keys(records[0])
      : [];
  const rows = records.map((r) => toPrimitiveRow(r, headers));
  return { name, objectType, arabicTitle, headers, rows };
}

function getSchemaFields(tableName: string): string[] {
  const tbl = SCHEMA_TABLES.find((t) => t.tableName === tableName);
  return tbl ? tbl.fields.map((f) => f.name) : [];
}

/**
 * Pure builder: generates all Access-compatible sheets for a SINGLE employee,
 * strictly using Microsoft Access Studio table names (tblLeaves, tblEmployees, etc.)
 * and canonical English SQL field names, plus filtered query snapshots.
 */
export function buildEmployeeAccessQueryWorkbookSheets(
  db: HRDatabase,
  employeeId: number,
  referenceDate = '2026-12-19'
): AccessWorkbookSheetData[] {
  const dossier = buildEmployee360Dossier(db, employeeId, referenceDate);
  if (!dossier) return [];

  const emp = dossier.employee;
  const { Photo: _photo, ...empWithoutPhoto } = emp;
  const empRow = empWithoutPhoto as unknown as Record<string, unknown>;

  const matrixRow = buildAllEmployees360Matrix(db, referenceDate).find(
    (r) => r.EmployeeID === employeeId
  );

  const dataSheets: AccessWorkbookSheetData[] = [];

  // 1) Master 360 Query Snapshot matching qryEmployee360Master
  if (matrixRow) {
    const masterHeaders = Object.keys(matrixRow);
    dataSheets.push(
      extractCanonicalSheet(
        'qryEmployee360Master',
        `الاستعلام الشامل 360° — ${emp.FullName}`,
        'Query',
        [matrixRow as unknown as Record<string, unknown>],
        masterHeaders
      )
    );
  }

  // 2) Core 1:1 split tables (Decision 1 compliant)
  dataSheets.push(
    extractCanonicalSheet(
      'tblEmployees',
      'البيانات الأساسية للموظف',
      'Table',
      [empRow],
      getSchemaFields('tblEmployees').filter((f) => f !== 'Photo')
    ),
    extractCanonicalSheet(
      'tblEmployeeFinancial',
      'البيانات المالية والبنكية (1:1)',
      'Table',
      [dossier.financial as unknown as Record<string, unknown>],
      getSchemaFields('tblEmployeeFinancial')
    ),
    extractCanonicalSheet(
      'tblEmployeeCompliance',
      'بيانات الامتثال والرخص (1:1)',
      'Table',
      [dossier.compliance as unknown as Record<string, unknown>],
      getSchemaFields('tblEmployeeCompliance')
    )
  );

  // 3) Employee linked operational & HR tables using exact Access Studio schema names
  const tableBindings: Array<{
    tableName: string;
    arabicTitle: string;
    records: unknown[];
  }> = [
    { tableName: 'tblContracts', arabicTitle: 'عقود العمل', records: dossier.contracts },
    { tableName: 'tblAllowances', arabicTitle: 'البدلات', records: dossier.allowances },
    { tableName: 'tblPayrollDetails', arabicTitle: 'مسير الرواتب التاريخي', records: dossier.payrollHistory },
    { tableName: 'tblAttendance', arabicTitle: 'سجل الحضور والانصراف', records: dossier.attendance },
    { tableName: 'tblLeaves', arabicTitle: 'طلبات الإجازات', records: dossier.leaveRequests },
    { tableName: 'tblPermissions', arabicTitle: 'المأذونيات', records: dossier.permissions },
    { tableName: 'tblOvertimeRequests', arabicTitle: 'طلبات العمل الإضافي', records: dossier.overtimeRequests },
    { tableName: 'tblLoans', arabicTitle: 'السلف والأقساط', records: dossier.loans },
    { tableName: 'tblBonuses', arabicTitle: 'المكافآت', records: dossier.bonuses },
    { tableName: 'tblPenalties', arabicTitle: 'الجزاءات', records: dossier.penalties },
    { tableName: 'tblDeductions', arabicTitle: 'الخصومات المخصصة', records: dossier.deductions },
    { tableName: 'tblCareRecords', arabicTitle: 'سجل الرعاية الاجتماعية', records: dossier.careRecords },
    { tableName: 'tblAssets', arabicTitle: 'العهد والأصول المسلمة', records: dossier.assets },
    { tableName: 'tblQualifications', arabicTitle: 'المؤهلات العلمية', records: dossier.qualifications },
    { tableName: 'tblExperience', arabicTitle: 'الخبرات السابقة', records: dossier.experience },
    { tableName: 'tblTraining', arabicTitle: 'الدورات التدريبية', records: dossier.training },
    { tableName: 'tblAppraisals', arabicTitle: 'تقييمات الأداء', records: dossier.appraisals },
    { tableName: 'tblDocuments', arabicTitle: 'الوثائق المؤرشفة', records: dossier.documents },
    { tableName: 'tblWorkCycles', arabicTitle: 'دورات العمل الميدانية', records: dossier.workCycles },
    { tableName: 'tblLabMoves', arabicTitle: 'حركات المعمل والمخيم', records: dossier.labMoves },
    { tableName: 'tblEndOfService', arabicTitle: 'تسويات نهاية الخدمة', records: dossier.terminations },
    { tableName: 'tblAuditLog', arabicTitle: 'سجل التدقيق المرتبط', records: dossier.auditEntries },
  ];

  for (const b of tableBindings) {
    dataSheets.push(
      extractCanonicalSheet(
        b.tableName,
        b.arabicTitle,
        'Table',
        b.records as Array<Record<string, unknown>>,
        getSchemaFields(b.tableName)
      )
    );
  }

  // 4) Employee-scoped summary queries matching Access Studio query names
  dataSheets.push(
    {
      name: 'qryAttendanceSummary',
      objectType: 'Query',
      arabicTitle: 'ملخص الحضور والانضباط للموظف',
      headers: [
        'EmployeeCode',
        'FullName',
        'TotalRecords',
        'PresentDays',
        'LateDays',
        'AbsentDays',
        'LeaveDays',
        'TotalLateMinutes',
        'TotalOvertimeHours',
        'PunctualityRate',
      ],
      rows: [
        [
          emp.EmployeeCode,
          emp.FullName,
          dossier.attendanceStats.totalRecords,
          dossier.attendanceStats.presentDays,
          dossier.attendanceStats.lateDays,
          dossier.attendanceStats.absentDays,
          dossier.attendanceStats.leaveDays,
          dossier.attendanceStats.totalLateMinutes,
          dossier.attendanceStats.totalOvertimeHours,
          dossier.attendanceStats.punctualityRate,
        ],
      ],
    },
    {
      name: 'qryLeaveBalances',
      objectType: 'Query',
      arabicTitle: 'رصيد الإجازات السنوية للموظف',
      headers: [
        'EmployeeCode',
        'FullName',
        'AnnualLeaveEntitlement',
        'UsedPaidDays',
        'UsedUnpaidDays',
        'PendingDays',
        'RemainingPaidDays',
      ],
      rows: [
        [
          emp.EmployeeCode,
          emp.FullName,
          dossier.leaveSummary.entitlement,
          dossier.leaveSummary.usedPaidDays,
          dossier.leaveSummary.usedUnpaidDays,
          dossier.leaveSummary.pendingDays,
          dossier.leaveSummary.remainingPaidDays,
        ],
      ],
    },
    {
      name: 'qryActiveLoans',
      objectType: 'Query',
      arabicTitle: 'سلف الموظف النشطة والمتبقي',
      headers: [
        'LoanID',
        'EmployeeCode',
        'FullName',
        'TotalAmount',
        'MonthlyInstallment',
        'PaidAmount',
        'RemainingAmount',
        'Status',
      ],
      rows: dossier.loans.map((l) => [
        l.LoanID,
        emp.EmployeeCode,
        emp.FullName,
        l.TotalAmount,
        l.MonthlyInstallment,
        l.PaidAmount,
        Math.max(0, l.TotalAmount - l.PaidAmount),
        l.Status,
      ]),
    },
    {
      name: 'qryAssetsCustody',
      objectType: 'Query',
      arabicTitle: 'العهد المسلمة للموظف',
      headers: [
        'AssetID',
        'EmployeeCode',
        'FullName',
        'AssetName',
        'SerialNo',
        'Category',
        'HandoverDate',
        'ReturnDate',
        'Status',
      ],
      rows: dossier.assets.map((a) => [
        a.AssetID,
        emp.EmployeeCode,
        emp.FullName,
        a.AssetName,
        a.SerialNo,
        a.Category,
        a.HandoverDate,
        a.ReturnDate || '',
        a.Status,
      ]),
    },
    {
      name: 'qryPayrollDetailedSlip',
      objectType: 'Query',
      arabicTitle: 'تفصيل قسائم راتب الموظف',
      headers: [
        'PayrollMonth',
        'EmployeeCode',
        'FullName',
        'BankName',
        'IBAN',
        'BasicSalary',
        'TotalAllowances',
        'BonusesAmount',
        'OvertimePay',
        'TotalDeductions',
        'LoanInstallment',
        'NetSalary',
        'Status',
      ],
      rows: dossier.payrollHistory.map((p) => [
        p.PayrollMonth,
        emp.EmployeeCode,
        emp.FullName,
        dossier.financial.BankName || '',
        dossier.financial.IBAN || '',
        p.BasicSalary,
        p.TotalAllowances,
        p.BonusesAmount,
        p.OvertimePay,
        p.TotalDeductions,
        p.LoanInstallment,
        p.NetSalary,
        p.Status,
      ]),
    }
  );

  // Build Index sheet first
  const indexSheet: AccessWorkbookSheetData = {
    name: 'فهرس_استعلامات_Access',
    objectType: 'Index',
    arabicTitle: `فهرس استعلامات وجداول الموظف (${emp.EmployeeCode})`,
    headers: ['ObjectName (Access)', 'ObjectType', 'ArabicTitle', 'RowsCount', 'FieldsCount'],
    rows: dataSheets.map((s) => [s.name, s.objectType, s.arabicTitle, s.rows.length, s.headers.length]),
  };

  return [indexSheet, ...dataSheets];
}

/**
 * Pure builder: generates a complete Microsoft Access Studio workbook containing:
 *  - Index of all 34 saved Access SQL queries + metadata
 *  - Complete live results for ALL 34 saved Access queries (including qryEmployee360Master & qryAllEmployees360Summary)
 *  - Complete canonical core employee 360 matrix (113 fields with Access field keys)
 *  - Canonical employee-related Access tables (tblEmployees, tblContracts, tblAttendance, tblLeaves, tblPayrollDetails, tblLoans, tblAssets, ...)
 */
export function buildAllAccessQueriesWorkbookSheets(
  db: HRDatabase,
  referenceDate = '2026-12-19',
  includeCanonicalTables = true
): AccessWorkbookSheetData[] {
  const queries = generateAccessQueries();
  const dataSheets: AccessWorkbookSheetData[] = [];

  // 1) All 34 saved Access queries
  for (const q of queries) {
    const preview = previewAccessQuery(db, q.name);
    if (preview) {
      dataSheets.push({
        name: q.name,
        objectType: 'Query',
        arabicTitle: `${q.arabicTitle} (${q.category})`,
        headers: preview.headers,
        rows: preview.rows,
      });
    } else {
      dataSheets.push({
        name: q.name,
        objectType: 'Query',
        arabicTitle: `${q.arabicTitle} (${q.category})`,
        headers: ['SQL_Statement'],
        rows: [[q.sql]],
      });
    }
  }

  // 2) Optionally append canonical Access tables used by individual/collective employee queries
  if (includeCanonicalTables) {
    const coreTables = [
      'tblEmployees',
      'tblEmployeeFinancial',
      'tblEmployeeCompliance',
      'tblContracts',
      'tblAllowances',
      'tblPayrollDetails',
      'tblAttendance',
      'tblLeaves',
      'tblPermissions',
      'tblOvertimeRequests',
      'tblLoans',
      'tblBonuses',
      'tblPenalties',
      'tblDeductions',
      'tblCareRecords',
      'tblAssets',
      'tblQualifications',
      'tblExperience',
      'tblTraining',
      'tblAppraisals',
      'tblDocuments',
      'tblWorkCycles',
      'tblLabMoves',
      'tblEndOfService',
    ];
    for (const tName of coreTables) {
      const schemaDef = SCHEMA_TABLES.find((t) => t.tableName === tName);
      const exported = getExportableTableRows(db, tName);
      const headers =
        exported && exported.headers.length > 0
          ? exported.headers
          : schemaDef
            ? schemaDef.fields.map((f) => f.name)
            : [];
      dataSheets.push({
        name: tName,
        objectType: 'Table',
        arabicTitle: schemaDef?.arabicTitle ?? tName,
        headers,
        rows: exported?.rows ?? [],
      });
    }
  }

  // 3) Full 113-column Access-keyed collective matrix sheet
  const matrix = buildAllEmployees360Matrix(db, referenceDate);
  const matrixHeaders = matrix.length > 0 ? Object.keys(matrix[0]) : [];
  dataSheets.unshift({
    name: 'qryAllEmp360_Full',
    objectType: 'Query',
    arabicTitle: 'المصفوفة الشاملة لجميع الموظفين (114 حقلاً شاملة EmployeeID)',
    headers: matrixHeaders,
    rows: matrix.map((r) => toPrimitiveRow(r as unknown as Record<string, unknown>, matrixHeaders)),
  });

  // 4) Index sheet documenting every query & table
  const indexSheet: AccessWorkbookSheetData = {
    name: 'فهرس_استعلامات_Access',
    objectType: 'Index',
    arabicTitle: 'فهرس كافة الاستعلامات والجداول المتوافقة مع أستوديو Microsoft Access',
    headers: ['ObjectName (Access)', 'ObjectType', 'ArabicTitle', 'RowsCount', 'FieldsCount'],
    rows: dataSheets.map((s) => [s.name, s.objectType, s.arabicTitle, s.rows.length, s.headers.length]),
  };

  return [indexSheet, ...dataSheets];
}

function writeAccessWorkbook(sheets: AccessWorkbookSheetData[], fileName: string): {
  sheetsCount: number;
  totalRows: number;
} {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  let totalRows = 0;

  for (const s of sheets) {
    const aoa: Array<Array<string | number | boolean>> =
      s.headers.length > 0 ? [s.headers, ...s.rows] : [['لا توجد سجلات']];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    setRtlSheet(ws);
    ws['!cols'] = autoFitColumns(
      s.headers.length > 0 ? s.headers : ['الحالة'],
      s.rows
    );
    const sheetName = safeUniqueSheetName(s.name, used);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    totalRows += s.rows.length;
  }

  XLSX.writeFile(wb, fileName);
  return { sheetsCount: sheets.length, totalRows };
}

/** تصدير استعلامات وجداول موظف واحد في ملف Excel مطابق لهيكل أستوديو Microsoft Access */
export function exportEmployeeAccessQueriesExcel(
  db: HRDatabase,
  employeeId: number,
  referenceDate = '2026-12-19'
): { sheetsCount: number; totalRows: number } | null {
  const emp = db.employees.find((e) => e.EmployeeID === employeeId);
  if (!emp) return null;
  const sheets = buildEmployeeAccessQueryWorkbookSheets(db, employeeId, referenceDate);
  const stamp = new Date().toISOString().slice(0, 10);
  return writeAccessWorkbook(
    sheets,
    `LabHR_Access_EmpQueries_${emp.EmployeeCode}_${stamp}.xlsx`
  );
}

/** تصدير كافة استعلامات الموظفين الفردية والجماعية (34 استعلاماً + جداول Access المعتمدة) في ملف Excel واحد */
export function exportAllAccessQueriesExcel(
  db: HRDatabase,
  referenceDate = '2026-12-19',
  includeCanonicalTables = true
): { sheetsCount: number; totalRows: number; queriesCount: number } {
  const sheets = buildAllAccessQueriesWorkbookSheets(db, referenceDate, includeCanonicalTables);
  const stamp = new Date().toISOString().slice(0, 10);
  const res = writeAccessWorkbook(
    sheets,
    `LabHR_Access_AllQueries_Workbook_${stamp}.xlsx`
  );
  return { ...res, queriesCount: generateAccessQueries().length };
}
