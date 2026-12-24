import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Download, X } from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import {
  comparePayrollMonths,
  formatCurrencySimple,
  getPreviousMonthIso,
  type PayrollVarianceKind,
} from '../utils/operationsSuite';

interface PayrollVarianceModalProps {
  db: HRDatabase;
  currentMonth: string;
  onClose: () => void;
}

export function PayrollVarianceModal({
  db,
  currentMonth,
  onClose,
}: PayrollVarianceModalProps) {
  const [compareMonth, setCompareMonth] = useState<string>(getPreviousMonthIso(currentMonth));
  const [kindFilter, setKindFilter] = useState<'الكل' | PayrollVarianceKind>('الكل');
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const report = useMemo(
    () => comparePayrollMonths(db, currentMonth, compareMonth),
    [db, currentMonth, compareMonth]
  );

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.rows.filter((r) => {
      if (kindFilter !== 'الكل' && r.kind !== kindFilter) return false;
      if (
        q &&
        !r.employeeName.toLowerCase().includes(q) &&
        !r.employeeCode.toLowerCase().includes(q) &&
        !r.departmentName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [report.rows, kindFilter, search]);

  const exportCsv = () => {
    const header = [
      'الموظف',
      'الرقم الوظيفي',
      'الإدارة',
      `صافي ${report.previousMonth}`,
      `صافي ${report.currentMonth}`,
      'الفرق',
      'التصنيف',
      'الملاحظة',
    ];
    const rows = visibleRows.map((r) => [
      `"${r.employeeName.replace(/"/g, '""')}"`,
      r.employeeCode,
      `"${r.departmentName.replace(/"/g, '""')}"`,
      r.prevNet,
      r.currNet,
      r.netDelta,
      r.kind,
      `"${r.note.replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll_variance_${report.previousMonth}_vs_${report.currentMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto text-right"
      role="dialog"
      aria-modal="true"
      aria-label="مقارنة مسيرات الرواتب بين شهرين"
    >
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-5xl my-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              مقارنة مسير {currentMonth} مع {compareMonth} (كشف الفروقات)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              disabled={visibleRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              تصدير CSV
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

        <div className="p-5 space-y-4 text-xs">
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="border border-slate-200 bg-slate-50 rounded-md p-3">
              <div className="text-slate-500">صافي شهر {compareMonth}</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {formatCurrencySimple(report.prevTotalNet, db.settings)}
              </div>
            </div>
            <div className="border border-slate-200 bg-slate-50 rounded-md p-3">
              <div className="text-slate-500">صافي شهر {currentMonth}</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {formatCurrencySimple(report.currTotalNet, db.settings)}
              </div>
            </div>
            <div
              className={`border rounded-md p-3 ${
                report.totalNetDelta > 0
                  ? 'border-amber-200 bg-amber-50'
                  : report.totalNetDelta < 0
                    ? 'border-sky-200 bg-sky-50'
                    : 'border-emerald-200 bg-emerald-50'
              }`}
            >
              <div className="text-slate-600">إجمالي الفرق الصافي</div>
              <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {report.totalNetDelta > 0 ? '+' : ''}
                {formatCurrencySimple(report.totalNetDelta, db.settings)}
              </div>
            </div>
            <div className="border border-slate-200 bg-slate-50 rounded-md p-3">
              <div className="text-slate-500">ملخص التغيرات</div>
              <div className="text-[11px] font-semibold text-slate-800 mt-1 tabular-nums">
                {report.newCount} جديد · {report.removedCount} خارج الكشف · {report.changedCount} متغيّر
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">مقارنة بشهر</span>
              <input
                type="month"
                value={compareMonth}
                onChange={(e) => setCompareMonth(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">تصنيف الفرق</span>
              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'الكل' | PayrollVarianceKind)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="الكل">الكل ({report.rows.length})</option>
                <option value="جديد">جديد ({report.newCount})</option>
                <option value="خارج الكشف">خارج الكشف ({report.removedCount})</option>
                <option value="زيادة">زيادة</option>
                <option value="انخفاض">انخفاض</option>
                <option value="مستقر">مستقر</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">بحث</span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="اسم الموظف أو الإدارة..."
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              />
            </label>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-right">الموظف</th>
                  <th className="px-3 py-2 text-right">الإدارة</th>
                  <th className="px-3 py-2 text-right">صافي {compareMonth}</th>
                  <th className="px-3 py-2 text-right">صافي {currentMonth}</th>
                  <th className="px-3 py-2 text-right">الفرق الصافي</th>
                  <th className="px-3 py-2 text-right">الحالة</th>
                  <th className="px-3 py-2 text-right">تفسير الفرق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      لا توجد سجلات مقارنة بين هذين الشهرين بعد.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr key={row.employeeId} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {row.employeeName}{' '}
                        <span className="text-[10px] text-slate-500 tabular-nums">({row.employeeCode})</span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{row.departmentName}</td>
                      <td className="px-3 py-2 tabular-nums">{row.prevNet.toLocaleString('en-US')}</td>
                      <td className="px-3 py-2 tabular-nums font-semibold">{row.currNet.toLocaleString('en-US')}</td>
                      <td
                        className={`px-3 py-2 tabular-nums font-bold ${
                          row.netDelta > 0
                            ? 'text-amber-700'
                            : row.netDelta < 0
                              ? 'text-sky-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {row.netDelta > 0 ? '+' : ''}
                        {row.netDelta.toLocaleString('en-US')}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                            row.kind === 'جديد'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : row.kind === 'خارج الكشف'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : row.kind === 'زيادة'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : row.kind === 'انخفاض'
                                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                                    : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {row.kind}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{row.note}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
