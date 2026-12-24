import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Lock,
  Printer,
  RefreshCw,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import type { HRDatabase, NavSectionId, PayrollItem } from '../types/hr';
import { exportRowsToCsv, formatCurrency, getEmployeeFinancial } from '../utils/hrEngine';
import { formatMonthAr, isMonthLocked } from '../utils/monthLock';
import { PayslipPrintModal } from './PayslipPrintModal';
import { PayrollVarianceModal } from './PayrollVarianceModal';
import { PreCloseChecklistModal } from './PreCloseChecklistModal';
import { TableColumnCustomizer } from './TableColumnCustomizer';
import {
  loadTableColumnPref,
  printCurrentTableHtml,
  type ColumnDef,
} from '../utils/columnPrefs';

const PAYROLL_COLUMNS: ColumnDef[] = [
  { key: 'employee', label: 'الموظف' },
  { key: 'basic', label: 'الأساسي' },
  { key: 'allowances', label: 'البدلات' },
  { key: 'bonuses', label: 'المكافآت' },
  { key: 'absence', label: 'غياب / بدون راتب' },
  { key: 'penalties', label: 'جزاءات/خصوم' },
  { key: 'loan', label: 'قسط السلفة' },
  { key: 'net', label: 'الصافي' },
  { key: 'status', label: 'الحالة' },
  { key: 'slip', label: 'قسيمة' },
];

