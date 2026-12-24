import { readSystemMetadata, writeSystemMetadata } from './systemMetadataStore';
import type {
  AssetCustody,
  HRDatabase,
  NavSectionId,
  PayrollItem,
  SystemSettings,
  TerminationRecord,
} from '../types/hr';

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function diffDays(fromIso: string, toIso: string): number {
  if (!fromIso || !toIso) return 0;
  const a = Date.parse(fromIso.slice(0, 10));
  const b = Date.parse(toIso.slice(0, 10));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((b - a) / (24 * 60 * 60 * 1000));
}

// =========================================================================
// 1. حاسبة نهاية الخدمة ومخالصة المستحقات (بالأيام، بدون قيم افتراضية مخترعة)
// =========================================================================

export interface EOSCalculationInput {
  basicSalary: number;
  hireDate: string;
  terminationDate: string;
  remainingLeaveDays: number;
  workedDaysInFinalMonth: number;
  pendingLoansDeduction: number;
  pendingDebtsDeduction: number;
  otherAdditions?: number;
  otherDeductions?: number;
  /** عدد الأيام المستحقة عن كل سنة للخمس سنوات الأولى (من إعدادات المدير — 0 إن لم تُضبط) */
  rateFirst5DaysPerYear: number;
  /** عدد الأيام المستحقة عن كل سنة بعد الخمس سنوات (من إعدادات المدير — 0 إن لم تُضبط) */
  rateAfter5DaysPerYear: number;
  workingDaysPerMonth: number;
  reason: TerminationRecord['Reason'];
}

export interface EOSCalculationResult {
  serviceDays: number;
  yearsOfService: number;
  dailyRate: number;
  first5YearsDays: number;
  after5YearsDays: number;
  eosAmount: number;
  leaveCompensation: number;
  finalMonthSalary: number;
  grossEntitlements: number;
  totalDeductions: number;
  finalSettlement: number;
}

export function calculateEndOfServiceSettlement(
  input: EOSCalculationInput
): EOSCalculationResult {
  const daysDivisor = input.workingDaysPerMonth > 0 ? input.workingDaysPerMonth : 30;
  const basic = Math.max(0, Number(input.basicSalary) || 0);
  const dailyRate = round2(basic / daysDivisor);

  const serviceDays = Math.max(0, diffDays(input.hireDate, input.terminationDate));
  const yearsOfService = round2(serviceDays / 365);

  const first5Years = Math.min(yearsOfService, 5);
  const after5Years = Math.max(0, yearsOfService - 5);

  const first5Rate = Math.max(0, Number(input.rateFirst5DaysPerYear) || 0);
  const after5Rate = Math.max(0, Number(input.rateAfter5DaysPerYear) || 0);

  const first5YearsDays = round2(first5Years * first5Rate);
  const after5YearsDays = round2(after5Years * after5Rate);

  const eosAmount = round2((first5YearsDays + after5YearsDays) * dailyRate);
  const leaveCompensation = round2(Math.max(0, Number(input.remainingLeaveDays) || 0) * dailyRate);
  const finalMonthSalary = round2(
    Math.max(0, Number(input.workedDaysInFinalMonth) || 0) * dailyRate
  );
  const additions = Math.max(0, Number(input.otherAdditions) || 0);

  const grossEntitlements = round2(eosAmount + leaveCompensation + finalMonthSalary + additions);
  const totalDeductions = round2(
    Math.max(0, Number(input.pendingLoansDeduction) || 0) +
      Math.max(0, Number(input.pendingDebtsDeduction) || 0) +
      Math.max(0, Number(input.otherDeductions) || 0)
  );
  const finalSettlement = round2(grossEntitlements - totalDeductions);

  return {
    serviceDays,
    yearsOfService,
    dailyRate,
    first5YearsDays,
    after5YearsDays,
    eosAmount,
    leaveCompensation,
    finalMonthSalary,
    grossEntitlements,
    totalDeductions,
    finalSettlement,
  };
}

