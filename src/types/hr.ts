export type EmployeeStatus = 'نشط' | 'تحت التجربة' | 'موقوف' | 'إجازة بدون راتب' | 'منتهي';
export type {
  Account,
  AccountNature,
  AccountType,
  InventoryItem,
  JournalEntry,
  JournalEntryType,
  JournalLine,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderStatus,
  StockDocumentType,
  StockMovement,
  Supplier,
  Voucher,
  VoucherKind,
  Warehouse,
} from './erp';
import type {
  Account,
  InventoryItem,
  JournalEntry,
  PurchaseOrder,
  StockMovement,
  Supplier,
  Voucher,
  Warehouse,
} from './erp';
export type EmploymentType = 'دائم' | 'مؤقت' | 'تحت التجربة' | 'عقد محدد';
export type EmployeeCategory = 'مواطن' | 'وافد' | 'متعاقد';
export type PaymentMethod = 'تحويل بنكي' | 'شيك' | 'نقدي';
export type Gender = 'ذكر' | 'أنثى';
export type MaritalStatus = 'أعزب' | 'متزوج' | 'مطلق' | 'أرمل';

export interface Department {
  DepartmentID: number;
  DepartmentName: string;
  DepartmentCode: string;
  ParentDepartmentID: number | null;
  ManagerID: number | null;
  Location: string;
  Notes: string;
}

export interface Position {
  PositionID: number;
  PositionName: string;
  DepartmentID: number;
  JobGrade: string;
  MinSalary: number;
  MaxSalary: number;
  JobDescription: string;
}

/**
 * القرار 1 = الخيار 2 (المقسم المعياري 1:1)
 * القرار 2 = رفض الكل (لا توجد MotherName, Religion, MilitaryStatus, WorkPermitNo/Expiry)
 * القرار 3 = نعم للكل (تم حذف Phone, PersonalEmail, BankAccount, PlaceOfBirth, BloodType)
 * القرار 4 = رفض الكل (بدون قواعد التحقق الصلبة المقترحة: BasicSalary>=0, Age>=18, Email Like, HireDate, IDExpiryDate)
 */
export interface EmployeeCore {
  EmployeeID: number;
  EmployeeCode: string;
  FingerprintID: string;
  FullName: string;
  Status: EmployeeStatus;
  // الشخصية (بدون PlaceOfBirth و BloodType حسب القرار 3)
  NationalID: string;
  IDExpiryDate: string;
  Nationality: string;
  Gender: Gender;
  BirthDate: string;
  MaritalStatus: MaritalStatus;
  DependentsCount: number;
  Photo: string;
  // التواصل والطوارئ (بدون Phone و PersonalEmail حسب القرار 3)
  Mobile: string;
  WorkEmail: string;
  Address: string;
  EmergencyContactName: string;
  EmergencyContactPhone: string;
  EmergencyContactRelation: string;
  // التوظيف والهيكل التنظيمي
  HireDate: string;
  ProbationEndDate: string;
  ConfirmationDate: string;
  ApplicationDate: string;
  RecruitmentSource: string;
  EmploymentType: EmploymentType;
  EmployeeCategory: EmployeeCategory;
  DepartmentID: number;
  PositionID: number;
  DirectManagerID: number | null;
  Branch: string;
  WorkLocation: string;
  // التعليم والمهارات
  HighestQualification: string;
  Specialization: string;
  Skills: string;
  // الحوكمة والتدقيق
  TerminationDate: string;
  TerminationReason: string;
  IsActive: boolean;
  CreatedDate: string;
  ModifiedDate: string;
  Notes: string;
}

/** جدول فرعي بعلاقة 1:1 — tblEmployeeFinancial (بدون BankAccount حسب القرار 3) */
export interface EmployeeFinancial {
  EmployeeID: number; // PK & FK -> tblEmployees.EmployeeID
  BasicSalary: number;
  AnnualLeaveEntitlement: number;
  BankName: string;
  IBAN: string;
  PaymentMethod: PaymentMethod;
  CostCenter: string;
  HealthInsuranceNo: string; // التأمين الصحي الطبي فقط
}