interface PayrollViewProps {
  db: HRDatabase;
  onRecalculate: (month: string) => void;
  onApproveMonth: (month: string) => void;
  onMarkPaidMonth: (month: string) => void;
  onRevertToDraft: (month: string) => void;
  onInlineUpdateSalary?: (employeeId: number, newBasicSalary: number, month: string) => void;
  onInlineSetMonthlyBonus?: (employeeId: number, month: string, amount: number) => void;
  onInlineSetMonthlyDeduction?: (employeeId: number, month: string, amount: number) => void;
  canLockMonth?: boolean;
  onToggleMonthLock?: (month: string, lock: boolean, reason: string) => void;
  onNavigate?: (section: NavSectionId) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

function PayslipSheet({ db, item }: { db: HRDatabase; item: PayrollItem }) {
  const emp = db.employees.find((e) => e.EmployeeID === item.EmployeeID);
  const fin = getEmployeeFinancial(db, item.EmployeeID);
  if (!emp) return null;
  const positionName = db.positions.find((p) => p.PositionID === emp.PositionID)?.PositionName ?? '—';
  const deptName = db.departments.find((d) => d.DepartmentID === emp.DepartmentID)?.DepartmentName ?? '—';

  return (
    <div className="p-6 space-y-5 text-sm bg-white">
      <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4 gap-4">
        <div>
          <div className="text-lg font-bold text-slate-900">{db.settings.CompanyName}</div>
          {db.settings.CompanySubtitle && (
            <div className="text-xs text-slate-500 mt-0.5">{db.settings.CompanySubtitle}</div>
          )}
          <div className="text-xs font-semibold text-teal-800 mt-1">
            قسيمة راتب رسمية · شهر <span dir="ltr" className="mono-num">{item.PayrollMonth}</span>
          </div>
        </div>
        <div className="text-left text-xs text-slate-600 space-y-0.5">
          <div className="font-bold text-slate-900 text-sm">{emp.FullName}</div>
          <div dir="ltr" className="mono-num text-slate-500">{emp.EmployeeCode}</div>
          <div>{deptName} — {positionName}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 text-xs">
        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">المستحقات</h3>
          <div className="flex justify-between">
            <span>الراتب الأساسي</span>
            <span className="tabular-nums font-medium">{formatCurrency(item.BasicSalary, db.settings.Currency)}</span>
          </div>
          <div className="flex justify-between">
            <span>البدلات الثابتة</span>
            <span className="tabular-nums font-medium">{formatCurrency(item.TotalAllowances, db.settings.Currency)}</span>
          </div>
          <div className="flex justify-between">
            <span>المكافآت</span>
            <span className="tabular-nums font-medium">{formatCurrency(item.BonusesAmount, db.settings.Currency)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>أيام الغياب</span>
            <span className="tabular-nums font-medium">{item.AbsenceDays} يوم</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
            <span>إجمالي المستحقات</span>
            <span className="tabular-nums">{formatCurrency(item.GrossEarnings, db.settings.Currency)}</span>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">الاستقطاعات</h3>
          <div className="flex justify-between">
            <span>خصم الغياب ({item.AbsenceDays} يوم)</span>
            <span className="tabular-nums font-medium">{formatCurrency(item.AbsenceDeduction, db.settings.Currency)}</span>
          </div>
          <div className="flex justify-between">
            <span>إجازة بدون راتب ({item.UnpaidLeaveDays} يوم)</span>
            <span className="tabular-nums font-medium">{formatCurrency(item.UnpaidLeaveDeduction, db.settings.Currency)}</span>
          </div>
          <div className="flex justify-between">
            <span>الجزاءات</span>
            <span className="tabular-nums font-medium">{formatCurrency(item.PenaltiesAmount, db.settings.Currency)}</span>
          </div>
          {(item.CustomDeductionsAmount ?? 0) > 0 && (
            <div className="flex justify-between">
              <span>خصومات مخصصة / مباشرة</span>
              <span className="tabular-nums font-medium">
                {formatCurrency(item.CustomDeductionsAmount ?? 0, db.settings.Currency)}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span>قسط السلفة</span>
            <span className="tabular-nums font-medium">{formatCurrency(item.LoanInstallment, db.settings.Currency)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-red-700">
            <span>إجمالي الاستقطاعات</span>
            <span className="tabular-nums">{formatCurrency(item.TotalDeductions, db.settings.Currency)}</span>
          </div>
        </div>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-md p-4 flex items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">صافي الراتب المستحق للتحويل</div>
          <div className="text-xs text-slate-600 mt-0.5">
            {fin.BankName || '—'} · <span dir="ltr" className="mono-num">{fin.IBAN || '—'}</span>
          </div>
        </div>
        <div className="text-2xl font-bold text-teal-800 tabular-nums">
          {formatCurrency(item.NetSalary, db.settings.Currency)}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6 pt-4 text-center text-[11px] text-slate-500">
        <div>
          <div className="border-t border-slate-300 pt-1.5">إعداد شؤون الموظفين</div>
        </div>
        <div>
          <div className="border-t border-slate-300 pt-1.5">مراجعة المدير المالي</div>
        </div>
        <div>
          <div className="border-t border-slate-300 pt-1.5">توقيع الموظف بالاستلام</div>
        </div>
      </div>
    </div>
  );
}

export function PayrollView({
  db,
  onRecalculate,
  onApproveMonth,
  onMarkPaidMonth,
  onRevertToDraft,
  onInlineUpdateSalary,
  onInlineSetMonthlyBonus,
  onInlineSetMonthlyDeduction,
  canLockMonth = false,
  onToggleMonthLock,
  onNavigate,
  onNotify,
}: PayrollViewProps) {
  const [month, setMonth] = useState(db.settings.ActivePayrollMonth);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [payslip, setPayslip] = useState<PayrollItem | null>(null);
  const [batchPrintOpen, setBatchPrintOpen] = useState(false);
  const [varianceOpen, setVarianceOpen] = useState(false);
  const [preCloseOpen, setPreCloseOpen] = useState(false);
  const [colPref, setColPref] = useState(() => loadTableColumnPref('payroll_table', PAYROLL_COLUMNS));
  useEffect(() => {
    const refresh = () => setColPref(loadTableColumnPref('payroll_table', PAYROLL_COLUMNS));
    window.addEventListener('labhr:system-metadata-changed', refresh);
    return () => window.removeEventListener('labhr:system-metadata-changed', refresh);
  }, []);
  const [inlineEditMode, setInlineEditMode] = useState(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');

  const monthLocked = isMonthLocked(db.settings, month);
  const monthItems = db.payroll.filter((p) => p.PayrollMonth === month);
  const items = monthItems.filter((p) => {
    const emp = db.employees.find((e) => e.EmployeeID === p.EmployeeID);
    if (departmentFilter !== 'all' && String(emp?.DepartmentID) !== departmentFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (emp?.FullName ?? '').toLowerCase().includes(q) ||
      (emp?.EmployeeCode ?? '').toLowerCase().includes(q) ||
      p.Status.toLowerCase().includes(q)
    );
  });
  const totalBasic = items.reduce((s, i) => s + i.BasicSalary, 0);
  const totalAllow = items.reduce((s, i) => s + i.TotalAllowances + i.BonusesAmount, 0);
  const totalDeduct = items.reduce((s, i) => s + i.TotalDeductions, 0);
  const totalNet = items.reduce((s, i) => s + i.NetSalary, 0);
  const allPaid = items.length > 0 && items.every((i) => i.Status === 'مدفوع');
  const allApproved = items.length > 0 && items.every((i) => i.Status === 'معتمد' || i.Status === 'مدفوع');

  const canInlineEdit =
    !monthLocked && !allPaid && Boolean(onInlineUpdateSalary || onInlineSetMonthlyBonus || onInlineSetMonthlyDeduction);

  const handleExport = () => {
    const headers = [
      'الشهر',
      'الرقم الوظيفي',
      'اسم الموظف',
      'الأساسي',
      'البدلات',
      'المكافآت',
      'أيام الغياب',
      'خصم الغياب',
      'إجازة بدون راتب',
      'الجزاءات',
      'خصومات مخصصة',
      'قسط السلفة',
      'الصافي',
      'IBAN',
      'الحالة',
    ];
    const rows = items.map((item) => {
      const emp = db.employees.find((e) => e.EmployeeID === item.EmployeeID);
      const fin = getEmployeeFinancial(db, item.EmployeeID);
      return [
        item.PayrollMonth,
        emp?.EmployeeCode ?? '',
        emp?.FullName ?? '',
        item.BasicSalary,
        item.TotalAllowances,
        item.BonusesAmount,
        item.AbsenceDays,
        item.AbsenceDeduction,
        item.UnpaidLeaveDeduction,
        item.PenaltiesAmount,
        item.CustomDeductionsAmount ?? 0,
        item.LoanInstallment,
        item.NetSalary,
        fin.IBAN,
        item.Status,
      ];
    });
    exportRowsToCsv(`payroll_${month}.csv`, headers, rows);
    onNotify('success', `تم تصدير مسير رواتب ${month} بنجاح.`);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">مسير الرواتب الشهري</h1>
          <p className="text-sm text-slate-500 mt-1">
            يُحتسب بالأيام: الأساسي + البدلات + المكافآت − (أيام الغياب + الإجازة بدون راتب + الجزاءات + الخصومات المباشرة + قسط السلفة). لا توجد ساعات عمل إضافي.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              aria-label="شهر المسير"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white mono-num"
            />
            <button
              type="button"
              onClick={() => onRecalculate(month)}
              disabled={monthLocked}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة الاحتساب
            </button>
            {canInlineEdit && (
              <button
                type="button"
                onClick={() => setInlineEditMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-md whitespace-nowrap border ${
                  inlineEditMode
                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Edit3 className="w-4 h-4" />
                {inlineEditMode ? 'إنهاء التحرير الجدولي' : 'تحرير جدولي مباشر'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBatchPrintOpen(true)}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              {departmentFilter !== 'all' ? `طباعة قسائم القسم (${items.length})` : `طباعة جميع القسائم (${items.length})`}
            </button>
            <button
              type="button"
              onClick={() => setVarianceOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              <ArrowLeftRight className="w-4 h-4 text-teal-700" />
              مقارنة بالشهر السابق
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              تصدير CSV
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canLockMonth && onToggleMonthLock && (
              monthLocked ? (
                <button
                  type="button"
                  onClick={() => {
                    setUnlockReason('');
                    setUnlockModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-rose-50 border border-rose-300 text-rose-800 hover:bg-rose-100 rounded-md whitespace-nowrap"
                >
                  <Unlock className="w-4 h-4" />
                  فك قفل الشهر
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPreCloseOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-slate-800 hover:bg-slate-900 text-white rounded-md whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" />
                  قفل الشهر
                </button>
              )
            )}
            {(allApproved || allPaid) && items.length > 0 && !monthLocked && (
              <button
                type="button"
                onClick={() => onRevertToDraft(month)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 rounded-md whitespace-nowrap"
              >
                <Undo2 className="w-4 h-4" />
                إعادة لمسودة للتعديل
              </button>
            )}
            {!allApproved && items.length > 0 && !monthLocked && (
              <button
                type="button"
                onClick={() => onApproveMonth(month)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
              >
                اعتماد المسير
              </button>
            )}
            {!allPaid && items.length > 0 && !monthLocked && (
              <button
                type="button"
                onClick={() => onMarkPaidMonth(month)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                صرف وترحيل السلف
              </button>
            )}
          </div>
        </div>

        {monthLocked && (
          <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5 text-xs text-rose-900 flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              شهر <strong>{formatMonthAr(month)}</strong> مُقفل حالياً لمنع أي تعديل عرضي على الرواتب والحضور والإجازات.
              {canLockMonth ? ' يمكنك فك القفل بصلاحية مدير النظام مع توثيق السبب في سجل التدقيق.' : ' فقط مدير النظام يمكنه فك قفل هذا الشهر.'}
            </span>
          </div>
        )}

        {inlineEditMode && !monthLocked && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 text-xs text-amber-900">
            وضع التحرير الجدولي مفعّل: عدّل <strong>الأساسي</strong> أو <strong>المكافآت</strong> أو <strong>الخصومات المخصصة</strong> مباشرة واضغط <span dir="ltr" className="mono-num">Enter</span> ليتم تحديث الجدول المالي وإعادة احتساب صافي الراتب تلقائياً.
          </div>
        )}
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200 no-print">
        <div className="p-4">
          <div className="text-xs text-slate-500">إجمالي الرواتب الأساسية</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrency(totalBasic, db.settings.Currency)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">البدلات + المكافآت</div>
          <div className="text-xl font-bold text-teal-800 tabular-nums mt-1 flex items-baseline gap-1.5">
            <span dir="ltr">+{totalAllow.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
            <span className="text-xs font-medium text-teal-700">{db.settings.Currency}</span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">إجمالي الخصومات وأقساط السلف</div>
          <div className="text-xl font-bold text-red-700 tabular-nums mt-1 flex items-baseline gap-1.5">
            <span dir="ltr">-{totalDeduct.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
            <span className="text-xs font-medium text-red-600">{db.settings.Currency}</span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">صافي الرواتب المستحق</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrency(totalNet, db.settings.Currency)}
          </div>
        </div>
      </div>

      {/* Advanced Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-end gap-2.5 no-print">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">بحث</label>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم الموظف أو الرقم الوظيفي..."
            className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
          />
        </div>
        <div className="min-w-[180px]">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">القسم / الإدارة</label>
          <select
            aria-label="تصفية مسير الرواتب حسب القسم"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="all">جميع الأقسام والإدارات</option>
            {db.departments.map((d) => (
              <option key={d.DepartmentID} value={String(d.DepartmentID)}>
                {d.DepartmentName}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 mr-auto pt-4">
          <TableColumnCustomizer
            tableId="payroll_table"
            columns={PAYROLL_COLUMNS}
            pref={colPref}
            onChange={setColPref}
            onPrintCurrentView={() => {
              const hiddenSet = new Set(colPref.hidden);
              const cols = colPref.order
                .filter((k) => !hiddenSet.has(k) && k !== 'slip')
                .map((k) => PAYROLL_COLUMNS.find((c) => c.key === k)!)
                .filter(Boolean);
              printCurrentTableHtml({
                title: `كشف مسير الرواتب — ${formatMonthAr(month)}`,
                subtitle: `الاحتساب بالأيام فقط (بدون ساعات عمل إضافي)`,
                settings: db.settings,
                headers: cols.map((c) => c.label),
                rows: items.map((item) => {
                  const emp = db.employees.find((e) => e.EmployeeID === item.EmployeeID);
                  const attDed = item.AbsenceDeduction + item.LateDeduction + item.UnpaidLeaveDeduction;
                  const penAndCustom = item.PenaltiesAmount + (item.CustomDeductionsAmount ?? 0);
                  return cols.map((c) => {
                    switch (c.key) {
                      case 'employee': return `${emp?.FullName || ''} (${emp?.EmployeeCode || ''})`;
                      case 'basic': return item.BasicSalary;
                      case 'allowances': return item.TotalAllowances;
                      case 'bonuses': return item.BonusesAmount;
                      case 'absence': return attDed;
                      case 'penalties': return penAndCustom;
                      case 'loan': return item.LoanInstallment;
                      case 'net': return item.NetSalary;
                      case 'status': return item.Status;
                      default: return '';
                    }
                  });
                }),
              });
            }}
          />
          <div className="text-[11px] text-slate-500 tabular-nums">
            عرض <strong className="text-slate-800">{items.length}</strong> من {monthItems.length}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                {colPref.order
                  .filter((k) => !colPref.hidden.includes(k))
                  .map((k) => {
                    if (k === 'penalties') {
                      return (
                        <th key={k} className="py-3 px-3">
                          {inlineEditMode ? 'خصم مخصص (+جزاءات)' : 'جزاءات/خصوم'}
                        </th>
                      );
                    }
                    const def = PAYROLL_COLUMNS.find((c) => c.key === k);
                    if (!def) return null;
                    return (
                      <th key={k} className={k === 'employee' ? 'py-3 px-4' : 'py-3 px-3'}>
                        {def.label}
                      </th>
                    );
                  })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(1, colPref.order.filter((k) => !colPref.hidden.includes(k)).length)}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    لا توجد سجلات مطابقة لهذا الشهر. اضغط "إعادة الاحتساب" لتوليد كشف الرواتب تلقائياً.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const emp = db.employees.find((e) => e.EmployeeID === item.EmployeeID);
                  const attDed = item.AbsenceDeduction + item.LateDeduction + item.UnpaidLeaveDeduction;
                  const penAndCustom = item.PenaltiesAmount + (item.CustomDeductionsAmount ?? 0);
                  const addExtra = item.BonusesAmount;
                  const statusTone =
                    item.Status === 'مدفوع'
                      ? 'text-emerald-700'
                      : item.Status === 'معتمد'
                        ? 'text-teal-700'
                        : 'text-amber-700';
                  const visibleKeys = colPref.order.filter((k) => !colPref.hidden.includes(k));
                  return (
                    <tr key={item.PayrollDetailID} className="hover:bg-slate-50/80">
                      {visibleKeys.map((k) => {
                        switch (k) {
                          case 'employee':
                            return (
                              <td key={k} className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{emp?.FullName}</div>
                                <div className="mono-num text-xs text-slate-400">{emp?.EmployeeCode}</div>
                              </td>
                            );
                          case 'basic':
                            return (
                              <td key={k} className="py-3 px-3 tabular-nums">
                                {inlineEditMode && onInlineUpdateSalary && item.Status !== 'مدفوع' ? (
                                  <input
                                    type="number"
                                    min={0}
                                    aria-label={`الراتب الأساسي لـ ${emp?.FullName}`}
                                    defaultValue={item.BasicSalary}
                                    key={`sal-${item.PayrollDetailID}-${item.BasicSalary}`}
                                    onBlur={(e) => {
                                      const next = Math.max(0, Number(e.target.value) || 0);
                                      if (next !== item.BasicSalary) onInlineUpdateSalary(item.EmployeeID, next, month);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                    }}
                                    className="w-24 px-2 py-1 text-xs font-medium border border-amber-300 rounded bg-amber-50/50 tabular-nums text-left"
                                    dir="ltr"
                                  />
                                ) : (
                                  <span dir="ltr" className="inline-block">{item.BasicSalary.toLocaleString('en-US')}</span>
                                )}
                              </td>
                            );
                          case 'allowances':
                            return (
                              <td key={k} className="py-3 px-3 tabular-nums">
                                <span dir="ltr" className="inline-block">{item.TotalAllowances.toLocaleString('en-US')}</span>
                              </td>
                            );
                          case 'bonuses':
                            return (
                              <td key={k} className="py-3 px-3 tabular-nums text-teal-700">
                                {inlineEditMode && onInlineSetMonthlyBonus && item.Status !== 'مدفوع' ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      aria-label={`مكافآت ${emp?.FullName}`}
                                      defaultValue={item.BonusesAmount}
                                      key={`bon-${item.PayrollDetailID}-${item.BonusesAmount}`}
                                      onBlur={(e) => {
                                        const next = Math.max(0, Number(e.target.value) || 0);
                                        if (next !== item.BonusesAmount) onInlineSetMonthlyBonus(item.EmployeeID, month, next);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                      }}
                                      className="w-20 px-2 py-1 text-xs font-medium border border-teal-300 rounded bg-teal-50/40 tabular-nums text-left text-teal-900"
                                      dir="ltr"
                                    />
                                  </div>
                                ) : addExtra > 0 ? (
                                  <span dir="ltr" className="inline-block">+{addExtra.toLocaleString('en-US')}</span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            );
                          case 'absence':
                            return (
                              <td key={k} className="py-3 px-3 tabular-nums text-red-700">
                                {attDed > 0 ? <span dir="ltr" className="inline-block">-{attDed.toLocaleString('en-US')}</span> : '—'}
                              </td>
                            );
                          case 'penalties':
                            return (
                              <td key={k} className="py-3 px-3 tabular-nums text-red-700">
                                {inlineEditMode && onInlineSetMonthlyDeduction && item.Status !== 'مدفوع' ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      aria-label={`خصم مخصص ${emp?.FullName}`}
                                      defaultValue={item.CustomDeductionsAmount ?? 0}
                                      key={`ded-${item.PayrollDetailID}-${item.CustomDeductionsAmount ?? 0}`}
                                      onBlur={(e) => {
                                        const next = Math.max(0, Number(e.target.value) || 0);
                                        if (next !== (item.CustomDeductionsAmount ?? 0)) {
                                          onInlineSetMonthlyDeduction(item.EmployeeID, month, next);
                                        }
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                      }}
                                      className="w-20 px-2 py-1 text-xs font-medium border border-red-300 rounded bg-red-50/40 tabular-nums text-left text-red-900"
                                      dir="ltr"
                                    />
                                    {item.PenaltiesAmount > 0 && (
                                      <span dir="ltr" className="text-[10px] text-slate-400">-{item.PenaltiesAmount}</span>
                                    )}
                                  </div>
                                ) : penAndCustom > 0 ? (
                                  <span dir="ltr" className="inline-block">-{penAndCustom.toLocaleString('en-US')}</span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            );
                          case 'loan':
                            return (
                              <td key={k} className="py-3 px-3 tabular-nums text-red-700">
                                {item.LoanInstallment > 0 ? (
                                  <span dir="ltr" className="inline-block">-{item.LoanInstallment.toLocaleString('en-US')}</span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            );
                          case 'net':
                            return (
                              <td key={k} className="py-3 px-3 tabular-nums font-bold text-slate-900">
                                <span dir="ltr" className="inline-block">{item.NetSalary.toLocaleString('en-US')}</span>
                              </td>
                            );
                          case 'status':
                            return (
                              <td key={k} className={`py-3 px-3 text-xs font-semibold ${statusTone}`}>{item.Status}</td>
                            );
                          case 'slip':
                            return (
                              <td key={k} className="py-3 px-3">
                                <button
                                  type="button"
                                  onClick={() => setPayslip(item)}
                                  className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                                >
                                  عرض
                                </button>
                              </td>
                            );
                          default:
                            return null;
                        }
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Printable Payslip Modal */}
      {payslip && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
          aria-label="قسيمة الراتب"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-2xl overflow-hidden print:border-0 print:shadow-none print:max-w-none">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between no-print">
              <h2 className="text-base font-bold text-slate-900">قسيمة راتب الموظف — {payslip.PayrollMonth}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md"
                >
                  <Printer className="w-3.5 h-3.5" />
                  طباعة
                </button>
                <button
                  type="button"
                  onClick={() => setPayslip(null)}
                  aria-label="إغلاق القسيمة"
                  className="p-1.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <PayslipSheet db={db} item={payslip} />
          </div>
        </div>
      )}

      {/* Individual & Batch A4/A5 Payslip Print Modal */}
      {batchPrintOpen && (
        <PayslipPrintModal
          items={items}
          employees={db.employees}
          departments={db.departments}
          positions={db.positions}
          settings={db.settings}
          title={
            departmentFilter !== 'all'
              ? `طباعة قسائم رواتب القسم — ${formatMonthAr(month)} (${items.length})`
              : `طباعة قسائم رواتب شهر ${formatMonthAr(month)} (${items.length})`
          }
          onClose={() => setBatchPrintOpen(false)}
        />
      )}

      {/* Unlock Month Confirmation Modal with Audit Reason */}
      {unlockModalOpen && onToggleMonthLock && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!unlockReason.trim()) return;
              onToggleMonthLock(month, false, unlockReason.trim());
              setUnlockModalOpen(false);
              setUnlockReason('');
            }}
            className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Unlock className="w-4 h-4 text-rose-700" />
                فك قفل شهر {formatMonthAr(month)}
              </h3>
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                aria-label="إغلاق"
                className="p-1 text-slate-500 hover:text-slate-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              سبب فك القفل (يُوثَّق تلقائياً في سجل التدقيق)
              <textarea
                required
                rows={3}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="اكتب سبب إعادة فتح الشهر..."
                className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="px-3.5 py-2 text-xs border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-rose-700 hover:bg-rose-800 text-white rounded-md"
              >
                تأكيد فك القفل
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Month-over-Month Payroll Variance Report */}
      {varianceOpen && (
        <PayrollVarianceModal
          db={db}
          currentMonth={month}
          onClose={() => setVarianceOpen(false)}
        />
      )}

      {/* Automated Pre-Close Checklist before Locking Month */}
      {preCloseOpen && onToggleMonthLock && (
        <PreCloseChecklistModal
          db={db}
          month={month}
          onClose={() => setPreCloseOpen(false)}
          onNavigate={onNavigate}
          onConfirmLock={(reason) => {
            onToggleMonthLock(month, true, reason);
            setPreCloseOpen(false);
          }}
        />
      )}
    </div>
  );
}
