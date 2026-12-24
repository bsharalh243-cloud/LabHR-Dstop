import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  Printer,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import { buildEmployee360Dossier, type Employee360Dossier } from '../utils/employee360';
import { formatCurrency } from '../utils/hrEngine';

interface EmployeeComprehensivePrintSheetProps {
  db: HRDatabase;
  employeeId: number;
  initialBatchAll?: boolean;
  onExportAccessExcel: (mode: 'single' | 'all') => void;
  onClose: () => void;
}

type PrintScope = 'full' | 'core7';

function SingleEmployeeA4Page({
  db,
  dossier,
  scope,
  isFirst,
  leaveTypeMap,
  reportDate,
}: {
  db: HRDatabase;
  dossier: Employee360Dossier;
  scope: PrintScope;
  isFirst: boolean;
  leaveTypeMap: Map<number, string>;
  reportDate: string;
}) {
  const cur = db.settings.Currency;
  const activeContract =
    dossier.contracts.find((c) => c.Status === 'ساري') ?? dossier.contracts[0] ?? null;

  return (
    <article
      className={`print-sheet-page bg-white border border-slate-200 rounded-lg shadow-lg p-6 md:p-8 max-w-[210mm] mx-auto text-slate-900 space-y-5 ${
        isFirst ? '' : 'print-page-break mt-6'
      }`}
      data-testid={`print-page-${dossier.employee.EmployeeCode}`}
    >
      {/* Official A4 Letterhead */}
      <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div className="flex items-start gap-3">
          {db.settings.CompanyLogo && (
            <img
              src={db.settings.CompanyLogo}
              alt={db.settings.CompanyName || 'شعار المنشأة'}
              className="w-12 h-12 object-contain rounded border border-slate-200 bg-white shrink-0"
            />
          )}
          <div>
            <div className="text-lg font-bold text-slate-900">{db.settings.CompanyName || 'نظام شؤون أفراد المعمل'}</div>
            <div className="text-xs text-teal-800 font-semibold mt-0.5">
              التقرير الاستعلامي الشامل لبيانات الموظف ({scope === 'full' ? 'ملف كامل 360°' : 'الأقسام الأساسية السبعة'})
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              متوافق مع هيكل قاعدة البيانات المعتمدة — أستوديو Microsoft Access
            </div>
          </div>
        </div>
        <div className="text-left text-[11px] text-slate-600 space-y-0.5 shrink-0">
          <div>
            مرجع التقرير:{' '}
            <span dir="ltr" className="mono-num font-bold text-slate-900">
              RPT-360-{dossier.employee.EmployeeCode}-{db.settings.ActivePayrollMonth.replace('-', '')}
            </span>
          </div>
          <div>
            تاريخ الإصدار: <span dir="ltr" className="mono-num">{reportDate}</span>
          </div>
          <div>
            شهر المسير النشط: <span dir="ltr" className="mono-num font-semibold">{db.settings.ActivePayrollMonth}</span>
          </div>
        </div>
      </header>

      {/* Executive Identity Banner */}
      <div className="bg-slate-900 text-white rounded-md px-5 py-3.5 flex items-center justify-between gap-4 print-avoid-break">
        <div className="flex items-center gap-3.5">
          {dossier.employee.Photo ? (
            <img
              src={dossier.employee.Photo}
              alt={dossier.employee.FullName}
              className="w-12 h-12 rounded object-cover border border-teal-400/60"
            />
          ) : (
            <div className="w-12 h-12 rounded bg-teal-700 border border-teal-400/40 flex items-center justify-center text-lg font-bold">
              {dossier.employee.FullName.slice(0, 1)}
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span dir="ltr" className="mono-num text-[11px] px-1.5 py-0.5 bg-teal-600/40 rounded text-teal-100">
                {dossier.employee.EmployeeCode}
              </span>
              <span className="text-[11px] px-1.5 py-0.5 bg-white/15 rounded">{dossier.employee.Status}</span>
              <span className="text-[11px] text-slate-300">{dossier.kpi.totalLinkedRecords} سجلاً مرتبطاً</span>
            </div>
            <h2 className="text-base font-bold mt-0.5">{dossier.employee.FullName}</h2>
            <p className="text-[11px] text-slate-300">
              {dossier.position?.PositionName ?? '—'} · {dossier.department?.DepartmentName ?? '—'} · {dossier.employee.Branch}
            </p>
          </div>
        </div>
        <div className="text-left text-[11px] text-slate-300 space-y-0.5 shrink-0">
          <div>التعيين: <span dir="ltr" className="mono-num text-white">{dossier.employee.HireDate}</span></div>
          <div>الخدمة: <strong className="text-white">{dossier.kpi.yearsOfService}</strong> سنة</div>
          <div>العقد الساري: <span dir="ltr" className="mono-num text-teal-200">{activeContract?.ContractNo ?? '—'}</span></div>
        </div>
      </div>

      {/* 8-KPI Summary Strip */}
      <div className="grid grid-cols-4 gap-px bg-slate-200 border border-slate-300 rounded overflow-hidden text-center print-avoid-break">
        {[
          { label: 'الراتب الأساسي', val: formatCurrency(dossier.financial.BasicSalary, cur) },
          { label: 'إجمالي البدلات', val: formatCurrency(dossier.kpi.totalAllowances, cur) },
          { label: 'صافي الشهر النشط', val: formatCurrency(dossier.activePayroll.NetSalary, cur), strong: true },
          { label: 'المتبقي من السلف', val: formatCurrency(dossier.kpi.loansRemaining, cur) },
          { label: 'رصيد الإجازة المتبقي', val: `${dossier.leaveSummary.remainingPaidDays} يوم` },
          { label: 'معدل الانضباط', val: `${dossier.attendanceStats.punctualityRate}%` },
          { label: 'متوسط التقييم', val: dossier.kpi.avgAppraisalScore !== null ? `${dossier.kpi.avgAppraisalScore}/100` : '—' },
          { label: 'العهد المسلمة حالياً', val: `${dossier.kpi.assetsInCustodyCount} عهدة` },
        ].map((k) => (
          <div key={k.label} className={`px-2 py-2 ${k.strong ? 'bg-emerald-50' : 'bg-slate-50'}`}>
            <div className="text-[10px] text-slate-600">{k.label}</div>
            <div className={`text-xs font-bold tabular-nums mt-0.5 ${k.strong ? 'text-emerald-800' : 'text-slate-900'}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* 1. Basic Data */}
      <section className="print-avoid-break space-y-2">
        <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-teal-700 px-3 py-1.5">
          1. البيانات الأساسية والشخصية والهيكل التنظيمي (tblEmployees + 1:1)
        </h3>
        <div className="grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px] border border-slate-200 rounded p-3">
          {[
            ['رقم البصمة', dossier.employee.FingerprintID, true],
            ['رقم الهوية', dossier.employee.NationalID, true],
            ['انتهاء الهوية', dossier.employee.IDExpiryDate, true],
            ['الجنسية', dossier.employee.Nationality, false],
            ['الجنس / الحالة', `${dossier.employee.Gender} · ${dossier.employee.MaritalStatus}`, false],
            ['تاريخ الميلاد', dossier.employee.BirthDate || '—', true],
            ['العمر', dossier.kpi.ageYears !== null ? `${dossier.kpi.ageYears} سنة` : '—', false],
            ['الجوال', dossier.employee.Mobile, true],
            ['بريد العمل', dossier.employee.WorkEmail, true],
            ['المعالون', String(dossier.employee.DependentsCount), false],
            ['المدير المباشر', dossier.directManager?.FullName ?? 'الإدارة العليا', false],
            ['نوع التوظيف / الفئة', `${dossier.employee.EmploymentType} · ${dossier.employee.EmployeeCategory}`, false],
            ['موقع العمل', dossier.employee.WorkLocation, false],
            ['جهة الطوارئ', `${dossier.employee.EmergencyContactName} (${dossier.employee.EmergencyContactRelation})`, false],
            ['جوال الطوارئ', dossier.employee.EmergencyContactPhone, true],
            ['العنوان', dossier.employee.Address, false],
            ['البنك', dossier.financial.BankName || '—', false],
            ['رقم الآيبان (IBAN)', dossier.financial.IBAN || '—', true],
            ['طريقة الصرف', dossier.financial.PaymentMethod, false],
            ['مركز التكلفة', dossier.financial.CostCenter || '—', true],
            ['رقم التأمين الصحي', dossier.financial.HealthInsuranceNo || '—', true],
          ].map(([label, val, ltr]) => (
            <div key={String(label)} className="border-b border-slate-100 pb-1">
              <span className="text-[10px] text-slate-500 block">{label}</span>
              <span className={`font-semibold text-slate-900 ${ltr ? 'mono-num' : ''}`} dir={ltr ? 'ltr' : 'rtl'}>
                {val || '—'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Contracts & Allowances */}
      <section className="print-avoid-break space-y-2">
        <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-teal-700 px-3 py-1.5">
          2. العقود والبدلات المعتمدة (tblContracts / tblAllowances) — {dossier.contracts.length} عقد · {dossier.allowances.length} بدل
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <table className="w-full text-[11px] text-right border border-slate-200 border-collapse">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="border border-slate-200 px-2 py-1">رقم العقد</th>
                <th className="border border-slate-200 px-2 py-1">النوع</th>
                <th className="border border-slate-200 px-2 py-1">الفترة</th>
                <th className="border border-slate-200 px-2 py-1">الأساسي</th>
                <th className="border border-slate-200 px-2 py-1">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {dossier.contracts.length === 0 ? (
                <tr><td colSpan={5} className="p-2 text-center text-slate-400">لا توجد عقود مسجلة</td></tr>
              ) : (
                dossier.contracts.map((c) => (
                  <tr key={c.ContractID}>
                    <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{c.ContractNo}</td>
                    <td className="border border-slate-200 px-2 py-1">{c.ContractType}</td>
                    <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{c.StartDate} → {c.EndDate}</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums whitespace-nowrap">{formatCurrency(c.BasicSalary, cur)}</td>
                    <td className="border border-slate-200 px-2 py-1">{c.Status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <table className="w-full text-[11px] text-right border border-slate-200 border-collapse">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="border border-slate-200 px-2 py-1">نوع البدل</th>
                <th className="border border-slate-200 px-2 py-1">المبلغ</th>
                <th className="border border-slate-200 px-2 py-1">الطبيعة</th>
                <th className="border border-slate-200 px-2 py-1">السريان</th>
              </tr>
            </thead>
            <tbody>
              {dossier.allowances.length === 0 ? (
                <tr><td colSpan={4} className="p-2 text-center text-slate-400">لا توجد بدلات مسجلة</td></tr>
              ) : (
                dossier.allowances.map((a) => (
                  <tr key={a.AllowanceID}>
                    <td className="border border-slate-200 px-2 py-1 font-semibold">{a.AllowanceType}</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums whitespace-nowrap">{formatCurrency(a.Amount, cur)}</td>
                    <td className="border border-slate-200 px-2 py-1">{a.IsFixed ? 'ثابت' : 'متغير'}</td>
                    <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{a.EffectiveDate}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Payroll (Active Slip + History + Bonuses/Penalties/Deductions) */}
      <section className="print-avoid-break space-y-2">
        <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-teal-700 px-3 py-1.5">
          3. الرواتب والمكافآت والجزاءات والخصومات (tblPayrollDetails) — {dossier.payrollHistory.length} مسير
        </h3>
        <table className="w-full text-[11px] text-right border border-slate-200 border-collapse">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="border border-slate-200 px-2 py-1">الشهر</th>
              <th className="border border-slate-200 px-2 py-1">الأساسي</th>
              <th className="border border-slate-200 px-2 py-1">البدلات</th>
              <th className="border border-slate-200 px-2 py-1">مكافآت</th>
              <th className="border border-slate-200 px-2 py-1">أيام الغياب</th>
              <th className="border border-slate-200 px-2 py-1">الاستقطاعات</th>
              <th className="border border-slate-200 px-2 py-1">قسط السلفة</th>
              <th className="border border-slate-200 px-2 py-1">الصافي</th>
              <th className="border border-slate-200 px-2 py-1">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {(dossier.payrollHistory.length > 0 ? dossier.payrollHistory : [dossier.activePayroll]).map((p) => (
              <tr key={`${p.PayrollDetailID}-${p.PayrollMonth}`}>
                <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{p.PayrollMonth}</td>
                <td className="border border-slate-200 px-2 py-1 tabular-nums">{p.BasicSalary.toLocaleString('en-US')}</td>
                <td className="border border-slate-200 px-2 py-1 tabular-nums">{p.TotalAllowances.toLocaleString('en-US')}</td>
                <td className="border border-slate-200 px-2 py-1 tabular-nums">{p.BonusesAmount.toLocaleString('en-US')}</td>
                <td className="border border-slate-200 px-2 py-1 tabular-nums">{p.AbsenceDays}</td>
                <td className="border border-slate-200 px-2 py-1 tabular-nums text-red-700">{p.TotalDeductions.toLocaleString('en-US')}</td>
                <td className="border border-slate-200 px-2 py-1 tabular-nums">{p.LoanInstallment.toLocaleString('en-US')}</td>
                <td className="border border-slate-200 px-2 py-1 tabular-nums font-bold text-emerald-800">{p.NetSalary.toLocaleString('en-US')}</td>
                <td className="border border-slate-200 px-2 py-1">{p.Status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(dossier.bonuses.length + dossier.penalties.length + dossier.deductions.length) > 0 && (
          <div className="text-[11px] bg-slate-50 border border-slate-200 rounded px-3 py-2 flex flex-wrap gap-4">
            <span>إجمالي المكافآت: <strong className="text-emerald-700 tabular-nums">{formatCurrency(dossier.kpi.totalBonuses, cur)}</strong> ({dossier.bonuses.length})</span>
            <span>إجمالي الجزاءات: <strong className="text-red-700 tabular-nums">{formatCurrency(dossier.kpi.totalPenalties, cur)}</strong> ({dossier.penalties.length})</span>
            <span>الخصومات المخصصة: <strong className="text-amber-800 tabular-nums">{formatCurrency(dossier.kpi.totalCustomDeductions, cur)}</strong> ({dossier.deductions.length})</span>
          </div>
        )}
      </section>

      {/* 4. Loans & Care */}
      <section className="print-avoid-break space-y-2">
        <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-teal-700 px-3 py-1.5">
          4. السلف والأقساط والرعاية الاجتماعية (tblLoans / tblCareRecords) — {dossier.loans.length} سلفة · {dossier.careRecords.length} رعاية
        </h3>
        <table className="w-full text-[11px] text-right border border-slate-200 border-collapse">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="border border-slate-200 px-2 py-1">البند</th>
              <th className="border border-slate-200 px-2 py-1">المرجع / الشهر</th>
              <th className="border border-slate-200 px-2 py-1">السبب / المزوّد</th>
              <th className="border border-slate-200 px-2 py-1">الإجمالي</th>
              <th className="border border-slate-200 px-2 py-1">المسدد</th>
              <th className="border border-slate-200 px-2 py-1">المتبقي</th>
              <th className="border border-slate-200 px-2 py-1">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {dossier.loans.length === 0 && dossier.careRecords.length === 0 ? (
              <tr><td colSpan={7} className="p-2 text-center text-slate-400">لا توجد سلف أو سجلات رعاية مسجلة</td></tr>
            ) : (
              <>
                {dossier.loans.map((l) => (
                  <tr key={`ln-${l.LoanID}`}>
                    <td className="border border-slate-200 px-2 py-1 font-semibold">سلفة</td>
                    <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">LN-{l.LoanID} ({l.StartMonth})</td>
                    <td className="border border-slate-200 px-2 py-1">{l.Reason || '—'} · قسط {l.MonthlyInstallment.toLocaleString('en-US')}</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums">{l.TotalAmount.toLocaleString('en-US')}</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums">{l.PaidAmount.toLocaleString('en-US')}</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums font-bold">{Math.max(0, l.TotalAmount - l.PaidAmount).toLocaleString('en-US')}</td>
                    <td className="border border-slate-200 px-2 py-1">{l.Status}</td>
                  </tr>
                ))}
                {dossier.careRecords.map((c) => (
                  <tr key={`cr-${c.CareID}`}>
                    <td className="border border-slate-200 px-2 py-1">رعاية ({c.CareType})</td>
                    <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{c.CareCode} ({c.CareDate})</td>
                    <td className="border border-slate-200 px-2 py-1">{c.Provider || '—'} (منفصلة عن المسير)</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums">{c.Amount.toLocaleString('en-US')}</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums">{c.Amount.toLocaleString('en-US')}</td>
                    <td className="border border-slate-200 px-2 py-1 tabular-nums">0</td>
                    <td className="border border-slate-200 px-2 py-1">{c.Status}</td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>
      </section>

      {/* 5. Attendance (UNCLIPPED) */}
      <section className="space-y-2">
        <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-teal-700 px-3 py-1.5">
          5. الحضور والانضباط وسجل البصمة الكامل (tblAttendance) — {dossier.attendance.length} سجل
        </h3>
        <div className="grid grid-cols-3 gap-2 text-center text-[11px] bg-slate-50 border border-slate-200 rounded p-2 print-avoid-break">
          <div>حاضر: <strong className="text-emerald-700">{dossier.attendanceStats.presentDays}</strong></div>
          <div>متأخر: <strong className="text-amber-700">{dossier.attendanceStats.lateDays}</strong></div>
          <div>غائب: <strong className="text-red-700">{dossier.attendanceStats.absentDays}</strong></div>
        </div>
        <table className="w-full text-[11px] text-right border border-slate-200 border-collapse">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="border border-slate-200 px-2 py-1">التاريخ</th>
              <th className="border border-slate-200 px-2 py-1">الدخول</th>
              <th className="border border-slate-200 px-2 py-1">الخروج</th>
              <th className="border border-slate-200 px-2 py-1">الحالة</th>
              <th className="border border-slate-200 px-2 py-1">المصدر</th>
            </tr>
          </thead>
          <tbody>
            {dossier.attendance.length === 0 ? (
              <tr><td colSpan={5} className="p-2 text-center text-slate-400">لا توجد سجلات حضور</td></tr>
            ) : (
              dossier.attendance.map((a) => (
                <tr key={a.AttendanceID}>
                  <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{a.AttendanceDate}</td>
                  <td className="border border-slate-200 px-2 py-1 mono-num">{a.CheckIn || '—'}</td>
                  <td className="border border-slate-200 px-2 py-1 mono-num">{a.CheckOut || '—'}</td>
                  <td className="border border-slate-200 px-2 py-1">{a.Status}</td>
                  <td className="border border-slate-200 px-2 py-1">{a.Source}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* 6. Leaves & Permissions (UNCLIPPED) */}
      <section className="space-y-2">
        <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-teal-700 px-3 py-1.5">
          6. الإجازات والمأذونيات (tblLeaves / tblPermissions)
        </h3>
        <div className="grid grid-cols-4 gap-2 text-center text-[11px] bg-slate-50 border border-slate-200 rounded p-2 print-avoid-break">
          <div>الاستحقاق السنوي: <strong>{dossier.leaveSummary.entitlement} يوم</strong></div>
          <div>المستهلك المدفوع: <strong>{dossier.leaveSummary.usedPaidDays} يوم</strong></div>
          <div>بدون راتب: <strong>{dossier.leaveSummary.usedUnpaidDays} يوم</strong></div>
          <div>الرصيد المتبقي: <strong className="text-teal-800">{dossier.leaveSummary.remainingPaidDays} يوم</strong></div>
        </div>
        <table className="w-full text-[11px] text-right border border-slate-200 border-collapse">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="border border-slate-200 px-2 py-1">نوع الطلب</th>
              <th className="border border-slate-200 px-2 py-1">التصنيف</th>
              <th className="border border-slate-200 px-2 py-1">الفترة / التاريخ</th>
              <th className="border border-slate-200 px-2 py-1">المدة</th>
              <th className="border border-slate-200 px-2 py-1">السبب</th>
              <th className="border border-slate-200 px-2 py-1">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {dossier.leaveRequests.length === 0 && dossier.permissions.length === 0 ? (
              <tr><td colSpan={5} className="p-2 text-center text-slate-400">لا توجد طلبات إجازة أو مأذونيات</td></tr>
            ) : (
              <>
                {dossier.leaveRequests.map((l) => (
                  <tr key={`lv-${l.LeaveID}`}>
                    <td className="border border-slate-200 px-2 py-1 font-semibold">إجازة</td>
                    <td className="border border-slate-200 px-2 py-1">{leaveTypeMap.get(l.LeaveTypeID) ?? '—'}</td>
                    <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{l.StartDate} → {l.EndDate}</td>
                    <td className="border border-slate-200 px-2 py-1 whitespace-nowrap">{l.DaysCount} يوم</td>
                    <td className="border border-slate-200 px-2 py-1">{l.Reason || '—'}</td>
                    <td className="border border-slate-200 px-2 py-1">{l.Status}</td>
                  </tr>
                ))}
                {dossier.permissions.map((p) => (
                  <tr key={`pr-${p.PermissionID}`}>
                    <td className="border border-slate-200 px-2 py-1 font-semibold">مأذونية</td>
                    <td className="border border-slate-200 px-2 py-1">{p.PermissionType}</td>
                    <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{p.PermissionDate}</td>
                    <td className="border border-slate-200 px-2 py-1 whitespace-nowrap">{p.FromTime ? `${p.FromTime} - ${p.ToTime}` : '—'}</td>
                    <td className="border border-slate-200 px-2 py-1">{p.Reason || '—'}</td>
                    <td className="border border-slate-200 px-2 py-1">{p.Status}</td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>
      </section>

      {/* 7. Custody Assets (Dedicated Pillar) */}
      <section className="print-avoid-break space-y-2">
        <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-teal-700 px-3 py-1.5">
          7. العهد والأصول المسلمة للموظف (tblAssets) — {dossier.assets.length} إجمالي ({dossier.kpi.assetsInCustodyCount} قائمة)
        </h3>
        <table className="w-full text-[11px] text-right border border-slate-200 border-collapse">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="border border-slate-200 px-2 py-1">اسم العهدة / الأصل</th>
              <th className="border border-slate-200 px-2 py-1">الفئة</th>
              <th className="border border-slate-200 px-2 py-1">الرقم التسلسلي</th>
              <th className="border border-slate-200 px-2 py-1">تاريخ التسليم</th>
              <th className="border border-slate-200 px-2 py-1">تاريخ الإرجاع</th>
              <th className="border border-slate-200 px-2 py-1">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {dossier.assets.length === 0 ? (
              <tr><td colSpan={5} className="p-2 text-center text-slate-400">لا توجد عهد مسجلة باسم الموظف</td></tr>
            ) : (
              dossier.assets.map((ast) => (
                <tr key={ast.AssetID}>
                  <td className="border border-slate-200 px-2 py-1 font-semibold">{ast.AssetName}</td>
                  <td className="border border-slate-200 px-2 py-1">{ast.Category}</td>
                  <td className="border border-slate-200 px-2 py-1 mono-num">{ast.SerialNo || '—'}</td>
                  <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{ast.HandoverDate}</td>
                  <td className="border border-slate-200 px-2 py-1 mono-num whitespace-nowrap">{ast.ReturnDate || '—'}</td>
                  <td className="border border-slate-200 px-2 py-1 font-semibold">{ast.Status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* 8. Extended Full System Snapshot (when scope === 'full') */}
      {scope === 'full' && (
        <section className="space-y-2 print-avoid-break">
          <h3 className="text-xs font-bold text-slate-900 bg-slate-100 border-r-4 border-slate-700 px-3 py-1.5">
            8. البيانات التكميلية (المشاريع والميدان، التطوير والتقييم، الامتثال والوثائق، وروابط ERP والتدقيق)
          </h3>
          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="border border-slate-200 rounded p-2.5 space-y-1">
              <div className="font-bold text-slate-800">الميدان والمشاريع والدورات</div>
              <div>مشاريع يديرها: <strong>{dossier.projectsManaged.length}</strong> · مواقع يشرف عليها: <strong>{dossier.sitesSupervised.length}</strong></div>
              <div>دورات العمل الميدانية: <strong>{dossier.workCycles.length}</strong> · حركات المعمل: <strong>{dossier.labMoves.length}</strong></div>
              {dossier.projectsManaged.length > 0 && (
                <div className="text-slate-600">
                  {dossier.projectsManaged.map((p) => p.ProjectName).join('، ')}
                </div>
              )}
            </div>
            <div className="border border-slate-200 rounded p-2.5 space-y-1">
              <div className="font-bold text-slate-800">التطوير والتقييم والامتثال</div>
              <div>المؤهلات: <strong>{dossier.qualifications.length}</strong> · الخبرات: <strong>{dossier.experience.length}</strong> · الدورات: <strong>{dossier.training.length}</strong> ({dossier.kpi.totalTrainingHours} س)</div>
              <div>التقييمات: <strong>{dossier.appraisals.length}</strong> · الوثائق المؤرشفة: <strong>{dossier.documents.length}</strong> · تنبيهات الامتثال: <strong className={dossier.complianceAlerts.length > 0 ? 'text-red-700' : 'text-emerald-700'}>{dossier.complianceAlerts.length}</strong></div>
              <div>رخصة مهنية: <span className="mono-num">{dossier.compliance.ProfessionalLicenseNo || '—'}</span> · تأمين صحي: <span className="mono-num">{dossier.compliance.HealthInsuranceExpiry || '—'}</span></div>
            </div>
            <div className="border border-slate-200 rounded p-2.5 space-y-1">
              <div className="font-bold text-slate-800">الربط المالي والمخزني (ERP 15–18)</div>
              <div>السندات: <strong>{dossier.relatedVouchers.length}</strong> · أوامر الشراء: <strong>{dossier.relatedPurchaseOrders.length}</strong></div>
              <div>حركات المخازن: <strong>{dossier.relatedStockMovements.length}</strong> · القيود اليومية: <strong>{dossier.relatedJournalEntries.length}</strong></div>
            </div>
            <div className="border border-slate-200 rounded p-2.5 space-y-1">
              <div className="font-bold text-slate-800">سجل التدقيق والتغييرات</div>
              <div>إجمالي الحركات المسجلة للموظف: <strong>{dossier.auditEntries.length}</strong></div>
              {dossier.auditEntries.slice(0, 2).map((a) => (
                <div key={a.AuditID} className="text-[10px] text-slate-600 truncate">
                  [{a.Action}] {a.Details}
                </div>
              ))}
            </div>
          </div>
          {dossier.terminations.length > 0 && (
            <div className="border border-slate-300 bg-slate-50 rounded p-2.5 text-[11px]">
              <strong>تسوية نهاية الخدمة:</strong>{' '}
              {dossier.terminations.map((t) => (
                <span key={t.TerminationID}>
                  تاريخ الإنهاء {t.TerminationDate} · السبب: {t.Reason} · سنوات الخدمة: {t.YearsOfService} · الصافي: {formatCurrency(t.FinalSettlement, cur)}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Official Signature Footer */}
      <footer className="pt-4 mt-4 border-t border-slate-300 print-avoid-break">
        <div className="grid grid-cols-3 gap-6 text-center text-[11px]">
          <div>
            <div className="font-bold text-slate-800">{db.settings.SignatureRightLabel || 'إعداد الموارد البشرية'}</div>
            <div className="h-9 border-b border-dashed border-slate-400 mt-3" />
            <div className="text-[10px] text-slate-500 mt-1">الاسم والتوقيع</div>
          </div>
          <div>
            <div className="font-bold text-slate-800">{db.settings.SignatureCenterLabel || 'اعتماد الإدارة العليا'}</div>
            <div className="h-9 border-b border-dashed border-slate-400 mt-3" />
            <div className="text-[10px] text-slate-500 mt-1">الختم والتوقيع</div>
          </div>
          <div>
            <div className="font-bold text-slate-800">{db.settings.SignatureLeftLabel || 'إقرار واستلام الموظف'}</div>
            <div className="h-9 border-b border-dashed border-slate-400 mt-3" />
            <div className="text-[10px] text-slate-500 mt-1">{dossier.employee.FullName}</div>
          </div>
        </div>
        <div className="text-[10px] text-slate-400 text-center mt-3">
          {db.settings.ReportFooterText || db.settings.CompanyName || 'نظام شؤون أفراد المعمل'} · تاريخ الطباعة: {reportDate}
        </div>
      </footer>
    </article>
  );
}

export function EmployeeComprehensivePrintSheet({
  db,
  employeeId,
  initialBatchAll = false,
  onExportAccessExcel,
  onClose,
}: EmployeeComprehensivePrintSheetProps) {
  const [scope, setScope] = useState<PrintScope>('full');
  const [batchAll, setBatchAll] = useState<boolean>(initialBatchAll);

  useEffect(() => {
    document.body.classList.add('printing-dossier-sheet');
    return () => {
      document.body.classList.remove('printing-dossier-sheet');
    };
  }, []);

  const reportDate = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const leaveTypeMap = useMemo(
    () => new Map(db.leaveTypes.map((t) => [t.LeaveTypeID, t.TypeName])),
    [db.leaveTypes]
  );

  const dossiers = useMemo(() => {
    if (batchAll) {
      return db.employees
        .map((e) => buildEmployee360Dossier(db, e.EmployeeID))
        .filter((d): d is Employee360Dossier => d !== null);
    }
    const single = buildEmployee360Dossier(db, employeeId);
    return single ? [single] : [];
  }, [db, employeeId, batchAll]);

  return createPortal(
    <div
      className="print-portal-host print-sheet-overlay fixed inset-0 z-50 bg-slate-900/92 backdrop-blur-xs overflow-y-auto p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="معاينة التقرير الاستعلامي الشامل للطباعة أو PDF"
    >
      {/* Floating Control Toolbar (Hidden on Print/PDF) */}
      <div className="no-print sticky top-0 z-20 max-w-[245mm] mx-auto mb-3 bg-white border border-slate-200 rounded-lg shadow-lg px-3.5 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-md text-xs shrink-0">
            <button
              type="button"
              onClick={() => setBatchAll(false)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded whitespace-nowrap ${
                !batchAll ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              موظف واحد
            </button>
            <button
              type="button"
              onClick={() => setBatchAll(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded whitespace-nowrap ${
                batchAll ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              جميع الموظفين ({db.employees.length})
            </button>
          </div>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-md text-xs shrink-0">
            <button
              type="button"
              onClick={() => setScope('full')}
              className={`px-2.5 py-1.5 font-medium rounded whitespace-nowrap ${
                scope === 'full' ? 'bg-slate-900 text-white' : 'text-slate-700'
              }`}
            >
              شامل (كافة الأقسام)
            </button>
            <button
              type="button"
              onClick={() => setScope('core7')}
              className={`px-2.5 py-1.5 font-medium rounded whitespace-nowrap ${
                scope === 'core7' ? 'bg-slate-900 text-white' : 'text-slate-700'
              }`}
            >
              7 أقسام أساسية
            </button>
          </div>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onExportAccessExcel(batchAll ? 'all' : 'single')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel (هيكل Access)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            طباعة / حفظ PDF (A4)
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المعاينة"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            إغلاق
          </button>
        </div>
      </div>

      {/* Helper hint */}
      <div className="no-print max-w-[210mm] mx-auto mb-3 text-center">
        <span className="inline-block bg-slate-800 border border-slate-700 text-[11px] text-slate-200 px-3.5 py-1 rounded-md">
          تم عرض كافة السجلات كاملةً دون قصّ — عند الضغط على «طباعة / حفظ PDF» اختر <strong className="text-white">«حفظ بتنسيق PDF»</strong> (A4 عمودي).
        </span>
      </div>

      {/* Printable Pages */}
      <div data-testid="comprehensive-print-sheet">
        {dossiers.map((d, idx) => (
          <SingleEmployeeA4Page
            key={d.employee.EmployeeID}
            db={db}
            dossier={d}
            scope={scope}
            isFirst={idx === 0}
            leaveTypeMap={leaveTypeMap}
            reportDate={reportDate}
          />
        ))}
      </div>
    </div>,
    document.body
  );
}