/** جدول فرعي بعلاقة 1:1 — tblEmployeeCompliance */
export interface EmployeeCompliance {
  EmployeeID: number; // PK & FK -> tblEmployees.EmployeeID
  HealthInsuranceExpiry: string;
  ProfessionalLicenseNo: string;
  ProfessionalLicenseExpiry: string;
  DrivingLicenseNo: string;
  DrivingLicenseExpiry: string;
}

export interface Qualification {
  QualificationID: number;
  EmployeeID: number;
  Degree: string;
  Major: string;
  Institution: string;
  GraduationYear: number;
  Grade: string;
}

export interface Experience {
  ExperienceID: number;
  EmployeeID: number;
  CompanyName: string;
  JobTitle: string;
  StartDate: string;
  EndDate: string;
  Notes: string;
}

export interface DocumentRecord {
  DocumentID: number;
  EmployeeID: number;
  DocType: string;
  DocTitle: string;
  IssueDate: string;
  ExpiryDate: string;
  FileRef: string;
  Notes: string;
}

export interface Contract {
  ContractID: number;
  EmployeeID: number;
  ContractNo: string;
  ContractType: 'محدد المدة' | 'غير محدد المدة' | 'تجريبي' | 'دوام جزئي';
  StartDate: string;
  EndDate: string;
  BasicSalary: number;
  ProbationDays: number;
  Status: 'ساري' | 'منتهي' | 'ملغي';
  Notes: string;
}

export interface Allowance {
  AllowanceID: number;
  EmployeeID: number;
  AllowanceType: 'سكن' | 'مواصلات' | 'طبيعة عمل' | 'اتصالات' | 'إعاشة' | 'بدل إشراف' | 'أخرى' | (string & {});
  Amount: number;
  IsFixed: boolean;
  EffectiveDate: string;
  Notes: string;
}

export interface Shift {
  ShiftID: number;
  ShiftName: string;
  StartTime: string;
  EndTime: string;
  GraceMinutes: number;
  WorkHoursPerDay: number;
}

export type AttendanceStatus = 'حاضر' | 'متأخر' | 'غائب' | 'إجازة' | 'عطلة رسمية' | (string & {});

export interface AttendanceRecord {
  AttendanceID: number;
  EmployeeID: number;
  ShiftID: number;
  AttendanceDate: string;
  CheckIn: string;
  CheckOut: string;
  Status: AttendanceStatus;
  LateMinutes: number;
  OvertimeHours: number;
  Source: 'بصمة' | 'يدوي';
  Notes: string;
}

export interface LeaveType {
  LeaveTypeID: number;
  TypeName: string;
  DefaultDaysPerYear: number;
  IsPaid: boolean;
  RequiresApproval: boolean;
}

export interface LeaveRequest {
  LeaveID: number;
  EmployeeID: number;
  LeaveTypeID: number;
  StartDate: string;
  EndDate: string;
  DaysCount: number;
  Reason: string;
  Status: 'قيد الانتظار' | 'معتمد' | 'مرفوض';
  RequestDate: string;
  ApprovedBy: string;
  DecisionNotes?: string;
  ReviewedAt?: string;
}

export interface PermissionRequest {
  PermissionID: number;
  EmployeeID: number;
  PermissionDate: string;
  FromTime: string;
  ToTime: string;
  HoursCount: number;
  PermissionType: 'خروج شخصي' | 'مراجعة طبية' | 'مهمة عمل' | 'تأخير مسموح' | (string & {});
  Reason: string;
  Status: 'قيد الانتظار' | 'معتمد' | 'مرفوض';
  ApprovedBy?: string;
  DecisionNotes?: string;
  ReviewedAt?: string;
}

export interface OvertimeRequest {
  OvertimeID: number;
  EmployeeID: number;
  OvertimeDate: string; // YYYY-MM-DD
  FromTime: string; // HH:MM
  ToTime: string; // HH:MM
  HoursCount: number;
  Multiplier: number; // e.g., 1.5
  Reason: string;
  Status: 'قيد الانتظار' | 'معتمد' | 'مرفوض';
  RequestDate: string;
  ApprovedBy: string;
  DecisionNotes?: string;
  ReviewedAt?: string;
}

