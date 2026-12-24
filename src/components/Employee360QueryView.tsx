import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HardHat,
  Printer,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import {
  ALL_EMPLOYEES_360_COLUMNS,
  buildAllEmployees360Matrix,
  buildEmployee360Dossier,
  exportAllEmployees360Workbook,
  exportEmployee360Workbook,
  MATRIX_COLUMN_GROUPS,
  type AllEmployees360Row,
  type MatrixColumnGroup,
} from '../utils/employee360';
import {
  exportAllAccessQueriesExcel,
  exportEmployeeAccessQueriesExcel,
} from '../utils/accessQueryExcel';
import { exportRowsToCsv, formatCurrency } from '../utils/hrEngine';
import { EmployeeComprehensivePrintSheet } from './EmployeeComprehensivePrintSheet';

interface Employee360QueryViewProps {
  db: HRDatabase;
  initialEmployeeId?: number;
  onOpenEmployee: (employeeId: number) => void;
  onNotify: (type: 'success' | 'info' | 'error', text: string) => void;
}

type Mode = 'single' | 'all';
type DossierSection =
  | 'all'
  | 'core'
  | 'financial'
  | 'attendance'
  | 'fieldops'
  | 'development'
  | 'erp_audit';

function StatusBadge({ label, tone }: { label: string; tone: 'emerald' | 'amber' | 'red' | 'slate' | 'indigo' }) {
  const cls =
    tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : tone === 'red'
          ? 'bg-red-50 text-red-700 border-red-200'
          : tone === 'indigo'
            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
            : 'bg-slate-100 text-slate-700 border-slate-200';
  return <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border whitespace-nowrap ${cls}`}>{label}</span>;
}

function KVGrid({ items }: { items: Array<{ label: string; value: string | number; ltr?: boolean }> }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden">
      {items.map((it) => (
        <div key={it.label} className="bg-white px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500">{it.label}</div>
          <div className={`text-xs font-semibold text-slate-900 mt-0.5 break-words ${it.ltr ? 'mono-num text-right' : ''}`} dir={it.ltr ? 'ltr' : 'rtl'}>
            {it.value === '' || it.value === null || it.value === undefined ? '—' : it.value}
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionCard({
  title,
  count,
  icon: Icon,
  children,
}: {
  title: string;
  count?: number;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden break-inside-avoid">
      <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-teal-700" />
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        {count !== undefined && (
          <span className="text-[11px] font-semibold text-slate-600 tabular-nums">{count} سجل</span>
        )}
      </div>
      <div className="p-4 space-y-4">{children}</div>
    </section>
  );
}

function EmptyNote({ text }: { text: string }) {
  return <div className="py-3 text-xs text-slate-400 text-center border border-dashed border-slate-200 rounded-md">{text}</div>;
}

export function Employee360QueryView({
  db,
  initialEmployeeId,
  onOpenEmployee,
  onNotify,
}: Employee360QueryViewProps) {
  const [mode, setMode] = useState<Mode>('single');
  const [selectedEmpId, setSelectedEmpId] = useState<number>(
    () => initialEmployeeId ?? db.employees[0]?.EmployeeID ?? 1
  );
  const [section, setSection] = useState<DossierSection>('all');
  const [dossierSearch, setDossierSearch] = useState('');
  const [printPreview, setPrintPreview] = useState<{ open: boolean; batchAll: boolean }>({
    open: false,
    batchAll: false,
  });

  // All-Employees filters
  const [allSearch, setAllSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [empTypeFilter, setEmpTypeFilter] = useState('all');
  const [natFilter, setNatFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [onlyLoans, setOnlyLoans] = useState(false);
  const [activeGroups, setActiveGroups] = useState<MatrixColumnGroup[]>([
    'identity',
    'org',
    'payroll',
    'attendance',
    'leaves',
    'rewards',
  ]);

  const cur = db.settings.Currency;
  const leaveTypeMap = useMemo(
    () => new Map(db.leaveTypes.map((t) => [t.LeaveTypeID, t.TypeName])),
    [db.leaveTypes]
  );

  const empIndex = db.employees.findIndex((e) => e.EmployeeID === selectedEmpId);
  const dossier = useMemo(
    () => buildEmployee360Dossier(db, selectedEmpId),
    [db, selectedEmpId]
  );

  const allMatrixRows = useMemo(() => buildAllEmployees360Matrix(db), [db]);

  const uniqueNationalities = useMemo(
    () => Array.from(new Set(db.employees.map((e) => e.Nationality).filter(Boolean))),
    [db.employees]
  );
  const uniqueBranches = useMemo(
    () => Array.from(new Set(db.employees.map((e) => e.Branch).filter(Boolean))),
    [db.employees]
  );

  const filteredAllRows = useMemo(() => {
    const q = allSearch.trim().toLowerCase();
    return allMatrixRows.filter((row) => {
      if (deptFilter !== 'all') {
        const emp = db.employees.find((e) => e.EmployeeID === row.EmployeeID);
        if (String(emp?.DepartmentID) !== deptFilter) return false;
      }
      if (statusFilter !== 'all' && row.Status !== statusFilter) return false;
      if (empTypeFilter !== 'all' && row.EmploymentType !== empTypeFilter) return false;
      if (natFilter !== 'all' && row.Nationality !== natFilter) return false;
      if (branchFilter !== 'all' && row.Branch !== branchFilter) return false;
      if (onlyAlerts && row.ComplianceAlertsCount === 0) return false;
      if (onlyLoans && row.LoansRemaining <= 0) return false;
      if (q) {
        const match = Object.values(row).some((val) => String(val).toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [allMatrixRows, allSearch, deptFilter, statusFilter, empTypeFilter, natFilter, branchFilter, onlyAlerts, onlyLoans, db.employees]);

  const visibleColumns = useMemo(() => {
    const groupSet = new Set(activeGroups);
    return ALL_EMPLOYEES_360_COLUMNS.filter(
      (col) => col.key === 'EmployeeCode' || col.key === 'FullName' || groupSet.has(col.group)
    );
  }, [activeGroups]);

  const matrixTotals = useMemo(() => {
    const sums: Partial<Record<keyof AllEmployees360Row, number>> = {};
    for (const col of visibleColumns) {
      if (!col.numeric || col.key === 'AgeYears') continue;
      if (col.percent || col.key === 'AvgAppraisalScore') {
        const vals = filteredAllRows.map((r) => Number(r[col.key]) || 0);
        sums[col.key] =
          vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
      } else {
        sums[col.key] =
          Math.round(filteredAllRows.reduce((s, r) => s + (Number(r[col.key]) || 0), 0) * 100) / 100;
      }
    }
    return sums;
  }, [filteredAllRows, visibleColumns]);

  const toggleGroup = (g: MatrixColumnGroup) => {
    setActiveGroups((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
  };

  const matchQ = (...vals: Array<string | number | null | undefined>) => {
    const q = dossierSearch.trim().toLowerCase();
    if (!q) return true;
    return vals.some((v) => String(v ?? '').toLowerCase().includes(q));
  };

  const handleExportSingleExcel = () => {
    if (!dossier) return;
    exportEmployee360Workbook(db, dossier);
    onNotify('success', `تم تصدير مصنف Excel الشامل للموظف "${dossier.employee.FullName}" (${dossier.kpi.totalLinkedRecords} سجلاً مرتبطاً).`);
  };

  const handleExportSingleCsv = () => {
    if (!dossier) return;
    const row = allMatrixRows.find((r) => r.EmployeeID === dossier.employee.EmployeeID);
    if (!row) return;
    const headers = ALL_EMPLOYEES_360_COLUMNS.map((c) => c.label);
    const data = [ALL_EMPLOYEES_360_COLUMNS.map((c) => row[c.key])];
    exportRowsToCsv(`استعلام_موظف_360_${dossier.employee.EmployeeCode}.csv`, headers, data);
    onNotify('success', 'تم تصدير بيانات الموظف الشاملة بصيغة CSV.');
  };

  const handleExportAllExcel = () => {
    exportAllEmployees360Workbook(db, filteredAllRows, ALL_EMPLOYEES_360_COLUMNS);
    onNotify('success', `تم تصدير المصنف الشامل لجميع الموظفين (${filteredAllRows.length} موظفاً × ${ALL_EMPLOYEES_360_COLUMNS.length} حقلاً مع كافة الأوراق التفصيلية).`);
  };

  const handleExportAllCsv = () => {
    const headers = visibleColumns.map((c) => c.label);
    const data = filteredAllRows.map((r) => visibleColumns.map((c) => r[c.key]));
    exportRowsToCsv(`استعلام_الموظفين_الشامل_360_${db.settings.ActivePayrollMonth}.csv`, headers, data);
    onNotify('success', `تم تصدير ${filteredAllRows.length} صفاً و${visibleColumns.length} عموداً بصيغة CSV.`);
  };

  const handleExportSingleAccessExcel = () => {
    if (!dossier) return;
    const res = exportEmployeeAccessQueriesExcel(db, dossier.employee.EmployeeID);
    if (!res) return;
    onNotify(
      'success',
      `تم تصدير استعلامات وجداول الموظف "${dossier.employee.FullName}" المتوافقة مع أستوديو Microsoft Access (${res.sheetsCount} ورقة · ${res.totalRows} سجل).`
    );
  };

  const handleExportAllAccessExcel = () => {
    const res = exportAllAccessQueriesExcel(db);
    onNotify(
      'success',
      `تم تصدير كافة استعلامات الموظفين الفردية والجماعية (${res.queriesCount} استعلاماً + جداول Access · ${res.sheetsCount} ورقة · ${res.totalRows} صف).`
    );
  };

  const jumpToSingle = (empId: number) => {
    setSelectedEmpId(empId);
    setMode('single');
    setSection('all');
  };

  const showSec = (key: DossierSection) => section === 'all' || section === key;

  return (
    <div className="space-y-4">
      {/* Mode Switch + Actions */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between no-print">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md shrink-0 w-fit">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded whitespace-nowrap transition-colors ${
              mode === 'single' ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            ملف واستعلام موظف واحد (360°)
          </button>
          <button
            type="button"
            onClick={() => setMode('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded whitespace-nowrap transition-colors ${
              mode === 'all' ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            استعلام وتقرير جميع الموظفين ({db.employees.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'single' ? (
            <>
              <button
                type="button"
                onClick={handleExportSingleAccessExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel (هيكل Access للموظف)
              </button>
              <button
                type="button"
                onClick={handleExportSingleExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                تصدير مصنف Excel الشامل
              </button>
              <button
                type="button"
                onClick={handleExportSingleCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => setPrintPreview({ open: true, batchAll: false })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                طباعة / PDF شامل (A4)
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleExportAllAccessExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                تصدير كافة الاستعلامات (هيكل Access)
              </button>
              <button
                type="button"
                onClick={handleExportAllExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                تصدير Excel كامل ({ALL_EMPLOYEES_360_COLUMNS.length} حقلاً)
              </button>
              <button
                type="button"
                onClick={handleExportAllCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => setPrintPreview({ open: true, batchAll: true })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                طباعة / PDF الكل (A4)
              </button>
            </>
          )}
        </div>
      </div>

      {/* ==================== SINGLE EMPLOYEE 360° DOSSIER ==================== */}
      {mode === 'single' && dossier && (
        <div className="space-y-4">
          {/* Employee Picker & Cross-Module Search */}
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center gap-3 no-print">
            <div className="flex items-center gap-2 flex-1 min-w-[260px]">
              <button
                type="button"
                aria-label="الموظف السابق"
                disabled={empIndex <= 0}
                onClick={() => empIndex > 0 && setSelectedEmpId(db.employees[empIndex - 1].EmployeeID)}
                className="p-2 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <select
                aria-label="اختيار الموظف"
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(Number(e.target.value))}
                className="flex-1 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white"
              >
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.EmployeeCode} — {e.FullName} ({e.Status})
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="الموظف التالي"
                disabled={empIndex >= db.employees.length - 1}
                onClick={() =>
                  empIndex < db.employees.length - 1 &&
                  setSelectedEmpId(db.employees[empIndex + 1].EmployeeID)
                }
                className="p-2 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dossierSearch}
                onChange={(e) => setDossierSearch(e.target.value)}
                placeholder="بحث داخل جميع سجلات الموظف المرتبطة..."
                className="w-full pr-9 pl-3 py-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <button
              type="button"
              onClick={() => onOpenEmployee(dossier.employee.EmployeeID)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-teal-700 text-teal-800 hover:bg-teal-50 rounded-md whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              تحرير ملف الموظف
            </button>
          </div>

          {/* Official Dossier Header Card */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-5 bg-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {dossier.employee.Photo ? (
                  <img
                    src={dossier.employee.Photo}
                    alt={dossier.employee.FullName}
                    className="w-16 h-16 rounded-lg object-cover border-2 border-teal-400/60"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-teal-700/60 border border-teal-400/40 flex items-center justify-center text-xl font-bold">
                    {dossier.employee.FullName.slice(0, 1)}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span dir="ltr" className="mono-num text-xs px-2 py-0.5 bg-teal-600/30 border border-teal-400/40 rounded text-teal-100">
                      {dossier.employee.EmployeeCode}
                    </span>
                    <span className="text-xs px-2 py-0.5 bg-white/10 rounded text-slate-200">
                      {dossier.employee.Status}
                    </span>
                    <span className="text-xs text-slate-300">{dossier.kpi.totalLinkedRecords} سجلاً مرتبطاً عبر النظام</span>
                  </div>
                  <h2 className="text-xl font-bold mt-1">{dossier.employee.FullName}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {dossier.position?.PositionName ?? '—'} · {dossier.department?.DepartmentName ?? '—'} · {dossier.employee.Branch}
                  </p>
                </div>
              </div>
              <div className="text-xs text-slate-300 md:text-left space-y-1">
                <div>{db.settings.CompanyName}</div>
                <div>شهر المسير النشط: <span dir="ltr" className="mono-num text-white">{db.settings.ActivePayrollMonth}</span></div>
                <div>تاريخ التعيين: <span dir="ltr" className="mono-num text-white">{dossier.employee.HireDate}</span> ({dossier.kpi.yearsOfService} سنة)</div>
              </div>
            </div>

            {/* 8 KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 divide-x divide-x-reverse divide-y sm:divide-y-0 divide-slate-200 border-b border-slate-200">
              {[
                { label: 'الراتب الأساسي', val: formatCurrency(dossier.financial.BasicSalary, cur), cls: 'text-slate-900' },
                { label: 'صافي الشهر النشط', val: formatCurrency(dossier.activePayroll.NetSalary, cur), cls: 'text-emerald-700' },
                { label: 'إجمالي البدلات', val: formatCurrency(dossier.kpi.totalAllowances, cur), cls: 'text-slate-900' },
                { label: 'المتبقي من السلف', val: formatCurrency(dossier.kpi.loansRemaining, cur), cls: dossier.kpi.loansRemaining > 0 ? 'text-amber-700' : 'text-slate-600' },
                { label: 'رصيد الإجازة', val: `${dossier.leaveSummary.remainingPaidDays} يوم`, cls: 'text-teal-700' },
                { label: 'الانضباط بالحضور', val: `${dossier.attendanceStats.punctualityRate}%`, cls: dossier.attendanceStats.punctualityRate >= 80 ? 'text-emerald-700' : 'text-amber-700' },
                { label: 'متوسط التقييم', val: dossier.kpi.avgAppraisalScore !== null ? `${dossier.kpi.avgAppraisalScore}/100` : '—', cls: 'text-indigo-700' },
                { label: 'تنبيهات الامتثال', val: String(dossier.complianceAlerts.length), cls: dossier.complianceAlerts.length > 0 ? 'text-red-700' : 'text-emerald-700' },
              ].map((k) => (
                <div key={k.label} className="px-3 py-3 text-center">
                  <div className="text-[10px] text-slate-500 font-medium">{k.label}</div>
                  <div className={`text-xs font-bold tabular-nums mt-1 ${k.cls}`}>{k.val}</div>
                </div>
              ))}
            </div>

            {/* Section jump pills */}
            <div className="px-4 py-2.5 bg-slate-50 flex flex-wrap items-center gap-1.5 no-print">
              {(
                [
                  ['all', 'عرض الكل (شامل 100%)'],
                  ['core', 'الأساسية والهيكل'],
                  ['financial', 'المالية والرواتب والسلف'],
                  ['attendance', 'الحضور والإجازات والمأذونيات'],
                  ['fieldops', 'المشاريع والدورات والمعمل'],
                  ['development', 'التدريب والتقييم والوثائق والعهد'],
                  ['erp_audit', 'الربط المالي ERP والتدقيق'],
                ] as Array<[DossierSection, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    section === id
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Core + Financial + Compliance + Org */}
          {showSec('core') && (
            <SectionCard title="1. البيانات الأساسية والشخصية والهيكل التنظيمي (tblEmployees + 1:1)" icon={UserCheck}>
              <KVGrid
                items={[
                  { label: 'الرمز الوظيفي', value: dossier.employee.EmployeeCode, ltr: true },
                  { label: 'رقم البصمة', value: dossier.employee.FingerprintID, ltr: true },
                  { label: 'الاسم الكامل', value: dossier.employee.FullName },
                  { label: 'الحالة الوظيفية', value: `${dossier.employee.Status} (${dossier.employee.IsActive ? 'نشط' : 'غير نشط'})` },
                  { label: 'رقم الهوية', value: dossier.employee.NationalID, ltr: true },
                  { label: 'انتهاء الهوية', value: dossier.employee.IDExpiryDate, ltr: true },
                  { label: 'الجنسية', value: dossier.employee.Nationality },
                  { label: 'الجنس / الحالة الاجتماعية', value: `${dossier.employee.Gender} · ${dossier.employee.MaritalStatus}` },
                  { label: 'تاريخ الميلاد / العمر', value: `${dossier.employee.BirthDate} (${dossier.kpi.ageYears ?? '—'} سنة)` },
                  { label: 'عدد المعالين', value: dossier.employee.DependentsCount },
                  { label: 'الجوال', value: dossier.employee.Mobile, ltr: true },
                  { label: 'بريد العمل', value: dossier.employee.WorkEmail, ltr: true },
                  { label: 'العنوان', value: dossier.employee.Address },
                  { label: 'جهة الطوارئ', value: `${dossier.employee.EmergencyContactName} (${dossier.employee.EmergencyContactRelation})` },
                  { label: 'جوال الطوارئ', value: dossier.employee.EmergencyContactPhone, ltr: true },
                  { label: 'الإدارة / رمز الإدارة', value: `${dossier.department?.DepartmentName ?? '—'} (${dossier.department?.DepartmentCode ?? '—'})` },
                  { label: 'الوظيفة / الدرجة', value: `${dossier.position?.PositionName ?? '—'} (${dossier.position?.JobGrade ?? '—'})` },
                  { label: 'المدير المباشر', value: dossier.directManager?.FullName ?? 'الإدارة العليا' },
                  { label: 'المرؤوسون المباشرون', value: dossier.subordinates.length ? dossier.subordinates.map((s) => s.FullName).join('، ') : 'لا يوجد' },
                  { label: 'نوع التوظيف / الفئة', value: `${dossier.employee.EmploymentType} · ${dossier.employee.EmployeeCategory}` },
                  { label: 'الفرع / موقع العمل', value: `${dossier.employee.Branch} — ${dossier.employee.WorkLocation}` },
                  { label: 'تاريخ التعيين / سنوات الخدمة', value: `${dossier.employee.HireDate} (${dossier.kpi.yearsOfService} سنة)` },
                  { label: 'نهاية التجربة / التثبيت', value: `${dossier.employee.ProbationEndDate || '—'} / ${dossier.employee.ConfirmationDate || '—'}` },
                  { label: 'مصدر التوظيف / التقديم', value: `${dossier.employee.RecruitmentSource || '—'} (${dossier.employee.ApplicationDate || '—'})` },
                  { label: 'أعلى مؤهل / التخصص', value: `${dossier.employee.HighestQualification} — ${dossier.employee.Specialization}` },
                  { label: 'المهارات', value: dossier.employee.Skills || '—' },
                  { label: 'ملاحظات عامة', value: dossier.employee.Notes || '—' },
                  { label: 'تاريخ نهاية الخدمة / السبب', value: dossier.employee.TerminationDate ? `${dossier.employee.TerminationDate} (${dossier.employee.TerminationReason})` : 'على رأس العمل' },
                ]}
              />
              {dossier.complianceAlerts.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-md p-3 flex flex-wrap items-center gap-2 text-xs text-red-800">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span className="font-bold">تنبيهات امتثال نشطة:</span>
                  {dossier.complianceAlerts.map((al) => (
                    <span key={al.id} className="px-2 py-0.5 bg-white border border-red-200 rounded">
                      {al.category} ({al.expiryDate} — {al.severity})
                    </span>
                  ))}
                </div>
              )}
            </SectionCard>
          )}

          {/* 2. Financial, Payroll, Contracts, Allowances, Bonuses, Penalties, Deductions, Loans, Care */}
          {showSec('financial') && (
            <SectionCard
              title="2. البيانات المالية والبنكية والعقود والبدلات ومسير الرواتب والسلف والرعاية"
              count={
                dossier.contracts.length +
                dossier.allowances.length +
                dossier.payrollHistory.length +
                dossier.bonuses.length +
                dossier.penalties.length +
                dossier.deductions.length +
                dossier.loans.length +
                dossier.careRecords.length
              }
              icon={Wallet}
            >
              <KVGrid
                items={[
                  { label: 'الراتب الأساسي', value: formatCurrency(dossier.financial.BasicSalary, cur) },
                  { label: 'الرصيد السنوي للإجازة', value: `${dossier.financial.AnnualLeaveEntitlement} يوم` },
                  { label: 'البنك', value: dossier.financial.BankName || '—' },
                  { label: 'رقم الآيبان (IBAN)', value: dossier.financial.IBAN || '—', ltr: true },
                  { label: 'طريقة الصرف', value: dossier.financial.PaymentMethod },
                  { label: 'مركز التكلفة', value: dossier.financial.CostCenter || '—' },
                  { label: 'رقم التأمين الصحي', value: dossier.financial.HealthInsuranceNo || '—', ltr: true },
                  { label: 'إجمالي الرعاية (منفصلة عن المسير)', value: formatCurrency(dossier.kpi.careTotal, cur) },
                ]}
              />

              {/* Active Payroll Slip Snapshot */}
              <div className="border border-emerald-200 bg-emerald-50/40 rounded-md p-3">
                <div className="text-xs font-bold text-emerald-900 mb-2">
                  ملخص مسير راتب الشهر النشط ({dossier.activePayroll.PayrollMonth}) — الحالة: {dossier.activePayroll.Status}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs tabular-nums">
                  <div><span className="text-slate-500 block">الأساسي</span><strong>{formatCurrency(dossier.activePayroll.BasicSalary, cur)}</strong></div>
                  <div><span className="text-slate-500 block">البدلات</span><strong>{formatCurrency(dossier.activePayroll.TotalAllowances, cur)}</strong></div>
                  <div><span className="text-slate-500 block">المكافآت</span><strong>{formatCurrency(dossier.activePayroll.BonusesAmount, cur)}</strong></div>
                  <div><span className="text-slate-500 block">أيام الغياب</span><strong>{dossier.activePayroll.AbsenceDays} يوم</strong></div>
                  <div><span className="text-slate-500 block">إجمالي الاستقطاعات</span><strong className="text-red-700">{formatCurrency(dossier.activePayroll.TotalDeductions, cur)}</strong></div>
                  <div><span className="text-slate-500 block">صافي الراتب</span><strong className="text-emerald-800">{formatCurrency(dossier.activePayroll.NetSalary, cur)}</strong></div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">العقود ({dossier.contracts.length})</h4>
                  {dossier.contracts.length === 0 ? <EmptyNote text="لا توجد عقود مسجلة" /> : (
                    <div className="overflow-x-auto border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">رقم العقد</th><th className="p-2">النوع</th><th className="p-2">الفترة</th><th className="p-2">الأساسي</th><th className="p-2">الحالة</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.contracts.filter((c) => matchQ(c.ContractNo, c.ContractType, c.Status)).map((c) => (
                            <tr key={c.ContractID}>
                              <td className="p-2 whitespace-nowrap"><span dir="ltr" className="mono-num font-bold">{c.ContractNo}</span></td>
                              <td className="p-2">{c.ContractType}</td>
                              <td className="p-2 whitespace-nowrap mono-num text-[11px]">{c.StartDate} → {c.EndDate}</td>
                              <td className="p-2 tabular-nums whitespace-nowrap">{formatCurrency(c.BasicSalary, cur)}</td>
                              <td className="p-2"><StatusBadge label={c.Status} tone={c.Status === 'ساري' ? 'emerald' : 'slate'} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">البدلات ({dossier.allowances.length})</h4>
                  {dossier.allowances.length === 0 ? <EmptyNote text="لا توجد بدلات مسجلة" /> : (
                    <div className="overflow-x-auto border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">النوع</th><th className="p-2">المبلغ</th><th className="p-2">الطبيعة</th><th className="p-2">تاريخ السريان</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.allowances.filter((a) => matchQ(a.AllowanceType, a.Notes)).map((a) => (
                            <tr key={a.AllowanceID}>
                              <td className="p-2 font-semibold">{a.AllowanceType}</td>
                              <td className="p-2 tabular-nums whitespace-nowrap">{formatCurrency(a.Amount, cur)}</td>
                              <td className="p-2">{a.IsFixed ? 'ثابت شهري' : 'متغير'}</td>
                              <td className="p-2 mono-num whitespace-nowrap">{a.EffectiveDate}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">
                    المكافآت والجزاءات والخصوم المخصصة ({dossier.bonuses.length + dossier.penalties.length + dossier.deductions.length})
                  </h4>
                  {dossier.bonuses.length + dossier.penalties.length + dossier.deductions.length === 0 ? (
                    <EmptyNote text="لا توجد مكافآت أو جزاءات أو خصوم مسجلة" />
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">الفئة</th><th className="p-2">التفصيل</th><th className="p-2">الشهر</th><th className="p-2">المبلغ</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.bonuses.filter((b) => matchQ(b.BonusType, b.Reason, b.Month)).map((b) => (
                            <tr key={`b-${b.BonusID}`}><td className="p-2"><StatusBadge label="مكافأة" tone="emerald" /></td><td className="p-2">{b.BonusType} — {b.Reason}</td><td className="p-2 mono-num">{b.Month}</td><td className="p-2 text-emerald-700 font-bold tabular-nums whitespace-nowrap">+{formatCurrency(b.Amount, cur)}</td></tr>
                          ))}
                          {dossier.penalties.filter((p) => matchQ(p.PenaltyType, p.Reason, p.Month)).map((p) => (
                            <tr key={`p-${p.PenaltyID}`}><td className="p-2"><StatusBadge label="جزاء" tone="red" /></td><td className="p-2">{p.PenaltyType} — {p.Reason}</td><td className="p-2 mono-num">{p.Month}</td><td className="p-2 text-red-700 font-bold tabular-nums whitespace-nowrap">-{formatCurrency(p.Amount, cur)}</td></tr>
                          ))}
                          {dossier.deductions.filter((x) => matchQ(x.DeductionTypeName, x.Reason, x.Month)).map((x) => (
                            <tr key={`d-${x.DeductionID}`}><td className="p-2"><StatusBadge label={x.IsRecurring ? 'خصم متكرر' : 'خصم'} tone="amber" /></td><td className="p-2">{x.DeductionTypeName} — {x.Reason}</td><td className="p-2 mono-num">{x.IsRecurring ? 'كل شهر' : x.Month}</td><td className="p-2 text-amber-800 font-bold tabular-nums whitespace-nowrap">-{formatCurrency(x.ComputedAmount, cur)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">
                    السلف والرعاية الاجتماعية ({dossier.loans.length + dossier.careRecords.length})
                  </h4>
                  {dossier.loans.length + dossier.careRecords.length === 0 ? (
                    <EmptyNote text="لا توجد سلف أو سجلات رعاية" />
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">البند</th><th className="p-2">البيان</th><th className="p-2">المبلغ</th><th className="p-2">الحالة</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.loans.map((l) => (
                            <tr key={`ln-${l.LoanID}`}>
                              <td className="p-2"><StatusBadge label="سلفة" tone="indigo" /></td>
                              <td className="p-2">{l.Reason} (متبقي {formatCurrency(l.TotalAmount - l.PaidAmount, cur)})</td>
                              <td className="p-2 tabular-nums whitespace-nowrap">{formatCurrency(l.TotalAmount, cur)}</td>
                              <td className="p-2"><StatusBadge label={l.Status} tone={l.Status === 'نشطة' ? 'amber' : 'emerald'} /></td>
                            </tr>
                          ))}
                          {dossier.careRecords.map((c) => (
                            <tr key={`cr-${c.CareID}`}>
                              <td className="p-2"><StatusBadge label={`رعاية (${c.CareType})`} tone="slate" /></td>
                              <td className="p-2">{c.Provider} — {c.CareDate}</td>
                              <td className="p-2 tabular-nums whitespace-nowrap">{formatCurrency(c.Amount, cur)}</td>
                              <td className="p-2"><StatusBadge label={c.Status} tone="emerald" /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>
          )}

          {/* 3. Attendance, Leaves & Permissions */}
          {showSec('attendance') && (
            <SectionCard
              title="3. الحضور والانضباط والإجازات والمأذونيات"
              count={
                dossier.attendance.length +
                dossier.leaveRequests.length +
                dossier.permissions.length
              }
              icon={Clock}
            >
              <KVGrid
                items={[
                  { label: 'إجمالي سجلات البصمة', value: dossier.attendanceStats.totalRecords },
                  { label: 'حاضر / متأخر / غائب / إجازة', value: `${dossier.attendanceStats.presentDays} / ${dossier.attendanceStats.lateDays} / ${dossier.attendanceStats.absentDays} / ${dossier.attendanceStats.leaveDays}` },
                  { label: 'أيام حالة التأخر', value: `${dossier.attendanceStats.lateDays} يوم` },
                  { label: 'نسبة الالتزام بالدوام', value: `${dossier.attendanceStats.punctualityRate}%` },
                  { label: 'استحقاق الإجازة السنوية', value: `${dossier.leaveSummary.entitlement} يوم` },
                  { label: 'مستهلك مدفوع / بدون راتب', value: `${dossier.leaveSummary.usedPaidDays} / ${dossier.leaveSummary.usedUnpaidDays} يوم` },
                  { label: 'المتبقي من الرصيد', value: `${dossier.leaveSummary.remainingPaidDays} يوم` },
                  { label: 'عدد المأذونيات', value: dossier.permissions.length },
                ]}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">سجل الحضور والانصراف ({dossier.attendance.length})</h4>
                  {dossier.attendance.length === 0 ? <EmptyNote text="لا توجد سجلات حضور" /> : (
                    <div className="overflow-x-auto max-h-60 border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr><th className="p-2">التاريخ</th><th className="p-2">الدخول/الخروج</th><th className="p-2">الحالة</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.attendance.filter((a) => matchQ(a.AttendanceDate, a.Status, a.Notes)).map((a) => (
                            <tr key={a.AttendanceID}>
                              <td className="p-2 mono-num whitespace-nowrap">{a.AttendanceDate}</td>
                              <td className="p-2 mono-num whitespace-nowrap">{a.CheckIn || '—'} - {a.CheckOut || '—'}</td>
                              <td className="p-2"><StatusBadge label={a.Status} tone={a.Status === 'حاضر' ? 'emerald' : a.Status === 'متأخر' ? 'amber' : a.Status === 'غائب' ? 'red' : 'slate'} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">الإجازات والمأذونيات ({dossier.leaveRequests.length + dossier.permissions.length})</h4>
                  {dossier.leaveRequests.length + dossier.permissions.length === 0 ? <EmptyNote text="لا توجد طلبات مسجلة" /> : (
                    <div className="overflow-x-auto max-h-60 border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr><th className="p-2">النوع</th><th className="p-2">التاريخ / المدة</th><th className="p-2">السبب</th><th className="p-2">الحالة</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.leaveRequests.filter((l) => matchQ(l.Reason, l.Status, l.StartDate)).map((l) => (
                            <tr key={`lv-${l.LeaveID}`}>
                              <td className="p-2 font-semibold">{leaveTypeMap.get(l.LeaveTypeID) ?? 'إجازة'}</td>
                              <td className="p-2 whitespace-nowrap"><span dir="ltr" className="mono-num text-[11px]">{l.StartDate}</span> ← <span dir="ltr" className="mono-num text-[11px]">{l.EndDate}</span> ({l.DaysCount} ي)</td>
                              <td className="p-2">{l.Reason}</td>
                              <td className="p-2"><StatusBadge label={l.Status} tone={l.Status === 'معتمد' ? 'emerald' : l.Status === 'مرفوض' ? 'red' : 'amber'} /></td>
                            </tr>
                          ))}
                          {dossier.permissions.filter((p) => matchQ(p.PermissionType, p.Reason, p.PermissionDate)).map((p) => (
                            <tr key={`pr-${p.PermissionID}`}>
                              <td className="p-2 font-semibold">مأذونية ({p.PermissionType})</td>
                              <td className="p-2 whitespace-nowrap mono-num text-[11px]">{p.PermissionDate} ({p.FromTime ? `${p.FromTime}-${p.ToTime}` : '—'})</td>
                              <td className="p-2">{p.Reason}</td>
                              <td className="p-2"><StatusBadge label={p.Status} tone={p.Status === 'معتمد' ? 'emerald' : p.Status === 'مرفوض' ? 'red' : 'amber'} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>
          )}

          {/* 4. Projects, Sites, Work Cycles, Lab Moves */}
          {showSec('fieldops') && (
            <SectionCard
              title="4. المشاريع والمواقع الميدانية ودورات العمل وحركات المعمل"
              count={
                dossier.projectsManaged.length +
                dossier.sitesSupervised.length +
                dossier.workCycles.length +
                dossier.labMoves.length
              }
              icon={HardHat}
            >
              {dossier.projectsManaged.length +
                dossier.sitesSupervised.length +
                dossier.workCycles.length +
                dossier.labMoves.length === 0 ? (
                <EmptyNote text="لا توجد مشاريع أو مواقع أو دورات عمل أو حركات معمل مرتبطة بهذا الموظف." />
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr><th className="p-2">الوحدة</th><th className="p-2">الرمز</th><th className="p-2">الاسم / الوصف</th><th className="p-2">الفترة / المدة</th><th className="p-2">الحالة</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dossier.projectsManaged.map((p) => (
                        <tr key={`prj-${p.ProjectID}`}><td className="p-2"><StatusBadge label="مدير مشروع" tone="indigo" /></td><td className="p-2 mono-num">{p.ProjectCode}</td><td className="p-2 font-semibold">{p.ProjectName}</td><td className="p-2 whitespace-nowrap tabular-nums">ميزانية: {formatCurrency(p.ApprovedBudget, cur)}</td><td className="p-2"><StatusBadge label={p.Status} tone="emerald" /></td></tr>
                      ))}
                      {dossier.sitesSupervised.map((s) => (
                        <tr key={`st-${s.SiteID}`}><td className="p-2"><StatusBadge label="مشرف موقع" tone="slate" /></td><td className="p-2 mono-num">{s.SiteCode}</td><td className="p-2 font-semibold">{s.SiteName} ({s.City})</td><td className="p-2 mono-num whitespace-nowrap">{s.StartDate} → {s.EndDate}</td><td className="p-2"><StatusBadge label={s.Status} tone="emerald" /></td></tr>
                      ))}
                      {dossier.workCycles.map((c) => (
                        <tr key={`wc-${c.CycleID}`}><td className="p-2"><StatusBadge label="دورة عمل" tone="indigo" /></td><td className="p-2 mono-num">{c.CycleCode}</td><td className="p-2">عمل {c.workDays} يوم / راحة {c.restDays} يوم</td><td className="p-2 mono-num whitespace-nowrap">{c.WorkStartDate} → {c.RestEndDate}</td><td className="p-2"><StatusBadge label={c.Status} tone="slate" /></td></tr>
                      ))}
                      {dossier.labMoves.map((m) => (
                        <tr key={`lm-${m.LabMoveID}`}><td className="p-2"><StatusBadge label="حركة معمل" tone={m.isCurrentlyInside ? 'amber' : 'slate'} /></td><td className="p-2 mono-num">{m.MoveCode}</td><td className="p-2 font-semibold">{m.LabName} — {m.stayDays} يوم</td><td className="p-2 mono-num whitespace-nowrap">{m.EntryDate} → {m.ExitDate || 'داخل المعمل'}</td><td className="p-2"><StatusBadge label={m.Status} tone={m.isCurrentlyInside ? 'amber' : 'emerald'} /></td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          )}

          {/* 5. Qualifications, Experience, Training, Appraisals, Documents, Assets, Compliance */}
          {showSec('development') && (
            <SectionCard
              title="5. المؤهلات والخبرات والتدريب وتقييم الأداء والوثائق والعهد ونهاية الخدمة"
              count={
                dossier.qualifications.length +
                dossier.experience.length +
                dossier.training.length +
                dossier.appraisals.length +
                dossier.documents.length +
                dossier.assets.length +
                dossier.terminations.length
              }
              icon={Award}
            >
              <KVGrid
                items={[
                  { label: 'انتهاء التأمين الصحي', value: dossier.compliance.HealthInsuranceExpiry || '—', ltr: true },
                  { label: 'الرخصة المهنية / الانتهاء', value: `${dossier.compliance.ProfessionalLicenseNo || '—'} (${dossier.compliance.ProfessionalLicenseExpiry || '—'})` },
                  { label: 'رخصة القيادة / الانتهاء', value: `${dossier.compliance.DrivingLicenseNo || '—'} (${dossier.compliance.DrivingLicenseExpiry || '—'})` },
                  { label: 'ساعات التدريب / متوسط التقييم', value: `${dossier.kpi.totalTrainingHours} ساعة · ${dossier.kpi.avgAppraisalScore ?? '—'}/100` },
                ]}
              />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">التقييمات والدورات ({dossier.appraisals.length + dossier.training.length})</h4>
                  {dossier.appraisals.length + dossier.training.length === 0 ? <EmptyNote text="لا توجد تقييمات أو دورات" /> : (
                    <div className="overflow-x-auto border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">الفئة</th><th className="p-2">العنوان</th><th className="p-2">النتيجة / المدة</th><th className="p-2">التاريخ</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.appraisals.map((a) => (
                            <tr key={`ap-${a.AppraisalID}`}><td className="p-2"><StatusBadge label="تقييم" tone="indigo" /></td><td className="p-2 font-semibold">{a.Period} — {a.Rating}</td><td className="p-2 font-bold tabular-nums">{a.Score}/100</td><td className="p-2 mono-num whitespace-nowrap">{a.ReviewDate}</td></tr>
                          ))}
                          {dossier.training.map((t) => (
                            <tr key={`tr-${t.TrainingID}`}><td className="p-2"><StatusBadge label="تدريب" tone="emerald" /></td><td className="p-2">{t.CourseTitle} ({t.Provider})</td><td className="p-2 tabular-nums">{t.Hours} س ({t.Status})</td><td className="p-2 mono-num whitespace-nowrap">{t.StartDate}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">المؤهلات والخبرات والوثائق والعهد ({dossier.qualifications.length + dossier.experience.length + dossier.documents.length + dossier.assets.length})</h4>
                  {dossier.qualifications.length + dossier.experience.length + dossier.documents.length + dossier.assets.length === 0 ? <EmptyNote text="لا توجد سجلات" /> : (
                    <div className="overflow-x-auto border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">القسم</th><th className="p-2">العنوان</th><th className="p-2">التفصيل</th><th className="p-2">الحالة</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.qualifications.map((q) => (
                            <tr key={`q-${q.QualificationID}`}><td className="p-2">مؤهل</td><td className="p-2 font-semibold">{q.Degree} — {q.Major}</td><td className="p-2">{q.Institution} ({q.GraduationYear})</td><td className="p-2">{q.Grade}</td></tr>
                          ))}
                          {dossier.experience.map((x) => (
                            <tr key={`ex-${x.ExperienceID}`}><td className="p-2">خبرة</td><td className="p-2 font-semibold">{x.JobTitle}</td><td className="p-2">{x.CompanyName}</td><td className="p-2 mono-num text-[11px]">{x.StartDate} → {x.EndDate}</td></tr>
                          ))}
                          {dossier.documents.map((doc) => (
                            <tr key={`doc-${doc.DocumentID}`}><td className="p-2">وثيقة</td><td className="p-2 font-semibold">{doc.DocTitle}</td><td className="p-2">{doc.DocType}</td><td className="p-2 mono-num text-[11px]">{doc.ExpiryDate || '—'}</td></tr>
                          ))}
                          {dossier.assets.map((ast) => (
                            <tr key={`ast-${ast.AssetID}`}><td className="p-2">عهدة</td><td className="p-2 font-semibold">{ast.AssetName}</td><td className="p-2 mono-num text-[11px]">{ast.SerialNo}</td><td className="p-2"><StatusBadge label={ast.Status} tone={ast.Status === 'مستلم' ? 'amber' : 'emerald'} /></td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
              {dossier.terminations.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs">
                  <div className="font-bold text-slate-800 mb-1">تسوية نهاية الخدمة</div>
                  {dossier.terminations.map((tr) => (
                    <div key={tr.TerminationID}>
                      تاريخ الإنهاء: <span className="mono-num">{tr.TerminationDate}</span> · السبب: {tr.Reason} · سنوات الخدمة: {tr.YearsOfService} · صافي التسوية: <strong>{formatCurrency(tr.FinalSettlement, cur)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          )}

          {/* 6. ERP Links & Audit Log */}
          {showSec('erp_audit') && (
            <SectionCard
              title="6. الربط المالي والمخزني (ERP 15–18) وسجل التدقيق والتغييرات"
              count={
                dossier.relatedVouchers.length +
                dossier.relatedPurchaseOrders.length +
                dossier.relatedStockMovements.length +
                dossier.relatedJournalEntries.length +
                dossier.auditEntries.length
              }
              icon={ShieldCheck}
            >
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-teal-700" />
                    العمليات المالية والمشتريات والمخازن المرتبطة (
                    {dossier.relatedVouchers.length +
                      dossier.relatedPurchaseOrders.length +
                      dossier.relatedStockMovements.length +
                      dossier.relatedJournalEntries.length}
                    )
                  </h4>
                  {dossier.relatedVouchers.length +
                    dossier.relatedPurchaseOrders.length +
                    dossier.relatedStockMovements.length +
                    dossier.relatedJournalEntries.length === 0 ? (
                    <EmptyNote text="لا توجد سندات أو أوامر شراء أو قيود مرتبطة بهذا الموظف حالياً" />
                  ) : (
                    <div className="overflow-x-auto max-h-60 border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr><th className="p-2">الوحدة</th><th className="p-2">المرجع</th><th className="p-2">البيان</th><th className="p-2">الحالة</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.relatedVouchers.map((v) => (
                            <tr key={`v-${v.VoucherID}`}><td className="p-2">سند {v.VoucherKind}</td><td className="p-2 mono-num whitespace-nowrap">{v.VoucherNo}</td><td className="p-2">{v.Description}</td><td className="p-2"><StatusBadge label={v.Status} tone="emerald" /></td></tr>
                          ))}
                          {dossier.relatedPurchaseOrders.map((po) => (
                            <tr key={`po-${po.PurchaseID}`}><td className="p-2">أمر شراء</td><td className="p-2 mono-num whitespace-nowrap">{po.PurchaseNo}</td><td className="p-2 tabular-nums">{formatCurrency(po.NetTotal, cur)}</td><td className="p-2"><StatusBadge label={po.Status} tone="indigo" /></td></tr>
                          ))}
                          {dossier.relatedStockMovements.map((sm) => (
                            <tr key={`sm-${sm.MovementID}`}><td className="p-2">{sm.DocType}</td><td className="p-2 mono-num whitespace-nowrap">{sm.DocNo}</td><td className="p-2">{sm.Description}</td><td className="p-2"><StatusBadge label={sm.Status} tone="slate" /></td></tr>
                          ))}
                          {dossier.relatedJournalEntries.map((je) => (
                            <tr key={`je-${je.JournalID}`}><td className="p-2">قيد يومي</td><td className="p-2 mono-num whitespace-nowrap">{je.JournalNo}</td><td className="p-2">{je.Description}</td><td className="p-2"><StatusBadge label={je.Status} tone="emerald" /></td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">
                    سجل التدقيق والحركات المرتبطة ({dossier.auditEntries.length})
                  </h4>
                  {dossier.auditEntries.length === 0 ? (
                    <EmptyNote text="لا توجد سجلات تدقيق تذكر هذا الموظف" />
                  ) : (
                    <div className="overflow-x-auto max-h-60 border border-slate-200 rounded">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr><th className="p-2">الوقت</th><th className="p-2">الإجراء</th><th className="p-2">التفاصيل</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {dossier.auditEntries.map((a) => (
                            <tr key={a.AuditID}>
                              <td className="p-2 mono-num text-[11px] whitespace-nowrap">{a.Timestamp}</td>
                              <td className="p-2"><StatusBadge label={a.Action} tone="slate" /></td>
                              <td className="p-2">{a.Details}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* ==================== ALL EMPLOYEES 360° MASTER QUERY & REPORT ==================== */}
      {mode === 'all' && (
        <div className="space-y-4">
          {/* Dynamic Multi-Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3 no-print">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={allSearch}
                  onChange={(e) => setAllSearch(e.target.value)}
                  placeholder="بحث شامل عبر جميع الحقول (الاسم، الهوية، الآيبان، الإدارة، العقد...)..."
                  className="w-full pr-9 pl-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <select aria-label="الإدارة" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white">
                <option value="all">جميع الإدارات</option>
                {db.departments.map((d) => <option key={d.DepartmentID} value={d.DepartmentID}>{d.DepartmentName}</option>)}
              </select>
              <select aria-label="الحالة" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white">
                <option value="all">جميع الحالات</option>
                <option value="نشط">نشط</option>
                <option value="تحت التجربة">تحت التجربة</option>
                <option value="موقوف">موقوف</option>
                <option value="إجازة بدون راتب">إجازة بدون راتب</option>
                <option value="منتهي">منتهي</option>
              </select>
              <select aria-label="الجنسية" value={natFilter} onChange={(e) => setNatFilter(e.target.value)} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white">
                <option value="all">جميع الجنسيات</option>
                {uniqueNationalities.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <select aria-label="الفرع" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white">
                <option value="all">جميع الفروع</option>
                {uniqueBranches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <select aria-label="نوع التوظيف" value={empTypeFilter} onChange={(e) => setEmpTypeFilter(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                  <option value="all">كل أنواع التوظيف</option>
                  <option value="دائم">دائم</option>
                  <option value="عقد محدد">عقد محدد</option>
                  <option value="تحت التجربة">تحت التجربة</option>
                  <option value="مؤقت">مؤقت</option>
                </select>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input type="checkbox" checked={onlyAlerts} onChange={(e) => setOnlyAlerts(e.target.checked)} className="rounded border-slate-300" />
                  لديهم تنبيهات امتثال فقط
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input type="checkbox" checked={onlyLoans} onChange={(e) => setOnlyLoans(e.target.checked)} className="rounded border-slate-300" />
                  لديهم سلف قائمة فقط
                </label>
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                عرض <strong>{filteredAllRows.length}</strong> من <strong>{allMatrixRows.length}</strong> موظف · <strong>{visibleColumns.length}</strong> / <strong>{ALL_EMPLOYEES_360_COLUMNS.length}</strong> عموداً
              </div>
            </div>

            {/* Column Group Toggles */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveGroups(MATRIX_COLUMN_GROUPS.map((g) => g.id))}
                className="px-2.5 py-1 text-[11px] font-bold bg-slate-900 text-white rounded whitespace-nowrap"
              >
                إظهار الكل ({ALL_EMPLOYEES_360_COLUMNS.length} عموداً)
              </button>
              <button
                type="button"
                onClick={() => setActiveGroups(['org', 'payroll', 'attendance', 'leaves'])}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50 whitespace-nowrap"
              >
                العرض المختصر
              </button>
              {MATRIX_COLUMN_GROUPS.map((g) => {
                const active = activeGroups.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleGroup(g.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded border whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-teal-50 border-teal-600 text-teal-900'
                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* All Employees Complete Data Matrix */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  المصفوفة والاستعلام الشامل لجميع الموظفين (360° — كل الجداول والوحدات)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  انقر على أي موظف لفتح ملفه التفصيلي 360° بكافة السجلات المرتبطة عبر النظام.
                </p>
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                {db.settings.CompanyName} · {db.settings.ActivePayrollMonth}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[640px]">
              {filteredAllRows.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  لا توجد سجلات موظفين مطابقة لشروط الاستعلام الحالية.
                </div>
              ) : (
                <table className="w-full text-xs text-right border-collapse">
                  <thead className="bg-slate-100 border-b border-slate-300 sticky top-0 z-10 text-slate-700 font-semibold">
                    <tr>
                      {visibleColumns.map((col, idx) => (
                        <th
                          key={col.key}
                          className={`py-2.5 px-3 whitespace-nowrap border-l border-slate-200 ${
                            idx === 0 ? 'sticky right-0 bg-slate-100 z-20' : ''
                          }`}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAllRows.map((row) => (
                      <tr
                        key={row.EmployeeID}
                        onClick={() => jumpToSingle(row.EmployeeID)}
                        className="hover:bg-teal-50/50 cursor-pointer"
                      >
                        {visibleColumns.map((col, idx) => {
                          const raw = row[col.key];
                          let display: string = String(raw ?? '—');
                          if (col.currency && typeof raw === 'number') {
                            display = raw.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          } else if (col.percent && typeof raw === 'number') {
                            display = `${raw}%`;
                          }
                          return (
                            <td
                              key={col.key}
                              className={`py-2.5 px-3 whitespace-nowrap border-l border-slate-100 tabular-nums ${
                                idx === 0
                                  ? 'sticky right-0 bg-white font-bold text-teal-800 z-10'
                                  : col.key === 'FullName'
                                    ? 'font-semibold text-slate-900'
                                    : col.key === 'NetSalary'
                                      ? 'font-bold text-emerald-700'
                                      : 'text-slate-700'
                              }`}
                            >
                              {col.ltr ? (
                                <span dir="ltr" className="mono-num">{display}</span>
                              ) : (
                                display
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-900 text-white font-bold sticky bottom-0 z-10">
                    <tr>
                      {visibleColumns.map((col, idx) => {
                        if (idx === 0) {
                          return (
                            <td key={col.key} className="py-2.5 px-3 whitespace-nowrap sticky right-0 bg-slate-900 z-20">
                              الإجمالي / المتوسط
                            </td>
                          );
                        }
                        if (idx === 1) {
                          return (
                            <td key={col.key} className="py-2.5 px-3 whitespace-nowrap">
                              {filteredAllRows.length} موظفاً
                            </td>
                          );
                        }
                        const sumVal = matrixTotals[col.key];
                        if (sumVal === undefined) {
                          return <td key={col.key} className="py-2.5 px-3 text-slate-400">—</td>;
                        }
                        const formatted = col.currency
                          ? sumVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : col.percent
                            ? `${sumVal}%`
                            : sumVal.toLocaleString('en-US');
                        return (
                          <td key={col.key} className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                            <span dir="ltr" className="mono-num">{formatted}</span>
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {printPreview.open && (
        <EmployeeComprehensivePrintSheet
          db={db}
          employeeId={selectedEmpId}
          initialBatchAll={printPreview.batchAll}
          onExportAccessExcel={(m) =>
            m === 'all' ? handleExportAllAccessExcel() : handleExportSingleAccessExcel()
          }
          onClose={() => setPrintPreview((prev) => ({ ...prev, open: false }))}
        />
      )}
    </div>
  );
}
