export interface AccessFormSpec {
  name: string;
  arabicTitle: string;
  recordSource: string;
  description: string;
  category: 'رئيسية' | 'تشغيلية' | 'مالية' | 'إدارية';
  widthTwips: number;
  heightTwips: number;
  fields: Array<{ name: string; caption: string; controlType: 'textbox' | 'checkbox' | 'combo' | 'memo' }>;
  actions: Array<{ label: string; onClickExpr: string }>;
}

export interface AccessReportSpec {
  name: string;
  arabicTitle: string;
  recordSource: string;
  description: string;
  orientation: 'landscape' | 'portrait';
  columns: Array<{ field: string; caption: string; widthTwips: number; sumInFooter?: boolean }>;
}

export function getAccessFormSpecs(): AccessFormSpec[] {
  return [
    {
      name: 'frmMainDashboard',
      arabicTitle: 'الشاشة الرئيسية ولوحة القيادة التنفيذية',
      recordSource: '',
      description: 'واجهة البدء التلقائية (Startup Form) مع بطاقات إحصائية حية وأزرار تنقل لكل الوحدات.',
      category: 'رئيسية',
      widthTwips: 16200,
      heightTwips: 9600,
      fields: [],
      actions: [
        { label: 'ملفات الموظفين (1:1)', onClickExpr: '=OpenSafeForm("frmEmployees")' },
        { label: 'الإدارات والمناصب', onClickExpr: '=OpenSafeForm("frmDepartments")' },
        { label: 'الحضور والانصراف', onClickExpr: '=OpenSafeForm("frmAttendance")' },
        { label: 'الإجازات والمأذونيات', onClickExpr: '=OpenSafeForm("frmLeaves")' },
        { label: 'مسير الرواتب والاحتساب', onClickExpr: '=OpenSafeForm("frmPayroll")' },
        { label: 'السلف والمكافآت والجزاءات', onClickExpr: '=OpenSafeForm("frmLoans")' },
        { label: 'العقود والبدلات والعهد', onClickExpr: '=OpenSafeForm("frmContractsAssets")' },
        { label: 'نهاية الخدمة والتسويات', onClickExpr: '=OpenSafeForm("frmEndOfService")' },
        { label: 'الإعدادات العامة للنظام', onClickExpr: '=OpenSafeForm("frmSettings")' },
        { label: 'فحص وإصلاح البيانات', onClickExpr: '=RunFullHealthCheck()' },
        { label: 'نسخ احتياطي فوري', onClickExpr: '=CreateAutoBackup()' },
        { label: 'التقرير التنفيذي PDF', onClickExpr: '=ExportReportToPDF("rptExecutiveKPI")' },
      ],
    },
    {
      name: 'frmEmployees',
      arabicTitle: 'إدارة ملفات الموظفين الشاملة (1:1)',
      recordSource: 'tblEmployees',
      description: 'شاشة الإدخال والتعديل المرن لجميع بيانات الموظف الأساسية مع أزرار مزامنة المالي والامتثال.',
      category: 'تشغيلية',
      widthTwips: 15600,
      heightTwips: 9200,
      fields: [
        { name: 'EmployeeCode', caption: 'الرقم الوظيفي', controlType: 'textbox' },
        { name: 'FingerprintID', caption: 'رقم البصمة', controlType: 'textbox' },
        { name: 'FullName', caption: 'الاسم الكامل', controlType: 'textbox' },
        { name: 'Status', caption: 'الحالة الوظيفية', controlType: 'textbox' },
        { name: 'NationalID', caption: 'رقم الهوية', controlType: 'textbox' },
        { name: 'IDExpiryDate', caption: 'انتهاء الهوية', controlType: 'textbox' },
        { name: 'Nationality', caption: 'الجنسية', controlType: 'textbox' },
        { name: 'Gender', caption: 'الجنس', controlType: 'textbox' },
        { name: 'Mobile', caption: 'رقم الجوال', controlType: 'textbox' },
        { name: 'WorkEmail', caption: 'البريد الوظيفي', controlType: 'textbox' },
        { name: 'HireDate', caption: 'تاريخ التعيين', controlType: 'textbox' },
        { name: 'EmploymentType', caption: 'نوع التوظيف', controlType: 'textbox' },
        { name: 'DepartmentID', caption: 'رقم الإدارة', controlType: 'textbox' },
        { name: 'PositionID', caption: 'رقم المنصب', controlType: 'textbox' },
        { name: 'Branch', caption: 'الفرع', controlType: 'textbox' },
        { name: 'HighestQualification', caption: 'المؤهل العلمي', controlType: 'textbox' },
        { name: 'IsActive', caption: 'سجل نشط', controlType: 'checkbox' },
        { name: 'Notes', caption: 'ملاحظات', controlType: 'memo' },
      ],
      actions: [
        { label: 'البيانات المالية (1:1)', onClickExpr: '=OpenSafeForm("frmEmployeeFinancial")' },
        { label: 'بيانات الامتثال (1:1)', onClickExpr: '=OpenSafeForm("frmEmployeeCompliance")' },
        { label: 'دليل الموظفين (تقرير)', onClickExpr: '=OpenSafeReport("rptEmployeesDirectory")' },
        { label: 'تصدير Excel', onClickExpr: '=ExportQueryToExcel("qryEmployeesFull")' },
      ],
    },
    {
      name: 'frmEmployeeFinancial',
      arabicTitle: 'البيانات المالية والبنكية للموظف (1:1)',
      recordSource: 'tblEmployeeFinancial',
      description: 'جدول مالي مستقل بعلاقة 1:1 (القرار 1 = 2) بدون حقل BankAccount (القرار 3) وبإدخال مرن (القرار 4).',
      category: 'مالية',
      widthTwips: 13200,
      heightTwips: 7600,
      fields: [
        { name: 'EmployeeID', caption: 'رقم الموظف (PK/FK)', controlType: 'textbox' },
        { name: 'BasicSalary', caption: 'الراتب الأساسي', controlType: 'textbox' },
        { name: 'AnnualLeaveEntitlement', caption: 'رصيد الإجازة السنوي', controlType: 'textbox' },
        { name: 'BankName', caption: 'اسم البنك', controlType: 'textbox' },
        { name: 'IBAN', caption: 'رقم الآيبان IBAN', controlType: 'textbox' },
        { name: 'PaymentMethod', caption: 'طريقة الصرف', controlType: 'textbox' },
        { name: 'CostCenter', caption: 'مركز التكلفة', controlType: 'textbox' },
        { name: 'HealthInsuranceNo', caption: 'رقم التأمين الصحي', controlType: 'textbox' },
      ],
      actions: [
        { label: 'ملف الموظف الأساسي', onClickExpr: '=OpenSafeForm("frmEmployees")' },
        { label: 'تكلفة الإدارات (تقرير)', onClickExpr: '=OpenSafeReport("rptDepartmentCosts")' },
      ],
    },
    {
      name: 'frmEmployeeCompliance',
      arabicTitle: 'الامتثال والتأمين الصحي والرخص (1:1)',
      recordSource: 'tblEmployeeCompliance',
      description: 'متابعة تواريخ انتهاء التأمين الصحي والرخص المهنية والقيادة (مستبعد منه حقول القرار 2).',
      category: 'تشغيلية',
      widthTwips: 13200,
      heightTwips: 7200,
      fields: [
        { name: 'EmployeeID', caption: 'رقم الموظف (PK/FK)', controlType: 'textbox' },
        { name: 'HealthInsuranceExpiry', caption: 'انتهاء التأمين الصحي', controlType: 'textbox' },
        { name: 'ProfessionalLicenseNo', caption: 'رقم الرخصة المهنية', controlType: 'textbox' },
        { name: 'ProfessionalLicenseExpiry', caption: 'انتهاء الرخصة المهنية', controlType: 'textbox' },
        { name: 'DrivingLicenseNo', caption: 'رقم رخصة القيادة', controlType: 'textbox' },
        { name: 'DrivingLicenseExpiry', caption: 'انتهاء رخصة القيادة', controlType: 'textbox' },
      ],
      actions: [
        { label: 'تقرير التنبيهات الحرجة', onClickExpr: '=OpenSafeReport("rptExpiringDocuments")' },
        { label: 'ملف الموظف الأساسي', onClickExpr: '=OpenSafeForm("frmEmployees")' },
      ],
    },
    {
      name: 'frmDepartments',
      arabicTitle: 'الهيكل التنظيمي والإدارات والمناصب',
      recordSource: 'tblDepartments',
      description: 'إدارة الإدارات والأقسام والفروع والمواقع مع تكلفة كل إدارة.',
      category: 'إدارية',
      widthTwips: 13800,
      heightTwips: 7800,
      fields: [
        { name: 'DepartmentCode', caption: 'رمز الإدارة', controlType: 'textbox' },
        { name: 'DepartmentName', caption: 'اسم الإدارة', controlType: 'textbox' },
        { name: 'ParentDepartmentID', caption: 'الإدارة الأم', controlType: 'textbox' },
        { name: 'ManagerID', caption: 'رقم المدير', controlType: 'textbox' },
        { name: 'Location', caption: 'الموقع / الفرع', controlType: 'textbox' },
        { name: 'Notes', caption: 'ملاحظات', controlType: 'memo' },
      ],
      actions: [
        { label: 'تكاليف الإدارات (تقرير)', onClickExpr: '=OpenSafeReport("rptDepartmentCosts")' },
        { label: 'تصدير تكلفة الإدارات Excel', onClickExpr: '=ExportQueryToExcel("qryDepartmentCosts")' },
      ],
    },
    {
      name: 'frmAttendance',
      arabicTitle: 'سجل الحضور والانصراف والإضافي',
      recordSource: 'tblAttendance',
      description: 'تسجيل وتصحيح الحضور اليومي ودقائق التأخير وساعات العمل الإضافي بمرونة كاملة.',
      category: 'تشغيلية',
      widthTwips: 14200,
      heightTwips: 8200,
      fields: [
        { name: 'EmployeeID', caption: 'رقم الموظف', controlType: 'textbox' },
        { name: 'ShiftID', caption: 'رقم الوردية', controlType: 'textbox' },
        { name: 'AttendanceDate', caption: 'التاريخ', controlType: 'textbox' },
        { name: 'CheckIn', caption: 'وقت الحضور', controlType: 'textbox' },
        { name: 'CheckOut', caption: 'وقت الانصراف', controlType: 'textbox' },
        { name: 'Status', caption: 'الحالة (حاضر/متأخر/غائب)', controlType: 'textbox' },
        { name: 'LateMinutes', caption: 'دقائق التأخير', controlType: 'textbox' },
        { name: 'OvertimeHours', caption: 'ساعات الإضافي', controlType: 'textbox' },
      ],
      actions: [
        { label: 'تقرير الحضور والانضباط', onClickExpr: '=OpenSafeReport("rptAttendanceSummary")' },
        { label: 'تصدير الإحصائيات Excel', onClickExpr: '=ExportQueryToExcel("qryAttendanceSummary")' },
      ],
    },
    {
      name: 'frmLeaves',
      arabicTitle: 'إدارة الإجازات والأرصدة والموافقات',
      recordSource: 'tblLeaves',
      description: 'متابعة طلبات الإجازات واعتمادها أو رفضها مع مقارنة الاستحقاق السنوي.',
      category: 'تشغيلية',
      widthTwips: 13800,
      heightTwips: 7800,
      fields: [
        { name: 'EmployeeID', caption: 'رقم الموظف', controlType: 'textbox' },
        { name: 'LeaveTypeID', caption: 'نوع الإجازة', controlType: 'textbox' },
        { name: 'StartDate', caption: 'من تاريخ', controlType: 'textbox' },
        { name: 'EndDate', caption: 'إلى تاريخ', controlType: 'textbox' },
        { name: 'DaysCount', caption: 'عدد الأيام', controlType: 'textbox' },
        { name: 'Status', caption: 'الحالة (قيد الانتظار/معتمد/مرفوض)', controlType: 'textbox' },
      ],
      actions: [
        { label: 'تقرير أرصدة الإجازات', onClickExpr: '=OpenSafeReport("rptLeaveBalances")' },
        { label: 'تصدير الأرصدة Excel', onClickExpr: '=ExportQueryToExcel("qryLeaveBalances")' },
      ],
    },
    {
      name: 'frmPayroll',
      arabicTitle: 'وحدة احتساب واعتماد وصرف مسير الرواتب',
      recordSource: 'tblPayrollDetails',
      description: 'إدارة الرواتب الشهرية مع أزرار التوليد التلقائي والاعتماد والصرف وترحيل السلف وإعادة الفتح للتعديل.',
      category: 'مالية',
      widthTwips: 15200,
      heightTwips: 8800,
      fields: [
        { name: 'PayrollMonth', caption: 'شهر المسير (YYYY-MM)', controlType: 'textbox' },
        { name: 'EmployeeID', caption: 'رقم الموظف', controlType: 'textbox' },
        { name: 'BasicSalary', caption: 'الراتب الأساسي', controlType: 'textbox' },
        { name: 'TotalAllowances', caption: 'إجمالي البدلات', controlType: 'textbox' },
        { name: 'OvertimePay', caption: 'قيمة الإضافي', controlType: 'textbox' },
        { name: 'LoanInstallment', caption: 'قسط السلفة', controlType: 'textbox' },
        { name: 'TotalDeductions', caption: 'إجمالي الاستقطاعات', controlType: 'textbox' },
        { name: 'NetSalary', caption: 'صافي الراتب', controlType: 'textbox' },
        { name: 'Status', caption: 'الحالة (مسودة/معتمد/مدفوع)', controlType: 'textbox' },
      ],
      actions: [
        { label: 'احتساب المسير النشط تلقائياً', onClickExpr: '=GenerateActiveMonthPayroll()' },
        { label: 'اعتماد مسير الشهر', onClickExpr: '=ApproveActiveMonthPayroll()' },
        { label: 'صرف وترحيل أقساط السلف', onClickExpr: '=PayActiveMonthPayroll()' },
        { label: 'إعادة لمسودة للتعديل', onClickExpr: '=RevertActiveMonthPayroll()' },
        { label: 'تقرير ملخص الرواتب', onClickExpr: '=OpenSafeReport("rptPayrollSummary")' },
      ],
    },
    {
      name: 'frmLoans',
      arabicTitle: 'إدارة السلف والأقساط والرصيد المتبقي',
      recordSource: 'tblLoans',
      description: 'متابعة السلف والأقساط الشهرية ونسبة التحصيل وإغلاق السلف المسددة تلقائياً.',
      category: 'مالية',
      widthTwips: 13800,
      heightTwips: 7800,
      fields: [
        { name: 'EmployeeID', caption: 'رقم الموظف', controlType: 'textbox' },
        { name: 'TotalAmount', caption: 'إجمالي السلفة', controlType: 'textbox' },
        { name: 'InstallmentsCount', caption: 'عدد الأقساط', controlType: 'textbox' },
        { name: 'MonthlyInstallment', caption: 'القسط الشهري', controlType: 'textbox' },
        { name: 'PaidAmount', caption: 'المبلغ المسدد', controlType: 'textbox' },
        { name: 'Status', caption: 'الحالة (نشطة/موقوفة/مسددة)', controlType: 'textbox' },
      ],
      actions: [
        { label: 'تقرير السلف النشطة', onClickExpr: '=OpenSafeReport("rptActiveLoans")' },
        { label: 'تصدير السلف Excel', onClickExpr: '=ExportQueryToExcel("qryActiveLoans")' },
      ],
    },
    {
      name: 'frmContractsAssets',
      arabicTitle: 'متابعة العقود الوظيفية والعهد',
      recordSource: 'tblContracts',
      description: 'تسجيل عقود العمل وتواريخ انتهائها ومراجعة العهد والأصول المسلمة.',
      category: 'إدارية',
      widthTwips: 13800,
      heightTwips: 7800,
      fields: [
        { name: 'EmployeeID', caption: 'رقم الموظف', controlType: 'textbox' },
        { name: 'ContractNo', caption: 'رقم العقد', controlType: 'textbox' },
        { name: 'ContractType', caption: 'نوع العقد', controlType: 'textbox' },
        { name: 'StartDate', caption: 'تاريخ البداية', controlType: 'textbox' },
        { name: 'EndDate', caption: 'تاريخ النهاية', controlType: 'textbox' },
        { name: 'BasicSalary', caption: 'الراتب المتعاقد عليه', controlType: 'textbox' },
        { name: 'Status', caption: 'حالة العقد', controlType: 'textbox' },
      ],
      actions: [
        { label: 'تقرير العهد المسلمة', onClickExpr: '=OpenSafeReport("rptAssetsCustody")' },
        { label: 'فحص العقود المنتهية', onClickExpr: '=RunFullHealthCheck()' },
      ],
    },
    {
      name: 'frmEndOfService',
      arabicTitle: 'نهاية الخدمة والمستحقات النهائية',
      recordSource: 'tblEndOfService',
      description: 'توثيق تسويات نهاية الخدمة وبدل الإجازات وخصم السلف المتبقية.',
      category: 'مالية',
      widthTwips: 13800,
      heightTwips: 7800,
      fields: [
        { name: 'EmployeeID', caption: 'رقم الموظف', controlType: 'textbox' },
        { name: 'TerminationDate', caption: 'تاريخ الإنهاء', controlType: 'textbox' },
        { name: 'Reason', caption: 'سبب الإنهاء', controlType: 'textbox' },
        { name: 'EOSAmount', caption: 'مكافأة نهاية الخدمة', controlType: 'textbox' },
        { name: 'FinalSettlement', caption: 'صافي التسوية النهائية', controlType: 'textbox' },
      ],
      actions: [
        { label: 'حاسبة نهاية الخدمة التفاعلية', onClickExpr: '=ShowEOSCalculatorPrompt()' },
        { label: 'تقرير العهد لإخلاء الطرف', onClickExpr: '=OpenSafeReport("rptAssetsCustody")' },
      ],
    },
    {
      name: 'frmSettings',
      arabicTitle: 'إعدادات النظام والمعادلات الحسابية',
      recordSource: 'tblSettings',
      description: 'التحكم الكامل في هوية الشركة، العملة، معاملات الإضافي والغياب والتأخير، ونسب نهاية الخدمة.',
      category: 'إدارية',
      widthTwips: 14600,
      heightTwips: 8800,
      fields: [
        { name: 'CompanyName', caption: 'اسم المنشأة', controlType: 'textbox' },
        { name: 'CompanySubtitle', caption: 'الوصف / الشعار النصي', controlType: 'textbox' },
        { name: 'CommercialReg', caption: 'السجل التجاري', controlType: 'textbox' },
        { name: 'Currency', caption: 'العملة', controlType: 'textbox' },
        { name: 'ActivePayrollMonth', caption: 'شهر المسير النشط', controlType: 'textbox' },
        { name: 'WorkingDaysPerMonth', caption: 'أيام العمل بالشهر', controlType: 'textbox' },
        { name: 'WorkingHoursPerDay', caption: 'ساعات العمل اليومية', controlType: 'textbox' },
        { name: 'OvertimeRate', caption: 'معامل الإضافي', controlType: 'textbox' },
        { name: 'AbsenceDeductionFactor', caption: 'معامل خصم الغياب', controlType: 'textbox' },
        { name: 'LateDeductionFactor', caption: 'معامل خصم التأخير', controlType: 'textbox' },
        { name: 'EosFirst5YearsRate', caption: 'نسبة أول 5 سنوات', controlType: 'textbox' },
        { name: 'EosAfter5YearsRate', caption: 'نسبة ما بعد 5 سنوات', controlType: 'textbox' },
        { name: 'DefaultAnnualLeaveDays', caption: 'الإجازة السنوية الافتراضية', controlType: 'textbox' },
        { name: 'ComplianceAlertDays', caption: 'نافذة التنبيه (يوم)', controlType: 'textbox' },
        { name: 'DefaultAdminName', caption: 'اسم المسؤول للتدقيق', controlType: 'textbox' },
        { name: 'ReportFooterText', caption: 'تذييل التقارير المطبوعة', controlType: 'textbox' },
      ],
      actions: [
        { label: 'فحص سلامة البيانات', onClickExpr: '=RunFullHealthCheck()' },
        { label: 'إصلاح تلقائي للسجلات', onClickExpr: '=RepairAllFixableIssues()' },
        { label: 'نسخة احتياطية الآن', onClickExpr: '=CreateAutoBackup()' },
        { label: 'تصدير حزمة Excel الشاملة', onClickExpr: '=ExportFullDatabaseExcelPack()' },
      ],
    },
  ];
}