export interface PayrollItem {
  PayrollDetailID: number;
  PayrollMonth: string; // YYYY-MM
  EmployeeID: number;
  BasicSalary: number;
  TotalAllowances: number;
  BonusesAmount: number;
  OvertimePay: number;
  AbsenceDays: number;
  AbsenceDeduction: number;
  LateMinutes: number;
  LateDeduction: number;
  UnpaidLeaveDays: number;
  UnpaidLeaveDeduction: number;
  PenaltiesAmount: number;
  CustomDeductionsAmount?: number;
  LoanInstallment: number;
  GrossEarnings: number;
  TotalDeductions: number;
  NetSalary: number;
  Status: 'مسودة' | 'معتمد' | 'مدفوع';
  PaidDate: string;
}

export interface Bonus {
  BonusID: number;
  EmployeeID: number;
  Month: string; // YYYY-MM
  BonusType: string;
  Amount: number;
  Reason: string;
  DateIssued: string;
}

export interface Penalty {
  PenaltyID: number;
  EmployeeID: number;
  Month: string; // YYYY-MM
  PenaltyType: string;
  Amount: number;
  Reason: string;
  DateIssued: string;
}

export interface Loan {
  LoanID: number;
  EmployeeID: number;
  TotalAmount: number;
  InstallmentsCount: number;
  MonthlyInstallment: number;
  PaidAmount: number;
  StartMonth: string; // YYYY-MM
  Reason: string;
  Status: 'نشطة' | 'مسددة' | 'موقوفة';
}

export interface AssetCustody {
  AssetID: number;
  EmployeeID: number;
  AssetName: string;
  SerialNo: string;
  Category: 'حاسب محمول' | 'هاتف عمل' | 'سيارة' | 'بطاقة دخول' | 'معدات' | 'أخرى';
  HandoverDate: string;
  ReturnDate: string;
  Status: 'مستلم' | 'مرتجع' | 'صيانة';
}

export interface Appraisal {
  AppraisalID: number;
  EmployeeID: number;
  Period: string;
  ReviewerName: string;
  Score: number; // 1 - 100
  Rating: 'ممتاز' | 'جيد جداً' | 'جيد' | 'مقبول' | 'يحتاج تطوير';
  GoalsSummary: string;
  ReviewDate: string;
}

export interface TrainingCourse {
  TrainingID: number;
  EmployeeID: number;
  CourseTitle: string;
  Provider: string;
  StartDate: string;
  EndDate: string;
  Hours: number;
  Status: 'مجدول' | 'قيد التنفيذ' | 'مكتمل';
  CertificateNo: string;
}

export interface TerminationRecord {
  TerminationID: number;
  EmployeeID: number;
  TerminationDate: string;
  Reason: 'استقالة' | 'انتهاء عقد' | 'إنهاء من الشركة' | 'تقاعد' | 'وفاة';
  YearsOfService: number;
  LastBasicSalary: number;
  EOSAmount: number;
  RemainingLeaveDays: number;
  LeaveCompensation: number;
  PendingLoansDeduction: number;
  FinalSettlement: number;
  ClearanceDone: boolean;
  Notes: string;
}

export interface AuditLogEntry {
  AuditID: number;
  Timestamp: string;
  UserName: string;
  Action: 'إضافة' | 'تعديل' | 'حذف' | 'اعتماد' | 'رفض' | 'دفع' | 'نسخ احتياطي';
  EntityTable: string;
  RecordRef: string;
  Details: string;
}

