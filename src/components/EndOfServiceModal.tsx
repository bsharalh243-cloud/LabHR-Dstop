import { useMemo, useState } from 'react';
import { Calculator, Printer, Save, X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { HRDatabase, TerminationRecord } from '../types/hr';
import {
  calculateEndOfServiceSettlement,
  formatCurrencySimple,
  getEmployeeOpenCommitments,
} from '../utils/operationsSuite';

interface EndOfServiceModalProps {
  db: HRDatabase;
  initialEmployeeId?: number;
  onClose: () => void;
  onSaveTermination?: (record: Omit<TerminationRecord, 'TerminationID'>) => void;
}

export function EndOfServiceModal({
  db,
  initialEmployeeId,
  onClose,
  onSaveTermination,
}: EndOfServiceModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [selectedEmpId, setSelectedEmpId] = useState<number>(
    initialEmployeeId || db.employees[0]?.EmployeeID || 0
  );
  const employee = db.employees.find((e) => e.EmployeeID === selectedEmpId);
  const financial = db.employeeFinancial.find((f) => f.EmployeeID === selectedEmpId);
  const dept = employee ? db.departments.find((d) => d.DepartmentID === employee.DepartmentID) : undefined;
  const pos = employee ? db.positions.find((p) => p.PositionID === employee.PositionID) : undefined;

  const commitments = useMemo(
    () =>
      selectedEmpId
        ? getEmployeeOpenCommitments(db, selectedEmpId)
        : { activeLoansBalance: 0, activeDebtsBalance: 0, unreturnedAssets: [] },
    [db, selectedEmpId]
  );

  const [reason, setReason] = useState<TerminationRecord['Reason']>('استقالة');
  const [terminationDate, setTerminationDate] = useState<string>(
    employee?.TerminationDate || today
  );
  const [remainingLeaveDays, setRemainingLeaveDays] = useState<string>('0');
  const [workedDaysFinal, setWorkedDaysFinal] = useState<string>('0');
  const [otherAdditions, setOtherAdditions] = useState<string>('0');
  const [otherDeductions, setOtherDeductions] = useState<string>('0');
  const [deductLoans, setDeductLoans] = useState<boolean>(true);
  const [deductDebts, setDeductDebts] = useState<boolean>(true);
  const [rateFirst5, setRateFirst5] = useState<string>(
    String(db.settings.EosFirst5YearsRate ?? 0)
  );
  const [rateAfter5, setRateAfter5] = useState<string>(
    String(db.settings.EosAfter5YearsRate ?? 0)
  );
  const [notes, setNotes] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const calc = useMemo(
    () =>
      calculateEndOfServiceSettlement({
        basicSalary: financial?.BasicSalary || 0,
        hireDate: employee?.HireDate || '',
        terminationDate,
        remainingLeaveDays: Number(remainingLeaveDays) || 0,
        workedDaysInFinalMonth: Number(workedDaysFinal) || 0,
        pendingLoansDeduction: deductLoans ? commitments.activeLoansBalance : 0,
        pendingDebtsDeduction: deductDebts ? commitments.activeDebtsBalance : 0,
        otherAdditions: Number(otherAdditions) || 0,
        otherDeductions: Number(otherDeductions) || 0,
        rateFirst5DaysPerYear: Number(rateFirst5) || 0,
        rateAfter5DaysPerYear: Number(rateAfter5) || 0,
        workingDaysPerMonth: db.settings.WorkingDaysPerMonth || 30,
        reason,
      }),
    [
      financial,
      employee,
      terminationDate,
      remainingLeaveDays,
      workedDaysFinal,
      deductLoans,
      deductDebts,
      commitments,
      otherAdditions,
      otherDeductions,
      rateFirst5,
      rateAfter5,
      db.settings.WorkingDaysPerMonth,
      reason,
    ]
  );

  const handleSave = () => {
    if (!employee || !onSaveTermination) return;
    onSaveTermination({
      EmployeeID: employee.EmployeeID,
      TerminationDate: terminationDate,
      Reason: reason,
      YearsOfService: calc.yearsOfService,
      LastBasicSalary: financial?.BasicSalary || 0,
      EOSAmount: calc.eosAmount,
      RemainingLeaveDays: Number(remainingLeaveDays) || 0,
      LeaveCompensation: calc.leaveCompensation,
      PendingLoansDeduction: deductLoans
        ? commitments.activeLoansBalance + (deductDebts ? commitments.activeDebtsBalance : 0)
        : deductDebts
          ? commitments.activeDebtsBalance
          : 0,
      FinalSettlement: calc.finalSettlement,
      ClearanceDone: commitments.unreturnedAssets.length === 0,
      Notes: notes,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto print-sheet-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="حاسبة نهاية الخدمة وبراءة الذمة"
    >
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-4xl my-6 overflow-hidden print-sheet-page">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              حاسبة نهاية الخدمة وبراءة الذمة (طباعة A4 — بالأيام)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {onSaveTermination && employee && (
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
              >
                <Save className="w-3.5 h-3.5" />
                حفظ في سجل الإنهاء
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!employee}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              طباعة المخالصة A4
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

        <div className="p-6 space-y-5">
          {savedNotice && (
            <div className="no-print flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
              <CheckCircle2 className="w-4 h-4" />
              تم حفظ سجل المخالصة في قاعدة البيانات بنجاح.
            </div>
          )}

          {/* Controls */}
          <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">الموظف</span>
              <select
                value={selectedEmpId}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setSelectedEmpId(nextId);
                  const nextEmp = db.employees.find((x) => x.EmployeeID === nextId);
                  setTerminationDate(nextEmp?.TerminationDate || today);
                }}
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
              <span className="font-medium text-slate-700">تاريخ إنهاء الخدمة</span>
              <input
                type="date"
                value={terminationDate}
                onChange={(e) => setTerminationDate(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">سبب الإنهاء</span>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as TerminationRecord['Reason'])}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
              >
                <option value="استقالة">استقالة</option>
                <option value="انتهاء عقد">انتهاء عقد</option>
                <option value="إنهاء من الشركة">إنهاء من الشركة</option>
                <option value="تقاعد">تقاعد</option>
                <option value="وفاة">وفاة</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">أيام العمل بالشهر الأخير</span>
              <input
                type="number"
                min={0}
                value={workedDaysFinal}
                onChange={(e) => setWorkedDaysFinal(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">رصيد الإجازات المتبقي (أيام)</span>
              <input
                type="number"
                min={0}
                value={remainingLeaveDays}
                onChange={(e) => setRemainingLeaveDays(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">معدل أول 5 سنوات (أيام/سنة)</span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={rateFirst5}
                onChange={(e) => setRateFirst5(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">معدل ما بعد 5 سنوات (أيام/سنة)</span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={rateAfter5}
                onChange={(e) => setRateAfter5(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">إضافات / بدلات أخرى</span>
              <input
                type="number"
                min={0}
                value={otherAdditions}
                onChange={(e) => setOtherAdditions(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">خصومات أخرى</span>
              <input
                type="number"
                min={0}
                value={otherDeductions}
                onChange={(e) => setOtherDeductions(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md tabular-nums"
              />
            </label>
            <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductLoans}
                  onChange={(e) => setDeductLoans(e.target.checked)}
                />
                <span>
                  خصم رصيد السلف ({formatCurrencySimple(commitments.activeLoansBalance, db.settings)})
                </span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductDebts}
                  onChange={(e) => setDeductDebts(e.target.checked)}
                />
                <span>
                  خصم المديونيات ({formatCurrencySimple(commitments.activeDebtsBalance, db.settings)})
                </span>
              </label>
            </div>
          </div>

          {!employee ? (
            <div className="text-center py-12 text-xs text-slate-500 border border-dashed border-slate-300 rounded-md">
              لا يوجد موظف محدد. أضف موظفاً أولاً أو اختره من القائمة أعلاه.
            </div>
          ) : (
            <div className="space-y-5 text-xs">
              {/* Official Letterhead */}
              <div className="flex items-center justify-between border-b-2 border-teal-700 pb-4">
                <div className="flex items-center gap-3">
                  {db.settings.CompanyLogo && (
                    <img
                      src={db.settings.CompanyLogo}
                      alt="شعار المنشأة"
                      className="w-12 h-12 object-contain border border-slate-200 rounded-md p-1 bg-white"
                    />
                  )}
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {db.settings.CompanyName || 'نظام شؤون أفراد المعمل'}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {db.settings.CompanySubtitle || 'وثيقة مخالصة نهائية وبراءة ذمة'}
                    </p>
                  </div>
                </div>
                <div className="text-left text-[11px] text-slate-600 space-y-0.5">
                  <div className="font-bold text-slate-900 text-xs">
                    مخالصة نهاية خدمة وبراءة ذمة
                  </div>
                  <div>تاريخ الإصدار: {today}</div>
                  <div>المرجع: EOS-{employee.EmployeeCode || employee.EmployeeID}</div>
                </div>
              </div>

              {/* Employee Info Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-slate-200 rounded-md p-3.5 bg-slate-50/70">
                <div>
                  <span className="text-slate-500 block">اسم الموظف</span>
                  <strong className="text-slate-900">{employee.FullName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">الرقم الوظيفي</span>
                  <strong className="text-slate-900 tabular-nums">
                    {employee.EmployeeCode || employee.EmployeeID}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">الإدارة / الوظيفة</span>
                  <strong className="text-slate-900">
                    {dept?.DepartmentName || '—'} / {pos?.PositionName || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">الراتب الأساسي / اليومي</span>
                  <strong className="text-slate-900 tabular-nums">
                    {formatCurrencySimple(financial?.BasicSalary || 0, db.settings)} ({calc.dailyRate}/يوم)
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">تاريخ التعيين</span>
                  <strong className="text-slate-900 tabular-nums">{employee.HireDate || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">تاريخ انتهاء الخدمة</span>
                  <strong className="text-slate-900 tabular-nums">{terminationDate || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">مدة الخدمة الفعلية</span>
                  <strong className="text-slate-900 tabular-nums">
                    {calc.yearsOfService} سنة ({calc.serviceDays} يوم)
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">سبب إنهاء الخدمة</span>
                  <strong className="text-slate-900">{reason}</strong>
                </div>
              </div>

              {/* Financial Breakdown Table */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-emerald-200 rounded-md overflow-hidden">
                  <div className="bg-emerald-50 px-3 py-2 font-bold text-emerald-800 border-b border-emerald-200">
                    أولاً: المستحقات (بالأيام)
                  </div>
                  <div className="divide-y divide-slate-100">
                    <div className="flex justify-between px-3 py-2">
                      <span>مكافأة نهاية الخدمة ({calc.first5YearsDays + calc.after5YearsDays} يوم)</span>
                      <strong className="tabular-nums">{formatCurrencySimple(calc.eosAmount, db.settings)}</strong>
                    </div>
                    <div className="flex justify-between px-3 py-2">
                      <span>بدل رصيد الإجازات ({remainingLeaveDays || 0} يوم)</span>
                      <strong className="tabular-nums">{formatCurrencySimple(calc.leaveCompensation, db.settings)}</strong>
                    </div>
                    <div className="flex justify-between px-3 py-2">
                      <span>مستحق أيام العمل الأخيرة ({workedDaysFinal || 0} يوم)</span>
                      <strong className="tabular-nums">{formatCurrencySimple(calc.finalMonthSalary, db.settings)}</strong>
                    </div>
                    <div className="flex justify-between px-3 py-2">
                      <span>إضافات / بدلات أخرى</span>
                      <strong className="tabular-nums">{formatCurrencySimple(Number(otherAdditions) || 0, db.settings)}</strong>
                    </div>
                    <div className="flex justify-between px-3 py-2 bg-emerald-50/60 font-bold text-emerald-800">
                      <span>إجمالي المستحقات</span>
                      <span className="tabular-nums">{formatCurrencySimple(calc.grossEntitlements, db.settings)}</span>
                    </div>
                  </div>
                </div>

                <div className="border border-rose-200 rounded-md overflow-hidden">
                  <div className="bg-rose-50 px-3 py-2 font-bold text-rose-800 border-b border-rose-200">
                    ثانياً: الاستقطاعات والالتزامات
                  </div>
                  <div className="divide-y divide-slate-100">
                    <div className="flex justify-between px-3 py-2">
                      <span>رصيد السلف المتبقي</span>
                      <strong className="tabular-nums">
                        {formatCurrencySimple(deductLoans ? commitments.activeLoansBalance : 0, db.settings)}
                      </strong>
                    </div>
                    <div className="flex justify-between px-3 py-2">
                      <span>رصيد المديونيات على الموظف</span>
                      <strong className="tabular-nums">
                        {formatCurrencySimple(deductDebts ? commitments.activeDebtsBalance : 0, db.settings)}
                      </strong>
                    </div>
                    <div className="flex justify-between px-3 py-2">
                      <span>خصومات أخرى</span>
                      <strong className="tabular-nums">{formatCurrencySimple(Number(otherDeductions) || 0, db.settings)}</strong>
                    </div>
                    <div className="flex justify-between px-3 py-2 text-slate-500">
                      <span>العُهد غير المسلّمة</span>
                      <strong className="tabular-nums">{commitments.unreturnedAssets.length} عهدة</strong>
                    </div>
                    <div className="flex justify-between px-3 py-2 bg-rose-50/60 font-bold text-rose-800">
                      <span>إجمالي الاستقطاعات</span>
                      <span className="tabular-nums">{formatCurrencySimple(calc.totalDeductions, db.settings)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Net Settlement Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-teal-50 border-2 border-teal-700/40 rounded-md px-5 py-3.5">
                <div>
                  <div className="text-[11px] text-teal-800 font-medium">
                    صافي المستحق النهائي للمخالصة وبراءة الذمة
                  </div>
                  <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrencySimple(calc.finalSettlement, db.settings)}
                  </div>
                </div>
                {Number(rateFirst5) === 0 && Number(rateAfter5) === 0 && (
                  <div className="no-print text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                    ملاحظة: معدلات أيام المكافأة/سنة = 0 حالياً — اضبطها أعلاه أو من الإعدادات حسب لائحة المعمل.
                  </div>
                )}
              </div>

              {/* Unreturned Assets Clearance Warning */}
              {commitments.unreturnedAssets.length > 0 && (
                <div className="border border-amber-200 bg-amber-50 rounded-md p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800">
                    <AlertTriangle className="w-4 h-4" />
                    عُهد غير مسترجعة يجب إخلاؤها قبل صرف المخالصة ({commitments.unreturnedAssets.length})
                  </div>
                  <ul className="list-disc pr-5 text-[11px] text-amber-900 space-y-0.5">
                    {commitments.unreturnedAssets.map((a) => (
                      <li key={a.AssetID}>
                        {a.AssetName} ({a.Category}) — الرقم التسلسلي: {a.SerialNo || '—'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Notes */}
              <div className="space-y-1">
                <label className="font-medium text-slate-700">ملاحظات المخالصة وإخلاء الطرف</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أدخل أي ملاحظات رسمية تظهر في نموذج الطباعة..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                />
              </div>

              {/* Declaration + Signatures */}
              <p className="text-[11px] text-slate-600 leading-relaxed border-t border-slate-200 pt-3">
                أقر أنا الموقع أدناه باستلام كافة مستحقاتي الموضحة أعلاه بالكامل، وتُعد هذه الوثيقة إبراء ذمة نهائياً وشاملاً بين الطرفين بعد استلام كامل العُهد الرسمية.
              </p>

              <div className="grid grid-cols-3 gap-6 pt-6 text-center text-[11px] text-slate-700">
                <div className="space-y-6">
                  <div className="font-semibold">توقيع الموظف المستلم</div>
                  <div className="border-t border-slate-400 pt-1 text-slate-500">{employee.FullName}</div>
                </div>
                <div className="space-y-6">
                  <div className="font-semibold">{db.settings.SignatureCenterLabel || 'الموارد البشرية / الشؤون الإدارية'}</div>
                  <div className="border-t border-slate-400 pt-1 text-slate-500">الاسم والتوقيع</div>
                </div>
                <div className="space-y-6">
                  <div className="font-semibold">{db.settings.SignatureLeftLabel || 'المدير العام / الاعتماد'}</div>
                  <div className="border-t border-slate-400 pt-1 text-slate-500">الختم والتوقيع</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