export function getEmployeeOpenCommitments(db: HRDatabase, employeeId: number): {
  activeLoansBalance: number;
  activeDebtsBalance: number;
  unreturnedAssets: AssetCustody[];
} {
  const activeLoansBalance = round2(
    (db.loans || [])
      .filter((l) => l.EmployeeID === employeeId && l.Status === 'نشطة')
      .reduce((acc, l) => acc + Math.max(0, (l.TotalAmount || 0) - (l.PaidAmount || 0)), 0)
  );
  const activeDebtsBalance = round2(
    (db.debts || [])
      .filter(
        (d) =>
          d.EmployeeID === employeeId &&
          d.Direction === 'لنا' &&
          d.Status !== 'مسددة'
      )
      .reduce((acc, d) => acc + Math.max(0, (d.TotalAmount || 0) - (d.PaidAmount || 0)), 0)
  );
  const unreturnedAssets = (db.assets || []).filter(
    (a) => a.EmployeeID === employeeId && a.Status === 'مستلم'
  );
  return { activeLoansBalance, activeDebtsBalance, unreturnedAssets };
}

export function getPreviousMonthIso(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  let year = Number(match[1]);
  let m = Number(match[2]) - 1;
  if (m < 1) {
    m = 12;
    year -= 1;
  }
  return `${year}-${String(m).padStart(2, '0')}`;
}

// =========================================================================
// 2. مقارنة مسيرات الرواتب بين شهرين (Variance Report)
// =========================================================================

export type PayrollVarianceKind = 'جديد' | 'خارج الكشف' | 'زيادة' | 'انخفاض' | 'مستقر';

export interface PayrollVarianceRow {
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  departmentName: string;
  prevNet: number;
  currNet: number;
  netDelta: number;
  basicDelta: number;
  deductionsDelta: number;
  loanDelta: number;
  kind: PayrollVarianceKind;
  note: string;
}

export interface PayrollVarianceReport {
  currentMonth: string;
  previousMonth: string;
  prevTotalNet: number;
  currTotalNet: number;
  totalNetDelta: number;
  newCount: number;
  removedCount: number;
  changedCount: number;
  rows: PayrollVarianceRow[];
}

