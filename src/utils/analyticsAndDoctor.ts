import type { HRDatabase, NavSectionId } from '../types/hr';
import {
  daysBetween,
  getEmployeeCompliance,
  getEmployeeFinancial,
  getExpiringComplianceItems,
  roundMoney,
} from './hrEngine';

export interface DeptAnalyticsRow {
  departmentId: number;
  name: string;
  code: string;
  headcount: number;
  basicSum: number;
  netSum: number;
  deductionsSum: number;
  overtimePaySum: number;
  avgSalary: number;
  sharePct: number;
  lateMinutes: number;
  absenceDays: number;
  overtimeHours: number;
  attendanceRate: number;
  avgScore: number;
}

export interface LabelValue {
  name: string;
  value: number;
  color?: string;
}

export interface DailyAttendancePoint {
  date: string;
  shortDate: string;
  onTime: number;
  late: number;
  absent: number;
  leave: number;
}

export interface MonthlyPayrollPoint {
  month: string;
  basic: number;
  allowances: number;
  bonuses: number;
  overtime: number;
  deductions: number;
  net: number;
  payslips: number;
}

export interface ProjectBudgetPoint {
  projectId: number;
  code: string;
  name: string;
  shortName: string;
  budget: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  status: string;
}

export interface EmployeeAttentionRow {
  employeeId: number;
  code: string;
  name: string;
  department: string;
  value: number;
  secondary: number;
}

export interface ComprehensiveAnalytics {
  totalEmployees: number;
  activeEmployees: number;
  probationCount: number;
  terminatedCount: number;
  totalBasicSalary: number;
  totalGrossPayroll: number;
  totalDeductions: number;
  totalNetPayroll: number;
  totalAllowances: number;
  totalBonuses: number;
  totalOvertimePay: number;
  totalPenalties: number;
  totalLoanDeductions: number;
  avgNetSalary: number;
  medianNetSalary: number;
  minBasicSalary: number;
  maxBasicSalary: number;
  totalAttendanceRecords: number;
  punctualityRate: number;
  absenceRate: number;
  totalLateMinutes: number;
  totalLateDays: number;
  totalOvertimeHours: number;
  totalLeavesCount: number;
  pendingLeavesCount: number;
  pendingPermissionsCount: number;
  totalApprovedLeaveDays: number;
  loansIssued: number;
  loansPaid: number;
  loansRemaining: number;
  loansCollectionRate: number;
  activeLoansCount: number;
  assetsTotal: number;
  assetsInCustody: number;
  assetsReturned: number;
  assetsMaintenance: number;
  avgAppraisalScore: number;
  totalTrainingHours: number;
  completedTrainingCount: number;
  contractsActiveCount: number;
  contractsExpiringCount: number;
  complianceExpiredCount: number;
  complianceUrgentCount: number;
  complianceUpcomingCount: number;
  complianceAlertsTotal: number;
  complianceReadinessPct: number;
  // Enterprise Field Ops, Holidays & Care
  projectsTotal: number;
  projectsActive: number;
  projectsBudgetTotal: number;
  projectsSpentTotal: number;
  projectsRemainingBudget: number;
  projectsUtilizationPct: number;
  projectsOverBudgetCount: number;
  sitesCount: number;
  activeWorkCyclesCount: number;
  totalCycleWorkDays: number;
  totalCycleRestDays: number;
  labInsideNow: number;
  labExitedCount: number;
  totalLabStayDays: number;
  holidaysTotal: number;
  careRecordsCount: number;
  careTotalAmount: number;
  dataHealthScore: number;
  totalMonthlyLiability: number;
  // Datasets for charts & matrices
  byDepartment: DeptAnalyticsRow[];
  byStatus: LabelValue[];
  byGender: LabelValue[];
  byNationality: LabelValue[];
  byEmploymentType: LabelValue[];
  byTenure: LabelValue[];
  salaryBrackets: LabelValue[];
  payrollComponents: LabelValue[];
  payrollByStatus: LabelValue[];
  payrollTrend: MonthlyPayrollPoint[];
  attendanceTrend: DailyAttendancePoint[];
  attendanceTotals: LabelValue[];
  leavesByType: LabelValue[];
  leaveByStatus: LabelValue[];
  ratingsDistribution: LabelValue[];
  assetsByCategory: LabelValue[];
  projectBudgetSeries: ProjectBudgetPoint[];
  careByType: LabelValue[];
  topLateEmployees: EmployeeAttentionRow[];
  topOvertimeEmployees: EmployeeAttentionRow[];
}

function inclusiveDays(startIso?: string, endIso?: string): number {
  if (!startIso || !endIso) return 0;
  const diff = daysBetween(startIso, endIso);
  return diff >= 0 ? diff + 1 : 0;
}

