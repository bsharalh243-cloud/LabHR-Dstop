import { useMemo, useState } from 'react';
import { CheckCircle2, Printer, Save, Trash2 } from 'lucide-react';
import type { HRDatabase, TerminationRecord } from '../types/hr';
import {
  calculateEndOfService,
  formatCurrency,
  getEmployeeFinancial,
  getEmployeeLeaveSummary,
} from '../utils/hrEngine';

interface EndOfServiceViewProps {
  db: HRDatabase;
  onSaveTermination: (record: Omit<TerminationRecord, 'TerminationID'>) => void;
  onToggleClearance: (id: number) => void;
  onDeleteTermination: (id: number) => void;
}

export function EndOfServiceView({
  db,
  onSaveTermination,
  onToggleClearance,
  onDeleteTermination,
}: EndOfServiceViewProps) {
  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? 1));
  const [terminationDate, setTerminationDate] = useState('2026-12-19');
  const [reason, setReason] = useState<TerminationRecord['Reason']>('انتهاء عقد');
  const [notes, setNotes] = useState('');

  const emp = db.employees.find((e) => e.EmployeeID === Number(empId)) ?? db.employees[0];
  const fin = emp ? getEmployeeFinancial(db, emp.EmployeeID) : null;
  const leaveSum = emp ? getEmployeeLeaveSummary(db, emp.EmployeeID, 2026) : null;
  const pendingLoans = emp
    ? db.loans
        .filter((l) => l.EmployeeID === emp.EmployeeID && l.Status === 'نشطة')
        .reduce((sum, l) => sum + Math.max(0, l.TotalAmount - l.PaidAmount), 0)
    : 0;

  const calc = useMemo(() => {
    if (!emp || !fin || !leaveSum) {
      return { yearsOfService: 0, eosAmount: 0, leaveCompensation: 0, finalSettlement: 0 };
    }
    return calculateEndOfService({
      basicSalary: fin.BasicSalary,
      hireDate: emp.HireDate,
      terminationDate,
      reason,
      remainingLeaveDays: Math.max(0, leaveSum.remainingPaidDays),
      pendingLoans,
      workingDaysPerMonth: db.settings.WorkingDaysPerMonth,
      first5Rate: db.settings.EosFirst5YearsRate,
      after5Rate: db.settings.EosAfter5YearsRate,
    });
  }, [
    emp,
    fin,
    leaveSum,
    pendingLoans,
    terminationDate,
    reason,
    db.settings.WorkingDaysPerMonth,
    db.settings.EosFirst5YearsRate,
    db.settings.EosAfter5YearsRate,
  ]);

  const handleSave = () => {
    if (!emp || !fin || !leaveSum) return;
    onSaveTermination({
      EmployeeID: emp.EmployeeID,
      TerminationDate: terminationDate,
      Reason: reason,
      YearsOfService: calc.yearsOfService,
      LastBasicSalary: fin.BasicSalary,
      EOSAmount: calc.eosAmount,
      RemainingLeaveDays: Math.max(0, leaveSum.remainingPaidDays),
      LeaveCompensation: calc.leaveCompensation,
      PendingLoansDeduction: pendingLoans,
      FinalSettlement: calc.finalSettlement,
      ClearanceDone: false,
      Notes: notes.trim(),
    });
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">نهاية الخدمة والمستحقات النهائية</h1>
          <p className="text-sm text-slate-500 mt-1">
            حاسبة تلقائية لمكافأة نهاية الخدمة وبدل الإجازات وخصم السلف المتبقية مع إخلاء الطرف.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md whitespace-nowrap self-start sm:self-auto"
        >
          <Printer className="w-4 h-4" />
          طباعة التسوية
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Inputs */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4 no-print">
          <h2 className="text-base font-semibold text-slate-900">معطيات حساب المستحقات</h2>
          <label className="block text-xs font-medium text-slate-700">
            اختر الموظف
            <select
              value={empId}
              onChange={(e) => setEmpId(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {db.employees.map((e) => (
                <option key={e.EmployeeID} value={e.EmployeeID}>
                  {e.FullName} ({e.EmployeeCode})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700">
            تاريخ نهاية الخدمة
            <input
              type="date"
              value={terminationDate}
              onChange={(e) => setTerminationDate(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            سبب إنهاء الخدمة
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as TerminationRecord['Reason'])}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="انتهاء عقد">انتهاء عقد (مكافأة كاملة)</option>
              <option value="إنهاء من الشركة">إنهاء من الشركة (مكافأة كاملة)</option>
              <option value="تقاعد">تقاعد (مكافأة كاملة)</option>
              <option value="وفاة">وفاة (مكافأة كاملة)</option>
              <option value="استقالة">استقالة (حسب شرائح الخدمة)</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700">
            ملاحظات إخلاء الطرف
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <button
            type="button"
            onClick={handleSave}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
          >
            <Save className="w-4 h-4" />
            اعتماد وحفظ سجل التسوية
          </button>
        </div>

        {/* Settlement Sheet */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          {/* Official Company Letterhead (print-only) */}
          <div className="print-only border-b-2 border-slate-900 pb-4 mb-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xl font-bold text-slate-900">{db.settings.CompanyName}</div>
                {db.settings.CompanySubtitle && (
                  <div className="text-xs text-slate-600 mt-0.5">{db.settings.CompanySubtitle}</div>
                )}
              </div>
              <div className="text-left text-[11px] text-slate-600 space-y-0.5">
                {db.settings.CommercialReg && <div>السجل التجاري: <span dir="ltr" className="mono-num">{db.settings.CommercialReg}</span></div>}
                {db.settings.CompanyPhone && <div>الهاتف: <span dir="ltr" className="mono-num">{db.settings.CompanyPhone}</span></div>}
                {db.settings.CompanyAddress && <div>{db.settings.CompanyAddress}</div>}
              </div>
            </div>
          </div>

          <div className="border-b border-slate-200 pb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">بيان تسوية مستحقات نهاية الخدمة</h2>
              <p className="text-xs text-slate-500 mt-1">
                {emp?.FullName} · تاريخ التعيين <span dir="ltr" className="mono-num inline-block">{emp?.HireDate}</span> · تاريخ الإنهاء{' '}
                <span dir="ltr" className="mono-num inline-block">{terminationDate}</span>
              </p>
            </div>
            <div className="text-left text-xs text-slate-600">
              <div>مدة الخدمة</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">{calc.yearsOfService} سنة</div>
            </div>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">آخر راتب أساسي</dt>
              <dd className="tabular-nums font-medium">{formatCurrency(fin?.BasicSalary ?? 0, db.settings.Currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">مكافأة نهاية الخدمة ({reason})</dt>
              <dd className="tabular-nums font-semibold text-teal-800">
                <span dir="ltr" className="inline-block">+{calc.eosAmount.toLocaleString('en-US')}</span> {db.settings.Currency}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">
                تعويض رصيد الإجازات المتبقي ({Math.max(0, leaveSum?.remainingPaidDays ?? 0)} يوم)
              </dt>
              <dd className="tabular-nums font-semibold text-teal-800">
                <span dir="ltr" className="inline-block">+{calc.leaveCompensation.toLocaleString('en-US')}</span> {db.settings.Currency}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">خصم رصيد السلف النشطة</dt>
              <dd className="tabular-nums font-semibold text-red-700">
                <span dir="ltr" className="inline-block">−{pendingLoans.toLocaleString('en-US')}</span> {db.settings.Currency}
              </dd>
            </div>
            <div className="flex justify-between items-center border-t border-slate-200 pt-4">
              <dt className="text-base font-bold text-slate-900">صافي التسوية النهائية المستحقة</dt>
              <dd className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(calc.finalSettlement, db.settings.Currency)}
              </dd>
            </div>
          </dl>

          {emp && db.assets.some((a) => a.EmployeeID === emp.EmployeeID && a.Status === 'مستلم') && (
            <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-900 space-y-1">
              <div className="font-semibold">تنبيه إخلاء الطرف: توجد عهد مستلمة غير مرتجعة لهذا الموظف:</div>
              <div>
                {db.assets
                  .filter((a) => a.EmployeeID === emp.EmployeeID && a.Status === 'مستلم')
                  .map((a) => `${a.AssetName} (${a.SerialNo || 'بدون تسلسلي'})`)
                  .join(' · ')}
              </div>
            </div>
          )}

          {/* Official Signature Block (print-only) */}
          <div className="print-only pt-10 mt-8 border-t border-slate-200">
            <div className="grid grid-cols-3 gap-6 text-center text-xs text-slate-700">
              <div>
                <div className="font-bold">توقيع الموظف</div>
                <div className="mt-10 border-b border-slate-400 mx-4" />
              </div>
              <div>
                <div className="font-bold">الموارد البشرية</div>
                <div className="mt-10 border-b border-slate-400 mx-4" />
              </div>
              <div>
                <div className="font-bold">المدير المالي / الاعتماد</div>
                <div className="mt-10 border-b border-slate-400 mx-4" />
              </div>
            </div>
            {db.settings.ReportFooterText && (
              <div className="text-[10px] text-slate-500 text-center mt-8">{db.settings.ReportFooterText}</div>
            )}
          </div>
        </div>
      </div>

      {/* Saved Settlements Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden no-print">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">سجل التسويات المحفوظة ({db.terminations.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-4">الموظف</th>
                <th className="py-3 px-4">تاريخ الإنهاء</th>
                <th className="py-3 px-4">السبب</th>
                <th className="py-3 px-4">الخدمة</th>
                <th className="py-3 px-4">المكافأة</th>
                <th className="py-3 px-4">بدل الإجازات</th>
                <th className="py-3 px-4">خصم السلف</th>
                <th className="py-3 px-4">الصافي</th>
                <th className="py-3 px-4">إخلاء الطرف</th>
                <th className="py-3 px-4 w-14">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {db.terminations.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-xs text-slate-500">
                    لا توجد تسويات نهاية خدمة محفوظة بعد.
                  </td>
                </tr>
              ) : (
                db.terminations.map((t) => (
                  <tr key={t.TerminationID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {db.employees.find((e) => e.EmployeeID === t.EmployeeID)?.FullName}
                    </td>
                    <td className="py-3 px-4 mono-num text-xs">{t.TerminationDate}</td>
                    <td className="py-3 px-4 text-xs">{t.Reason}</td>
                    <td className="py-3 px-4 tabular-nums">{t.YearsOfService} سنة</td>
                    <td className="py-3 px-4 tabular-nums">{formatCurrency(t.EOSAmount, db.settings.Currency)}</td>
                    <td className="py-3 px-4 tabular-nums">{formatCurrency(t.LeaveCompensation, db.settings.Currency)}</td>
                    <td className="py-3 px-4 tabular-nums text-red-700">{formatCurrency(t.PendingLoansDeduction, db.settings.Currency)}</td>
                    <td className="py-3 px-4 tabular-nums font-bold">{formatCurrency(t.FinalSettlement, db.settings.Currency)}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onToggleClearance(t.TerminationID)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border ${
                          t.ClearanceDone
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.ClearanceDone ? 'مكتمل' : 'قيد الإجراء'}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onDeleteTermination(t.TerminationID)}
                        aria-label={`حذف تسوية #${t.TerminationID}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