export interface SystemSettings {
  CompanyName: string;
  Currency: string;
  WorkingDaysPerMonth: number;
  WorkingHoursPerDay: number;
  OvertimeRate: number;
  DefaultAnnualLeaveDays: number;
  ComplianceAlertDays: number;
  ActivePayrollMonth: string; // YYYY-MM
  // شعار الشركة يُرفع محلياً من الجهاز بصيغة Data URL
  CompanyLogo?: string;
  // إعدادات متقدمة للتحكم الكامل بالنظام (كلها يدخلها مدير النظام فقط)
  CompanySubtitle?: string;
  CommercialReg?: string;
  CompanyAddress?: string;
  CompanyPhone?: string;
  CompanyEmail?: string;
  AbsenceDeductionFactor?: number;
  LateDeductionFactor?: number;
  UnpaidLeaveFactor?: number;
  NightShiftBonusRate?: number;
  DayShiftName?: string;
  DayShiftStart?: string;
  DayShiftEnd?: string;
  NightShiftName?: string;
  NightShiftStart?: string;
  NightShiftEnd?: string;
  HolidayOvertimeRate?: number;
  SocialInsuranceRate?: number;
  TaxRate?: number;
  ProbationDefaultDays?: number;
  DebtAlertDays?: number;
  VisitReminderDays?: number;
  EosFirst5YearsRate?: number;
  EosAfter5YearsRate?: number;
  TableDensity?: 'comfortable' | 'compact';
  AccentTheme?: 'teal' | 'navy' | 'emerald' | 'slate';
  ReportFooterText?: string;
  SignatureRightLabel?: string;
  SignatureCenterLabel?: string;
  SignatureLeftLabel?: string;
  DefaultAdminName?: string;
  FlexibleEntryMode?: boolean;
  ConfirmBeforeDelete?: boolean;
  AutoBackupEnabled?: boolean;
  AutoBackupMinutes?: number;
  LockedMonths?: string[];
  BackupReminderDays?: number;
}

export interface RecoverySnapshot {
  id: string;
  timestamp: string;
  label: string;
  data: HRDatabase;
}

// ===== وحدات العمليات الميدانية والمشاريع والحوكمة (مستخلصة من البرومت التنفيذي العالمي) =====

export type ProjectStatus = 'مخطط' | 'نشط' | 'متوقف' | 'مكتمل' | 'ملغى';

export interface Project {
  ProjectID: number;
  ProjectCode: string;
  ProjectName: string;
  ClientName: string;
  MainLocation: string;
  StartDate: string;
  EndDate: string;
  ManagerID: number | null;
  Status: ProjectStatus;
  ApprovedBudget: number;
  ActualSpent: number;
  Notes: string;
}

export interface Site {
  SiteID: number;
  SiteCode: string;
  SiteName: string;
  ProjectID: number;
  Region: string;
  City: string;
  Status: 'نشط' | 'معلق' | 'مغلق';
  StartDate: string;
  EndDate: string;
  SupervisorID: number | null;
  Notes: string;
}

export interface WorkCycle {
  CycleID: number;
  CycleCode: string;
  EmployeeID: number;
  ProjectID: number | null;
  SiteID: number | null;
  WorkStartDate: string;
  WorkEndDate: string;
  RestStartDate: string;
  RestEndDate: string;
  Status: 'مخطط' | 'قيد التنفيذ' | 'مكتمل' | 'ملغى';
  Notes: string;
}

export interface LabMove {
  LabMoveID: number;
  MoveCode: string;
  EmployeeID: number;
  LabName: string;
  ProjectID: number | null;
  SiteID: number | null;
  EntryDate: string;
  ExitDate: string; // فارغ إذا كان الموظف لا يزال داخل المعمل/المخيم
  MoveType: 'دخول' | 'تحويل' | 'مغادرة' | 'فحص دوري';
  Reason: string;
  Status: 'مفتوح' | 'مغلق';
  Notes: string;
}

export interface Holiday {
  HolidayID: number;
  HolidayName: string;
  HolidayDate: string;
  HolidayType: 'وطنية' | 'دينية' | 'إدارية' | 'مشروع خاص' | (string & {});
  AppliesToAll: boolean;
  ProjectID: number | null;
  Notes: string;
}

export interface CareRecord {
  CareID: number;
  CareCode: string;
  EmployeeID: number;
  CareType: 'طبي' | 'اجتماعي' | 'مساعدة طارئة' | 'تأمين إضافي' | 'ضيافة وإعاشة' | 'أخرى' | (string & {});
  Beneficiary: string;
  CareDate: string;
  Amount: number;
  Provider: string;
  Status: 'مسودة' | 'معتمد' | 'مصروف';
  Notes: string;
}

export interface NumberSeriesItem {
  SeriesKey: string;
  ArabicLabel: string;
  Prefix: string;
  IncludeYear: boolean;
  NextNumber: number;
  Padding: number;
  LastIssued: string;
}