export function computeComprehensiveAnalytics(
  db: HRDatabase,
  referenceDateIso = '2026-12-19'
): ComprehensiveAnalytics {
  const activeEmps = db.employees.filter((e) => e.IsActive && e.Status !== 'منتهي');
  const month = db.settings.ActivePayrollMonth;
  const currentPayroll = db.payroll.filter((p) => p.PayrollMonth === month);

  const totalBasicSalary = roundMoney(currentPayroll.reduce((s, p) => s + p.BasicSalary, 0));
  const totalAllowances = roundMoney(currentPayroll.reduce((s, p) => s + p.TotalAllowances, 0));
  const totalBonuses = roundMoney(currentPayroll.reduce((s, p) => s + p.BonusesAmount, 0));
  const totalOvertimePay = roundMoney(currentPayroll.reduce((s, p) => s + p.OvertimePay, 0));
  const totalGrossPayroll = roundMoney(currentPayroll.reduce((s, p) => s + p.GrossEarnings, 0));
  const totalDeductions = roundMoney(currentPayroll.reduce((s, p) => s + p.TotalDeductions, 0));
  const totalNetPayroll = roundMoney(currentPayroll.reduce((s, p) => s + p.NetSalary, 0));
  const totalPenalties = roundMoney(currentPayroll.reduce((s, p) => s + p.PenaltiesAmount, 0));
  const totalLoanDeductions = roundMoney(currentPayroll.reduce((s, p) => s + p.LoanInstallment, 0));

  const sortedNets = currentPayroll.map((p) => p.NetSalary).sort((a, b) => a - b);
  const medianNetSalary =
    sortedNets.length === 0
      ? 0
      : sortedNets.length % 2 === 1
        ? roundMoney(sortedNets[Math.floor(sortedNets.length / 2)])
        : roundMoney((sortedNets[sortedNets.length / 2 - 1] + sortedNets[sortedNets.length / 2]) / 2);

  const activeBasics = activeEmps.map((e) => getEmployeeFinancial(db, e.EmployeeID).BasicSalary);
  const minBasicSalary = activeBasics.length > 0 ? roundMoney(Math.min(...activeBasics)) : 0;
  const maxBasicSalary = activeBasics.length > 0 ? roundMoney(Math.max(...activeBasics)) : 0;

  const byDepartment: DeptAnalyticsRow[] = db.departments.map((dept) => {
    const deptEmps = activeEmps.filter((e) => e.DepartmentID === dept.DepartmentID);
    const empIds = new Set(deptEmps.map((e) => e.EmployeeID));
    const deptPayroll = currentPayroll.filter((p) => empIds.has(p.EmployeeID));
    const deptAtt = db.attendance.filter((a) => empIds.has(a.EmployeeID));
    const deptApps = db.appraisals.filter((a) => empIds.has(a.EmployeeID));

    const basicSum = roundMoney(deptPayroll.reduce((s, p) => s + p.BasicSalary, 0));
    const netSum = roundMoney(deptPayroll.reduce((s, p) => s + p.NetSalary, 0));
    const deductionsSum = roundMoney(deptPayroll.reduce((s, p) => s + p.TotalDeductions, 0));
    const overtimePaySum = roundMoney(deptPayroll.reduce((s, p) => s + p.OvertimePay, 0));
    const onTimeCount = deptAtt.filter((a) => a.Status === 'حاضر').length;
    return {
      departmentId: dept.DepartmentID,
      name: dept.DepartmentName,
      code: dept.DepartmentCode,
      headcount: deptEmps.length,
      basicSum,
      netSum,
      deductionsSum,
      overtimePaySum,
      avgSalary: deptEmps.length > 0 ? roundMoney(netSum / deptEmps.length) : 0,
      sharePct: totalNetPayroll > 0 ? Math.round((netSum / totalNetPayroll) * 1000) / 10 : 0,
      lateMinutes: deptAtt.reduce((s, a) => s + (a.LateMinutes || 0), 0),
      absenceDays: deptAtt.filter((a) => a.Status === 'غائب').length,
      overtimeHours: roundMoney(deptAtt.reduce((s, a) => s + (a.OvertimeHours || 0), 0)),
      attendanceRate: deptAtt.length > 0 ? Math.round((onTimeCount / deptAtt.length) * 100) : 0,
      avgScore:
        deptApps.length > 0
          ? Math.round((deptApps.reduce((s, a) => s + a.Score, 0) / deptApps.length) * 10) / 10
          : 0,
    };
  });

  const countBy = <T extends string>(arr: T[], palette: Record<string, string>): LabelValue[] => {
    const map = new Map<string, number>();
    for (const v of arr) {
      map.set(v, (map.get(v) ?? 0) + 1);
    }
    return [...map.entries()].map(([name, value]) => ({ name, value, color: palette[name] }));
  };

  const byStatus = countBy(
    db.employees.map((e) => e.Status),
    {
      نشط: '#0f766e',
      'تحت التجربة': '#d97706',
      موقوف: '#dc2626',
      'إجازة بدون راتب': '#64748b',
      منتهي: '#334155',
    }
  );

  const byGender = countBy(
    activeEmps.map((e) => e.Gender),
    {
      ذكر: '#0f172a',
      أنثى: '#0f766e',
    }
  );

  const byNationality = countBy(
    activeEmps.map((e) => e.Nationality || 'غير محدد'),
    {}
  ).sort((a, b) => b.value - a.value);

  const byEmploymentType = countBy(
    activeEmps.map((e) => e.EmploymentType),
    {
      دائم: '#0f766e',
      'عقد محدد': '#0284c7',
      'تحت التجربة': '#d97706',
      مؤقت: '#64748b',
    }
  );

  const tenureBuckets = { 'أقل من سنة': 0, '1-3 سنوات': 0, '3-5 سنوات': 0, 'أكثر من 5 سنوات': 0 };
  for (const e of activeEmps) {
    const years = Math.max(0, daysBetween(e.HireDate, referenceDateIso) / 365.25);
    if (years < 1) tenureBuckets['أقل من سنة']++;
    else if (years < 3) tenureBuckets['1-3 سنوات']++;
    else if (years < 5) tenureBuckets['3-5 سنوات']++;
    else tenureBuckets['أكثر من 5 سنوات']++;
  }
  const byTenure: LabelValue[] = Object.entries(tenureBuckets).map(([name, value]) => ({ name, value }));

  const salBuckets = { 'أقل من 8,000': 0, '8,000–14,999': 0, '15,000–24,999': 0, '25,000+': 0 };
  for (const sal of activeBasics) {
    if (sal < 8000) salBuckets['أقل من 8,000']++;
    else if (sal < 15000) salBuckets['8,000–14,999']++;
    else if (sal < 25000) salBuckets['15,000–24,999']++;
    else salBuckets['25,000+']++;
  }
  const salaryBrackets: LabelValue[] = Object.entries(salBuckets).map(([name, value]) => ({ name, value }));

  const payrollComponents: LabelValue[] = [
    { name: 'الأساسي', value: totalBasicSalary, color: '#0f172a' },
    { name: 'البدلات', value: totalAllowances, color: '#0f766e' },
    { name: 'المكافآت', value: totalBonuses, color: '#059669' },
    { name: 'الاستقطاعات', value: totalDeductions, color: '#dc2626' },
  ];

  const payrollByStatus = countBy(
    currentPayroll.map((p) => p.Status),
    {
      مسودة: '#d97706',
      معتمد: '#0284c7',
      مصروف: '#0f766e',
    }
  );

  // Monthly Payroll Trend
  const monthGroups = new Map<string, MonthlyPayrollPoint>();
  for (const p of db.payroll) {
    const row = monthGroups.get(p.PayrollMonth) ?? {
      month: p.PayrollMonth,
      basic: 0,
      allowances: 0,
      bonuses: 0,
      overtime: 0,
      deductions: 0,
      net: 0,
      payslips: 0,
    };
    row.basic = roundMoney(row.basic + p.BasicSalary);
    row.allowances = roundMoney(row.allowances + p.TotalAllowances);
    row.bonuses = roundMoney(row.bonuses + p.BonusesAmount);
    row.overtime = roundMoney(row.overtime + p.OvertimePay);
    row.deductions = roundMoney(row.deductions + p.TotalDeductions);
    row.net = roundMoney(row.net + p.NetSalary);
    row.payslips += 1;
    monthGroups.set(p.PayrollMonth, row);
  }
  const payrollTrend = [...monthGroups.values()].sort((a, b) => a.month.localeCompare(b.month));

  // Attendance trend grouped by date
  const dates = [...new Set(db.attendance.map((a) => a.AttendanceDate))].sort();
  const attendanceTrend: DailyAttendancePoint[] = dates.map((date) => {
    const dayRows = db.attendance.filter((a) => a.AttendanceDate === date);
    return {
      date,
      shortDate: date.slice(5),
      onTime: dayRows.filter((a) => a.Status === 'حاضر').length,
      late: dayRows.filter((a) => a.Status === 'متأخر').length,
      absent: dayRows.filter((a) => a.Status === 'غائب').length,
      leave: dayRows.filter((a) => a.Status === 'إجازة').length,
    };
  });

  const onTimeTotal = db.attendance.filter((a) => a.Status === 'حاضر').length;
  const lateTotal = db.attendance.filter((a) => a.Status === 'متأخر').length;
  const absentTotal = db.attendance.filter((a) => a.Status === 'غائب').length;
  const leaveTotal = db.attendance.filter((a) => a.Status === 'إجازة').length;
  const totalAtt = db.attendance.length;

  const attendanceTotals: LabelValue[] = [
    { name: 'في الموعد', value: onTimeTotal, color: '#0f766e' },
    { name: 'متأخر', value: lateTotal, color: '#d97706' },
    { name: 'غائب', value: absentTotal, color: '#dc2626' },
    { name: 'إجازة', value: leaveTotal, color: '#64748b' },
  ];

  // Top late & top overtime employees
  const deptNameMap = new Map(db.departments.map((d) => [d.DepartmentID, d.DepartmentName]));
  const empAttAgg = new Map<number, { absentDays: number; lateDays: number }>();
  for (const a of db.attendance) {
    const cur = empAttAgg.get(a.EmployeeID) ?? { absentDays: 0, lateDays: 0 };
    if (a.Status === 'غائب') cur.absentDays += 1;
    if (a.Status === 'متأخر') cur.lateDays += 1;
    empAttAgg.set(a.EmployeeID, cur);
  }
  const topLateEmployees: EmployeeAttentionRow[] = [...empAttAgg.entries()]
    .filter(([, v]) => v.lateDays > 0 || v.absentDays > 0)
    .sort((a, b) => (b[1].lateDays + b[1].absentDays) - (a[1].lateDays + a[1].absentDays))
    .slice(0, 5)
    .map(([empId, v]) => {
      const emp = db.employees.find((e) => e.EmployeeID === empId);
      return {
        employeeId: empId,
        code: emp?.EmployeeCode ?? String(empId),
        name: emp?.FullName ?? '—',
        department: emp ? deptNameMap.get(emp.DepartmentID) ?? '—' : '—',
        value: v.lateDays,
        secondary: v.absentDays,
      };
    });
  const topOvertimeEmployees: EmployeeAttentionRow[] = [];

  const leavesByTypeMap = new Map<string, number>();
  for (const lv of db.leaveRequests) {
    const lt = db.leaveTypes.find((t) => t.LeaveTypeID === lv.LeaveTypeID);
    const label = lt?.TypeName ?? 'أخرى';
    leavesByTypeMap.set(label, (leavesByTypeMap.get(label) ?? 0) + lv.DaysCount);
  }
  const leavesByType: LabelValue[] = [...leavesByTypeMap.entries()].map(([name, value]) => ({ name, value }));

  const leaveByStatus = countBy(
    db.leaveRequests.map((l) => l.Status),
    {
      معتمد: '#0f766e',
      'قيد الانتظار': '#d97706',
      مرفوض: '#dc2626',
    }
  );

  const loansIssued = roundMoney(db.loans.reduce((s, l) => s + l.TotalAmount, 0));
  const loansPaid = roundMoney(db.loans.reduce((s, l) => s + l.PaidAmount, 0));
  const loansRemaining = roundMoney(db.loans.reduce((s, l) => s + Math.max(0, l.TotalAmount - l.PaidAmount), 0));
  const loansCollectionRate = loansIssued > 0 ? Math.round((loansPaid / loansIssued) * 100) : 0;

  const alerts = getExpiringComplianceItems(db, referenceDateIso, db.settings.ComplianceAlertDays);
  const complianceExpiredCount = alerts.filter((a) => a.severity === 'منتهي').length;
  const complianceUrgentCount = alerts.filter((a) => a.severity === 'عاجل').length;
  const complianceUpcomingCount = alerts.filter((a) => a.severity === 'قريب').length;
  const totalCheckableDocs = Math.max(1, activeEmps.length * 4);
  const complianceReadinessPct = Math.max(
    0,
    Math.min(100, Math.round(((totalCheckableDocs - complianceExpiredCount) / totalCheckableDocs) * 100))
  );

  const contractsActiveCount = db.contracts.filter((c) => c.Status === 'ساري').length;
  const contractsExpiringCount = db.contracts.filter((c) => {
    if (c.Status !== 'ساري' || !c.EndDate) return false;
    const rem = daysBetween(referenceDateIso, c.EndDate);
    return rem >= 0 && rem <= db.settings.ComplianceAlertDays;
  }).length;

  const ratingsDistribution = countBy(
    db.appraisals.map((a) => a.Rating),
    {
      ممتاز: '#0f766e',
      'جيد جداً': '#0284c7',
      جيد: '#d97706',
      مقبول: '#64748b',
      'يحتاج تطوير': '#dc2626',
    }
  );

  const assetsByCategory = countBy(
    db.assets.map((a) => a.Category),
    {}
  );

  // Field Operations: Projects, Sites, Work Cycles, Lab Moves
  const projects = db.projects ?? [];
  const projectBudgetSeries: ProjectBudgetPoint[] = projects.map((p) => {
    const budget = p.ApprovedBudget || 0;
    const spent = p.ActualSpent || 0;
    const remaining = roundMoney(budget - spent);
    return {
      projectId: p.ProjectID,
      code: p.ProjectCode,
      name: p.ProjectName,
      shortName: p.ProjectName.length > 22 ? `${p.ProjectName.slice(0, 22)}…` : p.ProjectName,
      budget,
      spent,
      remaining,
      utilizationPct: budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0,
      status: p.Status,
    };
  });
  const projectsBudgetTotal = roundMoney(projects.reduce((s, p) => s + (p.ApprovedBudget || 0), 0));
  const projectsSpentTotal = roundMoney(projects.reduce((s, p) => s + (p.ActualSpent || 0), 0));
  const projectsRemainingBudget = roundMoney(projectsBudgetTotal - projectsSpentTotal);
  const projectsUtilizationPct =
    projectsBudgetTotal > 0 ? Math.round((projectsSpentTotal / projectsBudgetTotal) * 1000) / 10 : 0;
  const projectsOverBudgetCount = projects.filter(
    (p) => (p.ApprovedBudget || 0) > 0 && (p.ActualSpent || 0) > (p.ApprovedBudget || 0)
  ).length;

  const sites = db.sites ?? [];
  const cycles = db.workCycles ?? [];
  const totalCycleWorkDays = cycles.reduce(
    (s, c) => s + inclusiveDays(c.WorkStartDate, c.WorkEndDate),
    0
  );
  const totalCycleRestDays = cycles.reduce(
    (s, c) => s + inclusiveDays(c.RestStartDate, c.RestEndDate),
    0
  );

  const labMoves = db.labMoves ?? [];
  const labInsideNow = labMoves.filter((m) => m.Status === 'مفتوح' && !m.ExitDate).length;
  const labExitedCount = labMoves.filter((m) => m.Status === 'مغلق' || Boolean(m.ExitDate)).length;
  const totalLabStayDays = labMoves.reduce(
    (s, m) => s + inclusiveDays(m.EntryDate, m.ExitDate || referenceDateIso),
    0
  );

  // Holidays & Care Records
  const holidaysTotal = (db.holidays ?? []).length;
  const careRecords = db.careRecords ?? [];
  const careTotalAmount = roundMoney(careRecords.reduce((s, c) => s + (c.Amount || 0), 0));
  const careMap = new Map<string, number>();
  for (const cr of careRecords) {
    careMap.set(cr.CareType, roundMoney((careMap.get(cr.CareType) ?? 0) + (cr.Amount || 0)));
  }
  const careByType: LabelValue[] = [...careMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value }));

  const doctorIssues = runDataDoctor(db, referenceDateIso);
  const errPenalty = doctorIssues.filter((i) => i.severity === 'error').length * 15;
  const warnPenalty = doctorIssues.filter((i) => i.severity === 'warning').length * 5;
  const dataHealthScore = Math.max(0, 100 - errPenalty - warnPenalty);

  return {
    totalEmployees: db.employees.length,
    activeEmployees: activeEmps.length,
    probationCount: db.employees.filter((e) => e.Status === 'تحت التجربة').length,
    terminatedCount: db.employees.filter((e) => e.Status === 'منتهي' || !e.IsActive).length,
    totalBasicSalary,
    totalGrossPayroll,
    totalDeductions,
    totalNetPayroll,
    totalAllowances,
    totalBonuses,
    totalOvertimePay,
    totalPenalties,
    totalLoanDeductions,
    avgNetSalary: currentPayroll.length > 0 ? roundMoney(totalNetPayroll / currentPayroll.length) : 0,
    medianNetSalary,
    minBasicSalary,
    maxBasicSalary,
    totalAttendanceRecords: totalAtt,
    punctualityRate: totalAtt > 0 ? Math.round((onTimeTotal / totalAtt) * 100) : 0,
    absenceRate: totalAtt > 0 ? Math.round((absentTotal / totalAtt) * 100) : 0,
    totalLateMinutes: 0,
    totalLateDays: db.attendance.filter((a) => a.Status === 'متأخر').length,
    totalOvertimeHours: 0,
    totalLeavesCount: db.leaveRequests.length,
    pendingLeavesCount: db.leaveRequests.filter((l) => l.Status === 'قيد الانتظار').length,
    pendingPermissionsCount: db.permissions.filter((p) => p.Status === 'قيد الانتظار').length,
    totalApprovedLeaveDays: db.leaveRequests
      .filter((l) => l.Status === 'معتمد')
      .reduce((s, l) => s + l.DaysCount, 0),
    loansIssued,
    loansPaid,
    loansRemaining,
    loansCollectionRate,
    activeLoansCount: db.loans.filter((l) => l.Status === 'نشطة').length,
    assetsTotal: db.assets.length,
    assetsInCustody: db.assets.filter((a) => a.Status === 'مستلم').length,
    assetsReturned: db.assets.filter((a) => a.Status === 'مرتجع').length,
    assetsMaintenance: db.assets.filter((a) => a.Status === 'صيانة').length,
    avgAppraisalScore:
      db.appraisals.length > 0
        ? Math.round((db.appraisals.reduce((s, a) => s + a.Score, 0) / db.appraisals.length) * 10) / 10
        : 0,
    totalTrainingHours: db.training.reduce((s, t) => s + (t.Hours || 0), 0),
    completedTrainingCount: db.training.filter((t) => t.Status === 'مكتمل').length,
    contractsActiveCount,
    contractsExpiringCount,
    complianceExpiredCount,
    complianceUrgentCount,
    complianceUpcomingCount,
    complianceAlertsTotal: alerts.length,
    complianceReadinessPct,
    projectsTotal: projects.length,
    projectsActive: projects.filter((p) => p.Status === 'نشط').length,
    projectsBudgetTotal,
    projectsSpentTotal,
    projectsRemainingBudget,
    projectsUtilizationPct,
    projectsOverBudgetCount,
    sitesCount: sites.length,
    activeWorkCyclesCount: cycles.filter((c) => c.Status === 'قيد التنفيذ').length,
    totalCycleWorkDays,
    totalCycleRestDays,
    labInsideNow,
    labExitedCount,
    totalLabStayDays,
    holidaysTotal,
    careRecordsCount: careRecords.length,
    careTotalAmount,
    dataHealthScore,
    totalMonthlyLiability: roundMoney(totalNetPayroll + careTotalAmount),
    byDepartment,
    byStatus,
    byGender,
    byNationality,
    byEmploymentType,
    byTenure,
    salaryBrackets,
    payrollComponents,
    payrollByStatus,
    payrollTrend,
    attendanceTrend,
    attendanceTotals,
    leavesByType,
    leaveByStatus,
    ratingsDistribution,
    assetsByCategory,
    projectBudgetSeries,
    careByType,
    topLateEmployees,
    topOvertimeEmployees,
  };
}

