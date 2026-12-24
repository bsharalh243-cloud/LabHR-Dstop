import { SCHEMA_RELATIONS, SCHEMA_TABLES, generateAccessSQL } from '../data/schemaBlueprint';
import type { HRDatabase } from '../types/hr';
import { getAccessFormSpecs, getAccessReportSpecs } from './accessBuilderExtras';

export interface AccessQueryDef {
  name: string;
  arabicTitle: string;
  category: string;
  description: string;
  sql: string;
}

export interface AccessVbaModule {
  moduleName: string;
  arabicTitle: string;
  description: string;
  code: string;
}

export interface AccessUiBlueprint {
  objectName: string;
  type: 'Form' | 'Report';
  arabicTitle: string;
  recordSource: string;
  layoutNotes: string;
  controls: string[];
  events: string[];
}

export function generateAccessQueries(): AccessQueryDef[] {
  return [
    {
      name: 'qryExecutiveKPISnapshot',
      arabicTitle: 'لوحة المؤشرات الإحصائية التنفيذية (KPI)',
      category: 'الرواتب والإحصائيات',
      description: 'يجمع أهم 8 مؤشرات قيادية مباشرة لعرضها في التقرير التنفيذي ولوحة القيادة.',
      sql: `SELECT 1 AS MetricOrder, 'القوى العاملة' AS MetricCategory, 'الموظفون النشطون' AS MetricTitle,
       CStr(DCount("*","tblEmployees","IsActive=True And Status<>'منتهي'")) AS MetricValue,
       'إجمالي المسجلين: ' & DCount("*","tblEmployees") AS MetricNote
FROM tblSettings
UNION ALL
SELECT 2, 'الرواتب والمالية', 'إجمالي صافي الرواتب',
       Format(Nz(DSum("NetSalary","tblPayrollDetails"),0),'#,##0'), 'جميع المسيرات المسجلة'
FROM tblSettings
UNION ALL
SELECT 3, 'الرواتب والمالية', 'متوسط الراتب الأساسي',
       Format(Nz(DAvg("BasicSalary","tblEmployeeFinancial"),0),'#,##0'), 'من جدول tblEmployeeFinancial'
FROM tblSettings
UNION ALL
SELECT 4, 'الحضور والانضباط', 'إجمالي ساعات العمل الإضافي',
       Format(Nz(DSum("OvertimeHours","tblAttendance"),0),'0.0'), 'ساعة عمل إضافية'
FROM tblSettings
UNION ALL
SELECT 5, 'السلف والعهد', 'رصيد السلف المتبقي',
       Format(Nz(DSum("TotalAmount-PaidAmount","tblLoans","Status='نشطة'"),0),'#,##0'), 'سلف قيد التحصيل'
FROM tblSettings
UNION ALL
SELECT 6, 'الطلبات والامتثال', 'طلبات الإجازة المعلقة',
       CStr(DCount("*","tblLeaves","Status='قيد الانتظار'")), 'تحتاج اعتماد إداري'
FROM tblSettings
UNION ALL
SELECT 7, 'التقييم والتدريب', 'متوسط تقييم الأداء',
       Format(Nz(DAvg("Score","tblAppraisals"),0),'0.0') & '/100', 'ساعات التدريب: ' & Nz(DSum("Hours","tblTraining"),0)
FROM tblSettings
UNION ALL
SELECT 8, 'صحة البيانات', 'سجلات فرعية 1:1 مفقودة',
       CStr(DCount("*","qryDataHealthCheck")), 'القرار 1 = الخيار 2'
FROM tblSettings;`,
    },
    {
      name: 'qryEmployeesFull',
      arabicTitle: 'بيانات الموظفين الشاملة (دمج 1:1)',
      category: 'الموظفون والهيكل',
      description: 'يدمج الجداول الثلاثة المقسمة مع الإدارات والمناصب والمدير المباشر.',
      sql: `SELECT e.EmployeeID, e.EmployeeCode, e.FingerprintID, e.FullName, e.Status,
       d.DepartmentName, p.PositionName, m.FullName AS DirectManagerName,
       e.NationalID, e.IDExpiryDate, e.Nationality, e.Gender, e.Mobile, e.WorkEmail,
       e.HireDate, e.EmploymentType, e.EmployeeCategory, e.Branch,
       f.BasicSalary, f.AnnualLeaveEntitlement, f.BankName, f.IBAN, f.PaymentMethod,
       f.CostCenter, f.HealthInsuranceNo,
       c.HealthInsuranceExpiry, c.ProfessionalLicenseNo, c.ProfessionalLicenseExpiry,
       c.DrivingLicenseNo, c.DrivingLicenseExpiry
FROM ((((tblEmployees AS e
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID)
  LEFT JOIN tblEmployeeCompliance AS c ON e.EmployeeID = c.EmployeeID)
  LEFT JOIN tblDepartments AS d ON e.DepartmentID = d.DepartmentID)
  LEFT JOIN tblPositions AS p ON e.PositionID = p.PositionID)
  LEFT JOIN tblEmployees AS m ON e.DirectManagerID = m.EmployeeID
ORDER BY e.EmployeeCode;`,
    },
    {
      name: 'qryOrgChartHierarchy',
      arabicTitle: 'الهيكل التنظيمي وعدد المرؤوسين',
      category: 'الموظفون والهيكل',
      description: 'يعرض كل مدير مع عدد الموظفين التابعين له مباشرة.',
      sql: `SELECT m.EmployeeCode AS ManagerCode, m.FullName AS ManagerName, d.DepartmentName,
       Count(e.EmployeeID) AS DirectReportsCount
FROM (tblEmployees AS m
  INNER JOIN tblEmployees AS e ON m.EmployeeID = e.DirectManagerID)
  LEFT JOIN tblDepartments AS d ON m.DepartmentID = d.DepartmentID
GROUP BY m.EmployeeCode, m.FullName, d.DepartmentName
ORDER BY Count(e.EmployeeID) DESC;`,
    },
    {
      name: 'qryWorkforceByNationality',
      arabicTitle: 'توزيع القوى العاملة حسب الجنسية',
      category: 'الموظفون والهيكل',
      description: 'إحصائية عدد ونسبة الموظفين النشطين لكل جنسية.',
      sql: `SELECT e.Nationality, Count(e.EmployeeID) AS EmployeesCount,
       Round((Count(e.EmployeeID) / DCount("*","tblEmployees","IsActive=True And Status<>'منتهي'")) * 100, 1) AS PctShare
FROM tblEmployees AS e
WHERE e.IsActive = True AND e.Status <> 'منتهي'
GROUP BY e.Nationality
ORDER BY Count(e.EmployeeID) DESC;`,
    },
    {
      name: 'qryWorkforceByGenderAndType',
      arabicTitle: 'توزيع الموظفين حسب الجنس ونوع التوظيف',
      category: 'الموظفون والهيكل',
      description: 'تحليل ديموغرافي لنسبة الدوام الدائم والمؤقت والمتعاقدين.',
      sql: `SELECT e.Gender, e.EmploymentType, e.EmployeeCategory,
       Count(e.EmployeeID) AS EmployeesCount
FROM tblEmployees AS e
WHERE e.IsActive = True
GROUP BY e.Gender, e.EmploymentType, e.EmployeeCategory
ORDER BY e.Gender, Count(e.EmployeeID) DESC;`,
    },
    {
      name: 'qryTenureBrackets',
      arabicTitle: 'توزيع الأقدمية وسنوات الخدمة',
      category: 'الموظفون والهيكل',
      description: 'تصنيف الموظفين إلى شرائح خدمة (<1 سنة، 1-3، 3-5، 5+ سنوات).',
      sql: `SELECT IIf(DateDiff('yyyy',e.HireDate,Date())<1,'أقل من سنة',
           IIf(DateDiff('yyyy',e.HireDate,Date())<3,'1 إلى 3 سنوات',
               IIf(DateDiff('yyyy',e.HireDate,Date())<5,'3 إلى 5 سنوات','أكثر من 5 سنوات'))) AS TenureBracket,
       Count(e.EmployeeID) AS EmployeesCount
FROM tblEmployees AS e
WHERE e.IsActive = True AND e.HireDate Is Not Null
GROUP BY IIf(DateDiff('yyyy',e.HireDate,Date())<1,'أقل من سنة',
             IIf(DateDiff('yyyy',e.HireDate,Date())<3,'1 إلى 3 سنوات',
                 IIf(DateDiff('yyyy',e.HireDate,Date())<5,'3 إلى 5 سنوات','أكثر من 5 سنوات')));`,
    },
    {
      name: 'qryDepartmentCosts',
      arabicTitle: 'تحليل تكلفة الرواتب حسب الإدارات',
      category: 'الرواتب والإحصائيات',
      description: 'يعرض عدد الموظفين، متوسط الراتب، الأدنى والأعلى وإجمالي الأساسي لكل إدارة.',
      sql: `SELECT d.DepartmentCode, d.DepartmentName,
       Count(e.EmployeeID) AS EmployeesCount,
       Sum(Nz(f.BasicSalary,0)) AS TotalBasicSalary,
       Avg(Nz(f.BasicSalary,0)) AS AvgBasicSalary,
       Min(Nz(f.BasicSalary,0)) AS MinSalary,
       Max(Nz(f.BasicSalary,0)) AS MaxSalary
FROM (tblDepartments AS d
  LEFT JOIN tblEmployees AS e ON d.DepartmentID = e.DepartmentID)
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID
WHERE e.IsActive = True OR e.IsActive Is Null
GROUP BY d.DepartmentCode, d.DepartmentName
ORDER BY Sum(Nz(f.BasicSalary,0)) DESC;`,
    },
    {
      name: 'qryPayrollMonthlySummary',
      arabicTitle: 'ملخص مسير الرواتب الشهري',
      category: 'الرواتب والإحصائيات',
      description: 'تجميع شهري لإجمالي البدلات والإضافي والخصومات والسلف وصافي الصرف.',
      sql: `SELECT pr.PayrollMonth,
       Count(pr.EmployeeID) AS PayslipsCount,
       Sum(pr.BasicSalary) AS SumBasic,
       Sum(pr.TotalAllowances) AS SumAllowances,
       Sum(pr.OvertimePay) AS SumOvertime,
       Sum(pr.LoanInstallment) AS SumLoans,
       Sum(pr.TotalDeductions) AS SumDeductions,
       Sum(pr.NetSalary) AS SumNetSalary
FROM tblPayrollDetails AS pr
GROUP BY pr.PayrollMonth
ORDER BY pr.PayrollMonth DESC;`,
    },
    {
      name: 'qryPayrollDetailedSlip',
      arabicTitle: 'تفصيل قسائم الرواتب مع البنك والآيبان',
      category: 'الرواتب والإحصائيات',
      description: 'جاهز لملفات التحويل البنكي وطباعة قسائم الرواتب الشهرية.',
      sql: `SELECT pr.PayrollMonth, e.EmployeeCode, e.FullName, d.DepartmentName,
       f.BankName, f.IBAN, f.PaymentMethod,
       pr.BasicSalary, pr.TotalAllowances, pr.OvertimePay,
       pr.LoanInstallment, pr.TotalDeductions, pr.NetSalary, pr.Status
FROM ((tblPayrollDetails AS pr
  INNER JOIN tblEmployees AS e ON pr.EmployeeID = e.EmployeeID)
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID)
  LEFT JOIN tblDepartments AS d ON e.DepartmentID = d.DepartmentID
ORDER BY pr.PayrollMonth DESC, e.EmployeeCode;`,
    },
    {
      name: 'qryAllowancesBreakdown',
      arabicTitle: 'تحليل البدلات حسب النوع',
      category: 'الرواتب والإحصائيات',
      description: 'توزيع وإجمالي البدلات الشهرية (سكن، مواصلات، طبيعة عمل...).',
      sql: `SELECT a.AllowanceType, Count(a.AllowanceID) AS ItemsCount,
       Sum(a.Amount) AS TotalAmount, Avg(a.Amount) AS AvgAmount
FROM tblAllowances AS a
GROUP BY a.AllowanceType
ORDER BY Sum(a.Amount) DESC;`,
    },
    {
      name: 'qrySalaryBandsByPosition',
      arabicTitle: 'مقارنة الرواتب الفعلية بحدود المنصب',
      category: 'الرواتب والإحصائيات',
      description: 'يقارن الراتب الفعلي لكل موظف بالحد الأدنى والأعلى للدرجة الوظيفية.',
      sql: `SELECT p.PositionName, p.JobGrade, p.MinSalary, p.MaxSalary,
       Count(e.EmployeeID) AS Incumbents,
       Round(Avg(Nz(f.BasicSalary,0)),0) AS AvgActualSalary
FROM (tblPositions AS p
  LEFT JOIN tblEmployees AS e ON p.PositionID = e.PositionID)
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID
GROUP BY p.PositionName, p.JobGrade, p.MinSalary, p.MaxSalary
ORDER BY Avg(Nz(f.BasicSalary,0)) DESC;`,
    },
    {
      name: 'qryBonusesAndPenaltiesMonthly',
      arabicTitle: 'صافي المكافآت والجزاءات الشهرية',
      category: 'الرواتب والإحصائيات',
      description: 'يقارن إجمالي المكافآت مقابل الجزاءات المسجلة لكل موظف.',
      sql: `SELECT e.EmployeeCode, e.FullName, b.Month AS ActionMonth, 'مكافأة' AS Kind, b.BonusType AS Detail, b.Amount
FROM tblBonuses AS b INNER JOIN tblEmployees AS e ON b.EmployeeID = e.EmployeeID
UNION ALL
SELECT e.EmployeeCode, e.FullName, p.Month, 'جزاء', p.PenaltyType, -p.Amount
FROM tblPenalties AS p INNER JOIN tblEmployees AS e ON p.EmployeeID = e.EmployeeID
ORDER BY ActionMonth DESC, EmployeeCode;`,
    },
    {
      name: 'qryAttendanceSummary',
      arabicTitle: 'ملخص الحضور والانضباط الشهري',
      category: 'الحضور والورديات',
      description: 'يحسب أيام الحضور والتأخير والغياب ومجموع الدقائق وساعات الإضافي لكل موظف.',
      sql: `SELECT e.EmployeeCode, e.FullName, Format(a.AttendanceDate,'yyyy-mm') AS AttMonth,
       Sum(IIf(a.Status='حاضر',1,0)) AS OnTimeDays,
       Sum(IIf(a.Status='متأخر',1,0)) AS LateDays,
       Sum(IIf(a.Status='غائب',1,0)) AS AbsentDays,
       Sum(Nz(a.LateMinutes,0)) AS TotalLateMinutes,
       Sum(Nz(a.OvertimeHours,0)) AS TotalOvertimeHours
FROM tblAttendance AS a
INNER JOIN tblEmployees AS e ON a.EmployeeID = e.EmployeeID
GROUP BY e.EmployeeCode, e.FullName, Format(a.AttendanceDate,'yyyy-mm')
ORDER BY Format(a.AttendanceDate,'yyyy-mm') DESC, e.EmployeeCode;`,
    },
    {
      name: 'qryAttendanceDailyKPI',
      arabicTitle: 'إحصائية الانضباط اليومي الإجمالية',
      category: 'الحضور والورديات',
      description: 'تتبع يومي لأعداد الحاضرين والمتأخرين والغائبين وساعات الإضافي.',
      sql: `SELECT a.AttendanceDate,
       Sum(IIf(a.Status='حاضر',1,0)) AS PresentCount,
       Sum(IIf(a.Status='متأخر',1,0)) AS LateCount,
       Sum(IIf(a.Status='غائب',1,0)) AS AbsentCount,
       Sum(Nz(a.OvertimeHours,0)) AS SumOvertime
FROM tblAttendance AS a
GROUP BY a.AttendanceDate
ORDER BY a.AttendanceDate DESC;`,
    },
    {
      name: 'qryLeaveBalances',
      arabicTitle: 'أرصدة الإجازات السنوية المتبقية',
      category: 'الإجازات والمأذونيات',
      description: 'يقارن استحقاق الإجازة في tblEmployeeFinancial بالأيام المعتمدة في tblLeaves.',
      sql: `SELECT e.EmployeeCode, e.FullName, Nz(f.AnnualLeaveEntitlement,30) AS EntitlementDays,
       Nz(Sum(IIf(l.Status='معتمد' And lt.IsPaid=True, l.DaysCount, 0)),0) AS UsedPaidDays,
       Nz(Sum(IIf(l.Status='معتمد' And lt.IsPaid=False, l.DaysCount, 0)),0) AS UsedUnpaidDays,
       Nz(f.AnnualLeaveEntitlement,30) - Nz(Sum(IIf(l.Status='معتمد' And lt.IsPaid=True, l.DaysCount, 0)),0) AS RemainingPaidDays
FROM ((tblEmployees AS e
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID)
  LEFT JOIN tblLeaves AS l ON e.EmployeeID = l.EmployeeID)
  LEFT JOIN tblLeaveTypes AS lt ON l.LeaveTypeID = lt.LeaveTypeID
GROUP BY e.EmployeeCode, e.FullName, f.AnnualLeaveEntitlement;`,
    },
    {
      name: 'qryPendingApprovals',
      arabicTitle: 'الطلبات المعلقة بانتظار الاعتماد',
      category: 'الإجازات والمأذونيات',
      description: 'قائمة موحدة بطلبات الإجازات والمأذونيات قيد الانتظار.',
      sql: `SELECT 'إجازة' AS RequestKind, l.LeaveID AS RefID, e.EmployeeCode, e.FullName,
       l.StartDate AS RequestDate, l.DaysCount & ' يوم' AS Duration, l.Status
FROM tblLeaves AS l INNER JOIN tblEmployees AS e ON l.EmployeeID = e.EmployeeID
WHERE l.Status = 'قيد الانتظار'
UNION ALL
SELECT 'مأذونية', pm.PermissionID, e.EmployeeCode, e.FullName,
       pm.PermissionDate, pm.HoursCount & ' ساعة', pm.Status
FROM tblPermissions AS pm INNER JOIN tblEmployees AS e ON pm.EmployeeID = e.EmployeeID
WHERE pm.Status = 'قيد الانتظار'
ORDER BY RequestDate;`,
    },
    {
      name: 'qryActiveLoans',
      arabicTitle: 'السلف النشطة والأرصدة المتبقية',
      category: 'السلف والعهد',
      description: 'يعرض السلف غير المسددة مع الرصيد المتبقي ونسبة التحصيل.',
      sql: `SELECT l.LoanID, e.EmployeeCode, e.FullName, l.TotalAmount, l.InstallmentsCount,
       l.MonthlyInstallment, l.PaidAmount,
       (l.TotalAmount - l.PaidAmount) AS RemainingAmount,
       IIf(l.TotalAmount>0, Round((l.PaidAmount/l.TotalAmount)*100,1), 0) AS CollectionPct,
       l.Status
FROM tblLoans AS l
INNER JOIN tblEmployees AS e ON l.EmployeeID = e.EmployeeID
WHERE l.Status = 'نشطة'
ORDER BY (l.TotalAmount - l.PaidAmount) DESC;`,
    },
    {
      name: 'qryExpiringDocuments',
      arabicTitle: 'تنبيهات انتهاء الهويات والتأمين والرخص',
      category: 'الامتثال والتنبيهات',
      description: 'يجمع جميع التواريخ الحرجة خلال 60 يوماً أو المنتهية فعلياً.',
      sql: `SELECT e.EmployeeCode, e.FullName, 'انتهاء الهوية' AS AlertType, e.IDExpiryDate AS ExpiryDate,
       DateDiff('d', Date(), e.IDExpiryDate) AS DaysRemaining
FROM tblEmployees AS e
WHERE e.IsActive=True AND e.IDExpiryDate Is Not Null AND DateDiff('d', Date(), e.IDExpiryDate) <= 60
UNION ALL
SELECT e.EmployeeCode, e.FullName, 'انتهاء التأمين الصحي', c.HealthInsuranceExpiry,
       DateDiff('d', Date(), c.HealthInsuranceExpiry)
FROM tblEmployees AS e INNER JOIN tblEmployeeCompliance AS c ON e.EmployeeID = c.EmployeeID
WHERE e.IsActive=True AND c.HealthInsuranceExpiry Is Not Null AND DateDiff('d', Date(), c.HealthInsuranceExpiry) <= 60
UNION ALL
SELECT e.EmployeeCode, e.FullName, 'الرخصة المهنية', c.ProfessionalLicenseExpiry,
       DateDiff('d', Date(), c.ProfessionalLicenseExpiry)
FROM tblEmployees AS e INNER JOIN tblEmployeeCompliance AS c ON e.EmployeeID = c.EmployeeID
WHERE e.IsActive=True AND c.ProfessionalLicenseExpiry Is Not Null AND DateDiff('d', Date(), c.ProfessionalLicenseExpiry) <= 60
UNION ALL
SELECT e.EmployeeCode, e.FullName, 'رخصة القيادة', c.DrivingLicenseExpiry,
       DateDiff('d', Date(), c.DrivingLicenseExpiry)
FROM tblEmployees AS e INNER JOIN tblEmployeeCompliance AS c ON e.EmployeeID = c.EmployeeID
WHERE e.IsActive=True AND c.DrivingLicenseExpiry Is Not Null AND DateDiff('d', Date(), c.DrivingLicenseExpiry) <= 60
ORDER BY DaysRemaining;`,
    },
    {
      name: 'qryAssetsCustody',
      arabicTitle: 'تقرير العهد المسلمة للموظفين',
      category: 'السلف والعهد',
      description: 'قائمة الأصول قيد العهدة للاستخدام في إجراءات إخلاء الطرف.',
      sql: `SELECT a.AssetID, e.EmployeeCode, e.FullName, d.DepartmentName,
       a.AssetName, a.SerialNo, a.Status
FROM (tblAssets AS a
  INNER JOIN tblEmployees AS e ON a.EmployeeID = e.EmployeeID)
  LEFT JOIN tblDepartments AS d ON e.DepartmentID = d.DepartmentID
WHERE a.Status <> 'مرتجع'
ORDER BY d.DepartmentName, e.FullName;`,
    },
    {
      name: 'qryPerformanceTraining',
      arabicTitle: 'ملخص الأداء وساعات التدريب',
      category: 'التقييم والتدريب',
      description: 'يربط متوسط تقييم الأداء مع إجمالي ساعات التدريب لكل موظف.',
      sql: `SELECT e.EmployeeCode, e.FullName, d.DepartmentName,
       Round(Avg(ap.Score),1) AS AvgAppraisalScore,
       Sum(Nz(tr.Hours,0)) AS TotalTrainingHours
FROM ((tblEmployees AS e
  LEFT JOIN tblDepartments AS d ON e.DepartmentID = d.DepartmentID)
  LEFT JOIN tblAppraisals AS ap ON e.EmployeeID = ap.EmployeeID)
  LEFT JOIN tblTraining AS tr ON e.EmployeeID = tr.EmployeeID
GROUP BY e.EmployeeCode, e.FullName, d.DepartmentName
ORDER BY Avg(ap.Score) DESC;`,
    },
    {
      name: 'qryDataHealthCheck',
      arabicTitle: 'فحص سلامة الجداول المقسمة (1:1)',
      category: 'التدقيق والصيانة',
      description: 'يكتشف أي موظف بدون سجل مالي أو سجل امتثال مطابق في الجداول الفرعية.',
      sql: `SELECT e.EmployeeID, e.EmployeeCode, e.FullName,
       IIf(f.EmployeeID Is Null, 'مفقود', 'موجود') AS FinancialStatus,
       IIf(c.EmployeeID Is Null, 'مفقود', 'موجود') AS ComplianceStatus
FROM (tblEmployees AS e
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID)
  LEFT JOIN tblEmployeeCompliance AS c ON e.EmployeeID = c.EmployeeID
WHERE f.EmployeeID Is Null OR c.EmployeeID Is Null;`,
    },
    {
      name: 'qryDataDoctorOrphans',
      arabicTitle: 'فحص السلف المسددة والعقود المنتهية',
      category: 'التدقيق والصيانة',
      description: 'يعثر على السلف التي سُددت بالكامل وما زالت نشطة، والعقود السارية المنتهي تاريخها.',
      sql: `SELECT 'سلفة مسددة ما زالت نشطة' AS IssueType, l.LoanID AS RecordID,
       e.FullName, CStr(l.PaidAmount) & ' / ' & CStr(l.TotalAmount) AS Details
FROM tblLoans AS l INNER JOIN tblEmployees AS e ON l.EmployeeID = e.EmployeeID
WHERE l.Status = 'نشطة' AND l.PaidAmount >= l.TotalAmount
UNION ALL
SELECT 'عقد ساري منتهي التاريخ', c.ContractID,
       e.FullName, Format(c.EndDate,'yyyy-mm-dd')
FROM tblContracts AS c INNER JOIN tblEmployees AS e ON c.EmployeeID = e.EmployeeID
WHERE c.Status = 'ساري' AND c.EndDate Is Not Null AND c.EndDate < Date();`,
    },
    {
      name: 'qryProjectsBudgetSummary',
      arabicTitle: 'ملخص المشاريع والميزانيات ونسب التنفيذ',
      category: 'المشاريع والميدان',
      description: 'يعرض الميزانية المعتمدة مقابل المصروف الفعلي والمتبقي ونسبة الاستهلاك لكل مشروع.',
      sql: `SELECT p.ProjectCode, p.ProjectName, p.ClientName, p.Status,
       p.ApprovedBudget, p.ActualSpent,
       (p.ApprovedBudget - p.ActualSpent) AS RemainingBudget,
       IIf(p.ApprovedBudget>0, Round((p.ActualSpent/p.ApprovedBudget)*100,1), 0) AS UtilizationPct,
       m.FullName AS ManagerName
FROM tblProjects AS p
LEFT JOIN tblEmployees AS m ON p.ManagerID = m.EmployeeID
ORDER BY p.ApprovedBudget DESC;`,
    },
    {
      name: 'qrySitesByProject',
      arabicTitle: 'مواقع العمل الميدانية وربطها بالمشاريع',
      category: 'المشاريع والميدان',
      description: 'حصر جميع مواقع العمل الميدانية والمدن والمشرفين وربطها بالمشروع الرئيسي.',
      sql: `SELECT s.SiteCode, s.SiteName, p.ProjectCode, p.ProjectName,
       s.Region, s.City, s.Status, e.FullName AS SupervisorName
FROM (tblSites AS s
  INNER JOIN tblProjects AS p ON s.ProjectID = p.ProjectID)
  LEFT JOIN tblEmployees AS e ON s.SupervisorID = e.EmployeeID
ORDER BY p.ProjectCode, s.SiteCode;`,
    },
    {
      name: 'qryWorkCyclesDays',
      arabicTitle: 'دورات العمل الميدانية والراحة الدورية بالأيام',
      category: 'المشاريع والميدان',
      description: 'يحسب أيام العمل الفعلي وأيام الراحة الدورية وإجمالي الدورة بالأيام فقط.',
      sql: `SELECT c.CycleCode, e.EmployeeCode, e.FullName, p.ProjectName, s.SiteName,
       c.WorkStartDate, c.WorkEndDate,
       DateDiff('d', c.WorkStartDate, c.WorkEndDate) + 1 AS WorkDays,
       IIf(c.RestStartDate Is Not Null And c.RestEndDate Is Not Null,
           DateDiff('d', c.RestStartDate, c.RestEndDate) + 1, 0) AS RestDays,
       c.Status
FROM ((tblWorkCycles AS c
  INNER JOIN tblEmployees AS e ON c.EmployeeID = e.EmployeeID)
  LEFT JOIN tblProjects AS p ON c.ProjectID = p.ProjectID)
  LEFT JOIN tblSites AS s ON c.SiteID = s.SiteID
ORDER BY c.WorkStartDate DESC;`,
    },
    {
      name: 'qryWorkCyclesOverlaps',
      arabicTitle: 'كشف تداخل دورات العمل لنفس الموظف',
      category: 'التدقيق والصيانة',
      description: 'يكتشف أي دورتي عمل متداخلتين زمنياً لنفس الموظف (غير الملغاة).',
      sql: `SELECT a.CycleCode AS CycleA, b.CycleCode AS CycleB, e.FullName,
       a.WorkStartDate AS StartA, Nz(a.RestEndDate, a.WorkEndDate) AS EndA,
       b.WorkStartDate AS StartB, Nz(b.RestEndDate, b.WorkEndDate) AS EndB
FROM (tblWorkCycles AS a
  INNER JOIN tblWorkCycles AS b ON a.EmployeeID = b.EmployeeID AND a.CycleID < b.CycleID)
  INNER JOIN tblEmployees AS e ON a.EmployeeID = e.EmployeeID
WHERE a.Status <> 'ملغى' AND b.Status <> 'ملغى'
  AND a.WorkStartDate <= Nz(b.RestEndDate, b.WorkEndDate)
  AND b.WorkStartDate <= Nz(a.RestEndDate, a.WorkEndDate);`,
    },
    {
      name: 'qryLabMovesDuration',
      arabicTitle: 'سجل حركة المعمل ومدة الإقامة بالأيام',
      category: 'المشاريع والميدان',
      description: 'يحسب مدة إقامة كل موظف داخل المعمل أو المخيم الميداني بالأيام.',
      sql: `SELECT m.MoveCode, e.EmployeeCode, e.FullName, m.LabName,
       p.ProjectName, m.EntryDate, m.ExitDate,
       DateDiff('d', m.EntryDate, Nz(m.ExitDate, Date())) + 1 AS StayDays,
       m.MoveType, m.Status
FROM (tblLabMoves AS m
  INNER JOIN tblEmployees AS e ON m.EmployeeID = e.EmployeeID)
  LEFT JOIN tblProjects AS p ON m.ProjectID = p.ProjectID
ORDER BY m.EntryDate DESC;`,
    },
    {
      name: 'qryLabCurrentlyInside',
      arabicTitle: 'المتواجدون داخل المعمل حالياً',
      category: 'المشاريع والميدان',
      description: 'قائمة فورية بالحركات المفتوحة بدون تاريخ خروج مع عدد أيام الإقامة حتى اليوم.',
      sql: `SELECT m.MoveCode, e.EmployeeCode, e.FullName, m.LabName,
       m.EntryDate, DateDiff('d', m.EntryDate, Date()) + 1 AS DaysSoFar, m.Reason
FROM tblLabMoves AS m
INNER JOIN tblEmployees AS e ON m.EmployeeID = e.EmployeeID
WHERE m.Status = 'مفتوح' AND m.ExitDate Is Null
ORDER BY m.EntryDate;`,
    },
    {
      name: 'qryHolidaysCalendar',
      arabicTitle: 'تقويم العطلات الرسمية ونطاق التطبيق',
      category: 'الإجازات والمأذونيات',
      description: 'العطلات الوطنية والخاصة والمشروطة بمشروع محدد.',
      sql: `SELECT h.HolidayDate, h.HolidayName, h.HolidayType,
       IIf(h.AppliesToAll=True, 'جميع الموظفين', Nz(p.ProjectName, 'مشروع محدد')) AS ScopeLabel,
       h.Notes
FROM tblHolidays AS h
LEFT JOIN tblProjects AS p ON h.ProjectID = p.ProjectID
ORDER BY h.HolidayDate;`,
    },
    {
      name: 'qryCareRecordsSummary',
      arabicTitle: 'تحليل سجل الرعاية حسب النوع والحالة',
      category: 'الرواتب والإحصائيات',
      description: 'ملخص مصروفات الرعاية الطبية والاجتماعية المنفصلة محاسبياً عن مسير الرواتب.',
      sql: `SELECT c.CareType, c.Status, Count(c.CareID) AS RecordsCount,
       Sum(Nz(c.Amount,0)) AS TotalAmount,
       Avg(Nz(c.Amount,0)) AS AvgAmount
FROM tblCareRecords AS c
GROUP BY c.CareType, c.Status
ORDER BY Sum(Nz(c.Amount,0)) DESC;`,
    },
    {
      name: 'qryPayrollBankWPS',
      arabicTitle: 'كشف التحويل البنكي وحماية الأجور (WPS)',
      category: 'الرواتب والإحصائيات',
      description: 'ملف جاهز لإرسال التحويلات البنكية متضمناً الآيبان والبنك وصافي الراتب.',
      sql: `SELECT pr.PayrollMonth, e.EmployeeCode, e.FullName, e.NationalID,
       f.BankName, f.IBAN, f.PaymentMethod,
       pr.BasicSalary, pr.TotalAllowances, pr.TotalDeductions, pr.NetSalary, pr.Status
FROM (tblPayrollDetails AS pr
  INNER JOIN tblEmployees AS e ON pr.EmployeeID = e.EmployeeID)
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID
ORDER BY pr.PayrollMonth DESC, f.BankName, e.EmployeeCode;`,
    },
    {
      name: 'qrySalaryDistributionBrackets',
      arabicTitle: 'توزيع شرائح الرواتب الأساسية',
      category: 'الرواتب والإحصائيات',
      description: 'تحليل عددي ومالي للموظفين النشطين ضمن أربع شرائح رواتب.',
      sql: `SELECT IIf(f.BasicSalary<8000,'أقل من 8,000',
           IIf(f.BasicSalary<15000,'8,000–14,999',
               IIf(f.BasicSalary<25000,'15,000–24,999','25,000+'))) AS SalaryBracket,
       Count(e.EmployeeID) AS EmployeesCount,
       Sum(f.BasicSalary) AS SumBasic
FROM tblEmployees AS e
INNER JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID
WHERE e.IsActive = True AND e.Status <> 'منتهي'
GROUP BY IIf(f.BasicSalary<8000,'أقل من 8,000',
             IIf(f.BasicSalary<15000,'8,000–14,999',
                 IIf(f.BasicSalary<25000,'15,000–24,999','25,000+')));`,
    },
    {
      name: 'qryEmployee360Master',
      arabicTitle: 'الاستعلام الشامل 360° لبيانات الموظف الكاملة',
      category: 'الموظفون والهيكل',
      description: 'يجمع كافة بيانات الموظف المقسمة 1:1 مع الإدارة والمنصب والمدير والعقد الساري وأرصدة البدلات والسلف والإجازات والتقييم والتدريب والعهد.',
      sql: `SELECT e.EmployeeCode, e.FingerprintID, e.FullName, e.Status, e.NationalID, e.IDExpiryDate,
       e.Nationality, e.Gender, e.BirthDate, e.MaritalStatus, e.DependentsCount,
       e.Mobile, e.WorkEmail, e.Address, e.EmergencyContactName, e.EmergencyContactPhone,
       d.DepartmentName, p.PositionName, p.JobGrade, m.FullName AS DirectManager,
       e.EmploymentType, e.EmployeeCategory, e.Branch, e.WorkLocation,
       e.HireDate, e.ProbationEndDate, e.ConfirmationDate, e.HighestQualification, e.Specialization,
       f.BasicSalary, f.AnnualLeaveEntitlement, f.BankName, f.IBAN, f.PaymentMethod, f.CostCenter, f.HealthInsuranceNo,
       c.HealthInsuranceExpiry, c.ProfessionalLicenseNo, c.ProfessionalLicenseExpiry,
       c.DrivingLicenseNo, c.DrivingLicenseExpiry,
       Nz((SELECT Sum(a.Amount) FROM tblAllowances AS a WHERE a.EmployeeID = e.EmployeeID), 0) AS TotalAllowances,
       Nz((SELECT Sum(l.TotalAmount - l.PaidAmount) FROM tblLoans AS l WHERE l.EmployeeID = e.EmployeeID AND l.Status = 'نشطة'), 0) AS LoansRemaining,
       Nz((SELECT Sum(cr.Amount) FROM tblCareRecords AS cr WHERE cr.EmployeeID = e.EmployeeID), 0) AS CareTotal,
       Nz((SELECT Count(*) FROM tblAttendance AS at WHERE at.EmployeeID = e.EmployeeID), 0) AS AttendanceCount,
       Nz((SELECT Sum(lr.DaysCount) FROM tblLeaves AS lr WHERE lr.EmployeeID = e.EmployeeID AND lr.Status = 'معتمد'), 0) AS ApprovedLeaveDays,
       Nz((SELECT Avg(ap.Score) FROM tblAppraisals AS ap WHERE ap.EmployeeID = e.EmployeeID), 0) AS AvgAppraisalScore,
       Nz((SELECT Sum(tr.Hours) FROM tblTraining AS tr WHERE tr.EmployeeID = e.EmployeeID), 0) AS TrainingHours,
       Nz((SELECT Count(*) FROM tblAssets AS ast WHERE ast.EmployeeID = e.EmployeeID AND ast.Status = 'مستلم'), 0) AS AssetsInCustody
FROM ((((tblEmployees AS e
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID)
  LEFT JOIN tblEmployeeCompliance AS c ON e.EmployeeID = c.EmployeeID)
  LEFT JOIN tblDepartments AS d ON e.DepartmentID = d.DepartmentID)
  LEFT JOIN tblPositions AS p ON e.PositionID = p.PositionID)
  LEFT JOIN tblEmployees AS m ON e.DirectManagerID = m.EmployeeID
ORDER BY e.EmployeeCode;`,
    },
    {
      name: 'qryAllEmployees360Summary',
      arabicTitle: 'المصفوفة الشاملة 360° لجميع الموظفين (ملخص الرواتب والحضور والميدان)',
      category: 'الرواتب والإحصائيات',
      description: 'مقارنة شاملة لجميع الموظفين تدمج الراتب الصافي النشط، الحضور، الإجازات، السلف، المكافآت، الجزاءات، المشاريع، دورات العمل، والعهد.',
      sql: `SELECT e.EmployeeCode, e.FullName, d.DepartmentName, p.PositionName, e.Status,
       f.BasicSalary,
       Nz((SELECT Sum(a.Amount) FROM tblAllowances AS a WHERE a.EmployeeID = e.EmployeeID), 0) AS TotalAllowances,
       Nz((SELECT Sum(b.Amount) FROM tblBonuses AS b WHERE b.EmployeeID = e.EmployeeID), 0) AS AllTimeBonuses,
       Nz((SELECT Sum(pn.Amount) FROM tblPenalties AS pn WHERE pn.EmployeeID = e.EmployeeID), 0) AS AllTimePenalties,
       Nz((SELECT Sum(dd.ComputedAmount) FROM tblDeductions AS dd WHERE dd.EmployeeID = e.EmployeeID), 0) AS AllTimeCustomDeductions,
       Nz((SELECT Sum(l.TotalAmount - l.PaidAmount) FROM tblLoans AS l WHERE l.EmployeeID = e.EmployeeID), 0) AS LoansRemaining,
       Nz((SELECT Count(*) FROM tblProjects AS prj WHERE prj.ManagerID = e.EmployeeID), 0) AS ManagedProjectsCount,
       Nz((SELECT Count(*) FROM tblWorkCycles AS wc WHERE wc.EmployeeID = e.EmployeeID), 0) AS WorkCyclesCount,
       Nz((SELECT Count(*) FROM tblLabMoves AS lm WHERE lm.EmployeeID = e.EmployeeID), 0) AS LabMovesCount,
       Nz((SELECT Count(*) FROM tblOvertimeRequests AS ot WHERE ot.EmployeeID = e.EmployeeID), 0) AS OvertimeRequestsCount,
       Nz((SELECT Count(*) FROM tblDocuments AS doc WHERE doc.EmployeeID = e.EmployeeID), 0) AS DocumentsCount,
       Nz((SELECT Count(*) FROM tblAssets AS ast WHERE ast.EmployeeID = e.EmployeeID AND ast.Status = 'مستلم'), 0) AS AssetsInCustody
FROM (((tblEmployees AS e
  LEFT JOIN tblEmployeeFinancial AS f ON e.EmployeeID = f.EmployeeID)
  LEFT JOIN tblDepartments AS d ON e.DepartmentID = d.DepartmentID)
  LEFT JOIN tblPositions AS p ON e.PositionID = p.PositionID)
ORDER BY d.DepartmentName, e.EmployeeCode;`,
    },
  ];
}