export type UserRole =
  | 'مدير النظام'
  | 'الإدارة العليا'
  | 'الموارد البشرية'
  | 'المالية'
  | 'مدير المشروع'
  | 'أمين العهدة'
  | 'مراقب (قراءة فقط)';

export type PermissionKey =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'pay'
  | 'export'
  | 'admin';

export interface SystemUser {
  UserID: number;
  Username: string;
  FullName: string;
  Role: UserRole;
  Status: 'نشط' | 'موقوف';
  LastLogin: string;
  Notes: string;
}

// ===== وحدات التحكم الشامل (الخصومات والقوائم المرجعية الديناميكية) =====

export type DeductionCalcMethod = 'fixed' | 'percent';

export interface DeductionType {
  DeductionTypeID: number;
  TypeName: string;
  CalcMethod: DeductionCalcMethod;
  DefaultValue: number;
  IsRecurring: boolean;
  IsActive: boolean;
  Notes: string;
}

export interface DeductionRecord {
  DeductionID: number;
  EmployeeID: number;
  Month: string; // YYYY-MM (يُتجاهل عند IsRecurring = true)
  DeductionTypeID: number | null;
  DeductionTypeName: string;
  CalcMethod: DeductionCalcMethod;
  Value: number;
  ComputedAmount: number;
  IsRecurring: boolean;
  Reason: string;
  DateIssued: string;
}

export interface CatalogItem {
  id: number;
  name: string;
  code?: string;
  isPaid?: boolean;
  salaryEffect?: 'none' | 'deduct_day' | 'deduct_hour' | 'overtime';
  isActive: boolean;
  notes?: string;
}

export type CatalogKey =
  | 'allowanceTypes'
  | 'permissionTypes'
  | 'attendanceTypes'
  | 'bonusTypes'
  | 'penaltyTypes'
  | 'holidayTypes'
  | 'careTypes';

export interface SystemCatalogs {
  allowanceTypes: CatalogItem[];
  permissionTypes: CatalogItem[];
  attendanceTypes: CatalogItem[];
  bonusTypes: CatalogItem[];
  penaltyTypes: CatalogItem[];
  holidayTypes: CatalogItem[];
  careTypes: CatalogItem[];
}

// ===== وحدات المرفقات والمساعدات والمصروفات والدخول/الخروج والجدولة والمديونيات/الحوالات =====

export interface EmployeeAttachment {
  AttachmentID: number;
  EmployeeID: number;
  Title: string;
  Category: string;
  FileName: string;
  MimeType: string;
  SizeBytes: number;
  DataUrl: string;
  UploadedAt: string;
  Notes: string;
}

export interface AssistanceRecord {
  AssistanceID: number;
  AssistanceCode: string;
  EmployeeID: number | null;
  RecipientName: string;
  AssistanceType: string;
  Amount: number;
  AssistanceDate: string;
  ApprovedBy: string;
  Status: 'مسودة' | 'معتمد' | 'مصروف' | 'مرفوض';
  Notes: string;
}

export interface ExpenseRecord {
  ExpenseID: number;
  ExpenseCode: string;
  ExpenseDate: string;
  Category: string;
  Description: string;
  Amount: number;
  PaymentMethod: string;
  Beneficiary: string;
  ReferenceNo: string;
  DepartmentID: number | null;
  ApprovedBy: string;
  Status: 'مسودة' | 'معتمد' | 'مدفوع' | 'ملغي';
  Notes: string;
}

export interface LabEntryExitRecord {
  EntryExitID: number;
  LogCode: string;
  PersonType: 'موظف' | 'زائر' | 'مقاول';
  EmployeeID: number | null;
  PersonName: string;
  NationalOrIdNo: string;
  Direction: 'دخول' | 'خروج';
  LogDate: string;
  LogTime: string;
  GateOrLab: string;
  ShiftType: 'نهارية' | 'ليلية' | '';
  VehiclePlate: string;
  Purpose: string;
  PermitRef: string;
  RecordedBy: string;
  Notes: string;
}