export function comparePayrollMonths(
  db: HRDatabase,
  currentMonth: string,
  previousMonth?: string
): PayrollVarianceReport {
  const prevMonth = previousMonth || getPreviousMonthIso(currentMonth);
  const currItems = db.payroll.filter((p) => p.PayrollMonth === currentMonth);
  const prevItems = db.payroll.filter((p) => p.PayrollMonth === prevMonth);

  const currMap = new Map<number, PayrollItem>(currItems.map((p) => [p.EmployeeID, p]));
  const prevMap = new Map<number, PayrollItem>(prevItems.map((p) => [p.EmployeeID, p]));
  const empMap = new Map(db.employees.map((e) => [e.EmployeeID, e]));
  const deptMap = new Map(db.departments.map((d) => [d.DepartmentID, d.DepartmentName]));

  const allIds = new Set<number>([...currMap.keys(), ...prevMap.keys()]);
  const rows: PayrollVarianceRow[] = [];

  for (const id of allIds) {
    const curr = currMap.get(id);
    const prev = prevMap.get(id);
    const emp = empMap.get(id);

    const prevNet = round2(prev?.NetSalary || 0);
    const currNet = round2(curr?.NetSalary || 0);
    const netDelta = round2(currNet - prevNet);
    const basicDelta = round2((curr?.BasicSalary || 0) - (prev?.BasicSalary || 0));
    const deductionsDelta = round2((curr?.TotalDeductions || 0) - (prev?.TotalDeductions || 0));
    const loanDelta = round2((curr?.LoanInstallment || 0) - (prev?.LoanInstallment || 0));

    let kind: PayrollVarianceKind = 'مستقر';
    const notes: string[] = [];

    if (curr && !prev) {
      kind = 'جديد';
      notes.push('موظف جديد في مسير هذا الشهر');
    } else if (!curr && prev) {
      kind = 'خارج الكشف';
      notes.push('غير مدرج في مسير هذا الشهر');
    } else if (Math.abs(netDelta) >= 0.01) {
      kind = netDelta > 0 ? 'زيادة' : 'انخفاض';
      if (Math.abs(basicDelta) >= 0.01) notes.push(`فرق الأساسي ${basicDelta > 0 ? '+' : ''}${basicDelta}`);
      if (Math.abs(deductionsDelta) >= 0.01) notes.push(`فرق الخصومات ${deductionsDelta > 0 ? '+' : ''}${deductionsDelta}`);
      if (Math.abs(loanDelta) >= 0.01) notes.push(`فرق قسط السلفة ${loanDelta > 0 ? '+' : ''}${loanDelta}`);
      if (notes.length === 0) notes.push('تغيّر في البدلات أو المكافآت');
    }

    rows.push({
      employeeId: id,
      employeeName: emp?.FullName || `#${id}`,
      employeeCode: emp?.EmployeeCode || String(id),
      departmentName: emp ? deptMap.get(emp.DepartmentID) || '—' : '—',
      prevNet,
      currNet,
      netDelta,
      basicDelta,
      deductionsDelta,
      loanDelta,
      kind,
      note: notes.join(' · ') || 'مطابق للشهر السابق',
    });
  }

  rows.sort((a, b) => Math.abs(b.netDelta) - Math.abs(a.netDelta));

  const prevTotalNet = round2(prevItems.reduce((s, p) => s + (p.NetSalary || 0), 0));
  const currTotalNet = round2(currItems.reduce((s, p) => s + (p.NetSalary || 0), 0));

  return {
    currentMonth,
    previousMonth: prevMonth,
    prevTotalNet,
    currTotalNet,
    totalNetDelta: round2(currTotalNet - prevTotalNet),
    newCount: rows.filter((r) => r.kind === 'جديد').length,
    removedCount: rows.filter((r) => r.kind === 'خارج الكشف').length,
    changedCount: rows.filter((r) => r.kind === 'زيادة' || r.kind === 'انخفاض').length,
    rows,
  };
}

// =========================================================================
// 3. قائمة التحقق الآلية قبل إقفال الشهر (Pre-Close Checklist)
// =========================================================================

export interface PreCloseCheckItem {
  id: string;
  title: string;
  detail: string;
  count: number;
  status: 'ok' | 'warn' | 'blocker';
  targetSection: NavSectionId;
}

export interface PreCloseChecklistResult {
  month: string;
  readyToLock: boolean;
  okCount: number;
  warnCount: number;
  blockerCount: number;
  items: PreCloseCheckItem[];
}