export function getAccessReportSpecs(): AccessReportSpec[] {
  return [
    {
      name: 'rptExecutiveKPI',
      arabicTitle: 'لوحة المؤشرات التنفيذية الشاملة',
      recordSource: 'qryExecutiveKPISnapshot',
      description: 'ملخص فوري واحد يجمع القوى العاملة، الرواتب، الانضباط، السلف، والتنبيهات.',
      orientation: 'landscape',
      columns: [
        { field: 'MetricOrder', caption: 'م', widthTwips: 700 },
        { field: 'MetricCategory', caption: 'المحور', widthTwips: 2600 },
        { field: 'MetricTitle', caption: 'المؤشر الإحصائي', widthTwips: 4600 },
        { field: 'MetricValue', caption: 'القيمة الحالية', widthTwips: 2600 },
        { field: 'MetricNote', caption: 'ملاحظات تحليلية', widthTwips: 3600 },
      ],
    },
    {
      name: 'rptDepartmentCosts',
      arabicTitle: 'تقرير تكلفة الرواتب والإحصائيات حسب الإدارات',
      recordSource: 'qryDepartmentCosts',
      description: 'مقارنة عدد الموظفين ومتوسط وأعلى وأدنى وإجمالي الرواتب لكل إدارة مع المجموع العام.',
      orientation: 'landscape',
      columns: [
        { field: 'DepartmentCode', caption: 'الرمز', widthTwips: 1200 },
        { field: 'DepartmentName', caption: 'الإدارة', widthTwips: 3200 },
        { field: 'EmployeesCount', caption: 'العدد', widthTwips: 1200, sumInFooter: true },
        { field: 'TotalBasicSalary', caption: 'إجمالي الأساسي', widthTwips: 2400, sumInFooter: true },
        { field: 'AvgBasicSalary', caption: 'المتوسط', widthTwips: 2000 },
        { field: 'MinSalary', caption: 'الأدنى', widthTwips: 1900 },
        { field: 'MaxSalary', caption: 'الأعلى', widthTwips: 1900 },
      ],
    },
    {
      name: 'rptEmployeesDirectory',
      arabicTitle: 'دليل الموظفين الشامل (دمج 1:1)',
      recordSource: 'qryEmployeesFull',
      description: 'تقرير موحد يجمع البيانات الأساسية والمالية والتأمين الصحي من الجداول الثلاثة المقسمة.',
      orientation: 'landscape',
      columns: [
        { field: 'EmployeeCode', caption: 'الرقم', widthTwips: 1300 },
        { field: 'FullName', caption: 'الاسم الكامل', widthTwips: 3100 },
        { field: 'DepartmentName', caption: 'الإدارة', widthTwips: 2400 },
        { field: 'PositionName', caption: 'المنصب', widthTwips: 2500 },
        { field: 'Mobile', caption: 'الجوال', widthTwips: 1900 },
        { field: 'BasicSalary', caption: 'الأساسي', widthTwips: 1600, sumInFooter: true },
        { field: 'Status', caption: 'الحالة', widthTwips: 1300 },
      ],
    },
    {
      name: 'rptPayrollSummary',
      arabicTitle: 'تقرير ملخص مسير الرواتب الشهري',
      recordSource: 'qryPayrollMonthlySummary',
      description: 'ملخص إجمالي المستحقات والإضافي والخصومات والسلف وصافي الصرف لكل شهر.',
      orientation: 'landscape',
      columns: [
        { field: 'PayrollMonth', caption: 'الشهر', widthTwips: 1500 },
        { field: 'PayslipsCount', caption: 'عدد القسائم', widthTwips: 1400, sumInFooter: true },
        { field: 'SumBasic', caption: 'الأساسي', widthTwips: 2000, sumInFooter: true },
        { field: 'SumAllowances', caption: 'البدلات', widthTwips: 1900, sumInFooter: true },
        { field: 'SumOvertime', caption: 'الإضافي', widthTwips: 1800, sumInFooter: true },
        { field: 'SumLoans', caption: 'السلف', widthTwips: 1700, sumInFooter: true },
        { field: 'SumDeductions', caption: 'الخصومات', widthTwips: 1800, sumInFooter: true },
        { field: 'SumNetSalary', caption: 'الصافي', widthTwips: 2100, sumInFooter: true },
      ],
    },
    {
      name: 'rptAttendanceSummary',
      arabicTitle: 'تقرير الحضور والانضباط وساعات الإضافي',
      recordSource: 'qryAttendanceSummary',
      description: 'إحصائيات الحضور والتأخير والغياب ودقائق التأخير والإضافي لكل موظف وشهراً.',
      orientation: 'landscape',
      columns: [
        { field: 'EmployeeCode', caption: 'الرقم', widthTwips: 1300 },
        { field: 'FullName', caption: 'الاسم الكامل', widthTwips: 3200 },
        { field: 'AttMonth', caption: 'الشهر', widthTwips: 1400 },
        { field: 'OnTimeDays', caption: 'حاضر', widthTwips: 1200, sumInFooter: true },
        { field: 'LateDays', caption: 'متأخر', widthTwips: 1200, sumInFooter: true },
        { field: 'AbsentDays', caption: 'غائب', widthTwips: 1200, sumInFooter: true },
        { field: 'TotalLateMinutes', caption: 'دقائق التأخير', widthTwips: 1900, sumInFooter: true },
        { field: 'TotalOvertimeHours', caption: 'ساعات الإضافي', widthTwips: 1900, sumInFooter: true },
      ],
    },
    {
      name: 'rptLeaveBalances',
      arabicTitle: 'تقرير أرصدة الإجازات السنوية المتبقية',
      recordSource: 'qryLeaveBalances',
      description: 'مقارنة الاستحقاق السنوي بالمستهلك والمتبقي من الإجازات المدفوعة وغير المدفوعة.',
      orientation: 'landscape',
      columns: [
        { field: 'EmployeeCode', caption: 'الرقم', widthTwips: 1500 },
        { field: 'FullName', caption: 'الاسم الكامل', widthTwips: 3900 },
        { field: 'EntitlementDays', caption: 'الاستحقاق', widthTwips: 2000, sumInFooter: true },
        { field: 'UsedPaidDays', caption: 'مستهلك مدفوع', widthTwips: 2200, sumInFooter: true },
        { field: 'UsedUnpaidDays', caption: 'غير مدفوع', widthTwips: 2000, sumInFooter: true },
        { field: 'RemainingPaidDays', caption: 'المتبقي', widthTwips: 2000, sumInFooter: true },
      ],
    },
    {
      name: 'rptActiveLoans',
      arabicTitle: 'تقرير السلف النشطة ونسب التحصيل',
      recordSource: 'qryActiveLoans',
      description: 'تفاصيل كل سلفة قائمة والأقساط والمسدد والمتبقي ونسبة السداد.',
      orientation: 'landscape',
      columns: [
        { field: 'EmployeeCode', caption: 'الرقم', widthTwips: 1400 },
        { field: 'FullName', caption: 'الاسم الكامل', widthTwips: 3200 },
        { field: 'TotalAmount', caption: 'الإجمالي', widthTwips: 2000, sumInFooter: true },
        { field: 'MonthlyInstallment', caption: 'القسط الشهري', widthTwips: 2000, sumInFooter: true },
        { field: 'PaidAmount', caption: 'المسدد', widthTwips: 1900, sumInFooter: true },
        { field: 'RemainingAmount', caption: 'المتبقي', widthTwips: 2000, sumInFooter: true },
        { field: 'CollectionPct', caption: 'نسبة التحصيل %', widthTwips: 1700 },
      ],
    },
    {
      name: 'rptExpiringDocuments',
      arabicTitle: 'تقرير تنبيهات انتهاء الهويات والتأمين والرخص',
      recordSource: 'qryExpiringDocuments',
      description: 'كشف جميع الوثائق المنتهية أو القريبة من الانتهاء خلال نافذة التنبيه.',
      orientation: 'landscape',
      columns: [
        { field: 'EmployeeCode', caption: 'الرقم', widthTwips: 1500 },
        { field: 'FullName', caption: 'الاسم الكامل', widthTwips: 3600 },
        { field: 'AlertType', caption: 'نوع التنبيه', widthTwips: 3200 },
        { field: 'ExpiryDate', caption: 'تاريخ الانتهاء', widthTwips: 2500 },
        { field: 'DaysRemaining', caption: 'الأيام المتبقية', widthTwips: 2200 },
      ],
    },
    {
      name: 'rptAssetsCustody',
      arabicTitle: 'تقرير العهد والأصول المسلمة (لإخلاء الطرف)',
      recordSource: 'qryAssetsCustody',
      description: 'قائمة جميع الأجهزة والعهد المسلمة للموظفين وغير المرتجعة.',
      orientation: 'landscape',
      columns: [
        { field: 'EmployeeCode', caption: 'الرقم', widthTwips: 1500 },
        { field: 'FullName', caption: 'الموظف', widthTwips: 3200 },
        { field: 'DepartmentName', caption: 'الإدارة', widthTwips: 2600 },
        { field: 'AssetName', caption: 'اسم الأصل', widthTwips: 3200 },
        { field: 'SerialNo', caption: 'الرقم التسلسلي', widthTwips: 2200 },
        { field: 'Status', caption: 'الحالة', widthTwips: 1400 },
      ],
    },
  ];
}

