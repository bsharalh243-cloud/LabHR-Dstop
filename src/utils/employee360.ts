import * as XLSX from 'xlsx';
import type {
  Allowance,
  Appraisal,
  AssetCustody,
  AttendanceRecord,
  AuditLogEntry,
  Bonus,
  CareRecord,
  Contract,
  DeductionRecord,
  Department,
  DocumentRecord,
  EmployeeCompliance,
  EmployeeCore,
  EmployeeFinancial,
  Experience,
  HRDatabase,
  JournalEntry,
  LabMove,
  LeaveRequest,
  Loan,
  OvertimeRequest,
  PayrollItem,
  Penalty,
  PermissionRequest,
  Position,
  Project,
  PurchaseOrder,
  Qualification,
  Site,
  StockMovement,
  TerminationRecord,
  TrainingCourse,
  Voucher,
  WorkCycle,
} from '../types/hr';
import {
  calculateEmployeePayroll,
  daysBetween,
  getEmployeeCompliance,
  getEmployeeFinancial,
  getEmployeeLeaveSummary,
  getExpiringComplianceItems,
  type LeaveSummary,
} from './hrEngine';

type ExpiringComplianceItem = ReturnType<typeof getExpiringComplianceItems>[number];
import { computeLabMoveDays, computeWorkCycleDays } from './fieldOpsAndGovernance';

export interface Employee360Dossier {
  employee: EmployeeCore;
  financial: EmployeeFinancial;
  compliance: EmployeeCompliance;
  department: Department | null;
  position: Position | null;
  directManager: EmployeeCore | null;
  subordinates: EmployeeCore[];
  managedDepartments: Department[];
  activePayroll: PayrollItem;
  payrollHistory: PayrollItem[];
  contracts: Contract[];
  allowances: Allowance[];
  bonuses: Bonus[];
  penalties: Penalty[];
  deductions: DeductionRecord[];
  loans: Loan[];
  careRecords: CareRecord[];
  attendance: AttendanceRecord[];
  attendanceStats: {
    totalRecords: number;
    presentDays: number;
    lateDays: number;
    absentDays: number;
    leaveDays: number;
    totalLateMinutes: number;
    totalOvertimeHours: number;
    punctualityRate: number;
  };
  leaveRequests: LeaveRequest[];
  leaveSummary: LeaveSummary;
  permissions: PermissionRequest[];
  overtimeRequests: OvertimeRequest[];
  projectsManaged: Project[];
  sitesSupervised: Site[];
  workCycles: Array<WorkCycle & { workDays: number; restDays: number; totalDays: number }>;
  labMoves: Array<LabMove & { stayDays: number; isCurrentlyInside: boolean }>;
  qualifications: Qualification[];
  experience: Experience[];
  training: TrainingCourse[];
  appraisals: Appraisal[];
  documents: DocumentRecord[];
  assets: AssetCustody[];
  terminations: TerminationRecord[];
  complianceAlerts: ExpiringComplianceItem[];
  // الربط مع أقسام ERP (15–18)
  relatedVouchers: Voucher[];
  relatedPurchaseOrders: PurchaseOrder[];
  relatedStockMovements: StockMovement[];
  relatedJournalEntries: JournalEntry[];
  // سجل التدقيق
  auditEntries: AuditLogEntry[];
  kpi: {
    yearsOfService: number;
    ageYears: number | null;
    totalAllowances: number;
    totalBonuses: number;
    totalPenalties: number;
    totalCustomDeductions: number;
    loansTotal: number;
    loansPaid: number;
    loansRemaining: number;
    careTotal: number;
    avgAppraisalScore: number | null;
    totalTrainingHours: number;
    assetsInCustodyCount: number;
    totalLinkedRecords: number;
  };
}

export type MatrixColumnGroup =
  | 'identity'
  | 'org'
  | 'financial'
  | 'payroll'
  | 'attendance'
  | 'leaves'
  | 'rewards'
  | 'fieldops'
  | 'development'
  | 'compliance'
  | 'erp_audit';

export interface MatrixColumnDef {
  key: keyof AllEmployees360Row;
  label: string;
  group: MatrixColumnGroup;
  numeric?: boolean;
  currency?: boolean;
  percent?: boolean;
  ltr?: boolean;
}

export interface AllEmployees360Row {
  EmployeeID: number;
  EmployeeCode: string;
  FingerprintID: string;
  FullName: string;
  Status: string;
  IsActive: string;
  NationalID: string;
  IDExpiryDate: string;
  Nationality: string;
  Gender: string;
  BirthDate: string;
  AgeYears: number | string;
  MaritalStatus: string;
  DependentsCount: number;
  Mobile: string;
  WorkEmail: string;
  Address: string;
  EmergencyContactName: string;
  EmergencyContactPhone: string;
  EmergencyContactRelation: string;
  // Org & Employment
  DepartmentName: string;
  DepartmentCode: string;
  PositionName: string;
  JobGrade: string;
  DirectManagerName: string;
  SubordinatesCount: number;
  EmploymentType: string;
  EmployeeCategory: string;
  Branch: string;
  WorkLocation: string;
  HireDate: string;
  YearsOfService: number;
  ProbationEndDate: string;
  ConfirmationDate: string;
  ApplicationDate: string;
  RecruitmentSource: string;
  ActiveContractNo: string;
  ContractEndDate: string;
  // Financial & Bank
  BasicSalary: number;
  TotalAllowances: number;
  BankName: string;
  IBAN: string;
  PaymentMethod: string;
  CostCenter: string;
  HealthInsuranceNo: string;
  // Active Payroll
  PayrollMonth: string;
  BonusesAmount: number;
  OvertimePay: number;
  AbsenceDeduction: number;
  LateDeduction: number;
  UnpaidLeaveDeduction: number;
  PenaltiesAmount: number;
  CustomDeductionsAmount: number;
  LoanInstallment: number;
  GrossEarnings: number;
  TotalDeductions: number;
  NetSalary: number;
  PayrollStatus: string;
  // Attendance
  AttTotalRecords: number;
  AttPresentDays: number;
  AttLateDays: number;
  AttAbsentDays: number;
  AttLateMinutes: number;
  AttOvertimeHours: number;
  PunctualityRate: number;
  // Leaves & Permissions & Overtime Requests
  AnnualLeaveEntitlement: number;
  UsedPaidLeaveDays: number;
  UsedUnpaidLeaveDays: number;
  RemainingLeaveDays: number;
  PendingLeaveRequests: number;
  PermissionsCount: number;
  OvertimeRequestsCount: number;
  OvertimeRequestsHours: number;
  // Cumulative Rewards, Loans, Care
  AllTimeBonuses: number;
  AllTimePenalties: number;
  AllTimeCustomDeductions: number;
  LoansTotal: number;
  LoansPaid: number;
  LoansRemaining: number;
  CareTotal: number;
  // Field Ops
  ManagedProjectsCount: number;
  SupervisedSitesCount: number;
  WorkCyclesCount: number;
  WorkCycleDaysTotal: number;
  LabMovesCount: number;
  LabStayDaysTotal: number;
  IsCurrentlyInLab: string;
  // Development & Qualifications
  HighestQualification: string;
  Specialization: string;
  Skills: string;
  QualificationsCount: number;
  ExperienceCount: number;
  TrainingCoursesCount: number;
  TrainingHoursTotal: number;
  AppraisalsCount: number;
  AvgAppraisalScore: number;
  // Compliance & Assets & Docs
  HealthInsuranceExpiry: string;
  ProfessionalLicenseNo: string;
  ProfessionalLicenseExpiry: string;
  DrivingLicenseNo: string;
  DrivingLicenseExpiry: string;
  ComplianceAlertsCount: number;
  DocumentsCount: number;
  AssetsInCustodyCount: number;
  AssetsTotalCount: number;
  TerminationDate: string;
  TerminationReason: string;
  // ERP & Audit
  RelatedVouchersCount: number;
  RelatedPOCount: number;
  RelatedStockMovesCount: number;
  RelatedJournalsCount: number;
  AuditLogCount: number;
  TotalLinkedRecords: number;
  Notes: string;
}

