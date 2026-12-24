import { useMemo, useState } from 'react';
import { Download, Printer, Wallet, X } from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import { buildEmployeeFinancialLedger, formatCurrencySimple } from '../utils/operationsSuite';

interface EmployeeLedgerModalProps {
  db: HRDatabase;
  initialEmployeeId?: number;
  onClose: () => void;
}

export function EmployeeLedgerModal({
  db,
  initialEmployeeId,
  onClose,
}: EmployeeLedgerModalProps) {
  const [selectedEmpId, setSelectedEmpId] = useState<number>(
    initialEmployeeId || db.employees[0]?.EmployeeID || 0
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('الكل');

  const employee = db.employees.find((e) => e.EmployeeID === selectedEmpId);
  const department = employee
    ? db.departments.find((d) => d.DepartmentID === employee.DepartmentID)
    : undefined;
  const position = employee
    ? db.positions.find((p) => p.PositionID === employee.PositionID)
    : undefined;

  const ledger = useMemo(
    () =>
      selectedEmpId
        ? buildEmployeeFinancialLedger(db, selectedEmpId)
        : { employeeId: 0, totalCredit: 0, totalDebit: 0, netBalance: 0, entries: [] },
    [db, selectedEmpId]
  );

  const visibleEntries = useMemo(
    () =>
      categoryFilter === 'الكل'
        ? ledger.entries
        : ledger.entries.filter((e) => e.category === categoryFilter),
    [ledger.entries, categoryFilter]
  );

  const exportCsv = () => {
    const header = ['التاريخ', 'النوع', 'البيان', 'له (دائن)', 'عليه (مدين)', 'الرصيد التراكمي', 'الحالة'];
    const rows = visibleEntries.map((r) => [
      r.date,
      r.category,
      `"${r.description.replace(/"/g, '""')}"`,
      r.credit,
      r.debit,
      r.runningBalance,
      r.status,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ledger_${employee?.EmployeeCode || selectedEmpId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto print-sheet-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="كشف الحساب المالي الموحّد للموظف"
    >
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-5xl my-6 overflow-hidden print-sheet-page">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              كشف الحساب المالي الموحّد لكل موظف (Financial Ledger)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              disabled={visibleEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              تصدير CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!employee}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              طباعة A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-md p-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">الموظف</span>
              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
              >
                <option value={0}>— اختر موظفاً —</option>
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName} ({e.EmployeeCode || e.EmployeeID})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">تصفية حسب نوع الحركة</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
              >
                <option value="الكل">جميع الحركات</option>
                <option value="راتب">رواتب</option>
                <option value="مكافأة">مكافآت</option>
                <option value="جزاء/خصم">جزاءات / خصومات</option>
                <option value="سلفة">سلف</option>
                <option value="رعاية">رعاية</option>
                <option value="مديونية">مديونيات</option>
                <option value="حوالة">حوالات</option>
              </select>
            </label>
          </div>

          {!employee ? (
            <div className="text-center py-12 text-xs text-slate-500 border border-dashed border-slate-300 rounded-md">
              اختر موظفاً لعرض كشف حسابه المالي الموحّد.
            </div>
          ) : (
            <>
              {/* Summary Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-teal-700 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{employee.FullName}</h3>
                  <p className="text-xs text-slate-500">
                    {employee.EmployeeCode || employee.EmployeeID} · {department?.DepartmentName || '—'} ·{' '}
                    {position?.PositionName || '—'}
                  </p>
                </div>
                <div className="text-xs text-slate-500">
                  {db.settings.CompanyName || 'نظام شؤون أفراد المعمل'} · {new Date().toISOString().slice(0, 10)}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="border border-emerald-200 bg-emerald-50 rounded-md p-3">
                  <div className="text-emerald-800">إجمالي المستحقات (له)</div>
                  <div className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                    {formatCurrencySimple(ledger.totalCredit, db.settings)}
                  </div>
                </div>
                <div className="border border-rose-200 bg-rose-50 rounded-md p-3">
                  <div className="text-rose-800">إجمالي الالتزامات / الخصوم (عليه)</div>
                  <div className="text-lg font-bold text-rose-700 tabular-nums mt-0.5">
                    {formatCurrencySimple(ledger.totalDebit, db.settings)}
                  </div>
                </div>
                <div className="border border-teal-200 bg-teal-50 rounded-md p-3">
                  <div className="text-teal-800">صافي الرصيد التراكمي</div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrencySimple(ledger.netBalance, db.settings)}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 text-right">التاريخ</th>
                      <th className="px-3 py-2 text-right">النوع</th>
                      <th className="px-3 py-2 text-right">البيان</th>
                      <th className="px-3 py-2 text-right">له (+)</th>
                      <th className="px-3 py-2 text-right">عليه (−)</th>
                      <th className="px-3 py-2 text-right">الرصيد التراكمي</th>
                      <th className="px-3 py-2 text-right">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleEntries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                          لا توجد حركات مالية مسجلة لهذا الموظف ضمن التصفية الحالية.
                        </td>
                      </tr>
                    ) : (
                      visibleEntries.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 tabular-nums whitespace-nowrap">{row.date}</td>
                          <td className="px-3 py-2 whitespace-nowrap font-medium">{row.category}</td>
                          <td className="px-3 py-2">{row.description}</td>
                          <td className="px-3 py-2 tabular-nums text-emerald-700 font-medium">
                            {row.credit > 0 ? row.credit.toLocaleString('en-US') : '—'}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-rose-700 font-medium">
                            {row.debit > 0 ? row.debit.toLocaleString('en-US') : '—'}
                          </td>
                          <td className="px-3 py-2 tabular-nums font-bold text-slate-900">
                            {row.runningBalance.toLocaleString('en-US')}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{row.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