export function buildPreCloseChecklist(db: HRDatabase, month: string): PreCloseChecklistResult {
  const activeEmployees = db.employees.filter((e) => e.IsActive && e.Status !== 'منتهي');

  const pendingLeaves = db.leaveRequests.filter(
    (l) => l.Status === 'قيد الانتظار' && (l.StartDate.startsWith(month) || l.EndDate.startsWith(month))
  ).length;

  const pendingPermissions = db.permissions.filter(
    (p) => p.Status === 'قيد الانتظار' && p.PermissionDate.startsWith(month)
  ).length;

  const empWithAttendance = new Set(
    db.attendance.filter((a) => a.AttendanceDate.startsWith(month)).map((a) => a.EmployeeID)
  );
  const missingAttendance = activeEmployees.filter((e) => !empWithAttendance.has(e.EmployeeID)).length;

  const monthPayroll = db.payroll.filter((p) => p.PayrollMonth === month);
  const draftPayroll = monthPayroll.filter((p) => p.Status === 'مسودة').length;
  const unpaidPayroll = monthPayroll.filter((p) => p.Status === 'معتمد').length;

  const overdueDebts = (db.debts || []).filter((d) => d.Status === 'متأخرة').length;
  const pendingRemittances = (db.remittances || []).filter((r) => r.Status === 'معلق').length;
  const maintenanceAssets = db.assets.filter((a) => a.Status === 'صيانة').length;
  const pendingExpenses = (db.expenses || []).filter((x) => x.Status === 'مسودة' && x.ExpenseDate.startsWith(month)).length;

  const items: PreCloseCheckItem[] = [
    {
      id: 'leaves',
      title: 'طلبات الإجازات والمأذونيات المعلّقة',
      detail:
        pendingLeaves + pendingPermissions === 0
          ? 'تم البت في جميع طلبات الشهر'
          : `${pendingLeaves} إجازة · ${pendingPermissions} مأذونية بانتظار القرار`,
      count: pendingLeaves + pendingPermissions,
      status: pendingLeaves + pendingPermissions > 0 ? 'blocker' : 'ok',
      targetSection: 'leaves',
    },
    {
      id: 'payroll_generated',
      title: 'توليد مسير الرواتب للشهر',
      detail:
        monthPayroll.length === 0
          ? activeEmployees.length === 0
            ? 'لا يوجد موظفون نشطون'
            : 'لم يُولَّد مسير لهذا الشهر بعد'
          : `${monthPayroll.length} كشف راتب · ${draftPayroll} مسودة · ${unpaidPayroll} معتمد غير مدفوع`,
      count: monthPayroll.length === 0 && activeEmployees.length > 0 ? 1 : draftPayroll + unpaidPayroll,
      status:
        monthPayroll.length === 0 && activeEmployees.length > 0
          ? 'blocker'
          : draftPayroll > 0
            ? 'warn'
            : 'ok',
      targetSection: 'payroll',
    },
    {
      id: 'attendance',
      title: 'تغطية سجلات الحضور للموظفين النشطين',
      detail:
        missingAttendance === 0
          ? 'جميع الموظفين النشطين لديهم سجلات حضور'
          : `${missingAttendance} موظفاً بدون أي سجل حضور في ${month}`,
      count: missingAttendance,
      status: missingAttendance > 0 ? 'warn' : 'ok',
      targetSection: 'attendance',
    },
    {
      id: 'expenses',
      title: 'مصروفات ونفقات مسودة هذا الشهر',
      detail:
        pendingExpenses === 0
          ? 'لا توجد مصروفات مسودة غير معتمدة'
          : `${pendingExpenses} مصروف بانتظار الاعتماد أو الإلغاء`,
      count: pendingExpenses,
      status: pendingExpenses > 0 ? 'warn' : 'ok',
      targetSection: 'expenses',
    },
    {
      id: 'debts_remit',
      title: 'المديونيات المتأخرة والحوالات المعلّقة',
      detail:
        overdueDebts + pendingRemittances === 0
          ? 'جميع المديونيات والحوالات مسوّاة'
          : `${overdueDebts} مديونية متأخرة · ${pendingRemittances} حوالة معلّقة`,
      count: overdueDebts + pendingRemittances,
      status: overdueDebts + pendingRemittances > 0 ? 'warn' : 'ok',
      targetSection: 'debts',
    },
    {
      id: 'assets',
      title: 'العُهد في وضع الصيانة',
      detail:
        maintenanceAssets === 0
          ? 'لا توجد عُهد متأخرة في الصيانة'
          : `${maintenanceAssets} عهدة بحالة صيانة للمراجعة`,
      count: maintenanceAssets,
      status: maintenanceAssets > 0 ? 'warn' : 'ok',
      targetSection: 'loans',
    },
  ];

  const okCount = items.filter((i) => i.status === 'ok').length;
  const warnCount = items.filter((i) => i.status === 'warn').length;
  const blockerCount = items.filter((i) => i.status === 'blocker').length;

  return {
    month,
    readyToLock: blockerCount === 0,
    okCount,
    warnCount,
    blockerCount,
    items,
  };
}

// =========================================================================
// 4. كشف الحساب المالي الموحّد لكل موظف (Financial Ledger)
// =========================================================================

export interface LedgerEntry {
  id: string;
  date: string;
  category: 'راتب' | 'مكافأة' | 'جزاء/خصم' | 'سلفة' | 'رعاية' | 'مديونية' | 'حوالة';
  description: string;
  credit: number; // للموظف (+)
  debit: number; // على الموظف (-)
  runningBalance: number;
  status: string;
}

