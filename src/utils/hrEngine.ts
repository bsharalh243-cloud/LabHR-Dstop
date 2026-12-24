import type {
  EmployeeCompliance,
  EmployeeCore,
  EmployeeFinancial,
  HRDatabase,
  PayrollItem,
  TerminationRecord,
} from '../types/hr';

export interface IntegrityCheckResult {
  allowed: boolean;
  reason?: string;
}

export interface ComplianceAlert {
  id: string;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  category: 'انتهاء الهوية' | 'انتهاء التأمين الصحي' | 'الرخصة المهنية' | 'رخصة القيادة';
  expiryDate: string;
  daysRemaining: number;
  severity: 'منتهي' | 'عاجل' | 'قريب';
}

export interface LeaveSummary {
  entitlement: number;
  usedPaidDays: number;
  usedUnpaidDays: number;
  pendingDays: number;
  remainingPaidDays: number;
}

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function daysBetween(startIso: string, endIso: string): number {
  if (!startIso || !endIso) return 0;
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function canDeleteDepartment(db: HRDatabase, departmentId: number): IntegrityCheckResult {
  const posCount = db.positions.filter((p) => p.DepartmentID === departmentId).length;
  if (posCount > 0) {
    return {
      allowed: false,
      reason: `رفض التكامل المرجعي: لا يمكن حذف هذه الإدارة لوجود ${posCount} منصب وظيفي مرتبط بها في جدول tblPositions.`,
    };
  }
  const empCount = db.employees.filter((e) => e.DepartmentID === departmentId).length;
  if (empCount > 0) {
    return {
      allowed: false,
      reason: `رفض التكامل المرجعي: لا يمكن حذف هذه الإدارة لوجود ${empCount} موظف مسجل عليها في جدول tblEmployees.`,
    };
  }
  const childCount = db.departments.filter((d) => d.ParentDepartmentID === departmentId).length;
  if (childCount > 0) {
    return {
      allowed: false,
      reason: `رفض التكامل المرجعي: هذه الإدارة أم لـ ${childCount} إدارة فرعية.`,
    };
  }
  return { allowed: true };
}

export function canDeletePosition(db: HRDatabase, positionId: number): IntegrityCheckResult {
  const empCount = db.employees.filter((e) => e.PositionID === positionId).length;
  if (empCount > 0) {
    return {
      allowed: false,
      reason: `رفض التكامل المرجعي: لا يمكن حذف هذا المنصب لارتباطه بـ ${empCount} موظف في جدول tblEmployees.`,
    };
  }
  return { allowed: true };
}

export function canDeleteEmployee(db: HRDatabase, employeeId: number): IntegrityCheckResult {
  const subordinates = db.employees.filter((e) => e.DirectManagerID === employeeId).length;
  if (subordinates > 0) {
    return {
      allowed: false,
      reason: `رفض التكامل المرجعي: هذا الموظف مدير مباشر لـ ${subordinates} موظف. غيّر المدير المباشر لهم أولاً.`,
    };
  }
  const activeLoans = db.loans.filter((l) => l.EmployeeID === employeeId && l.Status === 'نشطة').length;
  if (activeLoans > 0) {
    return {
      allowed: false,
      reason: `رفض التكامل المرجعي: للموظف سلفة نشطة غير مسددة في جدول tblLoans.`,
    };
  }
  return { allowed: true };
}

export function getEmployeeFinancial(db: HRDatabase, employeeId: number): EmployeeFinancial {
  return (
    db.employeeFinancial.find((f) => f.EmployeeID === employeeId) ?? {
      EmployeeID: employeeId,
      BasicSalary: 0,
      AnnualLeaveEntitlement: db.settings.DefaultAnnualLeaveDays,
      BankName: '',
      IBAN: '',
      PaymentMethod: 'تحويل بنكي',
      CostCenter: '',
      HealthInsuranceNo: '',
    }
  );
}

export function getEmployeeCompliance(db: HRDatabase, employeeId: number): EmployeeCompliance {
  return (
    db.employeeCompliance.find((c) => c.EmployeeID === employeeId) ?? {
      EmployeeID: employeeId,
      HealthInsuranceExpiry: '',
      ProfessionalLicenseNo: '',
      ProfessionalLicenseExpiry: '',
      DrivingLicenseNo: '',
      DrivingLicenseExpiry: '',
    }
  );
}

export function getEmployeeLeaveSummary(db: HRDatabase, employeeId: number, year?: number): LeaveSummary {
  const fin = getEmployeeFinancial(db, employeeId);
  const targetYear = year ? String(year) : null;
  let usedPaidDays = 0;
  let usedUnpaidDays = 0;
  let pendingDays = 0;

  for (const req of db.leaveRequests) {
    if (req.EmployeeID !== employeeId) continue;
    if (targetYear && !req.StartDate.startsWith(targetYear)) continue;
    const leaveType = db.leaveTypes.find((t) => t.LeaveTypeID === req.LeaveTypeID);
    const isPaid = leaveType ? leaveType.IsPaid : true;
    if (req.Status === 'معتمد') {
      if (isPaid) usedPaidDays += req.DaysCount;
      else usedUnpaidDays += req.DaysCount;
    } else if (req.Status === 'قيد الانتظار') {
      pendingDays += req.DaysCount;
    }
  }

  return {
    entitlement: fin.AnnualLeaveEntitlement || 0,
    usedPaidDays,
    usedUnpaidDays,
    pendingDays,
    remainingPaidDays: (fin.AnnualLeaveEntitlement || 0) - usedPaidDays,
  };
}

export function calculateEmployeePayroll(
  db: HRDatabase,
  employee: EmployeeCore,
  month: string,
  payrollDetailId: number,
  existingStatus?: PayrollItem['Status'],
  existingPaidDate?: string
): PayrollItem {
  const fin = getEmployeeFinancial(db, employee.EmployeeID);
  const basic = fin.BasicSalary || 0;
  const workingDays = db.settings.WorkingDaysPerMonth > 0 ? db.settings.WorkingDaysPerMonth : 0;
  const dailyRate = workingDays > 0 ? basic / workingDays : 0;

  const totalAllowances = roundMoney(
    db.allowances
      .filter((a) => a.EmployeeID === employee.EmployeeID && a.IsFixed)
      .reduce((sum, a) => sum + (a.Amount || 0), 0)
  );

  const bonusesAmount = roundMoney(
    db.bonuses
      .filter((b) => b.EmployeeID === employee.EmployeeID && b.Month === month)
      .reduce((sum, b) => sum + (b.Amount || 0), 0)
  );

  const monthAttendance = db.attendance.filter(
    (att) => att.EmployeeID === employee.EmployeeID && att.AttendanceDate.startsWith(month)
  );
  const customDeductDayStatuses = new Set(
    (db.catalogs?.attendanceTypes ?? [])
      .filter((t) => t.isActive && t.salaryEffect === 'deduct_day')
      .map((t) => t.name)
  );
  const absenceDays = monthAttendance.filter(
    (a) => a.Status === 'غائب' || customDeductDayStatuses.has(a.Status)
  ).length;
  // Attendance and payroll are day-based. Legacy minute fields remain in
  // the Access schema for compatibility, but are ignored by calculations.
  const lateMinutes = 0;
  const absenceFactor = db.settings.AbsenceDeductionFactor ?? 0;
  const unpaidLeaveFactor = db.settings.UnpaidLeaveFactor ?? 1;
  // LabHR rule: no overtime hours — payroll calculations are day-based only.
  const overtimePay = 0;
  const absenceDeduction = roundMoney(Math.max(0, absenceDays * dailyRate * absenceFactor));
  const lateDeduction = 0;

  const unpaidLeaveDays = db.leaveRequests
    .filter((req) => {
      if (req.EmployeeID !== employee.EmployeeID) return false;
      if (req.Status !== 'معتمد') return false;
      if (!req.StartDate.startsWith(month)) return false;
      const lt = db.leaveTypes.find((t) => t.LeaveTypeID === req.LeaveTypeID);
      return lt ? !lt.IsPaid : false;
    })
    .reduce((sum, req) => sum + req.DaysCount, 0);

  const unpaidLeaveDeduction = roundMoney(Math.max(0, unpaidLeaveDays * dailyRate * unpaidLeaveFactor));

  const penaltiesAmount = roundMoney(
    db.penalties
      .filter((p) => p.EmployeeID === employee.EmployeeID && p.Month === month)
      .reduce((sum, p) => sum + (p.Amount || 0), 0)
  );

  const customDeductionsAmount = roundMoney(
    (db.deductions ?? [])
      .filter((d) => d.EmployeeID === employee.EmployeeID && (d.IsRecurring || d.Month === month))
      .reduce((sum, d) => {
        const val = Math.max(0, d.Value || 0);
        return sum + (d.CalcMethod === 'percent' ? (basic * val) / 100 : val);
      }, 0)
  );

  const loanInstallment = roundMoney(
    db.loans
      .filter((l) => l.EmployeeID === employee.EmployeeID && l.Status === 'نشطة' && l.StartMonth <= month)
      .reduce((sum, l) => {
        const remaining = Math.max(0, l.TotalAmount - l.PaidAmount);
        return sum + Math.min(l.MonthlyInstallment, remaining);
      }, 0)
  );

  const grossEarnings = roundMoney(basic + totalAllowances + bonusesAmount + overtimePay);
  const totalDeductions = roundMoney(
    absenceDeduction +
      lateDeduction +
      unpaidLeaveDeduction +
      penaltiesAmount +
      customDeductionsAmount +
      loanInstallment
  );
  const netSalary = roundMoney(grossEarnings - totalDeductions);

  return {
    PayrollDetailID: payrollDetailId,
    PayrollMonth: month,
    EmployeeID: employee.EmployeeID,
    BasicSalary: basic,
    TotalAllowances: totalAllowances,
    BonusesAmount: bonusesAmount,
    OvertimePay: overtimePay,
    AbsenceDays: absenceDays,
    AbsenceDeduction: absenceDeduction,
    LateMinutes: lateMinutes,
    LateDeduction: lateDeduction,
    UnpaidLeaveDays: unpaidLeaveDays,
    UnpaidLeaveDeduction: unpaidLeaveDeduction,
    PenaltiesAmount: penaltiesAmount,
    CustomDeductionsAmount: customDeductionsAmount,
    LoanInstallment: loanInstallment,
    GrossEarnings: grossEarnings,
    TotalDeductions: totalDeductions,
    NetSalary: netSalary,
    Status: existingStatus ?? 'مسودة',
    PaidDate: existingPaidDate ?? '',
  };
}

export function generateMonthlyPayroll(db: HRDatabase, month: string): PayrollItem[] {
  const existingForMonth = new Map<number, PayrollItem>();
  let nextId = Math.max(0, ...db.payroll.map((p) => p.PayrollDetailID)) + 1;

  for (const item of db.payroll) {
    if (item.PayrollMonth === month) {
      existingForMonth.set(item.EmployeeID, item);
    }
  }

  const eligibleEmployees = db.employees.filter((e) => e.IsActive && e.Status !== 'منتهي');
  const updatedMonthItems = eligibleEmployees.map((emp) => {
    const prev = existingForMonth.get(emp.EmployeeID);
    const id = prev ? prev.PayrollDetailID : nextId++;
    return calculateEmployeePayroll(db, emp, month, id, prev?.Status, prev?.PaidDate);
  });

  const otherMonths = db.payroll.filter((p) => p.PayrollMonth !== month);
  return [...otherMonths, ...updatedMonthItems];
}

export function calculateEndOfService(params: {
  basicSalary: number;
  hireDate: string;
  terminationDate: string;
  reason: TerminationRecord['Reason'];
  remainingLeaveDays: number;
  pendingLoans: number;
  workingDaysPerMonth?: number;
  first5Rate?: number;
  after5Rate?: number;
}): {
  yearsOfService: number;
  eosAmount: number;
  leaveCompensation: number;
  finalSettlement: number;
} {
  const days = Math.max(0, daysBetween(params.hireDate, params.terminationDate));
  const years = Math.round((days / 365.25) * 100) / 100;
  const salary = Math.max(0, params.basicSalary);
  const workingDays = params.workingDaysPerMonth ?? 30;
  const first5Rate = params.first5Rate ?? 0.5;
  const after5Rate = params.after5Rate ?? 1;

  // قاعدة الحساب الديناميكية: معدل أول 5 سنوات + معدل ما بعدها
  let fullAward = 0;
  if (years <= 5) {
    fullAward = years * (salary * first5Rate);
  } else {
    fullAward = 5 * (salary * first5Rate) + (years - 5) * (salary * after5Rate);
  }

  // معامل الاستقالة: أقل من سنتين = 0، من 2-5 = ثلث، من 5-10 = ثلثان، أكثر من 10 = كامل
  let factor = 1;
  if (params.reason === 'استقالة') {
    if (years < 2) factor = 0;
    else if (years < 5) factor = 1 / 3;
    else if (years < 10) factor = 2 / 3;
    else factor = 1;
  }

  const eosAmount = roundMoney(fullAward * factor);
  const leaveCompensation = workingDays > 0 ? roundMoney(Math.max(0, params.remainingLeaveDays) * (salary / workingDays)) : 0;
  const finalSettlement = roundMoney(eosAmount + leaveCompensation - Math.max(0, params.pendingLoans));

  return {
    yearsOfService: years,
    eosAmount,
    leaveCompensation,
    finalSettlement,
  };
}

export function getExpiringComplianceItems(
  db: HRDatabase,
  referenceDateIso: string,
  alertWindowDays?: number
): ComplianceAlert[] {
  const windowDays = alertWindowDays ?? db.settings.ComplianceAlertDays ?? 60;
  const alerts: ComplianceAlert[] = [];

  for (const emp of db.employees) {
    if (!emp.IsActive || emp.Status === 'منتهي') continue;
    const comp = getEmployeeCompliance(db, emp.EmployeeID);

    const checks: Array<{ category: ComplianceAlert['category']; date: string }> = [
      { category: 'انتهاء الهوية', date: emp.IDExpiryDate },
      { category: 'انتهاء التأمين الصحي', date: comp.HealthInsuranceExpiry },
      { category: 'الرخصة المهنية', date: comp.ProfessionalLicenseExpiry },
      { category: 'رخصة القيادة', date: comp.DrivingLicenseExpiry },
    ];

    for (const check of checks) {
      if (!check.date) continue;
      const diff = daysBetween(referenceDateIso, check.date);
      if (diff <= windowDays) {
        alerts.push({
          id: `${emp.EmployeeID}-${check.category}`,
          employeeId: emp.EmployeeID,
          employeeName: emp.FullName,
          employeeCode: emp.EmployeeCode,
          category: check.category,
          expiryDate: check.date,
          daysRemaining: diff,
          severity: diff < 0 ? 'منتهي' : diff <= 15 ? 'عاجل' : 'قريب',
        });
      }
    }
  }

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function formatCurrency(amount: number, currency = ''): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  const cleanCurrency = (currency ?? '').trim();
  return cleanCurrency ? `${formatted} ${cleanCurrency}` : formatted;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean>>): void {
  const escapeCell = (val: string | number | boolean) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((row) => row.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