export const MATRIX_COLUMN_GROUPS: Array<{ id: MatrixColumnGroup; label: string }> = [
  { id: 'identity', label: 'الشخصية والتواصل والطوارئ' },
  { id: 'org', label: 'الهيكل والتوظيف والعقد' },
  { id: 'financial', label: 'البيانات المالية والبنكية' },
  { id: 'payroll', label: 'مسير الرواتب النشط' },
  { id: 'attendance', label: 'الحضور والانضباط' },
  { id: 'leaves', label: 'الإجازات والمأذونيات' },
  { id: 'rewards', label: 'المكافآت والجزاءات والخصوم والسلف والرعاية' },
  { id: 'fieldops', label: 'المشاريع والميدان والمعمل' },
  { id: 'development', label: 'المؤهلات والخبرات والتدريب والتقييم' },
  { id: 'compliance', label: 'الامتثال والرخص والوثائق والعهد' },
  { id: 'erp_audit', label: 'الربط المالي ERP والتدقيق' },
];

export const ALL_EMPLOYEES_360_COLUMNS: MatrixColumnDef[] = [
  // Identity
  { key: 'EmployeeCode', label: 'الرمز الوظيفي', group: 'identity', ltr: true },
  { key: 'FingerprintID', label: 'رقم البصمة', group: 'identity', ltr: true },
  { key: 'FullName', label: 'الاسم الكامل', group: 'identity' },
  { key: 'Status', label: 'الحالة', group: 'identity' },
  { key: 'IsActive', label: 'نشط؟', group: 'identity' },
  { key: 'NationalID', label: 'رقم الهوية', group: 'identity', ltr: true },
  { key: 'IDExpiryDate', label: 'انتهاء الهوية', group: 'identity', ltr: true },
  { key: 'Nationality', label: 'الجنسية', group: 'identity' },
  { key: 'Gender', label: 'الجنس', group: 'identity' },
  { key: 'BirthDate', label: 'تاريخ الميلاد', group: 'identity', ltr: true },
  { key: 'AgeYears', label: 'العمر', group: 'identity', numeric: true },
  { key: 'MaritalStatus', label: 'الحالة الاجتماعية', group: 'identity' },
  { key: 'DependentsCount', label: 'المعالون', group: 'identity', numeric: true },
  { key: 'Mobile', label: 'الجوال', group: 'identity', ltr: true },
  { key: 'WorkEmail', label: 'بريد العمل', group: 'identity', ltr: true },
  { key: 'Address', label: 'العنوان', group: 'identity' },
  { key: 'EmergencyContactName', label: 'جهة الطوارئ', group: 'identity' },
  { key: 'EmergencyContactPhone', label: 'جوال الطوارئ', group: 'identity', ltr: true },
  { key: 'EmergencyContactRelation', label: 'صلة القرابة', group: 'identity' },
  // Org
  { key: 'DepartmentName', label: 'الإدارة', group: 'org' },
  { key: 'DepartmentCode', label: 'رمز الإدارة', group: 'org', ltr: true },
  { key: 'PositionName', label: 'المنصب', group: 'org' },
  { key: 'JobGrade', label: 'الدرجة', group: 'org', ltr: true },
  { key: 'DirectManagerName', label: 'المدير المباشر', group: 'org' },
  { key: 'SubordinatesCount', label: 'المرؤوسون', group: 'org', numeric: true },
  { key: 'EmploymentType', label: 'نوع التوظيف', group: 'org' },
  { key: 'EmployeeCategory', label: 'فئة الموظف', group: 'org' },
  { key: 'Branch', label: 'الفرع', group: 'org' },
  { key: 'WorkLocation', label: 'موقع العمل', group: 'org' },
  { key: 'HireDate', label: 'تاريخ التعيين', group: 'org', ltr: true },
  { key: 'YearsOfService', label: 'سنوات الخدمة', group: 'org', numeric: true },
  { key: 'ProbationEndDate', label: 'نهاية التجربة', group: 'org', ltr: true },
  { key: 'ConfirmationDate', label: 'تاريخ التثبيت', group: 'org', ltr: true },
  { key: 'ApplicationDate', label: 'تاريخ التقديم', group: 'org', ltr: true },
  { key: 'RecruitmentSource', label: 'مصدر التوظيف', group: 'org' },
  { key: 'ActiveContractNo', label: 'رقم العقد الساري', group: 'org', ltr: true },
  { key: 'ContractEndDate', label: 'نهاية العقد', group: 'org', ltr: true },
  // Financial
  { key: 'BasicSalary', label: 'الراتب الأساسي', group: 'financial', numeric: true, currency: true },
  { key: 'TotalAllowances', label: 'إجمالي البدلات', group: 'financial', numeric: true, currency: true },
  { key: 'BankName', label: 'البنك', group: 'financial' },
  { key: 'IBAN', label: 'الآيبان (IBAN)', group: 'financial', ltr: true },
  { key: 'PaymentMethod', label: 'طريقة الصرف', group: 'financial' },
  { key: 'CostCenter', label: 'مركز التكلفة', group: 'financial' },
  { key: 'HealthInsuranceNo', label: 'رقم التأمين الصحي', group: 'financial', ltr: true },
  // Payroll
  { key: 'PayrollMonth', label: 'شهر المسير', group: 'payroll', ltr: true },
  { key: 'BonusesAmount', label: 'مكافآت الشهر', group: 'payroll', numeric: true, currency: true },
  { key: 'OvertimePay', label: 'قيمة الإضافي', group: 'payroll', numeric: true, currency: true },
  { key: 'AbsenceDeduction', label: 'خصم الغياب', group: 'payroll', numeric: true, currency: true },
  { key: 'LateDeduction', label: 'خصم التأخير', group: 'payroll', numeric: true, currency: true },
  { key: 'UnpaidLeaveDeduction', label: 'خصم إجازة بدون راتب', group: 'payroll', numeric: true, currency: true },
  { key: 'PenaltiesAmount', label: 'جزاءات الشهر', group: 'payroll', numeric: true, currency: true },
  { key: 'CustomDeductionsAmount', label: 'خصومات مخصصة', group: 'payroll', numeric: true, currency: true },
  { key: 'LoanInstallment', label: 'قسط السلفة', group: 'payroll', numeric: true, currency: true },
  { key: 'GrossEarnings', label: 'إجمالي المستحقات', group: 'payroll', numeric: true, currency: true },
  { key: 'TotalDeductions', label: 'إجمالي الاستقطاعات', group: 'payroll', numeric: true, currency: true },
  { key: 'NetSalary', label: 'صافي الراتب', group: 'payroll', numeric: true, currency: true },
  { key: 'PayrollStatus', label: 'حالة المسير', group: 'payroll' },
  // Attendance
  { key: 'AttTotalRecords', label: 'سجلات الحضور', group: 'attendance', numeric: true },
  { key: 'AttPresentDays', label: 'أيام الحضور', group: 'attendance', numeric: true },
  { key: 'AttLateDays', label: 'أيام التأخير', group: 'attendance', numeric: true },
  { key: 'AttAbsentDays', label: 'أيام الغياب', group: 'attendance', numeric: true },
  { key: 'AttLateMinutes', label: 'دقائق التأخير', group: 'attendance', numeric: true },
  { key: 'AttOvertimeHours', label: 'ساعات إضافي البصمة', group: 'attendance', numeric: true },
  { key: 'PunctualityRate', label: 'نسبة الانضباط', group: 'attendance', numeric: true, percent: true },
  // Leaves
  { key: 'AnnualLeaveEntitlement', label: 'الرصيد السنوي', group: 'leaves', numeric: true },
  { key: 'UsedPaidLeaveDays', label: 'مستهلك مدفوع', group: 'leaves', numeric: true },
  { key: 'UsedUnpaidLeaveDays', label: 'بدون راتب', group: 'leaves', numeric: true },
  { key: 'RemainingLeaveDays', label: 'المتبقي', group: 'leaves', numeric: true },
  { key: 'PendingLeaveRequests', label: 'إجازات معلقة', group: 'leaves', numeric: true },
  { key: 'PermissionsCount', label: 'المأذونيات', group: 'leaves', numeric: true },
  { key: 'OvertimeRequestsCount', label: 'طلبات الإضافي', group: 'leaves', numeric: true },
  { key: 'OvertimeRequestsHours', label: 'ساعات طلبات الإضافي', group: 'leaves', numeric: true },
  // Rewards, Loans, Care
  { key: 'AllTimeBonuses', label: 'تراكمي المكافآت', group: 'rewards', numeric: true, currency: true },
  { key: 'AllTimePenalties', label: 'تراكمي الجزاءات', group: 'rewards', numeric: true, currency: true },
  { key: 'AllTimeCustomDeductions', label: 'تراكمي الخصومات', group: 'rewards', numeric: true, currency: true },
  { key: 'LoansTotal', label: 'إجمالي السلف', group: 'rewards', numeric: true, currency: true },
  { key: 'LoansPaid', label: 'المسدد من السلف', group: 'rewards', numeric: true, currency: true },
  { key: 'LoansRemaining', label: 'المتبقي من السلف', group: 'rewards', numeric: true, currency: true },
  { key: 'CareTotal', label: 'إجمالي الرعاية', group: 'rewards', numeric: true, currency: true },
  // Field Ops
  { key: 'ManagedProjectsCount', label: 'مشاريع يديرها', group: 'fieldops', numeric: true },
  { key: 'SupervisedSitesCount', label: 'مواقع يشرف عليها', group: 'fieldops', numeric: true },
  { key: 'WorkCyclesCount', label: 'دورات العمل', group: 'fieldops', numeric: true },
  { key: 'WorkCycleDaysTotal', label: 'إجمالي أيام الدورات', group: 'fieldops', numeric: true },
  { key: 'LabMovesCount', label: 'حركات المعمل', group: 'fieldops', numeric: true },
  { key: 'LabStayDaysTotal', label: 'أيام إقامة المعمل', group: 'fieldops', numeric: true },
  { key: 'IsCurrentlyInLab', label: 'داخل المعمل الآن؟', group: 'fieldops' },
  // Development
  { key: 'HighestQualification', label: 'أعلى مؤهل', group: 'development' },
  { key: 'Specialization', label: 'التخصص', group: 'development' },
  { key: 'Skills', label: 'المهارات', group: 'development' },
  { key: 'QualificationsCount', label: 'المؤهلات', group: 'development', numeric: true },
  { key: 'ExperienceCount', label: 'الخبرات السابقة', group: 'development', numeric: true },
  { key: 'TrainingCoursesCount', label: 'الدورات التدريبية', group: 'development', numeric: true },
  { key: 'TrainingHoursTotal', label: 'ساعات التدريب', group: 'development', numeric: true },
  { key: 'AppraisalsCount', label: 'عدد التقييمات', group: 'development', numeric: true },
  { key: 'AvgAppraisalScore', label: 'متوسط التقييم', group: 'development', numeric: true },
  // Compliance & Assets
  { key: 'HealthInsuranceExpiry', label: 'انتهاء التأمين الصحي', group: 'compliance', ltr: true },
  { key: 'ProfessionalLicenseNo', label: 'الرخصة المهنية', group: 'compliance', ltr: true },
  { key: 'ProfessionalLicenseExpiry', label: 'انتهاء الرخصة المهنية', group: 'compliance', ltr: true },
  { key: 'DrivingLicenseNo', label: 'رخصة القيادة', group: 'compliance', ltr: true },
  { key: 'DrivingLicenseExpiry', label: 'انتهاء رخصة القيادة', group: 'compliance', ltr: true },
  { key: 'ComplianceAlertsCount', label: 'تنبيهات الامتثال', group: 'compliance', numeric: true },
  { key: 'DocumentsCount', label: 'الوثائق المؤرشفة', group: 'compliance', numeric: true },
  { key: 'AssetsInCustodyCount', label: 'العهد المسلمة حالياً', group: 'compliance', numeric: true },
  { key: 'AssetsTotalCount', label: 'إجمالي العهد', group: 'compliance', numeric: true },
  { key: 'TerminationDate', label: 'تاريخ نهاية الخدمة', group: 'compliance', ltr: true },
  { key: 'TerminationReason', label: 'سبب نهاية الخدمة', group: 'compliance' },
  // ERP & Audit
  { key: 'RelatedVouchersCount', label: 'السندات المرتبطة', group: 'erp_audit', numeric: true },
  { key: 'RelatedPOCount', label: 'أوامر شراء مشاريعه', group: 'erp_audit', numeric: true },
  { key: 'RelatedStockMovesCount', label: 'حركات مخزن مشاريعه', group: 'erp_audit', numeric: true },
  { key: 'RelatedJournalsCount', label: 'القيود المرتبطة', group: 'erp_audit', numeric: true },
  { key: 'AuditLogCount', label: 'سجلات التدقيق', group: 'erp_audit', numeric: true },
  { key: 'TotalLinkedRecords', label: 'إجمالي السجلات المرتبطة', group: 'erp_audit', numeric: true },
  { key: 'Notes', label: 'ملاحظات', group: 'erp_audit' },
];