export interface DataIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: string;
  title: string;
  description: string;
  table: string;
  recordRef: string;
  targetNav: NavSectionId;
  targetEmployeeId?: number;
  autoFixable: boolean;
  fixLabel?: string;
}

export function runDataDoctor(db: HRDatabase, referenceDateIso = '2026-12-19'): DataIssue[] {
  const issues: DataIssue[] = [];
  const deptIds = new Set(db.departments.map((d) => d.DepartmentID));
  const posIds = new Set(db.positions.map((p) => p.PositionID));

  // 1. Check 1:1 split record completeness
  for (const emp of db.employees) {
    const hasFin = db.employeeFinancial.some((f) => f.EmployeeID === emp.EmployeeID);
    const hasComp = db.employeeCompliance.some((c) => c.EmployeeID === emp.EmployeeID);
    if (!hasFin) {
      issues.push({
        id: `missing-fin-${emp.EmployeeID}`,
        severity: 'error',
        category: 'تكامل 1:1',
        title: `سجل مالي مفقود للموظف ${emp.FullName}`,
        description: 'لا يوجد سجل مقابل في جدول tblEmployeeFinancial مرتبط برقم الموظف.',
        table: 'tblEmployeeFinancial',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: true,
        fixLabel: 'إنشاء السجل المالي تلقائياً',
      });
    }
    if (!hasComp) {
      issues.push({
        id: `missing-comp-${emp.EmployeeID}`,
        severity: 'error',
        category: 'تكامل 1:1',
        title: `سجل امتثال مفقود للموظف ${emp.FullName}`,
        description: 'لا يوجد سجل مقابل في جدول tblEmployeeCompliance.',
        table: 'tblEmployeeCompliance',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: true,
        fixLabel: 'إنشاء سجل الامتثال تلقائياً',
      });
    }

    if (!deptIds.has(emp.DepartmentID)) {
      issues.push({
        id: `orphan-dept-${emp.EmployeeID}`,
        severity: 'error',
        category: 'علاقة مرجعية',
        title: `إدارة غير موجودة للموظف ${emp.FullName}`,
        description: `يشير إلى DepartmentID=${emp.DepartmentID} غير موجود في tblDepartments.`,
        table: 'tblEmployees',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: db.departments.length > 0,
        fixLabel: 'ربطه بأول إدارة متاحة',
      });
    }

    if (!posIds.has(emp.PositionID)) {
      issues.push({
        id: `orphan-pos-${emp.EmployeeID}`,
        severity: 'error',
        category: 'علاقة مرجعية',
        title: `منصب غير موجود للموظف ${emp.FullName}`,
        description: `يشير إلى PositionID=${emp.PositionID} غير موجود في tblPositions.`,
        table: 'tblEmployees',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: db.positions.length > 0,
        fixLabel: 'ربطه بأول منصب متاح',
      });
    }

    // Advisory notices for Decision 4 flexible inputs (never blocking!)
    const fin = getEmployeeFinancial(db, emp.EmployeeID);
    if (fin.BasicSalary < 0) {
      issues.push({
        id: `adv-sal-${emp.EmployeeID}`,
        severity: 'info',
        category: 'تنبيه إدخال مرن (قرار 4)',
        title: `راتب أساسي سالب للموظف ${emp.FullName} (${fin.BasicSalary})`,
        description: 'مسموح حسب القرار 4 (إدخال مرن)، ويُنصح بمراجعته للتأكد من عدم وجود خطأ إدخال.',
        table: 'tblEmployeeFinancial',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: false,
      });
    }
    if (emp.WorkEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emp.WorkEmail)) {
      issues.push({
        id: `adv-email-${emp.EmployeeID}`,
        severity: 'info',
        category: 'تنبيه إدخال مرن (قرار 4)',
        title: `صيغة بريد إلكتروني غير قياسية: ${emp.FullName}`,
        description: `البريد "${emp.WorkEmail}" لا يحتوي على صيغة كاملة. تم قبوله حسب الإدخال المرن.`,
        table: 'tblEmployees',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: false,
      });
    }

    const comp = getEmployeeCompliance(db, emp.EmployeeID);
    if (emp.IsActive && emp.IDExpiryDate && daysBetween(referenceDateIso, emp.IDExpiryDate) < 0) {
      issues.push({
        id: `exp-id-${emp.EmployeeID}`,
        severity: 'warning',
        category: 'صلاحية وثائق',
        title: `هوية منتهية الصلاحية: ${emp.FullName}`,
        description: `انتهت بتاريخ ${emp.IDExpiryDate}. يُرجى تحديث البيانات من ملف الموظف.`,
        table: 'tblEmployees',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: false,
      });
    }
    if (emp.IsActive && comp.HealthInsuranceExpiry && daysBetween(referenceDateIso, comp.HealthInsuranceExpiry) < 0) {
      issues.push({
        id: `exp-ins-${emp.EmployeeID}`,
        severity: 'warning',
        category: 'صلاحية وثائق',
        title: `تأمين صحي منتهي: ${emp.FullName}`,
        description: `انتهى بتاريخ ${comp.HealthInsuranceExpiry}.`,
        table: 'tblEmployeeCompliance',
        recordRef: emp.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: emp.EmployeeID,
        autoFixable: false,
      });
    }
  }

  // 2. Duplicate codes / NationalIDs
  const seenCodes = new Map<string, number>();
  for (const e of db.employees) {
    if (!e.EmployeeCode) continue;
    if (seenCodes.has(e.EmployeeCode)) {
      issues.push({
        id: `dup-code-${e.EmployeeID}`,
        severity: 'warning',
        category: 'تكرار بيانات',
        title: `الرقم الوظيفي مكرر: ${e.EmployeeCode}`,
        description: `الموظف ${e.FullName} يشترك في نفس الرقم الوظيفي مع موظف آخر.`,
        table: 'tblEmployees',
        recordRef: e.EmployeeCode,
        targetNav: 'employees',
        targetEmployeeId: e.EmployeeID,
        autoFixable: false,
      });
    }
    seenCodes.set(e.EmployeeCode, e.EmployeeID);
  }

  // 3. Loan consistency
  for (const loan of db.loans) {
    if (loan.PaidAmount >= loan.TotalAmount && loan.Status === 'نشطة') {
      issues.push({
        id: `loan-close-${loan.LoanID}`,
        severity: 'warning',
        category: 'دقة السلف',
        title: `سلفة رقم #${loan.LoanID} مسددة بالكامل لكن حالتها "نشطة"`,
        description: `تم سداد ${loan.PaidAmount} من إجمالي ${loan.TotalAmount}.`,
        table: 'tblLoans',
        recordRef: `LN-${loan.LoanID}`,
        targetNav: 'loans',
        autoFixable: true,
        fixLabel: 'تحديث الحالة إلى "مسددة"',
      });
    }
    if (loan.PaidAmount > loan.TotalAmount) {
      issues.push({
        id: `loan-over-${loan.LoanID}`,
        severity: 'error',
        category: 'دقة السلف',
        title: `تجاوز سداد في السلفة #${loan.LoanID}`,
        description: `المبلغ المسدد (${loan.PaidAmount}) أكبر من الإجمالي (${loan.TotalAmount}).`,
        table: 'tblLoans',
        recordRef: `LN-${loan.LoanID}`,
        targetNav: 'loans',
        autoFixable: true,
        fixLabel: 'ضبط المسدد ليساوي الإجمالي',
      });
    }
  }

  // 4. Contracts marked active past EndDate
  for (const c of db.contracts) {
    if (c.Status === 'ساري' && c.EndDate && daysBetween(referenceDateIso, c.EndDate) < 0) {
      issues.push({
        id: `cnt-exp-${c.ContractID}`,
        severity: 'warning',
        category: 'دقة العقود',
        title: `عقد منتهي التاريخ وما زال "ساري": ${c.ContractNo}`,
        description: `تاريخ نهاية العقد ${c.EndDate} قد تجاوز تاريخ اليوم.`,
        table: 'tblContracts',
        recordRef: c.ContractNo,
        targetNav: 'contracts',
        autoFixable: true,
        fixLabel: 'تحديث الحالة إلى "منتهي"',
      });
    }
  }

  // 5. Negative attendance minutes/overtime
  for (const att of db.attendance) {
    if (att.LateMinutes < 0 || att.OvertimeHours < 0) {
      issues.push({
        id: `att-neg-${att.AttendanceID}`,
        severity: 'warning',
        category: 'بيانات الحضور',
        title: `قيمة سالبة في سجل الحضور #${att.AttendanceID}`,
        description: 'دقائق التأخير أو ساعات الإضافي مسجلة بقيمة سالبة.',
        table: 'tblAttendance',
        recordRef: `ATT-${att.AttendanceID}`,
        targetNav: 'attendance',
        autoFixable: true,
        fixLabel: 'تصحيح القيم السالبة إلى صفر',
      });
    }
  }

  // 6. Field Operations, Projects, Sites, Work Cycles, Lab Moves (from executive prompt)
  const projects = db.projects ?? [];
  const projectIds = new Set(projects.map((p) => p.ProjectID));
  for (const prj of projects) {
    if (prj.StartDate && prj.EndDate && prj.EndDate < prj.StartDate) {
      issues.push({
        id: `prj-date-${prj.ProjectID}`,
        severity: 'warning',
        category: 'المشاريع والمواقع',
        title: `تاريخ نهاية المشروع قبل تاريخ البداية: ${prj.ProjectCode}`,
        description: `المشروع "${prj.ProjectName}" ينتهي (${prj.EndDate}) قبل بدئه (${prj.StartDate}).`,
        table: 'tblProjects',
        recordRef: prj.ProjectCode,
        targetNav: 'fieldops',
        autoFixable: false,
      });
    }
    if (prj.ApprovedBudget > 0 && prj.ActualSpent > prj.ApprovedBudget) {
      issues.push({
        id: `prj-budget-${prj.ProjectID}`,
        severity: 'warning',
        category: 'الميزانيات',
        title: `تجاوز ميزانية المشروع: ${prj.ProjectCode}`,
        description: `المصروف الفعلي (${prj.ActualSpent}) تجاوز الميزانية المعتمدة (${prj.ApprovedBudget}).`,
        table: 'tblProjects',
        recordRef: prj.ProjectCode,
        targetNav: 'fieldops',
        autoFixable: false,
      });
    }
  }

  for (const site of db.sites ?? []) {
    if (!projectIds.has(site.ProjectID)) {
      issues.push({
        id: `site-orphan-${site.SiteID}`,
        severity: 'error',
        category: 'علاقة مرجعية',
        title: `موقع مرتبط بمشروع غير موجود: ${site.SiteCode}`,
        description: `الموقع "${site.SiteName}" يشير إلى ProjectID=${site.ProjectID} غير موجود.`,
        table: 'tblSites',
        recordRef: site.SiteCode,
        targetNav: 'fieldops',
        autoFixable: false,
      });
    }
  }

  const cycles = db.workCycles ?? [];
  for (let i = 0; i < cycles.length; i++) {
    const a = cycles[i];
    if (a.Status === 'ملغى') continue;
    const aEnd = a.RestEndDate || a.WorkEndDate;
    for (let j = i + 1; j < cycles.length; j++) {
      const b = cycles[j];
      if (b.Status === 'ملغى' || a.EmployeeID !== b.EmployeeID) continue;
      const bEnd = b.RestEndDate || b.WorkEndDate;
      if (a.WorkStartDate <= bEnd && b.WorkStartDate <= aEnd) {
        issues.push({
          id: `cyc-overlap-${a.CycleID}-${b.CycleID}`,
          severity: 'warning',
          category: 'دورات العمل الميداني',
          title: `تداخل دورتين لنفس الموظف (${a.CycleCode} / ${b.CycleCode})`,
          description: 'توجد دورتا عمل متداخلتان لنفس الموظف، يرجى مراجعة التواريخ.',
          table: 'tblWorkCycles',
          recordRef: a.CycleCode,
          targetNav: 'fieldops',
          targetEmployeeId: a.EmployeeID,
          autoFixable: false,
        });
      }
    }
  }

  const openMovesByEmp = new Map<number, number>();
  for (const mv of db.labMoves ?? []) {
    if (mv.Status === 'مفتوح' && !mv.ExitDate) {
      openMovesByEmp.set(mv.EmployeeID, (openMovesByEmp.get(mv.EmployeeID) ?? 0) + 1);
    }
  }
  for (const [empId, count] of openMovesByEmp.entries()) {
    if (count > 1) {
      const emp = db.employees.find((e) => e.EmployeeID === empId);
      issues.push({
        id: `lab-dup-${empId}`,
        severity: 'warning',
        category: 'حركة المعمل',
        title: `تعدد حركات دخول معمل مفتوحة للموظف ${emp?.FullName ?? empId}`,
        description: `يوجد ${count} سجل دخول مفتوح بدون تاريخ خروج لنفس الموظف.`,
        table: 'tblLabMoves',
        recordRef: emp?.EmployeeCode ?? String(empId),
        targetNav: 'fieldops',
        targetEmployeeId: empId,
        autoFixable: false,
      });
    }
  }

  const order = { error: 0, warning: 1, info: 2 };
  return issues.sort((a, b) => order[a.severity] - order[b.severity]);
}

