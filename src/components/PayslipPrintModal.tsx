import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import type {
  Department,
  EmployeeCore,
  PayrollItem,
  Position,
  SystemSettings,
} from '../types/hr';
import { formatCurrency } from '../utils/hrEngine';
import { formatMonthAr } from '../utils/monthLock';

interface PayslipPrintModalProps {
  items: PayrollItem[];
  employees: EmployeeCore[];
  departments: Department[];
  positions: Position[];
  settings: SystemSettings;
  title?: string;
  onClose: () => void;
}

export function PayslipPrintModal({
  items,
  employees,
  departments,
  positions,
  settings,
  title,
  onClose,
}: PayslipPrintModalProps) {
  const [paperSize, setPaperSize] = useState<'A5' | 'A4'>(items.length === 1 ? 'A5' : 'A4');

  useEffect(() => {
    document.body.classList.add('printing-dossier-sheet');
    return () => {
      document.body.classList.remove('printing-dossier-sheet');
    };
  }, []);

  const cur = settings.Currency ?? '';
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="print-sheet-overlay fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto">
      <div className="print-sheet-page bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-4xl p-6 space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {title || (items.length === 1 ? 'قسيمة راتب فردية للطباعة' : `طباعة دفعة قسائم الرواتب (${items.length} قسيمة)`)}
            </h2>
            <p className="text-[11px] text-slate-500">
              احتساب شهري بالأيام فقط بدون ساعات عمل إضافي — جاهز للطباعة أو الحفظ PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex border border-slate-300 rounded-md overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setPaperSize('A5')}
                className={`px-2.5 py-1.5 ${paperSize === 'A5' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
              >
                حجم A5
              </button>
              <button
                type="button"
                onClick={() => setPaperSize('A4')}
                className={`px-2.5 py-1.5 ${paperSize === 'A4' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
              >
                حجم A4
              </button>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
            >
              <Printer className="w-4 h-4" />
              طباعة / حفظ PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6">
          {items.map((item, idx) => {
            const emp = employees.find((e) => e.EmployeeID === item.EmployeeID);
            const dept = departments.find((d) => d.DepartmentID === emp?.DepartmentID);
            const pos = positions.find((p) => p.PositionID === emp?.PositionID);
            return (
              <article
                key={item.PayrollDetailID}
                className={`print-avoid-break border border-slate-300 rounded-lg p-6 space-y-4 bg-white ${
                  paperSize === 'A5' ? 'print-a5-sheet' : ''
                } ${idx > 0 ? 'print-page-break' : ''}`}
              >
                <div className="flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-3">
                  <div className="flex items-center gap-3">
                    {settings.CompanyLogo && (
                      <img
                        src={settings.CompanyLogo}
                        alt="شعار المنشأة"
                        className="w-11 h-11 object-contain"
                      />
                    )}
                    <div>
                      <div className="text-base font-bold text-slate-900">
                        {settings.CompanyName || 'نظام شؤون أفراد المعمل'}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        قسيمة راتب شهر {formatMonthAr(item.PayrollMonth)}
                      </div>
                    </div>
                  </div>
                  <div className="text-left text-[11px] text-slate-600">
                    <div>المرجع: <span className="mono-num">PAY-{item.PayrollDetailID}</span></div>
                    <div>تاريخ الطباعة: <span className="mono-num">{todayIso}</span></div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 border border-slate-200 rounded p-3">
                  <div><span className="text-slate-500 block">الموظف</span><strong className="text-slate-900">{emp?.FullName ?? '—'}</strong></div>
                  <div><span className="text-slate-500 block">الرقم الوظيفي</span><strong className="mono-num text-slate-900">{emp?.EmployeeCode ?? '—'}</strong></div>
                  <div><span className="text-slate-500 block">القسم</span><strong className="text-slate-900">{dept?.DepartmentName ?? '—'}</strong></div>
                  <div><span className="text-slate-500 block">الوظيفة</span><strong className="text-slate-900">{pos?.PositionName ?? '—'}</strong></div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <table className="w-full border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-emerald-50 text-emerald-900">
                        <th className="border border-slate-200 px-2.5 py-1.5 text-right">الاستحقاقات</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-left">المبلغ</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-200 px-2.5 py-1.5">الراتب الأساسي</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums">{formatCurrency(item.BasicSalary, cur)}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 px-2.5 py-1.5">البدلات</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums">{formatCurrency(item.TotalAllowances, cur)}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 px-2.5 py-1.5">المكافآت والحوافز</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums">{formatCurrency(item.BonusesAmount, cur)}</td>
                      </tr>
                      <tr className="font-bold bg-slate-50">
                        <td className="border border-slate-200 px-2.5 py-1.5">إجمالي المستحق</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums">{formatCurrency(item.GrossEarnings, cur)}</td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-rose-50 text-rose-900">
                        <th className="border border-slate-200 px-2.5 py-1.5 text-right">الاستقطاعات (بالأيام)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-left">المبلغ</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-200 px-2.5 py-1.5">خصم الغياب ({item.AbsenceDays} يوم)</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums">{formatCurrency(item.AbsenceDeduction, cur)}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 px-2.5 py-1.5">إجازة بدون راتب ({item.UnpaidLeaveDays} يوم)</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums">{formatCurrency(item.UnpaidLeaveDeduction, cur)}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-200 px-2.5 py-1.5">الجزاءات / الخصومات / التأخير / السلف</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums">
                          {formatCurrency(item.PenaltiesAmount + (item.CustomDeductionsAmount ?? 0) + item.LoanInstallment, cur)}
                        </td>
                      </tr>
                      <tr className="font-bold bg-slate-50">
                        <td className="border border-slate-200 px-2.5 py-1.5">إجمالي الاستقطاعات</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-left tabular-nums text-rose-700">{formatCurrency(item.TotalDeductions, cur)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-white rounded-md px-4 py-3">
                  <div>
                    <div className="text-[11px] text-slate-300">صافي الراتب المستحق للصرف</div>
                    <div className="text-xl font-bold tabular-nums">{formatCurrency(item.NetSalary, cur)}</div>
                  </div>
                  <div className="text-left text-[11px] text-slate-300">
                    <div>حالة القسيمة: <strong className="text-white">{item.Status}</strong></div>
                    <div>تاريخ الصرف: <span className="mono-num">{item.PaidDate || '—'}</span></div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 pt-4 text-center text-[11px] text-slate-600">
                  <div>
                    <div className="font-semibold mb-6">{settings.SignatureRightLabel || 'المستلم'}</div>
                    <div className="border-t border-slate-300 pt-1">التوقيع</div>
                  </div>
                  <div>
                    <div className="font-semibold mb-6">{settings.SignatureCenterLabel || 'المحاسب'}</div>
                    <div className="border-t border-slate-300 pt-1">التوقيع</div>
                  </div>
                  <div>
                    <div className="font-semibold mb-6">{settings.SignatureLeftLabel || 'الاعتماد الإداري'}</div>
                    <div className="border-t border-slate-300 pt-1">الختم والتوقيع</div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