export interface EmployeeFinancialLedger {
  employeeId: number;
  totalCredit: number;
  totalDebit: number;
  netBalance: number;
  entries: LedgerEntry[];
}

export function buildEmployeeFinancialLedger(
  db: HRDatabase,
  employeeId: number
): EmployeeFinancialLedger {
  const raw: Array<Omit<LedgerEntry, 'runningBalance'>> = [];

  for (const p of db.payroll) {
    if (p.EmployeeID !== employeeId) continue;
    raw.push({
      id: `pay_${p.PayrollDetailID}`,
      date: p.PaidDate || `${p.PayrollMonth}-28`,
      category: 'راتب',
      description: `صافي مسير راتب شهر ${p.PayrollMonth}`,
      credit: round2(p.NetSalary),
      debit: 0,
      status: p.Status,
    });
  }

  for (const b of db.bonuses) {
    if (b.EmployeeID !== employeeId) continue;
    raw.push({
      id: `bon_${b.BonusID}`,
      date: b.DateIssued || `${b.Month}-01`,
      category: 'مكافأة',
      description: `${b.BonusType}${b.Reason ? ` — ${b.Reason}` : ''}`,
      credit: round2(b.Amount),
      debit: 0,
      status: 'مسجل',
    });
  }

  for (const pen of db.penalties) {
    if (pen.EmployeeID !== employeeId) continue;
    raw.push({
      id: `pen_${pen.PenaltyID}`,
      date: pen.DateIssued || `${pen.Month}-01`,
      category: 'جزاء/خصم',
      description: `${pen.PenaltyType}${pen.Reason ? ` — ${pen.Reason}` : ''}`,
      credit: 0,
      debit: round2(pen.Amount),
      status: 'مسجل',
    });
  }

  for (const l of db.loans) {
    if (l.EmployeeID !== employeeId) continue;
    raw.push({
      id: `loan_${l.LoanID}`,
      date: `${l.StartMonth}-01`,
      category: 'سلفة',
      description: `سلفة: ${l.Reason || '—'} (المسدّد: ${l.PaidAmount})`,
      credit: 0,
      debit: round2(Math.max(0, (l.TotalAmount || 0) - (l.PaidAmount || 0))),
      status: l.Status,
    });
  }

  for (const c of db.careRecords || []) {
    if (c.EmployeeID !== employeeId) continue;
    raw.push({
      id: `care_${c.CareID}`,
      date: c.CareDate,
      category: 'رعاية',
      description: `${c.CareType}${c.Beneficiary ? ` — ${c.Beneficiary}` : ''}`,
      credit: round2(c.Amount),
      debit: 0,
      status: c.Status,
    });
  }

  for (const d of db.debts || []) {
    if (d.EmployeeID !== employeeId) continue;
    const rem = round2(Math.max(0, (d.TotalAmount || 0) - (d.PaidAmount || 0)));
    raw.push({
      id: `debt_${d.DebtID}`,
      date: d.CreatedDate,
      category: 'مديونية',
      description: `${d.Direction === 'لنا' ? 'مديونية على الموظف' : 'مستحق للموظف'}: ${d.Reason || d.DebtCode}`,
      credit: d.Direction === 'علينا' ? rem : 0,
      debit: d.Direction === 'لنا' ? rem : 0,
      status: d.Status,
    });
  }

  for (const r of db.remittances || []) {
    if (r.EmployeeID !== employeeId) continue;
    raw.push({
      id: `rem_${r.RemittanceID}`,
      date: r.RemittanceDate,
      category: 'حوالة',
      description: `حوالة ${r.Direction}: ${r.ReferenceNo || r.RemittanceCode} (${r.Channel || '—'})`,
      credit: r.Direction === 'صادرة' ? round2(r.Amount) : 0,
      debit: r.Direction === 'واردة' ? round2(r.Amount) : 0,
      status: r.Status,
    });
  }

  raw.sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  let totalCredit = 0;
  let totalDebit = 0;
  const entries: LedgerEntry[] = raw.map((row) => {
    totalCredit += row.credit;
    totalDebit += row.debit;
    running = round2(running + row.credit - row.debit);
    return { ...row, runningBalance: running };
  });

  return {
    employeeId,
    totalCredit: round2(totalCredit),
    totalDebit: round2(totalDebit),
    netBalance: round2(totalCredit - totalDebit),
    entries,
  };
}