const ROUND2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function calcYearsBetween(startDate: string, endDate: string): number {
  if (!startDate) return 0;
  const days = daysBetween(startDate, endDate);
  if (days <= 0) return 0;
  return ROUND2(days / 365.25);
}

function safeMentionsEmployee(text: string | undefined, code: string, name: string, empId: number): boolean {
  if (!text) return false;
  const hay = text.toLowerCase();
  if (code && hay.includes(code.toLowerCase())) return true;
  if (name && hay.includes(name.toLowerCase())) return true;
  if (hay.includes(`emp-${empId}`)) return true;
  return false;
}

export function buildEmployee360Dossier(
  db: HRDatabase,
  employeeId: number,
  referenceDate = '2026-12-19'
): Employee360Dossier | null {
  const employee = db.employees.find((e) => e.EmployeeID === employeeId);
  if (!employee) return null;

  const financial = getEmployeeFinancial(db, employeeId);
  const compliance = getEmployeeCompliance(db, employeeId);
  const department = db.departments.find((d) => d.DepartmentID === employee.DepartmentID) ?? null;
  const position = db.positions.find((p) => p.PositionID === employee.PositionID) ?? null;
  const directManager =
    employee.DirectManagerID !== null
      ? db.employees.find((e) => e.EmployeeID === employee.DirectManagerID) ?? null
      : null;
  const subordinates = db.employees.filter((e) => e.DirectManagerID === employeeId);
  const managedDepartments = db.departments.filter((d) => d.ManagerID === employeeId);

  const activeMonth = db.settings.ActivePayrollMonth;
  const existingPayroll = db.payroll.find(
    (p) => p.PayrollMonth === activeMonth && p.EmployeeID === employeeId
  );
  const activePayroll =
    existingPayroll ?? calculateEmployeePayroll(db, employee, activeMonth, 0);
  const payrollHistory = db.payroll
    .filter((p) => p.EmployeeID === employeeId)
    .sort((a, b) => b.PayrollMonth.localeCompare(a.PayrollMonth));

  const contracts = db.contracts.filter((c) => c.EmployeeID === employeeId);
  const allowances = db.allowances.filter((a) => a.EmployeeID === employeeId);
  const bonuses = db.bonuses.filter((b) => b.EmployeeID === employeeId);
  const penalties = db.penalties.filter((p) => p.EmployeeID === employeeId);
  const deductions = (db.deductions ?? []).filter((d) => d.EmployeeID === employeeId);
  const loans = db.loans.filter((l) => l.EmployeeID === employeeId);
  const careRecords = (db.careRecords ?? []).filter((c) => c.EmployeeID === employeeId);

  const attendance = db.attendance
    .filter((a) => a.EmployeeID === employeeId)
    .sort((a, b) => b.AttendanceDate.localeCompare(a.AttendanceDate));
  let presentDays = 0;
  let lateDays = 0;
  let absentDays = 0;
  let leaveDays = 0;
  let totalLateMinutes = 0;
  let totalOvertimeHours = 0;
  for (const a of attendance) {
    if (a.Status === 'حاضر') presentDays += 1;
    else if (a.Status === 'متأخر') lateDays += 1;
    else if (a.Status === 'غائب') absentDays += 1;
    else if (a.Status === 'إجازة') leaveDays += 1;
    totalLateMinutes += Number(a.LateMinutes) || 0;
    totalOvertimeHours += Number(a.OvertimeHours) || 0;
  }
  const attBase = presentDays + lateDays + absentDays;
  const punctualityRate = attBase > 0 ? Math.round((presentDays / attBase) * 100) : 100;

  const leaveRequests = db.leaveRequests
    .filter((l) => l.EmployeeID === employeeId)
    .sort((a, b) => b.RequestDate.localeCompare(a.RequestDate));
  const year = Number(activeMonth.slice(0, 4)) || 2026;
  const leaveSummary = getEmployeeLeaveSummary(db, employeeId, year);
  const permissions = db.permissions
    .filter((p) => p.EmployeeID === employeeId)
    .sort((a, b) => b.PermissionDate.localeCompare(a.PermissionDate));
  const overtimeRequests = (db.overtimeRequests ?? [])
    .filter((o) => o.EmployeeID === employeeId)
    .sort((a, b) => b.OvertimeDate.localeCompare(a.OvertimeDate));

  const projectsManaged = (db.projects ?? []).filter((p) => p.ManagerID === employeeId);
  const managedProjectIds = new Set(projectsManaged.map((p) => p.ProjectID));
  const sitesSupervised = (db.sites ?? []).filter((s) => s.SupervisorID === employeeId);
  const workCycles = (db.workCycles ?? [])
    .filter((c) => c.EmployeeID === employeeId)
    .map((c) => ({ ...c, ...computeWorkCycleDays(c) }));
  const labMoves = (db.labMoves ?? [])
    .filter((m) => m.EmployeeID === employeeId)
    .map((m) => {
      const dur = computeLabMoveDays(m, referenceDate);
      return { ...m, stayDays: dur.days, isCurrentlyInside: dur.isCurrentlyInside };
    });

  const qualifications = db.qualifications.filter((q) => q.EmployeeID === employeeId);
  const experience = db.experience.filter((x) => x.EmployeeID === employeeId);
  const training = db.training.filter((t) => t.EmployeeID === employeeId);
  const appraisals = db.appraisals
    .filter((a) => a.EmployeeID === employeeId)
    .sort((a, b) => b.ReviewDate.localeCompare(a.ReviewDate));
  const documents = db.documents.filter((d) => d.EmployeeID === employeeId);
  const assets = db.assets.filter((a) => a.EmployeeID === employeeId);
  const terminations = db.terminations.filter((t) => t.EmployeeID === employeeId);

  const complianceAlerts = getExpiringComplianceItems(
    db,
    referenceDate,
    db.settings.ComplianceAlertDays || 60
  ).filter((item) => item.employeeId === employeeId);

  // ERP Cross-links (sections 15–18)
  const relatedVouchers = (db.vouchers ?? []).filter(
    (v) =>
      safeMentionsEmployee(v.Counterparty, employee.EmployeeCode, employee.FullName, employeeId) ||
      safeMentionsEmployee(v.Description, employee.EmployeeCode, employee.FullName, employeeId) ||
      safeMentionsEmployee(v.CreatedBy, employee.EmployeeCode, employee.FullName, employeeId) ||
      (v.ProjectID !== null && managedProjectIds.has(v.ProjectID))
  );
  const relatedPurchaseOrders = (db.purchaseOrders ?? []).filter(
    (po) =>
      (po.ProjectID !== null && managedProjectIds.has(po.ProjectID)) ||
      safeMentionsEmployee(po.Notes, employee.EmployeeCode, employee.FullName, employeeId)
  );
  const relatedStockMovements = (db.stockMovements ?? []).filter(
    (sm) =>
      (sm.ProjectID !== null && managedProjectIds.has(sm.ProjectID)) ||
      safeMentionsEmployee(sm.CreatedBy, employee.EmployeeCode, employee.FullName, employeeId) ||
      safeMentionsEmployee(sm.Description, employee.EmployeeCode, employee.FullName, employeeId)
  );
  const relatedJournalEntries = (db.journalEntries ?? []).filter(
    (je) =>
      safeMentionsEmployee(je.CreatedBy, employee.EmployeeCode, employee.FullName, employeeId) ||
      safeMentionsEmployee(je.ApprovedBy, employee.EmployeeCode, employee.FullName, employeeId) ||
      safeMentionsEmployee(je.Description, employee.EmployeeCode, employee.FullName, employeeId) ||
      je.lines.some((l) => l.ProjectID !== null && managedProjectIds.has(l.ProjectID))
  );

  // Audit log entries referencing this employee
  const auditEntries = db.auditLog.filter(
    (a) =>
      safeMentionsEmployee(a.RecordRef, employee.EmployeeCode, employee.FullName, employeeId) ||
      safeMentionsEmployee(a.Details, employee.EmployeeCode, employee.FullName, employeeId) ||
      safeMentionsEmployee(a.UserName, employee.EmployeeCode, employee.FullName, employeeId)
  );

  const totalAllowances = ROUND2(allowances.reduce((s, a) => s + (a.Amount || 0), 0));
  const totalBonuses = ROUND2(bonuses.reduce((s, b) => s + (b.Amount || 0), 0));
  const totalPenalties = ROUND2(penalties.reduce((s, p) => s + (p.Amount || 0), 0));
  const totalCustomDeductions = ROUND2(deductions.reduce((s, d) => s + (d.ComputedAmount || 0), 0));
  const loansTotal = ROUND2(loans.reduce((s, l) => s + (l.TotalAmount || 0), 0));
  const loansPaid = ROUND2(loans.reduce((s, l) => s + (l.PaidAmount || 0), 0));
  const loansRemaining = ROUND2(Math.max(0, loansTotal - loansPaid));
  const careTotal = ROUND2(careRecords.reduce((s, c) => s + (c.Amount || 0), 0));
  const avgAppraisalScore =
    appraisals.length > 0
      ? ROUND2(appraisals.reduce((s, a) => s + a.Score, 0) / appraisals.length)
      : null;
  const totalTrainingHours = ROUND2(training.reduce((s, t) => s + (t.Hours || 0), 0));
  const assetsInCustodyCount = assets.filter((a) => a.Status === 'مستلم').length;

  const endRef = employee.TerminationDate || referenceDate;
  const yearsOfService = calcYearsBetween(employee.HireDate, endRef);
  const ageYears = employee.BirthDate ? Math.floor(calcYearsBetween(employee.BirthDate, referenceDate)) : null;

  const totalLinkedRecords =
    contracts.length +
    allowances.length +
    bonuses.length +
    penalties.length +
    deductions.length +
    loans.length +
    careRecords.length +
    payrollHistory.length +
    attendance.length +
    leaveRequests.length +
    permissions.length +
    overtimeRequests.length +
    projectsManaged.length +
    sitesSupervised.length +
    workCycles.length +
    labMoves.length +
    qualifications.length +
    experience.length +
    training.length +
    appraisals.length +
    documents.length +
    assets.length +
    terminations.length +
    relatedVouchers.length +
    relatedPurchaseOrders.length +
    relatedStockMovements.length +
    relatedJournalEntries.length +
    auditEntries.length;

  return {
    employee,
    financial,
    compliance,
    department,
    position,
    directManager,
    subordinates,
    managedDepartments,
    activePayroll,
    payrollHistory,
    contracts,
    allowances,
    bonuses,
    penalties,
    deductions,
    loans,
    careRecords,
    attendance,
    attendanceStats: {
      totalRecords: attendance.length,
      presentDays,
      lateDays,
      absentDays,
      leaveDays,
      totalLateMinutes,
      totalOvertimeHours: ROUND2(totalOvertimeHours),
      punctualityRate,
    },
    leaveRequests,
    leaveSummary,
    permissions,
    overtimeRequests,
    projectsManaged,
    sitesSupervised,
    workCycles,
    labMoves,
    qualifications,
    experience,
    training,
    appraisals,
    documents,
    assets,
    terminations,
    complianceAlerts,
    relatedVouchers,
    relatedPurchaseOrders,
    relatedStockMovements,
    relatedJournalEntries,
    auditEntries,
    kpi: {
      yearsOfService,
      ageYears,
      totalAllowances,
      totalBonuses,
      totalPenalties,
      totalCustomDeductions,
      loansTotal,
      loansPaid,
      loansRemaining,
      careTotal,
      avgAppraisalScore,
      totalTrainingHours,
      assetsInCustodyCount,
      totalLinkedRecords,
    },
  };
}