export function generateBatchLauncher(): string {
  return `@echo off
chcp 65001 > nul
title LabHR - Microsoft Access Builder
echo =========================================================
echo   LabHR - Building Complete Microsoft Access DB
echo =========================================================
echo.
if not exist "%~dp0Build_LabHR_DB.ps1" (
  echo [ERROR] Build_LabHR_DB.ps1 not found in the same folder!
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Build_LabHR_DB.ps1"
echo.
echo Finished. Press any key to close this window...
pause > nul
`;
}

export function generateArabicAccessReadme(stats: {
  tables: number;
  queries: number;
  vbaModules: number;
  forms: number;
  reports: number;
  rows: number;
}): string {
  return `====================================================================
دليل تشغيل وبناء قاعدة بيانات نظام شؤون أفراد المعمل (Microsoft Access)
====================================================================

محتويات ملف البناء التلقائي (Build_LabHR_DB.ps1):
- ${stats.tables} جدولاً (متوافقة 100% مع قراراتك الأربعة المعتمدة + tblSettings)
- ${stats.rows} سجلاً حياً منقولاً مباشرة من بياناتك الحالية
- ${stats.queries} استعلام SQL محفوظاً (حسابية، إحصائية، تحليلية، وفحص سلامة البيانات)
- ${stats.vbaModules} وحدات برمجة VBA متكاملة (الرواتب، الإحصائيات، التدقيق، فاحص البيانات، التصدير، التنقل)
- ${stats.forms} نموذجاً/واجهة عربية RTL داخل Access مع أزرار تفاعلية مرتبطة بالبرمجة
- ${stats.reports} تقارير رسمية عربية جاهزة للطباعة وتصدير PDF مع إجماليات الفوتر التلقائية

خطوات التشغيل السهلة (3 خطوات فقط):
1) ضع ملفي Build_LabHR_DB.ps1 و Run_Build_Access.bat في مجلد واحد على جهاز Windows مثبّت عليه Microsoft Access.
2) (خطوة اختيارية لكنها مهمة لحقن وحدات VBA تلقائياً داخل الملف):
   افتح Microsoft Access -> File -> Options -> Trust Center -> Trust Center Settings -> Macro Settings
   وفعّل خيار: "Trust access to the VBA project object model".
   (ملاحظة: حتى لو لم تفعّل هذا الخيار، سيحفظ السكربت ملفات .bas بجانب القاعدة لتستوردها يدوياً خلال ثوانٍ).
3) انقر نقرتين على ملف Run_Build_Access.bat وانتظر حتى يكتمل البناء ويُفتح LabHR_DB.accdb مباشرة على الشاشة الرئيسية!

أهم الوظائف الحسابية والإحصائية الجاهزة داخل Access:
- احتساب مسير الرواتب الشهري تلقائياً من الإعدادات والبدلات والإضافي والغياب والتأخير والإجازات والسلف.
- اعتماد وصرف المسير وترحيل أقساط السلف تلقائياً مع إنشاء نسخة احتياطية قبل الصرف.
- إعادة المسير إلى مسودة للتعديل في أي وقت وتصحيح أي خطأ بسهولة.
- حاسبة مكافأة نهاية الخدمة والتسوية النهائية.
- لوحة إحصائيات حية (DCount / DSum / DAvg) في الشاشة الرئيسية frmMainDashboard.
- فحص وإصلاح تلقائي للسجلات الفرعية 1:1 والسلف المسددة والعقود المنتهية.
- تصدير أي تقرير إلى PDF أو أي استعلام إلى Excel بضغطة زر.

القرارات المعتمدة المطبقة بالكامل:
- القرار 1 = الخيار 2: فصل جدول الموظفين معيارياً (1:1) إلى 3 جداول.
- القرار 2 = رفض الكل: استبعاد MotherName, Religion, MilitaryStatus, WorkPermitNo, WorkPermitExpiry.
- القرار 3 = نعم للكل: حذف Phone, PersonalEmail, BankAccount, PlaceOfBirth, BloodType.
- القرار 4 = رفض الكل: تعطيل قواعد التحقق الصلبة (بدون قيود CHECK) لإتاحة الإدخال المرن.
`;
}