export function generateAccessVBAModules(): AccessVbaModule[] {
  return [
    {
      moduleName: 'modHRCalculations',
      arabicTitle: 'وحدة الحسابات المالية وتوليد الرواتب ونهاية الخدمة',
      description: 'توليد مسير الشهر، الاعتماد، الصرف مع ترحيل السلف، إعادة الفتح لمسودة، وحاسبة نهاية الخدمة.',
      code: `Option Compare Database
Option Explicit

Public Function GetSettingNum(ByVal FieldName As String, ByVal DefaultVal As Double) As Double
    On Error GoTo Fallback
    Dim v As Variant
    v = DLookup(FieldName, "tblSettings")
    If IsNull(v) Or Not IsNumeric(v) Then
        GetSettingNum = DefaultVal
    Else
        GetSettingNum = CDbl(v)
    End If
    Exit Function
Fallback:
    GetSettingNum = DefaultVal
End Function

Public Function GetSettingText(ByVal FieldName As String, ByVal DefaultVal As String) As String
    On Error GoTo Fallback
    Dim v As Variant
    v = DLookup(FieldName, "tblSettings")
    If IsNull(v) Or Len(Trim$(CStr(v))) = 0 Then
        GetSettingText = DefaultVal
    Else
        GetSettingText = CStr(v)
    End If
    Exit Function
Fallback:
    GetSettingText = DefaultVal
End Function

Public Function CalcNetSalary( _
    ByVal BasicSalary As Currency, _
    ByVal Allowances As Currency, _
    ByVal Bonuses As Currency, _
    ByVal OvertimeHours As Double, _
    ByVal AbsenceDays As Double, _
    ByVal LateMinutes As Double, _
    ByVal UnpaidLeaveDays As Double, _
    ByVal Penalties As Currency, _
    ByVal LoanInstallment As Currency) As Currency

    On Error GoTo ErrHandler
    Dim WorkDays As Double, WorkHours As Double, OtRate As Double
    Dim AbsFactor As Double, LateFactor As Double
    WorkDays = GetSettingNum("WorkingDaysPerMonth", 30)
    WorkHours = GetSettingNum("WorkingHoursPerDay", 8)
    OtRate = GetSettingNum("OvertimeRate", 1.5)
    AbsFactor = GetSettingNum("AbsenceDeductionFactor", 1)
    LateFactor = GetSettingNum("LateDeductionFactor", 1)
    If WorkDays <= 0 Then WorkDays = 30
    If WorkHours <= 0 Then WorkHours = 8

    Dim DailyRate As Currency, HourlyRate As Currency
    DailyRate = BasicSalary / WorkDays
    HourlyRate = DailyRate / WorkHours

    Dim Gross As Currency, Ded As Currency
    Gross = BasicSalary + Allowances + Bonuses + CCur(OvertimeHours * HourlyRate * OtRate)
    Ded = CCur(AbsenceDays * DailyRate * AbsFactor) + CCur((LateMinutes / 60) * HourlyRate * LateFactor) + _
          CCur(UnpaidLeaveDays * DailyRate) + Penalties + LoanInstallment
    CalcNetSalary = Round(Gross - Ded, 2)
    Exit Function
ErrHandler:
    Call LogAuditEvent("خطأ", "modHRCalculations", "CalcNetSalary", Err.Description)
    CalcNetSalary = 0
End Function

Public Function GenerateActiveMonthPayroll() As Boolean
    On Error GoTo ErrHandler
    Dim db As DAO.Database
    Dim rsEmp As DAO.Recordset
    Dim pMonth As String
    Dim empID As Long, cnt As Long
    Dim basicSal As Currency, allowSum As Currency, bonusSum As Currency
    Dim penSum As Currency, loanInst As Currency, otHrs As Double, absDays As Double
    Dim lateMin As Double, unpaidDays As Double, netSal As Currency, dedSum As Currency
    Dim otPay As Currency, dailyRate As Currency, hourlyRate As Currency
    Dim workDays As Double, workHours As Double, otRate As Double
    Dim absFactor As Double, lateFactor As Double

    pMonth = GetSettingText("ActivePayrollMonth", Format(Date(), "yyyy-mm"))
    workDays = GetSettingNum("WorkingDaysPerMonth", 30)
    workHours = GetSettingNum("WorkingHoursPerDay", 8)
    otRate = GetSettingNum("OvertimeRate", 1.5)
    absFactor = GetSettingNum("AbsenceDeductionFactor", 1)
    lateFactor = GetSettingNum("LateDeductionFactor", 1)

    Set db = CurrentDb
    db.Execute "DELETE FROM tblPayrollDetails WHERE PayrollMonth='" & pMonth & "' AND Status='مسودة'", dbFailOnError

    Set rsEmp = db.OpenRecordset("SELECT EmployeeID FROM tblEmployees WHERE IsActive=True AND Status<>'منتهي'", dbOpenSnapshot)
    Do While Not rsEmp.EOF
        empID = rsEmp!EmployeeID
        If DCount("*", "tblPayrollDetails", "PayrollMonth='" & pMonth & "' AND EmployeeID=" & empID) = 0 Then
            basicSal = Nz(DLookup("BasicSalary", "tblEmployeeFinancial", "EmployeeID=" & empID), 0)
            allowSum = Nz(DSum("Amount", "tblAllowances", "EmployeeID=" & empID & " AND IsFixed=True"), 0)
            bonusSum = Nz(DSum("Amount", "tblBonuses", "EmployeeID=" & empID & " AND Month='" & pMonth & "'"), 0)
            penSum = Nz(DSum("Amount", "tblPenalties", "EmployeeID=" & empID & " AND Month='" & pMonth & "'"), 0)
            loanInst = Nz(DSum("MonthlyInstallment", "tblLoans", "EmployeeID=" & empID & " AND Status='نشطة'"), 0)
            otHrs = Nz(DSum("OvertimeHours", "tblAttendance", "EmployeeID=" & empID & " AND Format(AttendanceDate,'yyyy-mm')='" & pMonth & "'"), 0)
            lateMin = Nz(DSum("LateMinutes", "tblAttendance", "EmployeeID=" & empID & " AND Format(AttendanceDate,'yyyy-mm')='" & pMonth & "'"), 0)
            absDays = DCount("*", "tblAttendance", "EmployeeID=" & empID & " AND Status='غائب' AND Format(AttendanceDate,'yyyy-mm')='" & pMonth & "'")
            unpaidDays = 0

            dailyRate = basicSal / workDays
            hourlyRate = dailyRate / workHours
            otPay = Round(CCur(otHrs * hourlyRate * otRate), 2)
            dedSum = Round(CCur(absDays * dailyRate * absFactor) + CCur((lateMin / 60) * hourlyRate * lateFactor) + CCur(unpaidDays * dailyRate) + penSum + loanInst, 2)
            netSal = Round(basicSal + allowSum + bonusSum + otPay - dedSum, 2)

            db.Execute "INSERT INTO tblPayrollDetails (PayrollMonth, EmployeeID, BasicSalary, TotalAllowances, OvertimePay, TotalDeductions, LoanInstallment, NetSalary, Status) VALUES (" & _
                       "'" & pMonth & "', " & empID & ", " & basicSal & ", " & allowSum & ", " & otPay & ", " & dedSum & ", " & loanInst & ", " & netSal & ", 'مسودة')", dbFailOnError
            cnt = cnt + 1
        End If
        rsEmp.MoveNext
    Loop
    rsEmp.Close
    Call LogAuditEvent("إضافة", "tblPayrollDetails", pMonth, "احتساب مسير تلقائي لعدد " & cnt & " موظف.")
    MsgBox "تم احتساب مسير الشهر (" & pMonth & ") لعدد " & cnt & " موظف بنجاح.", vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نظام شؤون أفراد المعمل"
    GenerateActiveMonthPayroll = True
    Exit Function
ErrHandler:
    MsgBox "خطأ أثناء احتساب المسير: " & Err.Description, vbCritical + vbMsgBoxRight + vbMsgBoxRtlReading, "خطأ"
    GenerateActiveMonthPayroll = False
End Function

Public Function ApproveActiveMonthPayroll() As Boolean
    On Error GoTo ErrHandler
    Dim pMonth As String
    pMonth = GetSettingText("ActivePayrollMonth", Format(Date(), "yyyy-mm"))
    CurrentDb.Execute "UPDATE tblPayrollDetails SET Status='معتمد' WHERE PayrollMonth='" & pMonth & "' AND Status='مسودة'", dbFailOnError
    Call LogAuditEvent("اعتماد", "tblPayrollDetails", pMonth, "اعتماد مسير الرواتب.")
    MsgBox "تم اعتماد مسير الشهر (" & pMonth & ").", vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نظام شؤون أفراد المعمل"
    ApproveActiveMonthPayroll = True
    Exit Function
ErrHandler:
    MsgBox "تعذر الاعتماد: " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تنبيه"
    ApproveActiveMonthPayroll = False
End Function

Public Function PayActiveMonthPayroll() As Boolean
    On Error GoTo ErrHandler
    Dim pMonth As String
    Dim db As DAO.Database
    Dim rs As DAO.Recordset
    pMonth = GetSettingText("ActivePayrollMonth", Format(Date(), "yyyy-mm"))
    If MsgBox("سيتم إنشاء نسخة احتياطية وصرف مسير (" & pMonth & ") وترحيل أقساط السلف. متابعة؟", vbYesNo + vbQuestion + vbMsgBoxRight + vbMsgBoxRtlReading, "تأكيد الصرف") <> vbYes Then
        PayActiveMonthPayroll = False
        Exit Function
    End If
    Call CreateAutoBackup
    Set db = CurrentDb
    Set rs = db.OpenRecordset("SELECT EmployeeID, LoanInstallment FROM tblPayrollDetails WHERE PayrollMonth='" & pMonth & "' AND Status<>'مدفوع' AND LoanInstallment>0", dbOpenSnapshot)
    Do While Not rs.EOF
        db.Execute "UPDATE tblLoans SET PaidAmount = PaidAmount + " & rs!LoanInstallment & _
                   " WHERE EmployeeID=" & rs!EmployeeID & " AND Status='نشطة'", dbFailOnError
        db.Execute "UPDATE tblLoans SET Status='مسددة' WHERE Status='نشطة' AND PaidAmount >= TotalAmount", dbFailOnError
        rs.MoveNext
    Loop
    rs.Close
    db.Execute "UPDATE tblPayrollDetails SET Status='مدفوع' WHERE PayrollMonth='" & pMonth & "'", dbFailOnError
    Call LogAuditEvent("دفع", "tblPayrollDetails", pMonth, "صرف المسير وترحيل أقساط السلف.")
    MsgBox "تم صرف المسير وترحيل أقساط السلف بنجاح.", vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نظام شؤون أفراد المعمل"
    PayActiveMonthPayroll = True
    Exit Function
ErrHandler:
    MsgBox "خطأ أثناء الصرف: " & Err.Description, vbCritical + vbMsgBoxRight + vbMsgBoxRtlReading, "خطأ"
    PayActiveMonthPayroll = False
End Function

Public Function RevertActiveMonthPayroll() As Boolean
    On Error GoTo ErrHandler
    Dim pMonth As String
    pMonth = GetSettingText("ActivePayrollMonth", Format(Date(), "yyyy-mm"))
    CurrentDb.Execute "UPDATE tblPayrollDetails SET Status='مسودة' WHERE PayrollMonth='" & pMonth & "'", dbFailOnError
    Call LogAuditEvent("تعديل", "tblPayrollDetails", pMonth, "إعادة فتح المسير كمسودة للتعديل.")
    MsgBox "تمت إعادة مسير (" & pMonth & ") إلى حالة مسودة للتعديل.", vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نظام شؤون أفراد المعمل"
    RevertActiveMonthPayroll = True
    Exit Function
ErrHandler:
    MsgBox "تعذر إعادة الفتح: " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تنبيه"
    RevertActiveMonthPayroll = False
End Function

Public Function CalcEndOfService( _
    ByVal BasicSalary As Currency, _
    ByVal HireDate As Date, _
    ByVal TerminationDate As Date, _
    ByVal Reason As String) As Currency

    On Error GoTo ErrHandler
    Dim First5Rate As Double, After5Rate As Double
    First5Rate = GetSettingNum("EosFirst5YearsRate", 0.5)
    After5Rate = GetSettingNum("EosAfter5YearsRate", 1#)
    Dim DaysDiff As Long, YearsSvc As Double, FullAward As Currency, Factor As Double
    DaysDiff = DateDiff("d", HireDate, TerminationDate)
    If DaysDiff < 0 Then DaysDiff = 0
    YearsSvc = Round(DaysDiff / 365.25, 2)
    If YearsSvc <= 5 Then
        FullAward = CCur(YearsSvc * BasicSalary * First5Rate)
    Else
        FullAward = CCur((5 * BasicSalary * First5Rate) + ((YearsSvc - 5) * BasicSalary * After5Rate))
    End If
    Factor = 1#
    If Reason = "استقالة" Then
        If YearsSvc < 2 Then
            Factor = 0#
        ElseIf YearsSvc < 5 Then
            Factor = 1# / 3#
        ElseIf YearsSvc < 10 Then
            Factor = 2# / 3#
        End If
    End If
    CalcEndOfService = Round(FullAward * Factor, 2)
    Exit Function
ErrHandler:
    CalcEndOfService = 0
End Function

Public Function ShowEOSCalculatorPrompt() As Boolean
    On Error GoTo ErrHandler
    Dim empCode As String, reason As String
    Dim empID As Variant, basicSal As Currency, hireDt As Variant, eos As Currency
    empCode = InputBox("أدخل الرقم الوظيفي (مثال: EMP-001):", "حاسبة نهاية الخدمة")
    If Len(Trim$(empCode)) = 0 Then Exit Function
    empID = DLookup("EmployeeID", "tblEmployees", "EmployeeCode='" & Replace(empCode, "'", "''") & "'")
    If IsNull(empID) Then
        MsgBox "لم يتم العثور على الموظف.", vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تنبيه"
        Exit Function
    End If
    basicSal = Nz(DLookup("BasicSalary", "tblEmployeeFinancial", "EmployeeID=" & empID), 0)
    hireDt = DLookup("HireDate", "tblEmployees", "EmployeeID=" & empID)
    reason = InputBox("سبب الإنهاء (انتهاء عقد / استقالة / إنهاء من الشركة):", "سبب الإنهاء", "انتهاء عقد")
    eos = CalcEndOfService(basicSal, CDate(hireDt), Date(), reason)
    MsgBox "الراتب الأساسي: " & Format(basicSal, "#,##0") & vbCrLf & _
           "تاريخ التعيين: " & Format(hireDt, "yyyy-mm-dd") & vbCrLf & _
           "المكافأة المستحقة التقديرية: " & Format(eos, "#,##0.00"), vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نتيجة حساب نهاية الخدمة"
    ShowEOSCalculatorPrompt = True
    Exit Function
ErrHandler:
    MsgBox "تعذر الحساب: " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تنبيه"
    ShowEOSCalculatorPrompt = False
End Function

Public Sub EnsureEmployeeSubRecords(ByVal EmpID As Long)
    On Error GoTo ErrHandler
    Dim db As DAO.Database
    Set db = CurrentDb
    If DCount("*", "tblEmployeeFinancial", "EmployeeID=" & EmpID) = 0 Then
        db.Execute "INSERT INTO tblEmployeeFinancial (EmployeeID, BasicSalary, AnnualLeaveEntitlement, PaymentMethod) VALUES (" & EmpID & ", 0, 30, 'تحويل بنكي')", dbFailOnError
    End If
    If DCount("*", "tblEmployeeCompliance", "EmployeeID=" & EmpID) = 0 Then
        db.Execute "INSERT INTO tblEmployeeCompliance (EmployeeID) VALUES (" & EmpID & ")", dbFailOnError
    End If
    Exit Sub
ErrHandler:
    Call LogAuditEvent("خطأ", "tblEmployees", CStr(EmpID), Err.Description)
End Sub`,
    },
    {
      moduleName: 'modStatisticsEngine',
      arabicTitle: 'محرك الإحصائيات ومؤشرات الأداء (KPIs)',
      description: 'دوال إحصائية لحظية قابلة للاستدعاء من الشاشة الرئيسية والتقارير والاستعلامات.',
      code: `Option Compare Database
Option Explicit

Public Function GetActiveEmployeesCount() As Long
    On Error Resume Next
    GetActiveEmployeesCount = DCount("*", "tblEmployees", "IsActive=True And Status<>'منتهي'")
End Function

Public Function GetMonthlyNetPayroll() As Currency
    On Error Resume Next
    GetMonthlyNetPayroll = Nz(DSum("NetSalary", "tblPayrollDetails"), 0)
End Function

Public Function GetTotalBasicPayroll() As Currency
    On Error Resume Next
    GetTotalBasicPayroll = Nz(DSum("BasicSalary", "tblEmployeeFinancial"), 0)
End Function

Public Function GetAverageBasicSalary() As Currency
    On Error Resume Next
    GetAverageBasicSalary = Round(Nz(DAvg("BasicSalary", "tblEmployeeFinancial"), 0), 2)
End Function

Public Function GetPunctualityRate() As Double
    On Error Resume Next
    Dim totalRecs As Long, onTime As Long
    totalRecs = DCount("*", "tblAttendance", "Status In ('حاضر','متأخر','غائب')")
    If totalRecs = 0 Then
        GetPunctualityRate = 100
        Exit Function
    End If
    onTime = DCount("*", "tblAttendance", "Status='حاضر'")
    GetPunctualityRate = Round((onTime / totalRecs) * 100, 1)
End Function

Public Function GetPendingApprovalsCount() As Long
    On Error Resume Next
    GetPendingApprovalsCount = DCount("*", "tblLeaves", "Status='قيد الانتظار'") + _
                               DCount("*", "tblPermissions", "Status='قيد الانتظار'")
End Function

Public Function GetTotalLoanBalance() As Currency
    On Error Resume Next
    GetTotalLoanBalance = Nz(DSum("TotalAmount - PaidAmount", "tblLoans", "Status='نشطة'"), 0)
End Function

Public Function GetExpiringAlertsCount() As Long
    On Error Resume Next
    GetExpiringAlertsCount = DCount("*", "qryExpiringDocuments")
End Function

Public Function GetAverageAppraisalScore() As Double
    On Error Resume Next
    GetAverageAppraisalScore = Round(Nz(DAvg("Score", "tblAppraisals"), 0), 1)
End Function

Public Function GetTotalTrainingHours() As Long
    On Error Resume Next
    GetTotalTrainingHours = Nz(DSum("Hours", "tblTraining"), 0)
End Function

Public Function GetAssetsInCustodyCount() As Long
    On Error Resume Next
    GetAssetsInCustodyCount = DCount("*", "tblAssets", "Status<>'مرتجع'")
End Function`,
    },
    {
      moduleName: 'modDataDoctor',
      arabicTitle: 'فاحص ومصلح قاعدة البيانات الذكي',
      description: 'يكتشف السجلات الفرعية 1:1 المفقودة والسلف المسددة والعقود المنتهية ويصلحها تلقائياً.',
      code: `Option Compare Database
Option Explicit

Public Function RunFullHealthCheck() As Boolean
    On Error GoTo ErrHandler
    Dim missingSplit As Long, orphans As Long
    missingSplit = DCount("*", "qryDataHealthCheck")
    orphans = DCount("*", "qryDataDoctorOrphans")
    Dim msg As String
    msg = "نتائج فحص قاعدة البيانات:" & vbCrLf & _
          "- سجلات فرعية 1:1 مفقودة: " & missingSplit & vbCrLf & _
          "- سلف مسددة أو عقود منتهية بحاجة تحديث: " & orphans & vbCrLf & vbCrLf
    If missingSplit + orphans = 0 Then
        msg = msg & "قاعدة البيانات سليمة 100% ولا توجد أخطاء."
        MsgBox msg, vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "فاحص البيانات"
    Else
        msg = msg & "هل تريد تشغيل الإصلاح التلقائي الآن؟"
        If MsgBox(msg, vbYesNo + vbQuestion + vbMsgBoxRight + vbMsgBoxRtlReading, "فاحص البيانات") = vbYes Then
            Call RepairAllFixableIssues
        End If
    End If
    RunFullHealthCheck = True
    Exit Function
ErrHandler:
    MsgBox "خطأ أثناء الفحص: " & Err.Description, vbCritical + vbMsgBoxRight + vbMsgBoxRtlReading, "خطأ"
    RunFullHealthCheck = False
End Function

Public Function RepairAllFixableIssues() As Boolean
    On Error GoTo ErrHandler
    Dim db As DAO.Database
    Dim rs As DAO.Recordset
    Dim fixedSplit As Long, closedLoans As Long, expiredContracts As Long

    Set db = CurrentDb
    Set rs = db.OpenRecordset("SELECT EmployeeID FROM tblEmployees", dbOpenSnapshot)
    Do While Not rs.EOF
        If DCount("*", "tblEmployeeFinancial", "EmployeeID=" & rs!EmployeeID) = 0 Or _
           DCount("*", "tblEmployeeCompliance", "EmployeeID=" & rs!EmployeeID) = 0 Then
            Call EnsureEmployeeSubRecords(rs!EmployeeID)
            fixedSplit = fixedSplit + 1
        End If
        rs.MoveNext
    Loop
    rs.Close

    db.Execute "UPDATE tblLoans SET Status='مسددة' WHERE Status='نشطة' AND PaidAmount>=TotalAmount", dbFailOnError
    closedLoans = db.RecordsAffected

    db.Execute "UPDATE tblContracts SET Status='منتهي' WHERE Status='ساري' AND EndDate Is Not Null AND EndDate < Date()", dbFailOnError
    expiredContracts = db.RecordsAffected

    Call LogAuditEvent("تعديل", "DATA_DOCTOR", "AUTOFIX", "إصلاح 1:1=" & fixedSplit & ", سلف=" & closedLoans & ", عقود=" & expiredContracts)
    MsgBox "تم الإصلاح التلقائي بنجاح:" & vbCrLf & _
           "- سجلات 1:1 تم إنشاؤها: " & fixedSplit & vbCrLf & _
           "- سلف تم إغلاقها: " & closedLoans & vbCrLf & _
           "- عقود تم تحديثها كمنتهية: " & expiredContracts, vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نظام شؤون أفراد المعمل"
    RepairAllFixableIssues = True
    Exit Function
ErrHandler:
    MsgBox "تعذر الإصلاح: " & Err.Description, vbCritical + vbMsgBoxRight + vbMsgBoxRtlReading, "خطأ"
    RepairAllFixableIssues = False
End Function`,
    },
    {
      moduleName: 'modErrorAndAudit',
      arabicTitle: 'وحدة التدقيق التلقائي والنسخ الاحتياطي',
      description: 'تسجيل كل عملية إضافة/تعديل/اعتماد/صرف مع إنشاء نسخ احتياطية مؤرخة لملف .accdb.',
      code: `Option Compare Database
Option Explicit

Public Sub LogAuditEvent( _
    ByVal ActionName As String, _
    ByVal EntityTable As String, _
    ByVal RecordRef As String, _
    ByVal DetailsText As String)

    On Error Resume Next
    Dim db As DAO.Database
    Dim rs As DAO.Recordset
    Set db = CurrentDb
    Set rs = db.OpenRecordset("tblAuditLog", dbOpenDynaset)
    rs.AddNew
    rs!Timestamp = Now()
    rs!UserName = GetSettingText("DefaultAdminName", Environ$("USERNAME"))
    rs!Action = Left$(ActionName, 30)
    rs!EntityTable = Left$(EntityTable, 50)
    rs!Details = "[" & RecordRef & "] " & DetailsText
    rs.Update
    rs.Close
    Set rs = Nothing
    Set db = Nothing
End Sub

Public Function CreateAutoBackup() As Boolean
    On Error GoTo ErrHandler
    Dim fso As Object
    Dim srcPath As String, backupFolder As String, destPath As String
    srcPath = CurrentProject.FullName
    backupFolder = CurrentProject.Path & "\\Backups\\"
    Set fso = CreateObject("Scripting.FileSystemObject")
    If Not fso.FolderExists(backupFolder) Then fso.CreateFolder backupFolder
    destPath = backupFolder & "LabHR_DB_" & Format(Now(), "yyyy-mm-dd_hhnn") & ".accdb"
    fso.CopyFile srcPath, destPath, True
    Call LogAuditEvent("نسخ احتياطي", "DATABASE", "BACKUP", destPath)
    MsgBox "تم حفظ النسخة الاحتياطية بنجاح:" & vbCrLf & destPath, vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نظام شؤون أفراد المعمل"
    CreateAutoBackup = True
    Exit Function
ErrHandler:
    MsgBox "تعذر إنشاء النسخة الاحتياطية: " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تنبيه"
    CreateAutoBackup = False
End Function`,
    },
    {
      moduleName: 'modReportsAndExports',
      arabicTitle: 'وحدة التصدير الشامل (PDF / Excel / CSV)',
      description: 'تصدير التقارير إلى PDF والاستعلامات أو حزمة البيانات كاملة إلى Excel بضغطة زر.',
      code: `Option Compare Database
Option Explicit

Public Function ExportReportToPDF(ByVal ReportName As String) As Boolean
    On Error GoTo ErrHandler
    Dim outFile As String
    outFile = CurrentProject.Path & "\\" & ReportName & "_" & Format(Now(), "yyyy-mm-dd") & ".pdf"
    DoCmd.OutputTo acOutputReport, ReportName, acFormatPDF, outFile, True
    Call LogAuditEvent("تصدير", ReportName, "PDF", outFile)
    ExportReportToPDF = True
    Exit Function
ErrHandler:
    MsgBox "تعذر تصدير PDF (" & ReportName & "): " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تصدير"
    ExportReportToPDF = False
End Function

Public Function ExportQueryToExcel(ByVal QueryName As String) As Boolean
    On Error GoTo ErrHandler
    Dim outFile As String
    outFile = CurrentProject.Path & "\\" & QueryName & "_" & Format(Now(), "yyyy-mm-dd") & ".xlsx"
    DoCmd.TransferSpreadsheet acExport, acSpreadsheetTypeExcel12Xml, QueryName, outFile, True
    Call LogAuditEvent("تصدير", QueryName, "XLSX", outFile)
    MsgBox "تم التصدير بنجاح إلى Excel:" & vbCrLf & outFile, vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "تصدير"
    ExportQueryToExcel = True
    Exit Function
ErrHandler:
    MsgBox "تعذر تصدير Excel: " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تصدير"
    ExportQueryToExcel = False
End Function

Public Function ExportFullDatabaseExcelPack() As Boolean
    On Error GoTo ErrHandler
    Dim outFile As String
    Dim qNames As Variant, i As Long
    outFile = CurrentProject.Path & "\\LabHR_Full_Export_" & Format(Now(), "yyyy-mm-dd") & ".xlsx"
    qNames = Array("qryEmployeesFull", "qryDepartmentCosts", "qryPayrollMonthlySummary", _
                   "qryAttendanceSummary", "qryLeaveBalances", "qryActiveLoans", _
                   "qryExpiringDocuments", "qryAssetsCustody", "qryPerformanceTraining")
    For i = LBound(qNames) To UBound(qNames)
        DoCmd.TransferSpreadsheet acExport, acSpreadsheetTypeExcel12Xml, CStr(qNames(i)), outFile, True
    Next i
    Call LogAuditEvent("تصدير", "EXCEL_PACK", "ALL", outFile)
    MsgBox "تم تصدير حزمة التقارير الشاملة إلى Excel:" & vbCrLf & outFile, vbInformation + vbMsgBoxRight + vbMsgBoxRtlReading, "نظام شؤون أفراد المعمل"
    ExportFullDatabaseExcelPack = True
    Exit Function
ErrHandler:
    MsgBox "تعذر تصدير الحزمة: " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تصدير"
    ExportFullDatabaseExcelPack = False
End Function`,
    },
    {
      moduleName: 'modNavigationAndUI',
      arabicTitle: 'وحدة التنقل المرن بين النماذج والتقارير',
      description: 'دوال Public Function جاهزة للربط مباشرة بأحداث OnClick في جميع الأزرار.',
      code: `Option Compare Database
Option Explicit

Public Function OpenSafeForm(ByVal FormName As String, Optional ByVal WhereCond As String = "") As Boolean
    On Error GoTo ErrHandler
    If Len(WhereCond) > 0 Then
        DoCmd.OpenForm FormName, acNormal, , WhereCond
    Else
        DoCmd.OpenForm FormName, acNormal
    End If
    OpenSafeForm = True
    Exit Function
ErrHandler:
    MsgBox "تعذر فتح النموذج (" & FormName & "): " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تنقل"
    OpenSafeForm = False
End Function

Public Function OpenSafeReport(ByVal ReportName As String) As Boolean
    On Error GoTo ErrHandler
    DoCmd.OpenReport ReportName, acViewPreview
    OpenSafeReport = True
    Exit Function
ErrHandler:
    MsgBox "تعذر فتح التقرير (" & ReportName & "): " & Err.Description, vbExclamation + vbMsgBoxRight + vbMsgBoxRtlReading, "تقارير"
    OpenSafeReport = False
End Function`,
    },
  ];
}