export function applyDataDoctorFix(db: HRDatabase, issueId: string): { db: HRDatabase; message: string } | null {
  if (issueId.startsWith('missing-fin-')) {
    const empId = Number(issueId.replace('missing-fin-', ''));
    return {
      db: {
        ...db,
        employeeFinancial: [
          ...db.employeeFinancial,
          {
            EmployeeID: empId,
            BasicSalary: 0,
            AnnualLeaveEntitlement: db.settings.DefaultAnnualLeaveDays,
            BankName: '',
            IBAN: '',
            PaymentMethod: 'تحويل بنكي',
            CostCenter: '',
            HealthInsuranceNo: '',
          },
        ],
      },
      message: 'تم إنشاء السجل المالي (1:1) بنجاح.',
    };
  }
  if (issueId.startsWith('missing-comp-')) {
    const empId = Number(issueId.replace('missing-comp-', ''));
    return {
      db: {
        ...db,
        employeeCompliance: [
          ...db.employeeCompliance,
          {
            EmployeeID: empId,
            HealthInsuranceExpiry: '',
            ProfessionalLicenseNo: '',
            ProfessionalLicenseExpiry: '',
            DrivingLicenseNo: '',
            DrivingLicenseExpiry: '',
          },
        ],
      },
      message: 'تم إنشاء سجل الامتثال (1:1) بنجاح.',
    };
  }
  if (issueId.startsWith('orphan-dept-') && db.departments.length > 0) {
    const empId = Number(issueId.replace('orphan-dept-', ''));
    const fallbackDeptId = db.departments[0].DepartmentID;
    return {
      db: {
        ...db,
        employees: db.employees.map((e) => (e.EmployeeID === empId ? { ...e, DepartmentID: fallbackDeptId } : e)),
      },
      message: `تم ربط الموظف بإدارة "${db.departments[0].DepartmentName}".`,
    };
  }
  if (issueId.startsWith('orphan-pos-') && db.positions.length > 0) {
    const empId = Number(issueId.replace('orphan-pos-', ''));
    const fallbackPosId = db.positions[0].PositionID;
    return {
      db: {
        ...db,
        employees: db.employees.map((e) => (e.EmployeeID === empId ? { ...e, PositionID: fallbackPosId } : e)),
      },
      message: `تم ربط الموظف بمنصب "${db.positions[0].PositionName}".`,
    };
  }
  if (issueId.startsWith('loan-close-')) {
    const loanId = Number(issueId.replace('loan-close-', ''));
    return {
      db: {
        ...db,
        loans: db.loans.map((l) => (l.LoanID === loanId ? { ...l, Status: 'مسددة' } : l)),
      },
      message: 'تم تحديث حالة السلفة إلى "مسددة".',
    };
  }
  if (issueId.startsWith('loan-over-')) {
    const loanId = Number(issueId.replace('loan-over-', ''));
    return {
      db: {
        ...db,
        loans: db.loans.map((l) =>
          l.LoanID === loanId ? { ...l, PaidAmount: l.TotalAmount, Status: 'مسددة' } : l
        ),
      },
      message: 'تم ضبط المبلغ المسدد ليساوي إجمالي السلفة.',
    };
  }
  if (issueId.startsWith('cnt-exp-')) {
    const contractId = Number(issueId.replace('cnt-exp-', ''));
    return {
      db: {
        ...db,
        contracts: db.contracts.map((c) => (c.ContractID === contractId ? { ...c, Status: 'منتهي' } : c)),
      },
      message: 'تم تحديث حالة العقد إلى "منتهي".',
    };
  }
  if (issueId.startsWith('att-neg-')) {
    const attId = Number(issueId.replace('att-neg-', ''));
    return {
      db: {
        ...db,
        attendance: db.attendance.map((a) =>
          a.AttendanceID === attId
            ? { ...a, LateMinutes: Math.max(0, a.LateMinutes), OvertimeHours: Math.max(0, a.OvertimeHours) }
            : a
        ),
      },
      message: 'تم تصحيح القيم السالبة إلى صفر.',
    };
  }
  return null;
}