export function generateFeBeSplitGuide(): string {
  return `====================================================================
دليل تقسيم قاعدة بيانات Microsoft Access إلى (FE / BE) للشبكات
====================================================================

الغرض:
فصل ملف البيانات (Back-End) عن ملف الواجهات والتقارير والبرمجة (Front-End)
لتمكين تعدد المستخدمين بأمان وتحديث الواجهات دون المساس بالبيانات.

1) البنية المقترحة:
   - LabHR_DB_BE.accdb  (يحتوي الجداول فقط — يُحفظ على مجلد مشترك في الشبكة)
   - LabHR_DB_FE.accdb  (يحتوي النماذج والتقارير والاستعلامات ووحدات VBA
                         مع جداول مرتبطة Linked Tables بالملف الخلفي)

2) خطوات التقسيم داخل Microsoft Access:
   أ) خذ نسخة احتياطية كاملة من LabHR_DB.accdb قبل البدء.
   ب) افتح Database Tools -> Move Data -> Access Database.
   ج) اختر مسار حفظ ملف الخلفية LabHR_DB_BE.accdb على المجلد المشترك (مثل: \\\\SERVER\\HRData\\).
   د) انقل نسخة مستقلة من ملف الواجهة LabHR_DB_FE.accdb لكل جهاز مستخدم.
   هـ) يفضّل تحويل الواجهة لاحقاً إلى ملف تنفيذي مقفل (.accde) لمنع تعديل التصميم.

3) صيانة الروابط والضغط والإصلاح:
   - عند تغيير مكان ملف BE استخدم Linked Table Manager لتحديث المسارات.
   - نفّذ Compact and Repair بشكل دوري أسبوعياً على ملف BE (بعد خروج جميع المستخدمين).
   - احتفظ بنسخة احتياطية يومية مؤرخة من ملف BE خارج الخادم الرئيسي.

4) ملاحظة أمنية مهمة:
   - ملفات .accdb المحلية مناسبة لفرق العمل الموثوقة (حتى 10-20 مستخدماً متزامناً).
   - عند التوسع لعدد أكبر أو طلب أمان مؤسسي ضد الوصول المباشر للملف،
     يمكن ترحيل جداول BE إلى SQL Server Express مع الإبقاء على نفس واجهات FE.
`;
}