export function buildAllEmployees360Matrix(
  db: HRDatabase,
  referenceDate = '2026-12-19'
): AllEmployees360Row[] {
  return db.employees.map((e) => {
    const d = buildEmployee360Dossier(db, e.EmployeeID, referenceDate)!;
    const activeContract =
      d.contracts.find((c) => c.Status === 'ساري') ?? d.contracts[0] ?? null;
    const otReqHours = ROUND2(d.overtimeRequests.reduce((s, o) => s + (o.HoursCount || 0), 0));
    const cycleDays = d.workCycles.reduce((s, c) => s + c.totalDays, 0);
    const labDays = d.labMoves.reduce((s, m) => s + m.stayDays, 0);
    const inLab = d.labMoves.some((m) => m.isCurrentlyInside);

    return {
      EmployeeID: e.EmployeeID,
      EmployeeCode: e.EmployeeCode,
      FingerprintID: e.FingerprintID,
      FullName: e.FullName,
      Status: e.Status,
      IsActive: e.IsActive ? 'نعم' : 'لا',
      NationalID: e.NationalID,
      IDExpiryDate: e.IDExpiryDate,
      Nationality: e.Nationality,
      Gender: e.Gender,
      BirthDate: e.BirthDate,
      AgeYears: d.kpi.ageYears ?? '—',
      MaritalStatus: e.MaritalStatus,
      DependentsCount: e.DependentsCount,
      Mobile: e.Mobile,
      WorkEmail: e.WorkEmail,
      Address: e.Address,
      EmergencyContactName: e.EmergencyContactName,
      EmergencyContactPhone: e.EmergencyContactPhone,
      EmergencyContactRelation: e.EmergencyContactRelation,
      // Org
      DepartmentName: d.department?.DepartmentName ?? '—',
      DepartmentCode: d.department?.DepartmentCode ?? '—',
      PositionName: d.position?.PositionName ?? '—',
      JobGrade: d.position?.JobGrade ?? '—',
      DirectManagerName: d.directManager?.FullName ?? '—',
      SubordinatesCount: d.subordinates.length,
      EmploymentType: e.EmploymentType,
      EmployeeCategory: e.EmployeeCategory,
      Branch: e.Branch,
      WorkLocation: e.WorkLocation,
      HireDate: e.HireDate,
      YearsOfService: d.kpi.yearsOfService,
      ProbationEndDate: e.ProbationEndDate || '—',
      ConfirmationDate: e.ConfirmationDate || '—',
      ApplicationDate: e.ApplicationDate || '—',
      RecruitmentSource: e.RecruitmentSource || '—',
      ActiveContractNo: activeContract?.ContractNo ?? '—',
      ContractEndDate: activeContract?.EndDate ?? '—',
      // Financial
      BasicSalary: d.financial.BasicSalary,
      TotalAllowances: d.kpi.totalAllowances,
      BankName: d.financial.BankName || '—',
      IBAN: d.financial.IBAN || '—',
      PaymentMethod: d.financial.PaymentMethod,
      CostCenter: d.financial.CostCenter || '—',
      HealthInsuranceNo: d.financial.HealthInsuranceNo || '—',
      // Payroll
      PayrollMonth: d.activePayroll.PayrollMonth,
      BonusesAmount: d.activePayroll.BonusesAmount,
      OvertimePay: d.activePayroll.OvertimePay,
      AbsenceDeduction: d.activePayroll.AbsenceDeduction,
      LateDeduction: d.activePayroll.LateDeduction,
      UnpaidLeaveDeduction: d.activePayroll.UnpaidLeaveDeduction,
      PenaltiesAmount: d.activePayroll.PenaltiesAmount,
      CustomDeductionsAmount: d.activePayroll.CustomDeductionsAmount ?? 0,
      LoanInstallment: d.activePayroll.LoanInstallment,
      GrossEarnings: d.activePayroll.GrossEarnings,
      TotalDeductions: d.activePayroll.TotalDeductions,
      NetSalary: d.activePayroll.NetSalary,
      PayrollStatus: d.activePayroll.Status,
      // Attendance
      AttTotalRecords: d.attendanceStats.totalRecords,
      AttPresentDays: d.attendanceStats.presentDays,
      AttLateDays: d.attendanceStats.lateDays,
      AttAbsentDays: d.attendanceStats.absentDays,
      AttLateMinutes: d.attendanceStats.totalLateMinutes,
      AttOvertimeHours: d.attendanceStats.totalOvertimeHours,
      PunctualityRate: d.attendanceStats.punctualityRate,
      // Leaves
      AnnualLeaveEntitlement: d.leaveSummary.entitlement,
      UsedPaidLeaveDays: d.leaveSummary.usedPaidDays,
      UsedUnpaidLeaveDays: d.leaveSummary.usedUnpaidDays,
      RemainingLeaveDays: d.leaveSummary.remainingPaidDays,
      PendingLeaveRequests: d.leaveRequests.filter((l) => l.Status === 'قيد الانتظار').length,
      PermissionsCount: d.permissions.length,
      OvertimeRequestsCount: d.overtimeRequests.length,
      OvertimeRequestsHours: otReqHours,
      // Rewards/Loans/Care
      AllTimeBonuses: d.kpi.totalBonuses,
      AllTimePenalties: d.kpi.totalPenalties,
      AllTimeCustomDeductions: d.kpi.totalCustomDeductions,
      LoansTotal: d.kpi.loansTotal,
      LoansPaid: d.kpi.loansPaid,
      LoansRemaining: d.kpi.loansRemaining,
      CareTotal: d.kpi.careTotal,
      // Field Ops
      ManagedProjectsCount: d.projectsManaged.length,
      SupervisedSitesCount: d.sitesSupervised.length,
      WorkCyclesCount: d.workCycles.length,
      WorkCycleDaysTotal: cycleDays,
      LabMovesCount: d.labMoves.length,
      LabStayDaysTotal: labDays,
      IsCurrentlyInLab: inLab ? 'نعم' : 'لا',
      // Development
      HighestQualification: e.HighestQualification || '—',
      Specialization: e.Specialization || '—',
      Skills: e.Skills || '—',
      QualificationsCount: d.qualifications.length,
      ExperienceCount: d.experience.length,
      TrainingCoursesCount: d.training.length,
      TrainingHoursTotal: d.kpi.totalTrainingHours,
      AppraisalsCount: d.appraisals.length,
      AvgAppraisalScore: d.kpi.avgAppraisalScore ?? 0,
      // Compliance
      HealthInsuranceExpiry: d.compliance.HealthInsuranceExpiry || '—',
      ProfessionalLicenseNo: d.compliance.ProfessionalLicenseNo || '—',
      ProfessionalLicenseExpiry: d.compliance.ProfessionalLicenseExpiry || '—',
      DrivingLicenseNo: d.compliance.DrivingLicenseNo || '—',
      DrivingLicenseExpiry: d.compliance.DrivingLicenseExpiry || '—',
      ComplianceAlertsCount: d.complianceAlerts.length,
      DocumentsCount: d.documents.length,
      AssetsInCustodyCount: d.kpi.assetsInCustodyCount,
      AssetsTotalCount: d.assets.length,
      TerminationDate: e.TerminationDate || '—',
      TerminationReason: e.TerminationReason || '—',
      // ERP & Audit
      RelatedVouchersCount: d.relatedVouchers.length,
      RelatedPOCount: d.relatedPurchaseOrders.length,
      RelatedStockMovesCount: d.relatedStockMovements.length,
      RelatedJournalsCount: d.relatedJournalEntries.length,
      AuditLogCount: d.auditEntries.length,
      TotalLinkedRecords: d.kpi.totalLinkedRecords,
      Notes: e.Notes || '',
    };
  });
}