export function generateAccessUiBlueprints(): AccessUiBlueprint[] {
  const formBps: AccessUiBlueprint[] = getAccessFormSpecs().map((f) => ({
    objectName: f.name,
    type: 'Form',
    arabicTitle: f.arabicTitle,
    recordSource: f.recordSource || 'Unbound (قراءة مباشرة عبر modStatisticsEngine وDCount/DSum)',
    layoutNotes: `${f.description} اتجاه RTL · خلفية #F4F6F9 · شريط عنوان كحلي #0F172A · أزرار #0F766E.`,
    controls: [
      ...(f.fields.length > 0 ? [`${f.fields.length} حقل إدخال منسّق (RTL) بدون قيود Validation Rules صلبة`] : ['8 بطاقات مؤشرات KPI إحصائية حية مباشرة من قاعدة البيانات']),
      ...f.actions.map((a) => `زر: ${a.label}`),
    ],
    events: f.actions.map((a) => `OnClick -> ${a.onClickExpr}`),
  }));

  const reportBps: AccessUiBlueprint[] = getAccessReportSpecs().map((r) => ({
    objectName: r.name,
    type: 'Report',
    arabicTitle: r.arabicTitle,
    recordSource: r.recordSource,
    layoutNotes: `${r.description} صفحة ${r.orientation === 'landscape' ? 'A4 أفقية' : 'A4 عمودية'} مع تذييل إجماليات DSum/DCount.`,
    controls: r.columns.map((c) => `${c.caption} (${c.field})${c.sumInFooter ? ' · إجمالي تلقائي' : ''}`),
    events: [`تصدير مباشر PDF -> =ExportReportToPDF("${r.name}")`],
  }));

  return [...formBps, ...reportBps];
}