export interface ScheduledVisitRecord {
  VisitID: number;
  VisitCode: string;
  VisitorName: string;
  Organization: string;
  Phone: string;
  HostEmployeeID: number | null;
  VisitDate: string;
  StartTime: string;
  EndTime: string;
  Location: string;
  Purpose: string;
  Status: 'مجدول' | 'مؤكد' | 'مكتمل' | 'ملغي';
  Notes: string;
}

export interface DebtRecord {
  DebtID: number;
  DebtCode: string;
  Direction: 'لنا' | 'علينا';
  PartyType: 'موظف' | 'مورد' | 'جهة' | 'شخص';
  EmployeeID: number | null;
  PartyName: string;
  TotalAmount: number;
  PaidAmount: number;
  CreatedDate: string;
  DueDate: string;
  Status: 'قائمة' | 'مسددة جزئياً' | 'مسددة' | 'متأخرة';
  Reason: string;
  Notes: string;
}

export interface RemittanceRecord {
  RemittanceID: number;
  RemittanceCode: string;
  Direction: 'صادرة' | 'واردة';
  RemittanceDate: string;
  SenderName: string;
  RecipientName: string;
  EmployeeID: number | null;
  Amount: number;
  Currency: string;
  Channel: string;
  ReferenceNo: string;
  Fees: number;
  Status: 'معلق' | 'مكتمل' | 'ملغي';
  Notes: string;
}

export interface HRDatabase {
  settings: SystemSettings;
  /** UI and operational metadata persisted with the authoritative Access state. */
  systemMetadata?: Record<string, string>;
  departments: Department[];
  positions: Position[];
  employees: EmployeeCore[];
  employeeFinancial: EmployeeFinancial[];
  employeeCompliance: EmployeeCompliance[];
  qualifications: Qualification[];
  experience: Experience[];
  documents: DocumentRecord[];
  attachments?: EmployeeAttachment[];
  contracts: Contract[];
  allowances: Allowance[];
  shifts: Shift[];
  attendance: AttendanceRecord[];
  leaveTypes: LeaveType[];
  leaveRequests: LeaveRequest[];
  permissions: PermissionRequest[];
  overtimeRequests?: OvertimeRequest[];
  payroll: PayrollItem[];
  bonuses: Bonus[];
  penalties: Penalty[];
  loans: Loan[];
  assets: AssetCustody[];
  appraisals: Appraisal[];
  training: TrainingCourse[];
  terminations: TerminationRecord[];
  auditLog: AuditLogEntry[];
  // الوحدات الميدانية والحوكمة
  projects?: Project[];
  sites?: Site[];
  workCycles?: WorkCycle[];
  labMoves?: LabMove[];
  holidays?: Holiday[];
  careRecords?: CareRecord[];
  assistanceRecords?: AssistanceRecord[];
  numberSeries?: NumberSeriesItem[];
  users?: SystemUser[];
  activeUserId?: number;
  // وحدات التحكم الشامل (الخصومات والقوائم المرجعية الديناميكية)
  deductionTypes?: DeductionType[];
  deductions?: DeductionRecord[];
  catalogs?: SystemCatalogs;
  // وحدات المحاسبة والمشتريات والمخازن
  accounts?: Account[];
  journalEntries?: JournalEntry[];
  vouchers?: Voucher[];
  suppliers?: Supplier[];
  purchaseOrders?: PurchaseOrder[];
  warehouses?: Warehouse[];
  inventoryItems?: InventoryItem[];
  stockMovements?: StockMovement[];
  // الأقسام الجديدة (13، 17، 18، 19)
  expenses?: ExpenseRecord[];
  labEntryExitLogs?: LabEntryExitRecord[];
  scheduledVisits?: ScheduledVisitRecord[];
  debts?: DebtRecord[];
  remittances?: RemittanceRecord[];
}

export type NavSectionId =
  | 'dashboard'
  | 'reports'
  | 'organization'
  | 'fieldops'
  | 'employees'
  | 'contracts'
  | 'attendance'
  | 'leaves'
  | 'payroll'
  | 'loans'
  | 'performance'
  | 'accounting'
  | 'expenses'
  | 'supply'
  | 'schema'
  | 'settings'
  | 'gate_log'
  | 'schedule'
  | 'debts'
  | 'eos';