function appendSheet(wb: XLSX.WorkBook, name: string, rows: Array<Record<string, unknown>>) {
  const safeName = name.slice(0, 31).replace(/[\\/?*[\]:]/g, '_');
  const ws =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([['لا توجد سجلات مسجلة']]);
  XLSX.utils.book_append_sheet(wb, ws, safeName);
}

/** تصدير ملف Excel متعدد الأوراق يحتوي على كل بيانات موظف واحد في النظام بالكامل */
export function exportEmployee360Workbook(db: HRDatabase, d: Employee360Dossier): void {
  const wb = XLSX.utils.book_new();
  const leaveTypeMap = new Map(db.leaveTypes.map((t) => [t.LeaveTypeID, t.TypeName]));

  appendSheet(wb, 'الملخص_التنفيذي', [
    { البند: 'الرمز الوظيفي', القيمة: d.employee.EmployeeCode },
    { البند: 'الاسم الكامل', القيمة: d.employee.FullName },
    { البند: 'الإدارة', القيمة: d.department?.DepartmentName ?? '—' },
    { البند: 'المنصب', القيمة: d.position?.PositionName ?? '—' },
    { البند: 'المدير المباشر', القيمة: d.directManager?.FullName ?? '—' },
    { البند: 'عدد المرؤوسين', القيمة: d.subordinates.length },
    { البند: 'الحالة الوظيفية', القيمة: d.employee.Status },
    { البند: 'تاريخ التعيين', القيمة: d.employee.HireDate },
    { البند: 'سنوات الخدمة', القيمة: d.kpi.yearsOfService },
    { البند: 'الراتب الأساسي', القيمة: d.financial.BasicSalary },
    { البند: 'إجمالي البدلات', القيمة: d.kpi.totalAllowances },
    { البند: `صافي راتب شهر ${d.activePayroll.PayrollMonth}`, القيمة: d.activePayroll.NetSalary },
    { البند: 'رصيد الإجازات المتبقي', القيمة: d.leaveSummary.remainingPaidDays },
    { البند: 'معدل الانضباط بالحضور %', القيمة: d.attendanceStats.punctualityRate },
    { البند: 'المتبقي من السلف', القيمة: d.kpi.loansRemaining },
    { البند: 'إجمالي الرعاية (خارج المسير)', القيمة: d.kpi.careTotal },
    { البند: 'متوسط تقييم الأداء', القيمة: d.kpi.avgAppraisalScore ?? '—' },
    { البند: 'ساعات التدريب', القيمة: d.kpi.totalTrainingHours },
    { البند: 'العهد المسلمة حالياً', القيمة: d.kpi.assetsInCustodyCount },
    { البند: 'تنبيهات الامتثال', القيمة: d.complianceAlerts.length },
    { البند: 'إجمالي السجلات المرتبطة في النظام', القيمة: d.kpi.totalLinkedRecords },
  ]);

  appendSheet(wb, 'الأساسية_والمالية_والامتثال', [
    {
      ...d.employee,
      ...d.financial,
      ...d.compliance,
      DepartmentName: d.department?.DepartmentName ?? '—',
      PositionName: d.position?.PositionName ?? '—',
      DirectManagerName: d.directManager?.FullName ?? '—',
    },
  ]);

  appendSheet(wb, 'العقود_والبدلات', [
    ...d.contracts.map((c) => ({ النوع: 'عقد', الرقم: c.ContractNo, التصنيف: c.ContractType, المبلغ: c.BasicSalary, البداية: c.StartDate, النهاية: c.EndDate, الحالة: c.Status, ملاحظات: c.Notes })),
    ...d.allowances.map((a) => ({ النوع: 'بدل', الرقم: `ALW-${a.AllowanceID}`, التصنيف: a.AllowanceType, المبلغ: a.Amount, البداية: a.EffectiveDate, النهاية: a.IsFixed ? 'ثابت' : 'متغير', الحالة: 'نشط', ملاحظات: a.Notes })),
  ]);

  appendSheet(
    wb,
    'سجل_الرواتب',
    d.payrollHistory.map((p) => ({
      الشهر: p.PayrollMonth,
      الأساسي: p.BasicSalary,
      البدلات: p.TotalAllowances,
      المكافآت: p.BonusesAmount,
      الإضافي: p.OvertimePay,
      الغياب: p.AbsenceDeduction,
      التأخير: p.LateDeduction,
      إجازة_بدون_راتب: p.UnpaidLeaveDeduction,
      الجزاءات: p.PenaltiesAmount,
      خصومات_مخصصة: p.CustomDeductionsAmount ?? 0,
      قسط_السلفة: p.LoanInstallment,
      الإجمالي: p.GrossEarnings,
      الاستقطاعات: p.TotalDeductions,
      الصافي: p.NetSalary,
      الحالة: p.Status,
    }))
  );

  appendSheet(wb, 'المكافآت_الجزاءات_الخصوم', [
    ...d.bonuses.map((b) => ({ النوع: 'مكافأة', الشهر: b.Month, التصنيف: b.BonusType, المبلغ: b.Amount, التاريخ: b.DateIssued, السبب: b.Reason })),
    ...d.penalties.map((p) => ({ النوع: 'جزاء', الشهر: p.Month, التصنيف: p.PenaltyType, المبلغ: -p.Amount, التاريخ: p.DateIssued, السبب: p.Reason })),
    ...d.deductions.map((x) => ({ النوع: x.IsRecurring ? 'خصم متكرر' : 'خصم شهري', الشهر: x.Month, التصنيف: x.DeductionTypeName, المبلغ: -x.ComputedAmount, التاريخ: x.DateIssued, السبب: x.Reason })),
  ]);

  appendSheet(wb, 'السلف_والرعاية', [
    ...d.loans.map((l) => ({ القسم: 'سلفة', المرجع: `LN-${l.LoanID}`, التاريخ_أو_الشهر: l.StartMonth, الإجمالي: l.TotalAmount, المسدد: l.PaidAmount, المتبقي: l.TotalAmount - l.PaidAmount, الحالة: l.Status, السبب: l.Reason })),
    ...d.careRecords.map((c) => ({ القسم: 'رعاية', المرجع: c.CareCode, التاريخ_أو_الشهر: c.CareDate, الإجمالي: c.Amount, المسدد: c.Amount, المتبقي: 0, الحالة: c.Status, السبب: `${c.CareType} - ${c.Provider}` })),
  ]);

  appendSheet(
    wb,
    'الحضور_والبصمة',
    d.attendance.map((a) => ({
      التاريخ: a.AttendanceDate,
      الدخول: a.CheckIn,
      الخروج: a.CheckOut,
      الحالة: a.Status,
      المصدر: a.Source,
      ملاحظات: a.Notes,
    }))
  );

  appendSheet(wb, 'الإجازات_المأذونيات_الإضافي', [
    ...d.leaveRequests.map((l) => ({ النوع: 'إجازة', التصنيف: leaveTypeMap.get(l.LeaveTypeID) ?? '—', من: l.StartDate, إلى: l.EndDate, المدة: `${l.DaysCount} يوم`, الحالة: l.Status, المعتمد: l.ApprovedBy, السبب: l.Reason, ملاحظات_القرار: l.DecisionNotes ?? '' })),
    ...d.permissions.map((p) => ({ النوع: 'مأذونية', التصنيف: p.PermissionType, من: `${p.PermissionDate} ${p.FromTime}`, إلى: p.ToTime, المدة: `${p.HoursCount} ساعة`, الحالة: p.Status, المعتمد: p.ApprovedBy ?? '', السبب: p.Reason, ملاحظات_القرار: p.DecisionNotes ?? '' })),
    ...d.overtimeRequests.map((o) => ({ النوع: 'عمل إضافي', التصنيف: `معامل ${o.Multiplier}x`, من: `${o.OvertimeDate} ${o.FromTime}`, إلى: o.ToTime, المدة: `${o.HoursCount} ساعة`, الحالة: o.Status, المعتمد: o.ApprovedBy, السبب: o.Reason, ملاحظات_القرار: o.DecisionNotes ?? '' })),
  ]);

  appendSheet(wb, 'المشاريع_الدورات_المعمل', [
    ...d.projectsManaged.map((p) => ({ النوع: 'مشروع يديره', الرمز: p.ProjectCode, الاسم: p.ProjectName, من: p.StartDate, إلى: p.EndDate, المدة_أو_الميزانية: p.ApprovedBudget, الحالة: p.Status })),
    ...d.sitesSupervised.map((s) => ({ النوع: 'موقع يشرف عليه', الرمز: s.SiteCode, الاسم: s.SiteName, من: s.StartDate, إلى: s.EndDate, المدة_أو_الميزانية: s.City, الحالة: s.Status })),
    ...d.workCycles.map((c) => ({ النوع: 'دورة عمل', الرمز: c.CycleCode, الاسم: 'عمل / راحة', من: c.WorkStartDate, إلى: c.RestEndDate, المدة_أو_الميزانية: `${c.workDays} عمل / ${c.restDays} راحة`, الحالة: c.Status })),
    ...d.labMoves.map((m) => ({ النوع: 'حركة معمل', الرمز: m.MoveCode, الاسم: m.LabName, من: m.EntryDate, إلى: m.ExitDate || 'داخل المعمل', المدة_أو_الميزانية: `${m.stayDays} يوم`, الحالة: m.Status })),
  ]);

  appendSheet(wb, 'المؤهلات_الخبرات_التدريب', [
    ...d.qualifications.map((q) => ({ القسم: 'مؤهل', العنوان: q.Degree, التخصص_أو_الجهة: `${q.Major} — ${q.Institution}`, الفترة: q.GraduationYear, التقدير_أو_الساعات: q.Grade })),
    ...d.experience.map((x) => ({ القسم: 'خبرة سابقة', العنوان: x.JobTitle, التخصص_أو_الجهة: x.CompanyName, الفترة: `${x.StartDate} → ${x.EndDate}`, التقدير_أو_الساعات: x.Notes })),
    ...d.training.map((t) => ({ القسم: 'دورة تدريبية', العنوان: t.CourseTitle, التخصص_أو_الجهة: t.Provider, الفترة: `${t.StartDate} → ${t.EndDate}`, التقدير_أو_الساعات: `${t.Hours} ساعة (${t.Status})` })),
  ]);

  appendSheet(wb, 'التقييم_الوثائق_العهد', [
    ...d.appraisals.map((a) => ({ القسم: 'تقييم أداء', العنوان: a.Period, التفاصيل: `${a.Rating} — المقيم: ${a.ReviewerName}`, التاريخ: a.ReviewDate, الحالة_أو_الدرجة: a.Score })),
    ...d.documents.map((doc) => ({ القسم: 'وثيقة', العنوان: doc.DocTitle, التفاصيل: doc.DocType, التاريخ: doc.ExpiryDate, الحالة_أو_الدرجة: doc.FileRef })),
    ...d.assets.map((ast) => ({ القسم: 'عهدة', العنوان: ast.AssetName, التفاصيل: `${ast.Category} — ${ast.SerialNo}`, التاريخ: ast.HandoverDate, الحالة_أو_الدرجة: ast.Status })),
    ...d.terminations.map((tr) => ({ القسم: 'نهاية خدمة', العنوان: tr.Reason, التفاصيل: `سنوات: ${tr.YearsOfService}`, التاريخ: tr.TerminationDate, الحالة_أو_الدرجة: tr.FinalSettlement })),
  ]);

  appendSheet(wb, 'الربط_المالي_ERP', [
    ...d.relatedVouchers.map((v) => ({ الوحدة: 'سند مالي', الرقم: v.VoucherNo, التاريخ: v.VoucherDate, البيان: `${v.Counterparty} — ${v.Description}`, القيمة: v.Amount, الحالة: v.Status })),
    ...d.relatedPurchaseOrders.map((po) => ({ الوحدة: 'أمر شراء', الرقم: po.PurchaseNo, التاريخ: po.OrderDate, البيان: po.Notes || 'أمر شراء مشروع', القيمة: po.NetTotal, الحالة: po.Status })),
    ...d.relatedStockMovements.map((sm) => ({ الوحدة: 'حركة مخزون', الرقم: sm.DocNo, التاريخ: sm.DocDate, البيان: `${sm.DocType} — ${sm.Description}`, القيمة: sm.Quantity, الحالة: sm.Status })),
    ...d.relatedJournalEntries.map((je) => ({ الوحدة: 'قيد يومي', الرقم: je.JournalNo, التاريخ: je.JournalDate, البيان: je.Description, القيمة: je.lines.reduce((s, l) => s + l.Debit, 0), الحالة: je.Status })),
  ]);

  appendSheet(
    wb,
    'سجل_التدقيق',
    d.auditEntries.map((a) => ({
      الوقت: a.Timestamp,
      المستخدم: a.UserName,
      العملية: a.Action,
      الجدول: a.EntityTable,
      المرجع: a.RecordRef,
      التفاصيل: a.Details,
    }))
  );

  XLSX.writeFile(wb, `ملف_الموظف_الشامل_360_${d.employee.EmployeeCode}.xlsx`);
}