function sqlEscape(val: unknown): string {
  if (val === null || val === undefined || val === '') return 'NULL';
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '0';
  const s = String(val).replace(/'/g, "''").replace(/\r?\n/g, ' ');
  return `'${s}'`;
}

function psEscape(str: string): string {
  return str.replace(/`/g, '``').replace(/\$/g, '`$').replace(/"/g, '`"');
}

function buildLiveInserts(db: HRDatabase): string[] {
  const lines: string[] = [];
  for (const d of db.departments) {
    lines.push(`INSERT INTO tblDepartments (DepartmentID, DepartmentName, DepartmentCode, ParentDepartmentID, ManagerID, Location, Notes) VALUES (${d.DepartmentID}, ${sqlEscape(d.DepartmentName)}, ${sqlEscape(d.DepartmentCode)}, ${d.ParentDepartmentID ?? 'NULL'}, ${d.ManagerID ?? 'NULL'}, ${sqlEscape(d.Location)}, ${sqlEscape(d.Notes)});`);
  }
  for (const p of db.positions) {
    lines.push(`INSERT INTO tblPositions (PositionID, PositionName, DepartmentID, JobGrade, MinSalary, MaxSalary, JobDescription) VALUES (${p.PositionID}, ${sqlEscape(p.PositionName)}, ${p.DepartmentID}, ${sqlEscape(p.JobGrade)}, ${p.MinSalary}, ${p.MaxSalary}, ${sqlEscape(p.JobDescription)});`);
  }
  for (const e of db.employees) {
    lines.push(`INSERT INTO tblEmployees (EmployeeID, EmployeeCode, FingerprintID, FullName, Status, NationalID, IDExpiryDate, Nationality, Gender, BirthDate, MaritalStatus, DependentsCount, Mobile, WorkEmail, Address, EmergencyContactName, EmergencyContactPhone, EmergencyContactRelation, HireDate, ProbationEndDate, ConfirmationDate, ApplicationDate, RecruitmentSource, EmploymentType, EmployeeCategory, DepartmentID, PositionID, DirectManagerID, Branch, WorkLocation, HighestQualification, Specialization, Skills, TerminationDate, TerminationReason, IsActive, CreatedDate, ModifiedDate, Notes) VALUES (${e.EmployeeID}, ${sqlEscape(e.EmployeeCode)}, ${sqlEscape(e.FingerprintID)}, ${sqlEscape(e.FullName)}, ${sqlEscape(e.Status)}, ${sqlEscape(e.NationalID)}, ${sqlEscape(e.IDExpiryDate)}, ${sqlEscape(e.Nationality)}, ${sqlEscape(e.Gender)}, ${sqlEscape(e.BirthDate)}, ${sqlEscape(e.MaritalStatus)}, ${e.DependentsCount || 0}, ${sqlEscape(e.Mobile)}, ${sqlEscape(e.WorkEmail)}, ${sqlEscape(e.Address)}, ${sqlEscape(e.EmergencyContactName)}, ${sqlEscape(e.EmergencyContactPhone)}, ${sqlEscape(e.EmergencyContactRelation)}, ${sqlEscape(e.HireDate)}, ${sqlEscape(e.ProbationEndDate)}, ${sqlEscape(e.ConfirmationDate)}, ${sqlEscape(e.ApplicationDate)}, ${sqlEscape(e.RecruitmentSource)}, ${sqlEscape(e.EmploymentType)}, ${sqlEscape(e.EmployeeCategory)}, ${e.DepartmentID}, ${e.PositionID}, ${e.DirectManagerID ?? 'NULL'}, ${sqlEscape(e.Branch)}, ${sqlEscape(e.WorkLocation)}, ${sqlEscape(e.HighestQualification)}, ${sqlEscape(e.Specialization)}, ${sqlEscape(e.Skills)}, ${sqlEscape(e.TerminationDate)}, ${sqlEscape(e.TerminationReason)}, ${sqlEscape(e.IsActive)}, ${sqlEscape(e.CreatedDate)}, ${sqlEscape(e.ModifiedDate)}, ${sqlEscape(e.Notes)});`);
  }
  for (const f of db.employeeFinancial) {
    lines.push(`INSERT INTO tblEmployeeFinancial (EmployeeID, BasicSalary, AnnualLeaveEntitlement, BankName, IBAN, PaymentMethod, CostCenter, HealthInsuranceNo) VALUES (${f.EmployeeID}, ${f.BasicSalary}, ${f.AnnualLeaveEntitlement}, ${sqlEscape(f.BankName)}, ${sqlEscape(f.IBAN)}, ${sqlEscape(f.PaymentMethod)}, ${sqlEscape(f.CostCenter)}, ${sqlEscape(f.HealthInsuranceNo)});`);
  }
  for (const c of db.employeeCompliance) {
    lines.push(`INSERT INTO tblEmployeeCompliance (EmployeeID, HealthInsuranceExpiry, ProfessionalLicenseNo, ProfessionalLicenseExpiry, DrivingLicenseNo, DrivingLicenseExpiry) VALUES (${c.EmployeeID}, ${sqlEscape(c.HealthInsuranceExpiry)}, ${sqlEscape(c.ProfessionalLicenseNo)}, ${sqlEscape(c.ProfessionalLicenseExpiry)}, ${sqlEscape(c.DrivingLicenseNo)}, ${sqlEscape(c.DrivingLicenseExpiry)});`);
  }
  for (const q of db.qualifications) {
    lines.push(`INSERT INTO tblQualifications (QualificationID, EmployeeID, Degree, Major, Institution, GraduationYear, Grade) VALUES (${q.QualificationID}, ${q.EmployeeID}, ${sqlEscape(q.Degree)}, ${sqlEscape(q.Major)}, ${sqlEscape(q.Institution)}, ${q.GraduationYear || 'NULL'}, ${sqlEscape(q.Grade)});`);
  }
  for (const ex of db.experience) {
    lines.push(`INSERT INTO tblExperience (ExperienceID, EmployeeID, CompanyName, JobTitle, StartDate, EndDate) VALUES (${ex.ExperienceID}, ${ex.EmployeeID}, ${sqlEscape(ex.CompanyName)}, ${sqlEscape(ex.JobTitle)}, ${sqlEscape(ex.StartDate)}, ${sqlEscape(ex.EndDate)});`);
  }
  for (const doc of db.documents) {
    lines.push(`INSERT INTO tblDocuments (DocumentID, EmployeeID, DocType, DocTitle, IssueDate, ExpiryDate, FileRef) VALUES (${doc.DocumentID}, ${doc.EmployeeID}, ${sqlEscape(doc.DocType)}, ${sqlEscape(doc.DocTitle)}, ${sqlEscape(doc.IssueDate)}, ${sqlEscape(doc.ExpiryDate)}, ${sqlEscape(doc.FileRef)});`);
  }
  for (const s of db.shifts) {
    lines.push(`INSERT INTO tblShifts (ShiftID, ShiftName, StartTime, EndTime, GraceMinutes, WorkHoursPerDay) VALUES (${s.ShiftID}, ${sqlEscape(s.ShiftName)}, ${sqlEscape(s.StartTime)}, ${sqlEscape(s.EndTime)}, ${s.GraceMinutes}, ${s.WorkHoursPerDay});`);
  }
  for (const lt of db.leaveTypes) {
    lines.push(`INSERT INTO tblLeaveTypes (LeaveTypeID, TypeName, DefaultDaysPerYear, IsPaid) VALUES (${lt.LeaveTypeID}, ${sqlEscape(lt.TypeName)}, ${lt.DefaultDaysPerYear}, ${sqlEscape(lt.IsPaid)});`);
  }
  for (const c of db.contracts) {
    lines.push(`INSERT INTO tblContracts (ContractID, EmployeeID, ContractNo, ContractType, StartDate, EndDate, BasicSalary, Status) VALUES (${c.ContractID}, ${c.EmployeeID}, ${sqlEscape(c.ContractNo)}, ${sqlEscape(c.ContractType)}, ${sqlEscape(c.StartDate)}, ${sqlEscape(c.EndDate)}, ${c.BasicSalary}, ${sqlEscape(c.Status)});`);
  }
  for (const a of db.allowances) {
    lines.push(`INSERT INTO tblAllowances (AllowanceID, EmployeeID, AllowanceType, Amount, IsFixed, EffectiveDate) VALUES (${a.AllowanceID}, ${a.EmployeeID}, ${sqlEscape(a.AllowanceType)}, ${a.Amount}, ${sqlEscape(a.IsFixed)}, ${sqlEscape(a.EffectiveDate)});`);
  }
  for (const att of db.attendance) {
    lines.push(`INSERT INTO tblAttendance (AttendanceID, EmployeeID, ShiftID, AttendanceDate, CheckIn, CheckOut, Status, LateMinutes, OvertimeHours) VALUES (${att.AttendanceID}, ${att.EmployeeID}, ${att.ShiftID}, ${sqlEscape(att.AttendanceDate)}, ${sqlEscape(att.CheckIn)}, ${sqlEscape(att.CheckOut)}, ${sqlEscape(att.Status)}, ${att.LateMinutes}, ${att.OvertimeHours});`);
  }
  for (const lv of db.leaveRequests) {
    lines.push(`INSERT INTO tblLeaves (LeaveID, EmployeeID, LeaveTypeID, StartDate, EndDate, DaysCount, Reason, Status, RequestDate, ApprovedBy, DecisionNotes, ReviewedAt) VALUES (${lv.LeaveID}, ${lv.EmployeeID}, ${lv.LeaveTypeID}, ${sqlEscape(lv.StartDate)}, ${sqlEscape(lv.EndDate)}, ${lv.DaysCount}, ${sqlEscape(lv.Reason || '')}, ${sqlEscape(lv.Status)}, ${sqlEscape(lv.RequestDate || '')}, ${sqlEscape(lv.ApprovedBy || '')}, ${sqlEscape(lv.DecisionNotes || '')}, ${sqlEscape(lv.ReviewedAt || '')});`);
  }
  for (const pm of db.permissions) {
    lines.push(`INSERT INTO tblPermissions (PermissionID, EmployeeID, PermissionDate, FromTime, ToTime, HoursCount, PermissionType, Reason, Status, ApprovedBy, DecisionNotes, ReviewedAt) VALUES (${pm.PermissionID}, ${pm.EmployeeID}, ${sqlEscape(pm.PermissionDate)}, ${sqlEscape(pm.FromTime)}, ${sqlEscape(pm.ToTime)}, ${pm.HoursCount}, ${sqlEscape(pm.PermissionType || '')}, ${sqlEscape(pm.Reason || '')}, ${sqlEscape(pm.Status)}, ${sqlEscape(pm.ApprovedBy || '')}, ${sqlEscape(pm.DecisionNotes || '')}, ${sqlEscape(pm.ReviewedAt || '')});`);
  }
  for (const ot of db.overtimeRequests ?? []) {
    lines.push(`INSERT INTO tblOvertimeRequests (OvertimeID, EmployeeID, OvertimeDate, FromTime, ToTime, HoursCount, Multiplier, Reason, Status, RequestDate, ApprovedBy, DecisionNotes, ReviewedAt) VALUES (${ot.OvertimeID}, ${ot.EmployeeID}, ${sqlEscape(ot.OvertimeDate)}, ${sqlEscape(ot.FromTime)}, ${sqlEscape(ot.ToTime)}, ${ot.HoursCount}, ${ot.Multiplier}, ${sqlEscape(ot.Reason || '')}, ${sqlEscape(ot.Status)}, ${sqlEscape(ot.RequestDate || '')}, ${sqlEscape(ot.ApprovedBy || '')}, ${sqlEscape(ot.DecisionNotes || '')}, ${sqlEscape(ot.ReviewedAt || '')});`);
  }
  for (const l of db.loans) {
    lines.push(`INSERT INTO tblLoans (LoanID, EmployeeID, TotalAmount, InstallmentsCount, MonthlyInstallment, PaidAmount, Status) VALUES (${l.LoanID}, ${l.EmployeeID}, ${l.TotalAmount}, ${l.InstallmentsCount}, ${l.MonthlyInstallment}, ${l.PaidAmount}, ${sqlEscape(l.Status)});`);
  }
  for (const b of db.bonuses) {
    lines.push(`INSERT INTO tblBonuses (BonusID, EmployeeID, Month, BonusType, Amount) VALUES (${b.BonusID}, ${b.EmployeeID}, ${sqlEscape(b.Month)}, ${sqlEscape(b.BonusType)}, ${b.Amount});`);
  }
  for (const p of db.penalties) {
    lines.push(`INSERT INTO tblPenalties (PenaltyID, EmployeeID, Month, PenaltyType, Amount) VALUES (${p.PenaltyID}, ${p.EmployeeID}, ${sqlEscape(p.Month)}, ${sqlEscape(p.PenaltyType)}, ${p.Amount});`);
  }
  for (const as of db.assets) {
    lines.push(`INSERT INTO tblAssets (AssetID, EmployeeID, AssetName, SerialNo, Status) VALUES (${as.AssetID}, ${as.EmployeeID}, ${sqlEscape(as.AssetName)}, ${sqlEscape(as.SerialNo)}, ${sqlEscape(as.Status)});`);
  }
  for (const ap of db.appraisals) {
    lines.push(`INSERT INTO tblAppraisals (AppraisalID, EmployeeID, Period, Score, Rating) VALUES (${ap.AppraisalID}, ${ap.EmployeeID}, ${sqlEscape(ap.Period)}, ${ap.Score}, ${sqlEscape(ap.Rating)});`);
  }
  for (const tr of db.training) {
    lines.push(`INSERT INTO tblTraining (TrainingID, EmployeeID, CourseTitle, Provider, Hours, Status) VALUES (${tr.TrainingID}, ${tr.EmployeeID}, ${sqlEscape(tr.CourseTitle)}, ${sqlEscape(tr.Provider)}, ${tr.Hours}, ${sqlEscape(tr.Status)});`);
  }
  for (const pr of db.payroll) {
    lines.push(`INSERT INTO tblPayrollDetails (PayrollDetailID, PayrollMonth, EmployeeID, BasicSalary, TotalAllowances, OvertimePay, TotalDeductions, LoanInstallment, NetSalary, Status) VALUES (${pr.PayrollDetailID}, ${sqlEscape(pr.PayrollMonth)}, ${pr.EmployeeID}, ${pr.BasicSalary}, ${pr.TotalAllowances}, ${pr.OvertimePay}, ${pr.TotalDeductions}, ${pr.LoanInstallment}, ${pr.NetSalary}, ${sqlEscape(pr.Status)});`);
  }
  for (const t of db.terminations) {
    lines.push(`INSERT INTO tblEndOfService (TerminationID, EmployeeID, TerminationDate, Reason, EOSAmount, FinalSettlement) VALUES (${t.TerminationID}, ${t.EmployeeID}, ${sqlEscape(t.TerminationDate)}, ${sqlEscape(t.Reason)}, ${t.EOSAmount}, ${t.FinalSettlement});`);
  }
  for (const au of db.auditLog.slice(0, 60)) {
    lines.push(`INSERT INTO tblAuditLog (Timestamp, UserName, Action, EntityTable, Details) VALUES (${sqlEscape(au.Timestamp)}, ${sqlEscape(au.UserName)}, ${sqlEscape(au.Action)}, ${sqlEscape(au.EntityTable)}, ${sqlEscape(`[${au.RecordRef}] ${au.Details}`)});`);
  }
  for (const acc of db.accounts ?? []) {
    lines.push(`INSERT INTO tblAccounts (AccountID, AccountCode, AccountName, ParentAccountID, AccountType, AccountNature, Level, IsPostable, OpeningBalance, Status, Notes) VALUES (${acc.AccountID}, ${sqlEscape(acc.AccountCode)}, ${sqlEscape(acc.AccountName)}, ${acc.ParentAccountID ?? 'NULL'}, ${sqlEscape(acc.AccountType)}, ${sqlEscape(acc.AccountNature)}, ${acc.Level}, ${sqlEscape(acc.IsPostable)}, ${acc.OpeningBalance}, ${sqlEscape(acc.Status)}, ${sqlEscape(acc.Notes || '')});`);
  }
  for (const je of db.journalEntries ?? []) {
    lines.push(`INSERT INTO tblJournalEntries (JournalID, JournalNo, JournalDate, EntryType, SourceModule, ReferenceNo, Description, Status, CreatedBy, ApprovedBy, PostedAt) VALUES (${je.JournalID}, ${sqlEscape(je.JournalNo)}, ${sqlEscape(je.JournalDate)}, ${sqlEscape(je.EntryType)}, ${sqlEscape(je.SourceModule || '')}, ${sqlEscape(je.ReferenceNo || '')}, ${sqlEscape(je.Description || '')}, ${sqlEscape(je.Status)}, ${sqlEscape(je.CreatedBy || '')}, ${sqlEscape(je.ApprovedBy || '')}, ${sqlEscape(je.PostedAt || '')});`);
    for (const ln of je.lines) {
      lines.push(`INSERT INTO tblJournalDetails (JournalDetailID, JournalID, AccountID, CostCenter, ProjectID, Debit, Credit, Memo) VALUES (${ln.JournalDetailID}, ${ln.JournalID}, ${ln.AccountID}, ${sqlEscape(ln.CostCenter || '')}, ${ln.ProjectID ?? 'NULL'}, ${ln.Debit}, ${ln.Credit}, ${sqlEscape(ln.Memo || '')});`);
    }
  }
  for (const v of db.vouchers ?? []) {
    lines.push(`INSERT INTO tblVouchers (VoucherID, VoucherNo, VoucherKind, VoucherDate, Counterparty, Amount, Currency, PaymentMethod, CashAccountID, OffsetAccountID, ProjectID, Status, PostedJournalID, Description) VALUES (${v.VoucherID}, ${sqlEscape(v.VoucherNo)}, ${sqlEscape(v.VoucherKind)}, ${sqlEscape(v.VoucherDate)}, ${sqlEscape(v.Counterparty)}, ${v.Amount}, ${sqlEscape(v.Currency || 'ر.س')}, ${sqlEscape(v.PaymentMethod || '')}, ${v.CashAccountID}, ${v.OffsetAccountID}, ${v.ProjectID ?? 'NULL'}, ${sqlEscape(v.Status)}, ${v.PostedJournalID ?? 'NULL'}, ${sqlEscape(v.Description || '')});`);
  }
  for (const s of db.suppliers ?? []) {
    lines.push(`INSERT INTO tblSuppliers (SupplierID, SupplierCode, SupplierName, Phone, Email, Address, TaxNo, ContactPerson, Status, Notes) VALUES (${s.SupplierID}, ${sqlEscape(s.SupplierCode)}, ${sqlEscape(s.SupplierName)}, ${sqlEscape(s.Phone || '')}, ${sqlEscape(s.Email || '')}, ${sqlEscape(s.Address || '')}, ${sqlEscape(s.TaxNo || '')}, ${sqlEscape(s.ContactPerson || '')}, ${sqlEscape(s.Status)}, ${sqlEscape(s.Notes || '')});`);
  }
  for (const po of db.purchaseOrders ?? []) {
    lines.push(`INSERT INTO tblPurchaseOrders (PurchaseID, PurchaseNo, OrderDate, SupplierID, ProjectID, CostCenter, Status, SubTotal, DiscountAmount, TaxRate, TaxAmount, NetTotal, InvoiceRef, PostedJournalID) VALUES (${po.PurchaseID}, ${sqlEscape(po.PurchaseNo)}, ${sqlEscape(po.OrderDate)}, ${po.SupplierID}, ${po.ProjectID ?? 'NULL'}, ${sqlEscape(po.CostCenter || '')}, ${sqlEscape(po.Status)}, ${po.SubTotal}, ${po.DiscountAmount}, ${po.TaxRate}, ${po.TaxAmount}, ${po.NetTotal}, ${sqlEscape(po.InvoiceRef || '')}, ${po.PostedJournalID ?? 'NULL'});`);
    for (const pl of po.lines) {
      lines.push(`INSERT INTO tblPurchaseDetails (PurchaseDetailID, PurchaseID, ItemID, Quantity, ReceivedQty, Unit, UnitPrice, LineTotal) VALUES (${pl.PurchaseDetailID}, ${pl.PurchaseID}, ${pl.ItemID}, ${pl.Quantity}, ${pl.ReceivedQty}, ${sqlEscape(pl.Unit || '')}, ${pl.UnitPrice}, ${pl.LineTotal});`);
    }
  }
  for (const wh of db.warehouses ?? []) {
    lines.push(`INSERT INTO tblWarehouses (WarehouseID, WarehouseCode, WarehouseName, Location, ManagerName, Status, Notes) VALUES (${wh.WarehouseID}, ${sqlEscape(wh.WarehouseCode)}, ${sqlEscape(wh.WarehouseName)}, ${sqlEscape(wh.Location || '')}, ${sqlEscape(wh.ManagerName || '')}, ${sqlEscape(wh.Status)}, ${sqlEscape(wh.Notes || '')});`);
  }
  for (const it of db.inventoryItems ?? []) {
    lines.push(`INSERT INTO tblInventoryItems (ItemID, ItemCode, ItemName, Category, Unit, MinQty, MaxQty, UnitCost, Status) VALUES (${it.ItemID}, ${sqlEscape(it.ItemCode)}, ${sqlEscape(it.ItemName)}, ${sqlEscape(it.Category || '')}, ${sqlEscape(it.Unit)}, ${it.MinQty}, ${it.MaxQty}, ${it.UnitCost}, ${sqlEscape(it.Status)});`);
  }
  for (const sm of db.stockMovements ?? []) {
    lines.push(`INSERT INTO tblStockMovements (MovementID, DocNo, DocDate, DocType, ItemID, Quantity, Unit, UnitCost, SourceWarehouseID, TargetWarehouseID, ProjectID, Status, Description) VALUES (${sm.MovementID}, ${sqlEscape(sm.DocNo)}, ${sqlEscape(sm.DocDate)}, ${sqlEscape(sm.DocType)}, ${sm.ItemID}, ${sm.Quantity}, ${sqlEscape(sm.Unit || '')}, ${sm.UnitCost}, ${sm.SourceWarehouseID ?? 'NULL'}, ${sm.TargetWarehouseID ?? 'NULL'}, ${sm.ProjectID ?? 'NULL'}, ${sqlEscape(sm.Status)}, ${sqlEscape(sm.Description || '')});`);
  }
  return lines;
}

function buildFormsPsJson(): string {
  const specs = getAccessFormSpecs();
  return specs
    .map((f) => {
      const fieldsArr = f.fields
        .map((fld) => `@{ Name = "${fld.name}"; Caption = "${psEscape(fld.caption)}"; Type = "${fld.controlType}" }`)
        .join(', ');
      const actionsArr = f.actions
        .map((a) => `@{ Label = "${psEscape(a.label)}"; Expr = "${psEscape(a.onClickExpr)}" }`)
        .join(', ');
      return `  @{ Name = "${f.name}"; Title = "${psEscape(f.arabicTitle)}"; Desc = "${psEscape(f.description)}"; Source = "${f.recordSource}"; Width = ${f.widthTwips}; Height = ${f.heightTwips}; Fields = @(${fieldsArr}); Actions = @(${actionsArr}) }`;
    })
    .join(',\r\n');
}

function buildReportsPsJson(): string {
  const specs = getAccessReportSpecs();
  return specs
    .map((r) => {
      const colsArr = r.columns
        .map((c) => `@{ Field = "${c.field}"; Caption = "${psEscape(c.caption)}"; Width = ${c.widthTwips}; Sum = ${c.sumInFooter ? '$true' : '$false'} }`)
        .join(', ');
      return `  @{ Name = "${r.name}"; Title = "${psEscape(r.arabicTitle)}"; Source = "${r.recordSource}"; Landscape = ${r.orientation === 'landscape' ? '$true' : '$false'}; Cols = @(${colsArr}) }`;
    })
    .join(',\r\n');
}

export function generatePowerShellAccessBuilder(db: HRDatabase): string {
  const ddlStatements = generateAccessSQL()
    .split(/;\s*\r?\n/)
    .map((s) => s.replace(/--.*$/gm, '').trim())
    .filter((s) => s.startsWith('CREATE TABLE') || s.startsWith('ALTER TABLE'));

  const queries = generateAccessQueries();
  const inserts = buildLiveInserts(db);
  const vbaMods = generateAccessVBAModules();
  const formSpecs = getAccessFormSpecs();
  const reportSpecs = getAccessReportSpecs();
  const s = db.settings;

  const decisionsComment = [
    '# - Decision 1: Option 2 (Normalized 1:1 split: tblEmployees, tblEmployeeFinancial, tblEmployeeCompliance)',
    '# - Decision 2: Rejected all country-specific fields (MotherName, Religion, MilitaryStatus, WorkPermit)',
    '# - Decision 3: Dropped optional fields (Phone, PersonalEmail, BankAccount, PlaceOfBirth, BloodType)',
    '# - Decision 4: Disabled rigid CHECK validation rules (flexible entry mode)',
  ].join('\r\n');

  const ddlBlock = ddlStatements.map((st) => `  "${psEscape(st.replace(/\r?\n/g, ' '))}"`).join(',\r\n');
  const insertBlock = inserts.map((st) => `  "${psEscape(st)}"`).join(',\r\n');
  const queryBlock = queries
    .map((q) => `  @{ Name = "${q.name}"; Sql = "${psEscape(q.sql.replace(/\r?\n/g, ' '))}" }`)
    .join(',\r\n');
  const captionBlock = SCHEMA_TABLES.flatMap((t) =>
    t.fields.map((f) => `  @{ Table = "${t.tableName}"; Field = "${f.name}"; Caption = "${psEscape(f.caption)}" }`)
  ).join(',\r\n');
  const relBlock = SCHEMA_RELATIONS.filter((r) => r.fromTable !== r.toTable)
    .map((r, i) => `  @{ Name = "REL_${i + 1}_${r.toTable}"; From = "${r.fromTable}"; FromF = "${r.fromField}"; To = "${r.toTable}"; ToF = "${r.toField}"; DelCascade = ${r.cascadeDelete ? '$true' : '$false'} }`)
    .join(',\r\n');
  const vbaBlock = vbaMods
    .map((m) => `  @{ Name = "${m.moduleName}"; Code = @'\r\n${m.code}\r\n'@ }`)
    .join(',\r\n');

  const formsBlock = buildFormsPsJson();
  const reportsBlock = buildReportsPsJson();

  return `<#
====================================================================
  LabHR_DB - Complete Microsoft Access Auto-Builder
  Generates: LabHR_DB.accdb with:
   - ${SCHEMA_TABLES.length} normalized schema tables + full tblSettings
   - ${inserts.length} live data rows across all HR modules
   - ${queries.length} saved SQL queries (KPIs, stats, reports, health check)
   - ${vbaMods.length} VBA modules (Payroll, Statistics, Doctor, Audit, Exports, UI)
   - ${formSpecs.length} native Arabic RTL Access Forms with wired buttons
   - ${reportSpecs.length} native Arabic RTL Access Reports with DSum totals
   - StartupForm = frmMainDashboard (auto-opens on launch)
  Usage: Double-click Run_Build_Access.bat (Windows + MS Access)
====================================================================
${decisionsComment}
#>

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DbPath = Join-Path $ScriptDir "LabHR_DB.accdb"

Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "  LabHR_DB - Full Microsoft Access Auto-Builder" -ForegroundColor Cyan
Write-Host "=========================================================" -ForegroundColor Cyan

if (Test-Path $DbPath) {
  $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
  $backup = Join-Path $ScriptDir "LabHR_DB_old_$stamp.accdb"
  Move-Item $DbPath $backup -Force
  Write-Host "Existing DB backed up to: $backup" -ForegroundColor Yellow
}

try {
  $access = New-Object -ComObject Access.Application
} catch {
  Write-Error "Microsoft Access is not installed or COM automation is unavailable on this computer."
  exit 1
}

$access.Visible = $false
$access.NewCurrentDatabase($DbPath)
$daoDb = $access.CurrentDb()

# Color constants (Access BGR LONG format)
$C_NAVY  = 0x2A170F  # #0F172A
$C_TEAL  = 0x6E760F  # #0F766E
$C_BG    = 0xF9F6F4  # #F4F6F9
$C_WHITE = 0xFFFFFF  # #FFFFFF
$C_SLATE = 0x475569
$C_MUTED = 0x8B7464  # #64748B
$C_BORDER= 0xE1D5CB  # #CBD5E1
$C_SOFT  = 0xFBF6F0  # Soft tint

Write-Host "1/8 Creating ${SCHEMA_TABLES.length} tables (Decisions 1-4 compliant)..." -ForegroundColor Green
$ddlList = @(
${ddlBlock}
)
foreach ($stmt in $ddlList) {
  try { $daoDb.Execute($stmt, 128) } catch { Write-Warning "DDL notice: $($_.Exception.Message)" }
}

Write-Host "2/8 Applying Arabic field captions..." -ForegroundColor Green
$captions = @(
${captionBlock}
)
foreach ($cap in $captions) {
  try {
    $fld = $daoDb.TableDefs($cap.Table).Fields($cap.Field)
    $prop = $fld.CreateProperty("Caption", 10, $cap.Caption)
    $fld.Properties.Append($prop)
  } catch {}
}

Write-Host "3/8 Creating full tblSettings with live formula configuration..." -ForegroundColor Green
try {
  $daoDb.Execute("CREATE TABLE tblSettings (SettingID AUTOINCREMENT PRIMARY KEY, CompanyName TEXT(150), CompanySubtitle TEXT(150), CommercialReg TEXT(60), CompanyAddress TEXT(200), CompanyPhone TEXT(40), CompanyEmail TEXT(100), Currency TEXT(20), WorkingDaysPerMonth SHORT, WorkingHoursPerDay SINGLE, OvertimeRate SINGLE, AbsenceDeductionFactor SINGLE, LateDeductionFactor SINGLE, EosFirst5YearsRate SINGLE, EosAfter5YearsRate SINGLE, DefaultAnnualLeaveDays SHORT, ComplianceAlertDays SHORT, ActivePayrollMonth TEXT(7), DefaultAdminName TEXT(80), ReportFooterText TEXT(200), FlexibleEntryMode YESNO, ConfirmBeforeDelete YESNO)", 128)
  $daoDb.Execute("INSERT INTO tblSettings (CompanyName, CompanySubtitle, CommercialReg, CompanyAddress, CompanyPhone, CompanyEmail, Currency, WorkingDaysPerMonth, WorkingHoursPerDay, OvertimeRate, AbsenceDeductionFactor, LateDeductionFactor, EosFirst5YearsRate, EosAfter5YearsRate, DefaultAnnualLeaveDays, ComplianceAlertDays, ActivePayrollMonth, DefaultAdminName, ReportFooterText, FlexibleEntryMode, ConfirmBeforeDelete) VALUES (${sqlEscape(s.CompanyName)}, ${sqlEscape(s.CompanySubtitle ?? '')}, ${sqlEscape(s.CommercialReg ?? '')}, ${sqlEscape(s.CompanyAddress ?? '')}, ${sqlEscape(s.CompanyPhone ?? '')}, ${sqlEscape(s.CompanyEmail ?? '')}, ${sqlEscape(s.Currency)}, ${s.WorkingDaysPerMonth}, ${s.WorkingHoursPerDay}, ${s.OvertimeRate}, ${s.AbsenceDeductionFactor ?? 1}, ${s.LateDeductionFactor ?? 1}, ${s.EosFirst5YearsRate ?? 0.5}, ${s.EosAfter5YearsRate ?? 1}, ${s.DefaultAnnualLeaveDays}, ${s.ComplianceAlertDays}, ${sqlEscape(s.ActivePayrollMonth)}, ${sqlEscape(s.DefaultAdminName ?? 'مدير الموارد البشرية')}, ${sqlEscape(s.ReportFooterText ?? 'تقرير صادر آلياً من نظام شؤون أفراد المعمل')}, ${s.FlexibleEntryMode === false ? 'False' : 'True'}, ${s.ConfirmBeforeDelete === false ? 'False' : 'True'})", 128)
} catch { Write-Warning "Settings notice: $($_.Exception.Message)" }

Write-Host "4/8 Enforcing relational integrity (1:1 & 1:N)..." -ForegroundColor Green
$relations = @(
${relBlock}
)
foreach ($r in $relations) {
  try {
    $attrs = 2
    if ($r.DelCascade) { $attrs = 2 + 4096 }
    $rel = $daoDb.CreateRelation($r.Name, $r.From, $r.To, $attrs)
    $fld = $rel.CreateField($r.FromF)
    $fld.ForeignName = $r.ToF
    $rel.Fields.Append($fld)
    $daoDb.Relations.Append($rel)
  } catch {}
}

Write-Host "5/8 Importing ${inserts.length} live data rows..." -ForegroundColor Green
$inserts = @(
${insertBlock}
)
$okRows = 0
foreach ($ins in $inserts) {
  try { $daoDb.Execute($ins, 128); $okRows++ } catch {}
}
Write-Host "   Imported $okRows / $($inserts.Count) rows." -ForegroundColor Gray

Write-Host "6/8 Creating ${queries.length} saved Access SQL Queries & ${vbaMods.length} VBA Modules..." -ForegroundColor Green
$queries = @(
${queryBlock}
)
foreach ($q in $queries) {
  try { $daoDb.CreateQueryDef($q.Name, $q.Sql) | Out-Null } catch { Write-Warning "Query $($q.Name): $($_.Exception.Message)" }
}

$vbaModules = @(
${vbaBlock}
)
foreach ($m in $vbaModules) {
  try {
    $mod = $access.VBE.ActiveVBProject.VBComponents.Add(1)
    $mod.Name = $m.Name
    $mod.CodeModule.AddFromString($m.Code)
  } catch {
    $outBas = Join-Path $ScriptDir "$($m.Name).bas"
    Set-Content -Path $outBas -Value $m.Code -Encoding UTF8
    Write-Warning "Saved $($m.Name).bas (enable Trust Access to VBA Project Object Model for auto-import)."
  }
}

Write-Host "7/8 Building ${formSpecs.length} native Arabic RTL Access Forms..." -ForegroundColor Green
$formSpecs = @(
${formsBlock}
)

foreach ($fs in $formSpecs) {
  try {
    $frm = $access.CreateForm()
    $tmpName = $frm.Name
    $frm.Caption = $fs.Title
    $frm.Width = $fs.Width
    try { $frm.Orientation = 1 } catch {}
    $frm.AutoCenter = $true
    $frm.Section(0).BackColor = $C_BG
    $frm.Section(0).Height = $fs.Height
    if ($fs.Source -ne "") {
      $frm.RecordSource = $fs.Source
      $frm.NavigationButtons = $true
      $frm.RecordSelectors = $true
    } else {
      $frm.NavigationButtons = $false
      $frm.RecordSelectors = $false
    }

    # Top Header Banner
    $hdr = $access.CreateControl($tmpName, 101, 0, "", "", 0, 0, $fs.Width, 980)
    $hdr.BackColor = $C_NAVY; $hdr.BackStyle = 1; $hdr.BorderStyle = 0

    $lblT = $access.CreateControl($tmpName, 100, 0, "", "", 2300, 140, $fs.Width - 2550, 420)
    $lblT.Caption = $fs.Title; $lblT.ForeColor = $C_WHITE; $lblT.FontSize = 16; $lblT.FontBold = $true
    $lblT.FontName = "Tahoma"; $lblT.TextAlign = 3

    $lblS = $access.CreateControl($tmpName, 100, 0, "", "", 2300, 560, $fs.Width - 2550, 320)
    $lblS.Caption = $fs.Desc; $lblS.ForeColor = $C_BORDER; $lblS.FontSize = 9; $lblS.FontName = "Tahoma"; $lblS.TextAlign = 3

    if ($fs.Name -ne "frmMainDashboard") {
      $btnHome = $access.CreateControl($tmpName, 104, 0, "", "", 250, 260, 1850, 460)
      $btnHome.Caption = "الشاشة الرئيسية"; $btnHome.FontName = "Tahoma"; $btnHome.FontSize = 9; $btnHome.FontBold = $true
      $btnHome.OnClick = '=OpenSafeForm("frmMainDashboard")'
    }

    if ($fs.Name -eq "frmMainDashboard") {
      # 8 Live KPI Statistical Cards on Dashboard
      $kpis = @(
        @{ T = "الموظفون النشطون"; E = "=GetActiveEmployeesCount()"; Sub = "سجل نشط فعلي" },
        @{ T = "إجمالي صافي الرواتب"; E = "=Format(GetMonthlyNetPayroll(),'#,##0')"; Sub = "مجموع المسيرات" },
        @{ T = "متوسط الراتب الأساسي"; E = "=Format(GetAverageBasicSalary(),'#,##0')"; Sub = "من tblEmployeeFinancial" },
        @{ T = "نسبة الالتزام بالدوام"; E = "=Format(GetPunctualityRate(),'0.0') & '%'"; Sub = "حضور في الوقت" },
        @{ T = "الطلبات المعلقة"; E = "=GetPendingApprovalsCount()"; Sub = "إجازات ومأذونيات" },
        @{ T = "رصيد السلف المتبقي"; E = "=Format(GetTotalLoanBalance(),'#,##0')"; Sub = "سلف نشطة" },
        @{ T = "تنبيهات الوثائق"; E = "=GetExpiringAlertsCount()"; Sub = "تنتهي خلال نافذة التنبيه" },
        @{ T = "متوسط تقييم الأداء"; E = "=Format(GetAverageAppraisalScore(),'0.0') & '/100'"; Sub = "من أصل 100 درجة" }
      )
      $cardW = 3650; $cardH = 1400; $gapX = 280; $gapY = 260
      for ($i = 0; $i -lt $kpis.Count; $i++) {
        $col = $i % 4; $row = [math]::Floor($i / 4)
        $x = 400 + ((3 - $col) * ($cardW + $gapX))
        $y = 1320 + ($row * ($cardH + $gapY))
        $rect = $access.CreateControl($tmpName, 101, 0, "", "", $x, $y, $cardW, $cardH)
        $rect.BackColor = $C_WHITE; $rect.BackStyle = 1; $rect.BorderColor = $C_BORDER
        $bar = $access.CreateControl($tmpName, 101, 0, "", "", $x + $cardW - 80, $y, 80, $cardH)
        $bar.BackColor = $C_TEAL; $bar.BackStyle = 1; $bar.BorderStyle = 0
        $kl = $access.CreateControl($tmpName, 100, 0, "", "", $x + 160, $y + 160, $cardW - 380, 300)
        $kl.Caption = $kpis[$i].T; $kl.FontName = "Tahoma"; $kl.FontSize = 9; $kl.ForeColor = $C_MUTED; $kl.TextAlign = 3
        $kv = $access.CreateControl($tmpName, 109, 0, "", $kpis[$i].E, $x + 160, $y + 470, $cardW - 380, 520)
        $kv.FontName = "Tahoma"; $kv.FontSize = 18; $kv.FontBold = $true; $kv.ForeColor = $C_NAVY
        $kv.BackStyle = 0; $kv.BorderStyle = 0; $kv.Locked = $true; $kv.TextAlign = 3
        $ks = $access.CreateControl($tmpName, 100, 0, "", "", $x + 160, $y + 1010, $cardW - 380, 260)
        $ks.Caption = $kpis[$i].Sub; $ks.FontName = "Tahoma"; $ks.FontSize = 8; $ks.ForeColor = $C_TEAL; $ks.TextAlign = 3
      }
      $secLbl = $access.CreateControl($tmpName, 100, 0, "", "", 400, 4680, $fs.Width - 800, 340)
      $secLbl.Caption = "لوحة التنقل السريع إلى كافة الواجهات والعمليات الحسابية والتقارير:"; $secLbl.FontName = "Tahoma"; $secLbl.FontSize = 11; $secLbl.FontBold = $true; $secLbl.ForeColor = $C_NAVY; $secLbl.TextAlign = 3
      $btnW = 3650; $btnH = 680
      for ($j = 0; $j -lt $fs.Actions.Count; $j++) {
        $col = $j % 4; $row = [math]::Floor($j / 4)
        $x = 400 + ((3 - $col) * ($btnW + $gapX))
        $y = 5150 + ($row * ($btnH + 220))
        $btn = $access.CreateControl($tmpName, 104, 0, "", "", $x, $y, $btnW, $btnH)
        $btn.Caption = $fs.Actions[$j].Label; $btn.FontName = "Tahoma"; $btn.FontSize = 10; $btn.FontBold = $true
        $btn.OnClick = $fs.Actions[$j].Expr
      }
    } else {
      # Standard Data Form (2-column RTL grid)
      $colW = 6800; $rowH = 540; $startY = 1280
      for ($i = 0; $i -lt $fs.Fields.Count; $i++) {
        $fld = $fs.Fields[$i]
        $col = $i % 2; $row = [math]::Floor($i / 2)
        $x = 500 + ((1 - $col) * ($colW + 400))
        $y = $startY + ($row * $rowH)
        $lbl = $access.CreateControl($tmpName, 100, 0, "", "", $x + 4100, $y + 60, 2600, 360)
        $lbl.Caption = $fld.Caption; $lbl.FontName = "Tahoma"; $lbl.FontSize = 9; $lbl.FontBold = $true; $lbl.ForeColor = $C_NAVY; $lbl.TextAlign = 3
        if ($fld.Type -eq "checkbox") {
          $ctl = $access.CreateControl($tmpName, 106, 0, "", $fld.Name, $x + 3650, $y + 80, 350, 320)
        } else {
          $ctl = $access.CreateControl($tmpName, 109, 0, "", $fld.Name, $x, $y + 40, 3980, 380)
          $ctl.FontName = "Tahoma"; $ctl.FontSize = 9; $ctl.TextAlign = 3; $ctl.BorderColor = $C_BORDER
        }
      }
      $actY = $startY + ([math]::Ceiling($fs.Fields.Count / 2) * $rowH) + 320
      $abW = 3100; $abGap = 240
      for ($j = 0; $j -lt $fs.Actions.Count; $j++) {
        $col = $j % 4; $row = [math]::Floor($j / 4)
        $ax = 500 + ((3 - $col) * ($abW + $abGap))
        $ay = $actY + ($row * 640)
        $ab = $access.CreateControl($tmpName, 104, 0, "", "", $ax, $ay, $abW, 500)
        $ab.Caption = $fs.Actions[$j].Label; $ab.FontName = "Tahoma"; $ab.FontSize = 9; $ab.FontBold = $true
        $ab.OnClick = $fs.Actions[$j].Expr
      }
    }

    $access.DoCmd.Save(2, $tmpName)
    $access.DoCmd.Close(2, $tmpName, 1)
    $access.DoCmd.Rename($fs.Name, 2, $tmpName)
  } catch {
    Write-Warning "Form $($fs.Name): $($_.Exception.Message)"
    try { $access.DoCmd.Close(2, $tmpName, 2) } catch {}
  }
}

Write-Host "8/8 Building ${reportSpecs.length} native Arabic RTL Access Reports & Startup settings..." -ForegroundColor Green
$reportSpecs = @(
${reportsBlock}
)

foreach ($rs in $reportSpecs) {
  try {
    $rpt = $access.CreateReport()
    $tmpR = $rpt.Name
    $rpt.Caption = $rs.Title
    $rpt.RecordSource = $rs.Source
    try { $rpt.Orientation = 1 } catch {}
    $totalW = 0
    foreach ($c in $rs.Cols) { $totalW += $c.Width }
    if ($totalW -lt 13200) { $totalW = 13200 }
    $rpt.Width = $totalW + 400
    try { $rpt.Printer.Orientation = $(if ($rs.Landscape) { 2 } else { 1 }) } catch {}
    $rpt.Section(3).Height = 1320
    $rpt.Section(0).Height = 400
    $rpt.Section(4).Height = 620

    # Report Title Banner (Page Header Section 3)
    $rb = $access.CreateReportControl($tmpR, 101, 3, "", "", 0, 0, $rpt.Width, 720)
    $rb.BackColor = $C_NAVY; $rb.BackStyle = 1; $rb.BorderStyle = 0
    $rt = $access.CreateReportControl($tmpR, 100, 3, "", "", 200, 120, $rpt.Width - 400, 440)
    $rt.Caption = "${psEscape(s.CompanyName)} — " + $rs.Title
    $rt.ForeColor = $C_WHITE; $rt.FontName = "Tahoma"; $rt.FontSize = 13; $rt.FontBold = $true; $rt.TextAlign = 3

    # Column Headers & Detail Controls (RTL right-to-left placement)
    $curRight = $rpt.Width - 200
    foreach ($c in $rs.Cols) {
      $left = $curRight - $c.Width
      $hl = $access.CreateReportControl($tmpR, 100, 3, "", "", $left, 820, $c.Width - 60, 420)
      $hl.Caption = $c.Caption; $hl.BackColor = $C_BG; $hl.BackStyle = 1; $hl.BorderColor = $C_BORDER
      $hl.FontName = "Tahoma"; $hl.FontSize = 9; $hl.FontBold = $true; $hl.ForeColor = $C_NAVY; $hl.TextAlign = 2

      $dt = $access.CreateReportControl($tmpR, 109, 0, "", $c.Field, $left, 40, $c.Width - 60, 320)
      $dt.FontName = "Tahoma"; $dt.FontSize = 9; $dt.BorderStyle = 0; $dt.TextAlign = 2

      if ($c.Sum) {
        $ft = $access.CreateReportControl($tmpR, 109, 4, "", "=Nz(DSum('" + $c.Field + "','" + $rs.Source + "'),0)", $left, 100, $c.Width - 60, 360)
        $ft.FontName = "Tahoma"; $ft.FontSize = 9; $ft.FontBold = $true; $ft.ForeColor = $C_TEAL; $ft.TextAlign = 2
        $ft.BackColor = $C_BG; $ft.BackStyle = 1
      }
      $curRight = $left
    }

    $pf = $access.CreateReportControl($tmpR, 109, 4, "", "='صفحة ' & [Page] & ' من ' & [Pages] & '  |  عدد السجلات: ' & DCount('*','" + $rs.Source + "')", 200, 120, 6200, 340)
    $pf.FontName = "Tahoma"; $pf.FontSize = 8; $pf.ForeColor = $C_MUTED; $pf.BorderStyle = 0; $pf.BackStyle = 0

    $access.DoCmd.Save(3, $tmpR)
    $access.DoCmd.Close(3, $tmpR, 1)
    $access.DoCmd.Rename($rs.Name, 3, $tmpR)
  } catch {
    Write-Warning "Report $($rs.Name): $($_.Exception.Message)"
    try { $access.DoCmd.Close(3, $tmpR, 2) } catch {}
  }
}

# Set Startup Form & Application Title
try {
  $pTitle = $daoDb.CreateProperty("AppTitle", 10, "نظام شؤون أفراد المعمل")
  $daoDb.Properties.Append($pTitle)
} catch {}
try {
  $pStart = $daoDb.CreateProperty("StartUpForm", 10, "frmMainDashboard")
  $daoDb.Properties.Append($pStart)
} catch {}

Write-Host "=========================================================" -ForegroundColor Green
Write-Host "  SUCCESS! LabHR_DB.accdb is completely built!" -ForegroundColor Green
Write-Host "  Tables: ${SCHEMA_TABLES.length + 1} | Queries: ${queries.length} | VBA: ${vbaMods.length} | Forms: ${formSpecs.length} | Reports: ${reportSpecs.length}" -ForegroundColor White
Write-Host "=========================================================" -ForegroundColor Green

$access.Visible = $true
$access.UserControl = $true
try { $access.DoCmd.OpenForm("frmMainDashboard") } catch {}
`;
}

export function getExportableTableRows(db: HRDatabase, tableName: string): { headers: string[]; rows: Array<Array<string | number | boolean>> } | null {
  const map: Record<string, unknown[]> = {
    tblDepartments: db.departments,
    tblPositions: db.positions,
    tblEmployees: db.employees.map(({ Photo: _p, ...rest }) => rest),
    tblEmployeeFinancial: db.employeeFinancial,
    tblEmployeeCompliance: db.employeeCompliance,
    tblQualifications: db.qualifications,
    tblExperience: db.experience,
    tblDocuments: db.documents,
    tblContracts: db.contracts,
    tblAllowances: db.allowances,
    tblShifts: db.shifts,
    tblAttendance: db.attendance,
    tblLeaveTypes: db.leaveTypes,
    tblLeaves: db.leaveRequests,
    tblPermissions: db.permissions,
    tblOvertimeRequests: db.overtimeRequests ?? [],
    tblPayrollDetails: db.payroll,
    tblLoans: db.loans,
    tblBonuses: db.bonuses,
    tblPenalties: db.penalties,
    tblAssets: db.assets,
    tblAppraisals: db.appraisals,
    tblTraining: db.training,
    tblEndOfService: db.terminations,
    tblAuditLog: db.auditLog,
    tblProjects: db.projects ?? [],
    tblSites: db.sites ?? [],
    tblWorkCycles: db.workCycles ?? [],
    tblLabMoves: db.labMoves ?? [],
    tblHolidays: db.holidays ?? [],
    tblCareRecords: db.careRecords ?? [],
    tblNumberSeries: db.numberSeries ?? [],
    tblUsers: db.users ?? [],
    tblDeductionTypes: db.deductionTypes ?? [],
    tblDeductions: db.deductions ?? [],
    tblCatalogs: Object.entries(db.catalogs ?? {}).flatMap(([key, items]) =>
      ((items ?? []) as Array<{
        id: number;
        name: string;
        code?: string;
        salaryEffect?: string;
        isActive: boolean;
        notes?: string;
      }>).map((item) => ({
        CatalogKey: key,
        ItemID: item.id,
        ItemName: item.name,
        ItemCode: item.code ?? '',
        SalaryEffect: item.salaryEffect ?? 'none',
        IsActive: item.isActive,
        Notes: item.notes ?? '',
      }))
    ),
    // جداول وحدات ERP (الأقسام 15–18)
    tblAccounts: db.accounts ?? [],
    tblJournalEntries: (db.journalEntries ?? []).map(({ lines: _l, ...rest }) => rest),
    tblJournalDetails: (db.journalEntries ?? []).flatMap((je) => je.lines),
    tblVouchers: db.vouchers ?? [],
    tblSuppliers: db.suppliers ?? [],
    tblPurchaseOrders: (db.purchaseOrders ?? []).map(({ lines: _l, ...rest }) => rest),
    tblPurchaseDetails: (db.purchaseOrders ?? []).flatMap((po) => po.lines),
    tblWarehouses: db.warehouses ?? [],
    tblInventoryItems: db.inventoryItems ?? [],
    tblStockMovements: db.stockMovements ?? [],
  };
  const arr = map[tableName];
  if (!arr) return null;
  if (arr.length === 0) {
    // Keep the canonical field list even when the user has not entered rows.
    // This lets Access sync clear deleted records and preserve every empty table.
    const definition = SCHEMA_TABLES.find((table) => table.tableName === tableName);
    return { headers: definition?.fields.map((field) => field.name) ?? [], rows: [] };
  }
  const headers = Object.keys(arr[0] as Record<string, unknown>);
  const rows = arr.map((item) =>
    headers.map((h) => {
      const val = (item as Record<string, unknown>)[h];
      if (val === null || val === undefined) return '';
      if (typeof val === 'boolean' || typeof val === 'number' || typeof val === 'string') return val;
      return String(val);
    })
  );
  return { headers, rows };
}