// =========================================================================
// 5. لوحة المهام والتذكيرات الشخصية (مربوطة بالملخص الصباحي)
// =========================================================================

export interface PersonalReminder {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  priority: 'عادي' | 'مهم' | 'عاجل';
  employeeId: number | null;
  departmentId: number | null;
  notes: string;
  done: boolean;
  createdAt: string;
}

const REMINDERS_KEY = 'labhr_reminders_v1';

export function loadReminders(): PersonalReminder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = readSystemMetadata(REMINDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReminders(list: PersonalReminder[]): void {
  if (typeof window === 'undefined') return;
  try {
    writeSystemMetadata(REMINDERS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function getDueReminders(
  list: PersonalReminder[],
  todayIso = new Date().toISOString().slice(0, 10),
  horizonDays = 7
): PersonalReminder[] {
  const limit = new Date(Date.parse(todayIso) + horizonDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return list
    .filter((r) => !r.done && (!r.dueDate || r.dueDate <= limit))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
}

// =========================================================================
// 6. دليل تجديد الوثائق والعقود الموحّد
// =========================================================================

export type ExpiryUrgency = 'منتهي' | 'خلال 7 أيام' | 'خلال 30 يوماً' | 'لاحقاً';

export interface UnifiedExpiryItem {
  id: string;
  sourceKind: 'عقد' | 'هوية' | 'تأمين صحي' | 'رخصة مهنية' | 'رخصة قيادة' | 'مستند';
  title: string;
  employeeId: number;
  employeeName: string;
  departmentId: number;
  departmentName: string;
  expiryDate: string;
  daysLeft: number;
  urgency: ExpiryUrgency;
}

export function buildUnifiedExpiryDirectory(
  db: HRDatabase,
  todayIso = new Date().toISOString().slice(0, 10),
  maxHorizonDays = 90
): UnifiedExpiryItem[] {
  const empMap = new Map(db.employees.map((e) => [e.EmployeeID, e]));
  const deptMap = new Map(db.departments.map((d) => [d.DepartmentID, d.DepartmentName]));
  const items: UnifiedExpiryItem[] = [];

  const pushIfValid = (
    id: string,
    sourceKind: UnifiedExpiryItem['sourceKind'],
    title: string,
    employeeId: number,
    expiryDate: string
  ) => {
    if (!expiryDate) return;
    const emp = empMap.get(employeeId);
    if (!emp || emp.Status === 'منتهي') return;
    const daysLeft = diffDays(todayIso, expiryDate);
    if (daysLeft > maxHorizonDays) return;
    const urgency: ExpiryUrgency =
      daysLeft < 0
        ? 'منتهي'
        : daysLeft <= 7
          ? 'خلال 7 أيام'
          : daysLeft <= 30
            ? 'خلال 30 يوماً'
            : 'لاحقاً';
    items.push({
      id,
      sourceKind,
      title,
      employeeId,
      employeeName: emp.FullName,
      departmentId: emp.DepartmentID,
      departmentName: deptMap.get(emp.DepartmentID) || '—',
      expiryDate,
      daysLeft,
      urgency,
    });
  };

  for (const e of db.employees) {
    pushIfValid(`id_${e.EmployeeID}`, 'هوية', `هوية وطنية (${e.NationalID || '—'})`, e.EmployeeID, e.IDExpiryDate);
  }
  for (const c of db.employeeCompliance) {
    pushIfValid(`hi_${c.EmployeeID}`, 'تأمين صحي', 'انتهاء التأمين الصحي', c.EmployeeID, c.HealthInsuranceExpiry);
    pushIfValid(
      `pl_${c.EmployeeID}`,
      'رخصة مهنية',
      `رخصة مهنية (${c.ProfessionalLicenseNo || '—'})`,
      c.EmployeeID,
      c.ProfessionalLicenseExpiry
    );
    pushIfValid(
      `dl_${c.EmployeeID}`,
      'رخصة قيادة',
      `رخصة قيادة (${c.DrivingLicenseNo || '—'})`,
      c.EmployeeID,
      c.DrivingLicenseExpiry
    );
  }
  for (const ct of db.contracts) {
    if (ct.Status !== 'ساري') continue;
    pushIfValid(`ct_${ct.ContractID}`, 'عقد', `عقد رقم ${ct.ContractNo || ct.ContractID}`, ct.EmployeeID, ct.EndDate);
  }
  for (const doc of db.documents) {
    pushIfValid(
      `doc_${doc.DocumentID}`,
      'مستند',
      doc.DocTitle || doc.DocType || 'مستند موظف',
      doc.EmployeeID,
      doc.ExpiryDate
    );
  }

  return items.sort((a, b) => a.daysLeft - b.daysLeft);
}

// =========================================================================
// 7. معالج إصلاح صحة البيانات والتكرارات (Data Health Wizard)
// =========================================================================

export interface DataHealthIssue {
  id: string;
  severity: 'error' | 'warning';
  category:
    | 'تكرار الهوية'
    | 'تكرار البصمة'
    | 'بيانات موظف ناقصة'
    | 'تاريخ حضور خارج العقد'
    | 'فارق رصيد سلفة'
    | 'سجل يتيم';
  title: string;
  detail: string;
  employeeId?: number;
  loanId?: number;
  autoFixType?: 'normalize_loan_status' | 'mark_overdue_debts';
  debtId?: number;
  targetSection: NavSectionId;
}

export function runEnhancedDataHealthScan(
  db: HRDatabase,
  todayIso = new Date().toISOString().slice(0, 10)
): DataHealthIssue[] {
  const issues: DataHealthIssue[] = [];
  const empMap = new Map(db.employees.map((e) => [e.EmployeeID, e]));
  const finMap = new Map(db.employeeFinancial.map((f) => [f.EmployeeID, f]));
  const deptSet = new Set(db.departments.map((d) => d.DepartmentID));

  // 1. Duplicate National IDs
  const nationalMap = new Map<string, number[]>();
  for (const e of db.employees) {
    const nid = (e.NationalID || '').trim();
    if (!nid) continue;
    nationalMap.set(nid, [...(nationalMap.get(nid) || []), e.EmployeeID]);
  }
  for (const [nid, ids] of nationalMap.entries()) {
    if (ids.length > 1) {
      issues.push({
        id: `dup_nid_${nid}`,
        severity: 'error',
        category: 'تكرار الهوية',
        title: `رقم هوية مكرر: ${nid}`,
        detail: `مرتبط بعدد ${ids.length} موظفين — يجب مراجعة السجلات لمنع تضارب البيانات.`,
        employeeId: ids[0],
        targetSection: 'employees',
      });
    }
  }

  // 2. Duplicate Fingerprint IDs
  const fpMap = new Map<string, number[]>();
  for (const e of db.employees) {
    const fp = (e.FingerprintID || '').trim();
    if (!fp) continue;
    fpMap.set(fp, [...(fpMap.get(fp) || []), e.EmployeeID]);
  }
  for (const [fp, ids] of fpMap.entries()) {
    if (ids.length > 1) {
      issues.push({
        id: `dup_fp_${fp}`,
        severity: 'error',
        category: 'تكرار البصمة',
        title: `رقم بصمة مكرر: ${fp}`,
        detail: `مستخدم في ملف ${ids.length} موظفين — سيؤثر على دقة استيراد الحضور.`,
        employeeId: ids[0],
        targetSection: 'employees',
      });
    }
  }

  // 3. Employees missing department or salary
  for (const e of db.employees) {
    if (e.Status === 'منتهي') continue;
    if (!deptSet.has(e.DepartmentID)) {
      issues.push({
        id: `emp_nodept_${e.EmployeeID}`,
        severity: 'warning',
        category: 'بيانات موظف ناقصة',
        title: `الموظف "${e.FullName}" بدون إدارة صالحة`,
        detail: 'حدّد القسم / الإدارة الصحيحة للموظف ليظهر بدقة في الفلاتر والتقارير.',
        employeeId: e.EmployeeID,
        targetSection: 'employees',
      });
    }
    const fin = finMap.get(e.EmployeeID);
    if (!fin || (fin.BasicSalary || 0) <= 0) {
      issues.push({
        id: `emp_nosal_${e.EmployeeID}`,
        severity: 'warning',
        category: 'بيانات موظف ناقصة',
        title: `الموظف "${e.FullName}" بدون راتب أساسي محدد`,
        detail: 'الراتب الأساسي صفر أو غير مسجّل، ما يؤثر على احتساب مسير الرواتب ونهاية الخدمة.',
        employeeId: e.EmployeeID,
        targetSection: 'employees',
      });
    }
  }

  // 4. Attendance before hire date
  for (const a of db.attendance) {
    const emp = empMap.get(a.EmployeeID);
    if (!emp) {
      issues.push({
        id: `att_orphan_${a.AttendanceID}`,
        severity: 'error',
        category: 'سجل يتيم',
        title: `سجل حضور #${a.AttendanceID} بدون موظف مرتبط`,
        detail: `بتاريخ ${a.AttendanceDate}`,
        targetSection: 'attendance',
      });
      continue;
    }
    if (emp.HireDate && a.AttendanceDate && a.AttendanceDate < emp.HireDate) {
      issues.push({
        id: `att_before_${a.AttendanceID}`,
        severity: 'warning',
        category: 'تاريخ حضور خارج العقد',
        title: `حضور قبل تاريخ التعيين — ${emp.FullName}`,
        detail: `تاريخ الحضور ${a.AttendanceDate} يسبق تاريخ التعيين ${emp.HireDate}`,
        employeeId: emp.EmployeeID,
        targetSection: 'attendance',
      });
    }
  }

  // 5. Loan balance status inconsistency (auto-fixable!)
  for (const l of db.loans) {
    if (l.Status === 'نشطة' && (l.PaidAmount || 0) >= (l.TotalAmount || 0) && (l.TotalAmount || 0) > 0) {
      issues.push({
        id: `loan_paid_${l.LoanID}`,
        severity: 'warning',
        category: 'فارق رصيد سلفة',
        title: `سلفة #${l.LoanID} مسددة بالكامل لكن حالتها ما زالت "نشطة"`,
        detail: `الإجمالي ${l.TotalAmount} · المسدّد ${l.PaidAmount}`,
        loanId: l.LoanID,
        employeeId: l.EmployeeID,
        autoFixType: 'normalize_loan_status',
        targetSection: 'loans',
      });
    }
  }

  // 6. Debts past due date still marked open (auto-fixable!)
  for (const d of db.debts || []) {
    if (
      d.DueDate &&
      d.DueDate < todayIso &&
      (d.Status === 'قائمة' || d.Status === 'مسددة جزئياً') &&
      (d.PaidAmount || 0) < (d.TotalAmount || 0)
    ) {
      issues.push({
        id: `debt_overdue_${d.DebtID}`,
        severity: 'warning',
        category: 'فارق رصيد سلفة',
        title: `مديونية "${d.PartyName}" تجاوزت تاريخ الاستحقاق (${d.DueDate})`,
        detail: `الحالة الحالية "${d.Status}" — يمكن تحديثها تلقائياً إلى "متأخرة".`,
        debtId: d.DebtID,
        autoFixType: 'mark_overdue_debts',
        targetSection: 'debts',
      });
    }
  }

  return issues;
}

export function formatCurrencySimple(amount: number, settings: SystemSettings): string {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return settings.Currency ? `${formatted} ${settings.Currency}` : formatted;
}