/** تصدير مصنف Excel شامل لجميع الموظفين مع كل الأوراق المرتبطة */
export function exportAllEmployees360Workbook(
  db: HRDatabase,
  rows: AllEmployees360Row[],
  columns: MatrixColumnDef[]
): void {
  const wb = XLSX.utils.book_new();
  const matrixRows = rows.map((r) => {
    const obj: Record<string, unknown> = {};
    for (const col of columns) {
      obj[col.label] = r[col.key];
    }
    return obj;
  });
  appendSheet(wb, 'المصفوفة_الشاملة_360', matrixRows);

  const empName = (id: number) => db.employees.find((e) => e.EmployeeID === id)?.FullName ?? `#${id}`;
  appendSheet(wb, 'كل_العقود', db.contracts.map((c) => ({ الموظف: empName(c.EmployeeID), ...c })));
  appendSheet(wb, 'كل_البدلات', db.allowances.map((a) => ({ الموظف: empName(a.EmployeeID), ...a })));
  appendSheet(wb, 'كل_الرواتب', db.payroll.map((p) => ({ الموظف: empName(p.EmployeeID), ...p })));
  appendSheet(wb, 'كل_الحضور', db.attendance.map((a) => ({ الموظف: empName(a.EmployeeID), ...a })));
  appendSheet(wb, 'كل_الإجازات', db.leaveRequests.map((l) => ({ الموظف: empName(l.EmployeeID), ...l })));
  appendSheet(wb, 'كل_المأذونيات', db.permissions.map((p) => ({ الموظف: empName(p.EmployeeID), ...p })));
  appendSheet(wb, 'كل_العمل_الإضافي', (db.overtimeRequests ?? []).map((o) => ({ الموظف: empName(o.EmployeeID), ...o })));
  appendSheet(wb, 'كل_المكافآت_الجزاءات_الخصوم', [
    ...db.bonuses.map((b) => ({ النوع: 'مكافأة', الموظف: empName(b.EmployeeID), الشهر: b.Month, التصنيف: b.BonusType, المبلغ: b.Amount, السبب: b.Reason })),
    ...db.penalties.map((p) => ({ النوع: 'جزاء', الموظف: empName(p.EmployeeID), الشهر: p.Month, التصنيف: p.PenaltyType, المبلغ: -p.Amount, السبب: p.Reason })),
    ...(db.deductions ?? []).map((x) => ({ النوع: 'خصم', الموظف: empName(x.EmployeeID), الشهر: x.Month, التصنيف: x.DeductionTypeName, المبلغ: -x.ComputedAmount, السبب: x.Reason })),
  ]);
  appendSheet(wb, 'كل_السلف_والرعاية', [
    ...db.loans.map((l) => ({ القسم: 'سلفة', الموظف: empName(l.EmployeeID), الإجمالي: l.TotalAmount, المسدد: l.PaidAmount, الحالة: l.Status, ملاحظات: l.Reason })),
    ...(db.careRecords ?? []).map((c) => ({ القسم: 'رعاية', الموظف: empName(c.EmployeeID), الإجمالي: c.Amount, المسدد: c.Amount, الحالة: c.Status, ملاحظات: `${c.CareType} - ${c.Provider}` })),
  ]);
  appendSheet(wb, 'كل_المؤهلات_الخبرات_التدريب', [
    ...db.qualifications.map((q) => ({ القسم: 'مؤهل', الموظف: empName(q.EmployeeID), العنوان: q.Degree, التفاصيل: `${q.Major} - ${q.Institution}` })),
    ...db.experience.map((x) => ({ القسم: 'خبرة', الموظف: empName(x.EmployeeID), العنوان: x.JobTitle, التفاصيل: x.CompanyName })),
    ...db.training.map((t) => ({ القسم: 'تدريب', الموظف: empName(t.EmployeeID), العنوان: t.CourseTitle, التفاصيل: `${t.Provider} (${t.Hours} س)` })),
  ]);
  appendSheet(wb, 'كل_التقييم_الوثائق_العهد', [
    ...db.appraisals.map((a) => ({ القسم: 'تقييم', الموظف: empName(a.EmployeeID), العنوان: a.Period, القيمة: a.Score, الحالة: a.Rating })),
    ...db.documents.map((doc) => ({ القسم: 'وثيقة', الموظف: empName(doc.EmployeeID), العنوان: doc.DocTitle, القيمة: doc.ExpiryDate, الحالة: doc.DocType })),
    ...db.assets.map((ast) => ({ القسم: 'عهدة', الموظف: empName(ast.EmployeeID), العنوان: ast.AssetName, القيمة: ast.SerialNo, الحالة: ast.Status })),
  ]);
  appendSheet(wb, 'كل_الميدان_والدورات_والمعمل', [
    ...(db.workCycles ?? []).map((c) => ({ القسم: 'دورة عمل', الموظف: empName(c.EmployeeID), الرمز: c.CycleCode, من: c.WorkStartDate, إلى: c.RestEndDate, الحالة: c.Status })),
    ...(db.labMoves ?? []).map((m) => ({ القسم: 'معمل', الموظف: empName(m.EmployeeID), الرمز: m.MoveCode, من: m.EntryDate, إلى: m.ExitDate || 'داخل', الحالة: m.Status })),
  ]);

  XLSX.writeFile(wb, `التقرير_والاستعلام_الشامل_لجميع_الموظفين_360_${db.settings.ActivePayrollMonth}.xlsx`);
}
