import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/seedData';
import { createEmptyDatabase } from '../data/emptyDatabase';
import { SCHEMA_TABLES, SCHEMA_RELATIONS, generateAccessSQL } from '../data/schemaBlueprint';
import {
  canDeleteDepartment,
  canDeleteEmployee,
  canDeletePosition,
  calculateEmployeePayroll,
  calculateEndOfService,
  getExpiringComplianceItems,
  getEmployeeLeaveSummary,
} from './hrEngine';
import { applyDataDoctorFix, computeComprehensiveAnalytics, runDataDoctor } from './analyticsAndDoctor';
import { buildMonthlyScheduleGrid, computeMorningBriefing } from './morningBriefing';
import { formatMonthAr, getLockedMonths, isMonthLocked } from './monthLock';
import { getBackupReminderStatus } from './uiPreferences';
import {
  buildEmployeeFinancialLedger,
  buildPreCloseChecklist,
  buildUnifiedExpiryDirectory,
  calculateEndOfServiceSettlement,
  comparePayrollMonths,
  getDueReminders,
  runEnhancedDataHealthScan,
} from './operationsSuite';
import { createRecycleEntry, daysUntilRecycleExpiry } from './recycleBin';
import { renderLetterText } from './letterTemplates';
import { getVisibleOrderedColumns } from './columnPrefs';
import {
  applyBulkAction,
  computeDeductionAmount,
  getActiveCatalogNames,
  previewBulkAction,
} from './masterControl';
import {
  generateAccessQueries,
  generateAccessVBAModules,
  generatePowerShellAccessBuilder,
  getExportableTableRows,
} from './accessGenerator';
import {
  buildAllAccessQueriesWorkbookSheets,
  buildEmployeeAccessQueryWorkbookSheets,
} from './accessQueryExcel';
import {
  buildAccessRelationalSyncPayload,
  parseAccessDdlStatements,
} from './accessBridge';
import {
  buildAttendanceRecordsFromStaged,
  buildDecisionAuditCsvContent,
  parseAttendanceMatrix,
} from './excelWorkbook';
import {
  applyBulkDecisionToDb,
  buildDecisionAuditRows,
  buildUnifiedDecisionRows,
  computeDecisionCounts,
  filterDecisionRows,
  makeDecisionKey,
} from './decisionReview';
import {
  buildAutoBackupSnapshot,
  computeQuickChecksum,
} from './autoBackup';
import {
  buildDataDictionaryCsv,
} from '../data/schemaBlueprint';
import {
  generateArabicAccessReadme,
  generateBatchLauncher,
  generateFeBeSplitGuide,
  getAccessFormSpecs,
  getAccessReportSpecs,
} from './accessBuilderExtras';
import { previewAccessQuery } from './accessLivePreview';
import {
  computeLabMoveDays,
  computeProjectBudgetMetrics,
  computeWorkCycleDays,
  findOpenLabMoveConflict,
  findOverlappingWorkCycles,
  generateNextDocNumber,
  generateNextUniqueDocNumber,
  hasPermission,
  validateEmployeeImportCsv,
} from './fieldOpsAndGovernance';
import {
  computeFinancialStatements,
  computeInventorySummary,
  computeJournalTotals,
  computeStockBalanceByItem,
  computeTrialBalance,
  createJournalFromVoucher,
  createPayrollJournalEntry,
  createReverseJournalEntry,
  recomputePurchaseOrderTotals,
  validateJournalForPosting,
  validateSupplyVoucherNumber,
  validateStockMovement,
} from './erpEngine';
import {
  ALL_EMPLOYEES_360_COLUMNS,
  buildAllEmployees360Matrix,
  buildEmployee360Dossier,
} from './employee360';
import {
  matchesDateOverlap,
  matchesDateRange,
  matchesDirectDept,
  matchesEmployeeDept,
  matchesSearchText,
} from './filterHelpers';

test('new installations start with no operational records', () => {
  const db = createEmptyDatabase();
  const operationalCollections = Object.entries(db).filter(([, value]) => Array.isArray(value));

  assert.ok(operationalCollections.length > 0);
  for (const [name, records] of operationalCollections) {
    assert.deepEqual(records, [], `${name} must not include sample business records`);
  }
  assert.equal(db.settings.CompanyName, '');
  assert.equal(db.settings.Currency, '');
});

test('Decision 1 = Option 2: Employee split into 3 normalized 1:1 tables', () => {
  const names = SCHEMA_TABLES.map((t) => t.tableName);
  assert.ok(names.includes('tblEmployees'));
  assert.ok(names.includes('tblEmployeeFinancial'));
  assert.ok(names.includes('tblEmployeeCompliance'));

  const oneToOne = SCHEMA_RELATIONS.filter((r) => r.cardinality === '1:1');
  assert.equal(oneToOne.length, 2);
  assert.ok(oneToOne.every((r) => r.fromTable === 'tblEmployees'));
});

test('Decision 2 & 3: Excluded country-specific and dropped optional fields are absent', () => {
  const allEmployeeFields = new Set(
    SCHEMA_TABLES.filter((t) => t.isSplitCore).flatMap((t) => t.fields.map((f) => f.name))
  );
  // Decision 2 rejected
  for (const field of ['MotherName', 'Religion', 'MilitaryStatus', 'WorkPermitNo', 'WorkPermitExpiry']) {
    assert.equal(allEmployeeFields.has(field), false, `Expected ${field} to be excluded (Decision 2)`);
  }
  // Decision 3 dropped
  for (const field of ['Phone', 'PersonalEmail', 'BankAccount', 'PlaceOfBirth', 'BloodType']) {
    assert.equal(allEmployeeFields.has(field), false, `Expected ${field} to be dropped (Decision 3)`);
  }
  // Earlier exclusions
  for (const field of ['SocialInsuranceNo', 'PassportNo', 'ResidencyExpiry', 'TaxNumber']) {
    assert.equal(allEmployeeFields.has(field), false);
  }
});

test('Decision 4: Generated Access SQL DDL contains no rejected CHECK validation rules', () => {
  const sql = generateAccessSQL();
  assert.ok(sql.includes('CREATE TABLE [tblEmployeeFinancial]'));
  assert.ok(sql.includes('CREATE TABLE [tblEmployeeCompliance]'));
  assert.equal(sql.includes('CHECK'), false);
});

test('Referential Integrity blocks deleting departments with positions/employees and managers with subordinates', () => {
  const db = createSeedDatabase();
  const deptCheck = canDeleteDepartment(db, 2);
  assert.equal(deptCheck.allowed, false);

  const posCheck = canDeletePosition(db, 2);
  assert.equal(posCheck.allowed, false);

  const empCheck = canDeleteEmployee(db, 1);
  assert.equal(empCheck.allowed, false);

  const leafEmpCheck = canDeleteEmployee(db, 6);
  assert.equal(leafEmpCheck.allowed, true);
});

test('Payroll calculation uses day-based earnings and deductions only', () => {
  const db = createSeedDatabase();
  const emp4 = db.employees.find((e) => e.EmployeeID === 4)!;
  const item4 = calculateEmployeePayroll(db, emp4, '2026-12', 99);
  // Basic 15500 + Allowances 4500 + Bonus 2000 + Overtime 0 (no overtime hours; day-based system)
  assert.equal(item4.BasicSalary, 15500);
  assert.equal(item4.TotalAllowances, 4500);
  assert.equal(item4.BonusesAmount, 2000);
  assert.equal(item4.OvertimePay, 0);
  assert.equal(item4.TotalDeductions, 0);
  assert.equal(item4.NetSalary, item4.GrossEarnings);

  const emp3 = db.employees.find((e) => e.EmployeeID === 3)!;
  const item3 = calculateEmployeePayroll(db, emp3, '2026-12', 100);
  assert.equal(item3.LoanInstallment, 2000);
  assert.equal(item3.LateMinutes, 0);
  assert.equal(item3.LateDeduction, 0);
  assert.equal(item3.NetSalary, Math.round((item3.GrossEarnings - item3.TotalDeductions) * 100) / 100);

  const emp7 = db.employees.find((e) => e.EmployeeID === 7)!;
  const item7 = calculateEmployeePayroll(db, emp7, '2026-12', 101);
  assert.equal(item7.UnpaidLeaveDays, 2);
  assert.equal(item7.LoanInstallment, 1000);
});

test('End of Service calculator applies standard tiers and resignation multipliers', () => {
  const full = calculateEndOfService({
    basicSalary: 10000,
    hireDate: '2016-01-01',
    terminationDate: '2026-01-01',
    reason: 'انتهاء عقد',
    remainingLeaveDays: 15,
    pendingLoans: 1000,
  });
  // ~10 years => 5 * 5000 + 5 * 10000 = 75000 + leave comp 5000 - loans 1000
  assert.ok(full.eosAmount > 74000 && full.eosAmount < 76000);
  assert.equal(full.leaveCompensation, 5000);
  assert.equal(full.finalSettlement, Math.round((full.eosAmount + 5000 - 1000) * 100) / 100);

  const resignEarly = calculateEndOfService({
    basicSalary: 10000,
    hireDate: '2025-01-01',
    terminationDate: '2026-01-01',
    reason: 'استقالة',
    remainingLeaveDays: 0,
    pendingLoans: 0,
  });
  assert.equal(resignEarly.eosAmount, 0);
});

test('Compliance alert finder detects expired and expiring items within window', () => {
  const db = createSeedDatabase();
  const alerts = getExpiringComplianceItems(db, '2026-12-19', 60);
  assert.ok(alerts.length >= 3);
  assert.equal(alerts[0].severity, 'منتهي'); // DrivingLicenseExpiry 2026-12-10
});

test('Leave summary calculates paid, unpaid, pending, and remaining balance', () => {
  const db = createSeedDatabase();
  const sum2 = getEmployeeLeaveSummary(db, 2, 2026);
  assert.equal(sum2.entitlement, 30);
  assert.equal(sum2.usedPaidDays, 10);
  assert.equal(sum2.remainingPaidDays, 20);
});

test('Comprehensive analytics computes balanced department totals and rates', () => {
  const db = createSeedDatabase();
  const a = computeComprehensiveAnalytics(db, '2026-12-19');
  assert.equal(a.activeEmployees, db.employees.filter((e) => e.IsActive && e.Status !== 'منتهي').length);
  const deptNetTotal = a.byDepartment.reduce((s, d) => s + d.netSum, 0);
  assert.ok(Math.abs(deptNetTotal - a.totalNetPayroll) < 1);
  assert.ok(a.punctualityRate >= 0 && a.punctualityRate <= 100);
  assert.equal(a.payrollComponents.length, 4);
  assert.ok(a.medianNetSalary > 0);
  assert.ok(a.minBasicSalary > 0 && a.maxBasicSalary >= a.minBasicSalary);
  assert.ok(a.projectsBudgetTotal > 0);
  assert.ok(a.projectsUtilizationPct >= 0 && a.projectsUtilizationPct <= 200);
  assert.ok(a.careTotalAmount > 0);
  assert.ok(a.dataHealthScore >= 0 && a.dataHealthScore <= 100);
  assert.ok(a.complianceReadinessPct >= 0 && a.complianceReadinessPct <= 100);
  assert.equal(a.salaryBrackets.length, 4);
  assert.ok(a.byNationality.length >= 1);
  assert.ok(a.totalMonthlyLiability >= a.totalNetPayroll);
});

test('Data Doctor detects missing 1:1 records and repairs them cleanly without blocking flexible entry', () => {
  const db = createSeedDatabase();
  // Remove financial record for emp 6 to simulate split orphan
  const broken = {
    ...db,
    employeeFinancial: db.employeeFinancial.filter((f) => f.EmployeeID !== 6),
    loans: db.loans.map((l, i) => (i === 0 ? { ...l, PaidAmount: l.TotalAmount, Status: 'نشطة' as const } : l)),
  };
  const issues = runDataDoctor(broken, '2026-12-19');
  assert.ok(issues.some((i) => i.id === 'missing-fin-6' && i.autoFixable));
  assert.ok(issues.some((i) => i.id.startsWith('loan-close-') && i.autoFixable));

  const fixed = applyDataDoctorFix(broken, 'missing-fin-6');
  assert.ok(fixed);
  assert.ok(fixed.db.employeeFinancial.some((f) => f.EmployeeID === 6));
});

test('Microsoft Access studio generates 34 queries, 6 VBA modules, 12 Forms, 9 Reports, and PowerShell builder honoring Decision 4', () => {
  const db = createSeedDatabase();
  const queries = generateAccessQueries();
  const vba = generateAccessVBAModules();
  const forms = getAccessFormSpecs();
  const reports = getAccessReportSpecs();
  const ps = generatePowerShellAccessBuilder(db);
  const csv = getExportableTableRows(db, 'tblEmployees');
  const bat = generateBatchLauncher();
  const readme = generateArabicAccessReadme({
    tables: SCHEMA_TABLES.length + 1,
    queries: queries.length,
    vbaModules: vba.length,
    forms: forms.length,
    reports: reports.length,
    rows: 100,
  });

  assert.equal(queries.length, 34);
  assert.equal(vba.length, 6);
  assert.equal(forms.length, 12);
  assert.equal(reports.length, 9);
  assert.ok(ps.includes('LabHR_DB.accdb'));
  assert.ok(ps.includes('CreateForm()'));
  assert.ok(ps.includes('CreateReport()'));
  assert.ok(ps.includes('StartUpForm'));
  assert.ok(ps.includes('frmMainDashboard'));
  assert.ok(ps.includes('tblEmployeeFinancial'));
  assert.ok(ps.includes('tblEmployeeCompliance'));
  assert.ok(ps.includes('AbsenceDeductionFactor'));
  assert.equal(ps.includes('CHECK ('), false);
  assert.ok(csv && csv.rows.length === db.employees.length);
  assert.equal(csv.headers.includes('MotherName'), false);
  assert.equal(csv.headers.includes('Phone'), false);
  assert.ok(bat.includes('Build_LabHR_DB.ps1'));
  assert.ok(readme.includes('Run_Build_Access.bat'));

  // Every OnClick expression function referenced on Access Forms must exist as a Public Function in VBA
  const allVbaCode = vba.map((m) => m.code).join('\n');
  for (const frm of forms) {
    for (const act of frm.actions) {
      const m = act.onClickExpr.match(/^=([A-Za-z0-9_]+)\(/);
      assert.ok(m, `Invalid OnClick expression: ${act.onClickExpr}`);
      assert.ok(
        allVbaCode.includes(`Public Function ${m[1]}(`),
        `Missing Public Function ${m[1]} required by ${frm.name}.${act.label}`
      );
    }
  }
});

test('Live Access query preview computes rows for ALL 34 Access queries', () => {
  const db = createSeedDatabase();
  const queries = generateAccessQueries();
  assert.equal(queries.length, 34);
  for (const q of queries) {
    const res = previewAccessQuery(db, q.name);
    assert.ok(res, `Expected live preview for ${q.name}`);
    assert.ok(res.headers.length >= 2, `Expected headers for ${q.name}`);
    assert.ok(res.rows.length >= 1, `Expected rows for ${q.name}`);
  }
});

test('Work cycles calculate days only and detect overlapping date ranges for the same employee', () => {
  const days = computeWorkCycleDays({
    WorkStartDate: '2026-12-01',
    WorkEndDate: '2026-12-20',
    RestStartDate: '2026-12-21',
    RestEndDate: '2026-12-30',
  });
  assert.equal(days.workDays, 20);
  assert.equal(days.restDays, 10);
  assert.equal(days.totalDays, 30);

  const db = createSeedDatabase();
  const existing = db.workCycles!;
  const sample = existing[0];
  const overlaps = findOverlappingWorkCycles(existing, {
    ...sample,
    CycleID: undefined,
  });
  assert.ok(overlaps.length >= 1);

  const noOverlap = findOverlappingWorkCycles(existing, {
    ...sample,
    CycleID: undefined,
    WorkStartDate: '2028-01-01',
    WorkEndDate: '2028-01-10',
    RestStartDate: '2028-01-11',
    RestEndDate: '2028-01-15',
  });
  assert.equal(noOverlap.length, 0);
});

test('Lab moves compute stay duration and detect duplicate open move conflicts', () => {
  const db = createSeedDatabase();
  const openMove = db.labMoves!.find((m) => m.Status === 'مفتوح')!;
  const stay = computeLabMoveDays({ EntryDate: '2026-12-10', ExitDate: '2026-12-19' });
  assert.equal(stay.days, 10);
  assert.equal(stay.isCurrentlyInside, false);

  const conflict = findOpenLabMoveConflict(db.labMoves!, openMove.EmployeeID);
  assert.ok(conflict && conflict.LabMoveID === openMove.LabMoveID);
  assert.equal(findOpenLabMoveConflict(db.labMoves!, openMove.EmployeeID, openMove.LabMoveID), null);
});

test('Document numbering initializes and persists a series on an empty database', () => {
  const first = generateNextDocNumber([], 'STK', '2026');
  const second = generateNextDocNumber(first.nextSeries, 'STK', '2026');
  const skipsManualNumber = generateNextUniqueDocNumber(first.nextSeries, 'STK', [second.code], '2026');

  assert.equal(first.code, 'STK-2026-0001');
  assert.equal(first.nextSeries[0].NextNumber, 2);
  assert.equal(second.code, 'STK-2026-0002');
  assert.equal(second.nextSeries[0].NextNumber, 3);
  assert.equal(skipsManualNumber.code, 'STK-2026-0003');
});

test('Project budget metrics and atomic document numbering series work reliably', () => {
  const metrics = computeProjectBudgetMetrics({
    ProjectID: 1,
    ProjectCode: 'PRJ-2026-0001',
    ProjectName: 'اختبار',
    ClientName: 'عميل',
    MainLocation: 'الرياض',
    StartDate: '2026-01-01',
    EndDate: '2026-12-31',
    ApprovedBudget: 100000,
    ActualSpent: 120000,
    ManagerID: 1,
    Status: 'نشط',
    Notes: '',
  });
  assert.equal(metrics.remaining, -20000);
  assert.equal(metrics.utilizationPct, 120);
  assert.equal(metrics.isOverBudget, true);

  const db = createSeedDatabase();
  const first = generateNextDocNumber(db.numberSeries!, 'PRJ', '2026');
  const second = generateNextDocNumber(first.nextSeries, 'PRJ', '2026');
  assert.notEqual(first.code, second.code);
  assert.ok(second.code > first.code);
});

test('RBAC permission matrix restricts read-only observer and allows system admin', () => {
  const db = createSeedDatabase();
  const admin = db.users!.find((u) => u.Role === 'مدير النظام')!;
  const viewer = db.users!.find((u) => u.Role === 'مراقب (قراءة فقط)')!;
  assert.equal(hasPermission(admin, 'admin'), true);
  assert.equal(hasPermission(admin, 'delete'), true);
  assert.equal(hasPermission(viewer, 'view'), true);
  assert.equal(hasPermission(viewer, 'create'), false);
  assert.equal(hasPermission(viewer, 'delete'), false);
  assert.equal(hasPermission(viewer, 'pay'), false);
});

test('Staged CSV import detects headers, duplicates, warnings, and valid records', () => {
  const db = createSeedDatabase();
  const existingCode = db.employees[0].EmployeeCode;
  const csv = [
    'EmployeeCode,FullName,NationalID,Nationality,Gender,Mobile,HireDate,DepartmentCode,PositionName,BasicSalary',
    `${existingCode},مكرر,1010101010,سعودي,ذكر,0500000000,2026-12-19,HR,محاسب,8000`,
    'EMP-NEW-1,سالم فهد,1022334455,سعودي,ذكر,0551112223,2026-12-19,HR,مهندس,9000',
    'EMP-NEW-2,بدون هوية,,سعودي,أنثى,0554445556,2026-12-19,UNKNOWN,محاسبة,-500',
  ].join('\n');
  const res = validateEmployeeImportCsv(db, csv);
  assert.equal(res.summary.total, 3);
  assert.equal(res.summary.error, 1);
  assert.equal(res.summary.valid, 1);
  assert.equal(res.summary.warning, 1);
});

test('Data dictionary CSV, FE/BE split guide, and Section 6 Data Doctor checks work properly', () => {
  const dict = buildDataDictionaryCsv();
  assert.ok(dict.headers.length >= 5);
  assert.ok(dict.rows.length > 100);
  const guide = generateFeBeSplitGuide();
  assert.ok(guide.includes('LabHR_DB_BE.accdb'));
  assert.ok(guide.includes('LabHR_DB_FE.accdb'));

  const db = createSeedDatabase();
  const broken = {
    ...db,
    projects: db.projects!.map((p, idx) =>
      idx === 0 ? { ...p, StartDate: '2027-01-01', EndDate: '2026-01-01', ApprovedBudget: 100, ActualSpent: 500 } : p
    ),
    workCycles: [...db.workCycles!, { ...db.workCycles![0], CycleID: 999, CycleCode: 'CYC-DUP' }],
  };
  const issues = runDataDoctor(broken, '2026-12-19');
  assert.ok(issues.some((i) => i.id.startsWith('prj-date-')));
  assert.ok(issues.some((i) => i.id.startsWith('prj-budget-')));
  assert.ok(issues.some((i) => i.id.startsWith('cyc-overlap-')));
});

test('Master control computeDeductionAmount handles fixed and percent methods safely', () => {
  assert.equal(computeDeductionAmount('fixed', 250, 10000), 250);
  assert.equal(computeDeductionAmount('percent', 9.75, 10000), 975);
  assert.equal(computeDeductionAmount('percent', 5, 0), 0);
  assert.equal(computeDeductionAmount('fixed', -100, 10000), 0);
});

test('Payroll integrates recurring and single-month custom deductions plus custom deduct_day attendance status', () => {
  const db = createSeedDatabase();
  const emp = db.employees.find((e) => e.EmployeeID === 8)!;
  const fin = db.employeeFinancial.find((f) => f.EmployeeID === 8)!;

  // Baseline emp8 has seed deduction 200 for 2026-12
  const item = calculateEmployeePayroll(db, emp, '2026-12', 999);
  assert.equal(item.CustomDeductionsAmount, 200);

  // Add recurring 10% deduction and custom deduct_day status
  const updatedDb = {
    ...db,
    catalogs: {
      ...db.catalogs!,
      attendanceTypes: [
        ...db.catalogs!.attendanceTypes,
        { id: 99, name: 'انقطاع ميداني', code: 'ABS-F', salaryEffect: 'deduct_day' as const, isActive: true },
      ],
    },
    attendance: [
      ...db.attendance,
      {
        AttendanceID: 999,
        EmployeeID: 8,
        ShiftID: 1,
        AttendanceDate: '2026-12-19',
        CheckIn: '',
        CheckOut: '',
        Status: 'انقطاع ميداني',
        LateMinutes: 0,
        OvertimeHours: 0,
        Source: 'يدوي' as const,
        Notes: '',
      },
    ],
    deductions: [
      ...(db.deductions ?? []),
      {
        DeductionID: 2,
        EmployeeID: 8,
        Month: '2026-01',
        DeductionTypeID: 1,
        DeductionTypeName: 'تأمينات',
        CalcMethod: 'percent' as const,
        Value: 10,
        ComputedAmount: fin.BasicSalary * 0.1,
        IsRecurring: true,
        Reason: 'اختبار متكرر',
        DateIssued: '2026-12-01',
      },
    ],
  };

  const itemAfter = calculateEmployeePayroll(updatedDb, emp, '2026-12', 1000);
  assert.equal(itemAfter.CustomDeductionsAmount, 200 + fin.BasicSalary * 0.1);
  assert.equal(itemAfter.AbsenceDays, item.AbsenceDays + 1);
  assert.equal(itemAfter.NetSalary, itemAfter.GrossEarnings - itemAfter.TotalDeductions);
});

test('Bulk actions preview and apply cleanly across all employees or a specific department', () => {
  const db = createSeedDatabase();
  const raisePreview = previewBulkAction(db, {
    actionType: 'salary_raise',
    target: 'all',
    calcMethod: 'percent',
    value: 10,
    month: '2026-12',
    labelName: 'زيادة سنوية',
    reason: 'رفع الرواتب 10%',
    dateIssued: '2026-12-20',
  });
  assert.equal(raisePreview.affectedCount, db.employees.filter((e) => e.IsActive && e.Status !== 'منتهي').length);
  assert.ok(raisePreview.totalFinancialDelta > 0);

  const raised = applyBulkAction(db, {
    actionType: 'salary_raise',
    target: 'all',
    calcMethod: 'percent',
    value: 10,
    month: '2026-12',
    labelName: 'زيادة سنوية',
    reason: 'رفع الرواتب 10%',
    dateIssued: '2026-12-20',
  });
  const emp1Old = db.employeeFinancial.find((f) => f.EmployeeID === 1)!.BasicSalary;
  const emp1New = raised.nextDb.employeeFinancial.find((f) => f.EmployeeID === 1)!.BasicSalary;
  assert.equal(emp1New, Math.round(emp1Old * 1.1 * 100) / 100);
  // Original db was not mutated
  assert.equal(db.employeeFinancial.find((f) => f.EmployeeID === 1)!.BasicSalary, emp1Old);

  // Department-filtered mass leave days update
  const hrDeptId = 2;
  const hrCount = db.employees.filter((e) => e.DepartmentID === hrDeptId && e.IsActive).length;
  const leaveRes = applyBulkAction(db, {
    actionType: 'mass_leave_days',
    target: hrDeptId,
    calcMethod: 'set',
    value: 35,
    month: '2026-12',
    labelName: '',
    reason: 'تعديل إجازة الموارد البشرية',
    dateIssued: '2026-12-20',
  });
  assert.equal(leaveRes.affectedCount, hrCount);
  assert.equal(leaveRes.nextDb.employeeFinancial.find((f) => f.EmployeeID === 2)!.AnnualLeaveEntitlement, 35);
  assert.equal(leaveRes.nextDb.employeeFinancial.find((f) => f.EmployeeID === 1)!.AnnualLeaveEntitlement, 30);

  // Mass deduction, bonus, allowance
  const dedRes = applyBulkAction(db, {
    actionType: 'mass_deduction',
    target: hrDeptId,
    calcMethod: 'fixed',
    value: 150,
    month: '2026-12',
    labelName: 'خصم موحد',
    reason: 'اختبار',
    isRecurring: false,
    dateIssued: '2026-12-20',
  });
  assert.equal((dedRes.nextDb.deductions ?? []).length, (db.deductions ?? []).length + hrCount);

  const bonusRes = applyBulkAction(db, {
    actionType: 'mass_bonus',
    target: hrDeptId,
    calcMethod: 'fixed',
    value: 400,
    month: '2026-12',
    labelName: 'مكافأة فريق',
    reason: 'اختبار',
    dateIssued: '2026-12-20',
  });
  assert.equal(bonusRes.nextDb.bonuses.length, db.bonuses.length + hrCount);

  const allowRes = applyBulkAction(db, {
    actionType: 'mass_allowance',
    target: hrDeptId,
    calcMethod: 'fixed',
    value: 250,
    month: '2026-12',
    labelName: 'بدل ميدان',
    reason: 'اختبار',
    isFixed: true,
    dateIssued: '2026-12-20',
  });
  assert.equal(allowRes.nextDb.allowances.length, db.allowances.length + hrCount);

  // Dynamic catalogs are populated by default
  assert.ok(getActiveCatalogNames(db, 'allowanceTypes').includes('سكن'));
  assert.ok(getActiveCatalogNames(db, 'permissionTypes').includes('خروج شخصي'));
  assert.ok(getActiveCatalogNames(db, 'holidayTypes').includes('وطنية'));
  assert.ok(getActiveCatalogNames(db, 'careTypes').includes('طبي'));
});

test('Schema blueprint includes all 46 tables including HR, Decisions, and ERP sections 15-18 and exports cleanly', () => {
  const db = createSeedDatabase();
  const names = SCHEMA_TABLES.map((t) => t.tableName);
  assert.ok(names.includes('tblDeductionTypes'));
  assert.ok(names.includes('tblDeductions'));
  assert.ok(names.includes('tblCatalogs'));
  assert.ok(names.includes('tblOvertimeRequests'));
  // ERP Sections 15-18
  for (const erpTable of [
    'tblAccounts',
    'tblJournalEntries',
    'tblJournalDetails',
    'tblVouchers',
    'tblSuppliers',
    'tblPurchaseOrders',
    'tblPurchaseDetails',
    'tblWarehouses',
    'tblInventoryItems',
    'tblStockMovements',
  ]) {
    assert.ok(names.includes(erpTable), `Missing ERP table ${erpTable}`);
  }
  assert.equal(SCHEMA_TABLES.length, 46);

  const payrollTbl = SCHEMA_TABLES.find((t) => t.tableName === 'tblPayrollDetails')!;
  assert.ok(payrollTbl.fields.some((f) => f.name === 'CustomDeductionsAmount'));

  const otTbl = SCHEMA_TABLES.find((t) => t.tableName === 'tblOvertimeRequests')!;
  assert.ok(otTbl.fields.some((f) => f.name === 'DecisionNotes'));
  assert.ok(otTbl.fields.some((f) => f.name === 'ReviewedAt'));
  assert.ok(SCHEMA_RELATIONS.some((r) => r.toTable === 'tblOvertimeRequests' && r.fromTable === 'tblEmployees'));
  const ddl = generateAccessSQL();
  assert.ok(ddl.includes('CREATE TABLE [tblOvertimeRequests]'));
  assert.ok(ddl.includes('CREATE TABLE [tblAccounts]'));
  assert.ok(ddl.includes('CREATE TABLE [tblJournalDetails]'));
  assert.ok(ddl.includes('CREATE TABLE [tblPurchaseOrders]'));
  assert.ok(ddl.includes('CREATE TABLE [tblStockMovements]'));
  assert.ok(!/\bCHECK\s*\(/i.test(ddl));

  for (const tbl of SCHEMA_TABLES) {
    const exported = getExportableTableRows(db, tbl.tableName);
    assert.ok(exported !== null, `Missing exporter for ${tbl.tableName}`);
  }
  assert.ok((getExportableTableRows(db, 'tblDeductionTypes')?.rows.length ?? 0) >= 6);
  assert.ok((getExportableTableRows(db, 'tblCatalogs')?.rows.length ?? 0) >= 20);
  assert.ok((getExportableTableRows(db, 'tblOvertimeRequests')?.rows.length ?? 0) >= 5);
  assert.ok((getExportableTableRows(db, 'tblAccounts')?.rows.length ?? 0) >= 20);
  assert.ok((getExportableTableRows(db, 'tblStockMovements')?.rows.length ?? 0) >= 5);
});

test('Excel/CSV attendance matrix parser matches Arabic/English headers, auto-computes late/OT, and flags duplicates/errors', () => {
  const db = createSeedDatabase();
  const emp1 = db.employees[0];
  const existingAtt = db.attendance[0];
  const existingEmp = db.employees.find((e) => e.EmployeeID === existingAtt.EmployeeID)!;

  const matrix = [
    ['FingerprintID', 'AttendanceDate', 'CheckIn', 'CheckOut', 'Notes'],
    [emp1.FingerprintID, '2026-12-25', '08:35', '17:30', 'بصمة اختبار'],
    [existingEmp.FingerprintID, existingAtt.AttendanceDate, '08:00', '16:00', 'مكرر'],
    ['UNKNOWN-9999', '2026-12-25', '08:00', '16:00', 'غير معروف'],
    [emp1.FingerprintID, 'bad-date', '08:00', '16:00', 'تاريخ خاطئ'],
  ];

  const parsed = parseAttendanceMatrix(db, matrix);
  assert.equal(parsed.summary.total, 4);
  assert.equal(parsed.summary.valid, 1);
  assert.equal(parsed.summary.warning, 1);
  assert.equal(parsed.summary.error, 2);

  const validRow = parsed.rows[0];
  assert.equal(validRow.employeeId, emp1.EmployeeID);
  assert.equal(validRow.lateMinutes, 35);
  assert.equal(validRow.overtimeHours, 1.5);
  assert.equal(validRow.status, 'متأخر');

  const builtSkipWarn = buildAttendanceRecordsFromStaged(parsed.rows, false);
  const builtKeepWarn = buildAttendanceRecordsFromStaged(parsed.rows, true);
  assert.equal(builtSkipWarn.length, 1);
  assert.equal(builtKeepWarn.length, 2);
  assert.equal(builtKeepWarn[0].Source, 'بصمة');
});

test('Auto-backup snapshot builder produces deterministic checksum and accurate counts', () => {
  const db = createSeedDatabase();
  const snap1 = buildAutoBackupSnapshot(db, 'اختبار 1', 'manual');
  const snap2 = buildAutoBackupSnapshot(db, 'اختبار 2', 'auto');
  assert.equal(snap1.checksum, snap2.checksum);
  assert.equal(snap1.checksum, computeQuickChecksum(snap1.payload));
  assert.equal(snap1.employeesCount, db.employees.length);
  assert.equal(snap1.attendanceCount, db.attendance.length);
  assert.ok(snap1.sizeKb > 1);
});

test('Bulk decision review merges leaves, overtime, permissions, supports instant status filters, and exports only approved/rejected items', () => {
  const db = createSeedDatabase();
  const rows = buildUnifiedDecisionRows(db);
  const counts = computeDecisionCounts(rows);

  assert.equal(counts.all, db.leaveRequests.length + (db.overtimeRequests?.length ?? 0) + db.permissions.length);
  assert.ok(counts.pending > 0);
  assert.ok(counts.approved > 0);
  assert.ok(counts.rejected > 0);

  const pendingOnly = filterDecisionRows(rows, { statusFilter: 'pending', typeFilter: 'all', searchQuery: '' });
  const approvedOnly = filterDecisionRows(rows, { statusFilter: 'approved', typeFilter: 'all', searchQuery: '' });
  const rejectedOnly = filterDecisionRows(rows, { statusFilter: 'rejected', typeFilter: 'all', searchQuery: '' });
  assert.equal(pendingOnly.length, counts.pending);
  assert.equal(approvedOnly.length, counts.approved);
  assert.equal(rejectedOnly.length, counts.rejected);

  // Batch approve one pending leave and one pending overtime with custom notes
  const targetLeave = db.leaveRequests.find((l) => l.Status === 'قيد الانتظار')!;
  const targetOt = (db.overtimeRequests ?? []).find((o) => o.Status === 'قيد الانتظار')!;
  const res = applyBulkDecisionToDb(
    db,
    [
      { kind: 'leave', id: targetLeave.LeaveID },
      { kind: 'overtime', id: targetOt.OvertimeID },
    ],
    'معتمد',
    'قرار جماعي اختباري',
    'طارق عبدالله المنصور',
    '2026-12-20 10:30'
  );
  assert.equal(res.changedCount, 2);
  const updatedLeave = res.nextDb.leaveRequests.find((l) => l.LeaveID === targetLeave.LeaveID)!;
  const updatedOt = (res.nextDb.overtimeRequests ?? []).find((o) => o.OvertimeID === targetOt.OvertimeID)!;
  assert.equal(updatedLeave.Status, 'معتمد');
  assert.equal(updatedLeave.DecisionNotes, 'قرار جماعي اختباري');
  assert.equal(updatedOt.Status, 'معتمد');
  assert.equal(updatedOt.ApprovedBy, 'طارق عبدالله المنصور');
  assert.equal(updatedOt.ReviewedAt, '2026-12-20 10:30');
  assert.ok(res.nextDb.auditLog[0].Details.includes('قرار جماعي اختباري'));

  // Audit export strictly includes approved/rejected items from selection and excludes pending
  const afterRows = buildUnifiedDecisionRows(res.nextDb);
  const stillPending = afterRows.find((r) => r.status === 'قيد الانتظار')!;
  const oneRejected = afterRows.find((r) => r.status === 'مرفوض')!;
  const audit = buildDecisionAuditRows(afterRows, [
    makeDecisionKey('leave', targetLeave.LeaveID),
    makeDecisionKey('overtime', targetOt.OvertimeID),
    oneRejected.key,
    stillPending.key,
  ]);
  assert.equal(audit.summary.totalExported, 3);
  assert.equal(audit.summary.approvedCount, 2);
  assert.equal(audit.summary.rejectedCount, 1);
  assert.equal(audit.summary.excludedPendingCount, 1);
  assert.equal(audit.summary.approvedLeaveDays, targetLeave.DaysCount);
  assert.equal(audit.summary.approvedOvertimeHours, targetOt.HoursCount);

  const csv = buildDecisionAuditCsvContent(audit.exportRows);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('قرار جماعي اختباري'));
  assert.ok(csv.includes('مقبول (معتمد)'));
  assert.ok(csv.includes('مرفوض'));
});

test('ERP Accounting engine maintains balanced Trial Balance, Balance Sheet, reversal, voucher & payroll journal posting', () => {
  const db = createSeedDatabase();
  const accounts = db.accounts!;
  const journals = db.journalEntries!;

  const tb = computeTrialBalance(accounts, journals);
  assert.equal(tb.isBalanced, true);
  assert.equal(tb.totalDebit, tb.totalCredit);

  const fs = computeFinancialStatements(accounts, journals);
  assert.equal(fs.balanceSheetBalanced, true);

  // Reject unbalanced journal entry and non-postable parent account
  const unbalancedCheck = validateJournalForPosting(
    {
      JournalID: 99,
      JournalNo: 'JV-BAD',
      JournalDate: '2026-12-20',
      EntryType: 'يدوي',
      SourceModule: 'اختبار',
      ReferenceNo: '',
      Description: 'غير متوازن',
      Status: 'مسودة',
      CreatedBy: 'test',
      ApprovedBy: '',
      PostedAt: '',
      lines: [
        { JournalDetailID: 1, JournalID: 99, AccountID: 1, CostCenter: '', ProjectID: null, Debit: 1000, Credit: 0, Memo: '' },
        { JournalDetailID: 2, JournalID: 99, AccountID: 4, CostCenter: '', ProjectID: null, Debit: 0, Credit: 500, Memo: '' },
      ],
    },
    accounts
  );
  assert.equal(unbalancedCheck.ok, false);
  assert.ok(unbalancedCheck.errors.some((e) => e.includes('غير قابل للترحيل')));
  assert.ok(unbalancedCheck.errors.some((e) => e.includes('غير متوازن')));

  // Payroll journal posting produces a balanced double entry
  const payRes = createPayrollJournalEntry(db, db.settings.ActivePayrollMonth, 50, 'JV-2026-0050', 'مدير النظام');
  assert.ok(payRes.entry);
  const payTotals = computeJournalTotals(payRes.entry.lines);
  assert.equal(payTotals.isBalanced, true);

  // Reversal flips debit and credit accurately
  const orig = journals.find((j) => j.Status === 'مرحّل')!;
  const rev = createReverseJournalEntry(orig, 51, 'JV-2026-0051', '2026-12-20', 'مدير النظام');
  assert.equal(rev.lines[0].Debit, orig.lines[0].Credit);
  assert.equal(rev.lines[0].Credit, orig.lines[0].Debit);
  assert.equal(computeJournalTotals(rev.lines).isBalanced, true);

  // Voucher creates balanced journal entry
  const voucher = db.vouchers!.find((v) => v.Status === 'مسودة') ?? db.vouchers![0];
  const vJe = createJournalFromVoucher(voucher, 52, 'JV-2026-0052', 'مدير النظام', '2026-12-20 12:00');
  assert.equal(computeJournalTotals(vJe.lines).isBalanced, true);

  // Trial Balance remains balanced after adding payroll & voucher journal entries
  const tbAfter = computeTrialBalance(accounts, [...journals, payRes.entry, vJe]);
  assert.equal(tbAfter.isBalanced, true);
});

test('ERP Procurement & Inventory engines enforce PO totals, zero/negative & stock guards, and low-stock alerts', () => {
  const db = createSeedDatabase();
  const poTotals = recomputePurchaseOrderTotals(
    [
      { PurchaseDetailID: 1, PurchaseID: 1, ItemID: 1, Quantity: 10, ReceivedQty: 0, Unit: 'قطعة', UnitPrice: 100, LineTotal: 1000 },
      { PurchaseDetailID: 2, PurchaseID: 1, ItemID: 2, Quantity: 5, ReceivedQty: 0, Unit: 'قطعة', UnitPrice: 200, LineTotal: 1000 },
    ],
    200,
    15
  );
  assert.equal(poTotals.SubTotal, 2000);
  assert.equal(poTotals.DiscountAmount, 200);
  assert.equal(poTotals.TaxAmount, 270);
  assert.equal(poTotals.NetTotal, 2070);

  const movements = db.stockMovements!;
  const items = db.inventoryItems!;
  const warehouses = db.warehouses!;

  // Zero/negative quantity blocked
  const zeroCheck = validateStockMovement(
    { DocType: 'استلام مخزني', ItemID: 1, Quantity: 0, SourceWarehouseID: null, TargetWarehouseID: 1 },
    movements
  );
  assert.equal(zeroCheck.ok, false);

  // Insufficient warehouse stock blocked
  const curBal = computeStockBalanceByItem(1, movements, 1);
  const overIssue = validateStockMovement(
    { DocType: 'صرف مخزني', ItemID: 1, Quantity: curBal + 500, SourceWarehouseID: 1, TargetWarehouseID: null },
    movements
  );
  assert.equal(overIssue.ok, false);

  // Inventory summary flags seeded low-stock items (ITM-103, ITM-105)
  const summary = computeInventorySummary(items, warehouses, movements);
  assert.ok(summary.totalValue > 0);
  const lowCodes = summary.rows.filter((r) => r.isLowStock).map((r) => r.item.ItemCode);
  assert.ok(lowCodes.includes('ITM-103'));
  assert.ok(lowCodes.includes('ITM-105'));
});

test('Supply voucher numbers are manual, required, and unique regardless of surrounding spaces or case', () => {
  const existingMovements = [{ DocNo: 'SUP-2026-001' }];

  assert.equal(validateSupplyVoucherNumber('', existingMovements).ok, false);
  assert.equal(validateSupplyVoucherNumber('  ', existingMovements).ok, false);
  assert.equal(validateSupplyVoucherNumber(' sup-2026-001 ', existingMovements).ok, false);
  assert.equal(validateSupplyVoucherNumber('SUP-2026-002', existingMovements).ok, true);
});

test('Employee 360 dossier and All-Employees 360 matrix aggregate all HR, Field Ops, ERP, and Audit data accurately', () => {
  const db = createSeedDatabase();
  const d1 = buildEmployee360Dossier(db, 1, '2026-12-19');
  assert.ok(d1);
  assert.equal(d1.employee.EmployeeID, 1);
  assert.ok(d1.department && d1.position);
  assert.ok(d1.subordinates.length >= 1);
  assert.ok(d1.kpi.totalLinkedRecords > 0);
  assert.ok(d1.activePayroll.NetSalary > 0);
  assert.equal(buildEmployee360Dossier(db, 999999), null);

  // Project manager (emp 5) gets linked projects/sites/ERP records
  const d5 = buildEmployee360Dossier(db, 5, '2026-12-19');
  assert.ok(d5);
  assert.ok(d5.projectsManaged.length >= 1);
  assert.ok(d5.workCycles.length >= 1);
  assert.ok(d5.relatedPurchaseOrders.length >= 1);

  // All-Employees 360 matrix returns one complete row per employee with all 114 columns populated
  const matrix = buildAllEmployees360Matrix(db, '2026-12-19');
  assert.equal(matrix.length, db.employees.length);
  assert.ok(ALL_EMPLOYEES_360_COLUMNS.length >= 100);
  const netSum = matrix.reduce((s, r) => s + r.NetSalary, 0);
  assert.ok(netSum > 0);
});

test('Access-compatible Excel query workbook builders cover single employee, all 34 Access queries, and use canonical tblLeaves SQL', () => {
  const db = createSeedDatabase();
  const queries = generateAccessQueries();
  const q360 = queries.find((q) => q.name === 'qryEmployee360Master');
  assert.ok(q360);
  assert.ok(q360.sql.includes('FROM tblLeaves AS lr'));
  assert.equal(q360.sql.includes('tblLeaveRequests'), false);

  // Single employee Access-compatible sheets
  const emp1Sheets = buildEmployeeAccessQueryWorkbookSheets(db, 1, '2026-12-19');
  const emp1Names = emp1Sheets.map((s) => s.name);
  for (const required of [
    'فهرس_استعلامات_Access',
    'qryEmployee360Master',
    'tblEmployees',
    'tblEmployeeFinancial',
    'tblEmployeeCompliance',
    'tblContracts',
    'tblPayrollDetails',
    'tblAttendance',
    'tblLeaves',
    'tblLoans',
    'tblAssets',
    'qryAttendanceSummary',
    'qryLeaveBalances',
    'qryActiveLoans',
    'qryAssetsCustody',
    'qryPayrollDetailedSlip',
  ]) {
    assert.ok(emp1Names.includes(required), `Missing single-employee sheet: ${required}`);
  }
  assert.equal(emp1Names.includes('tblLeaveRequests'), false);

  // Strictly scoped to employee 1
  const tblAtt = emp1Sheets.find((s) => s.name === 'tblAttendance')!;
  const empIdIdx = tblAtt.headers.indexOf('EmployeeID');
  assert.ok(empIdIdx >= 0);
  for (const row of tblAtt.rows) {
    assert.equal(row[empIdIdx], 1);
  }
  const tblEmp = emp1Sheets.find((s) => s.name === 'tblEmployees')!;
  assert.equal(tblEmp.rows.length, 1);
  assert.equal(tblEmp.headers.includes('Photo'), false);

  // Non-existent employee returns empty array
  assert.equal(buildEmployeeAccessQueryWorkbookSheets(db, 999999).length, 0);

  // All-employees & all 34 saved Access queries workbook
  const allSheets = buildAllAccessQueriesWorkbookSheets(db, '2026-12-19', true);
  const allNames = allSheets.map((s) => s.name);
  assert.ok(allNames.includes('فهرس_استعلامات_Access'));
  assert.ok(allNames.includes('qryAllEmp360_Full'));
  for (const q of queries) {
    assert.ok(allNames.includes(q.name), `Missing Access query sheet: ${q.name}`);
  }
  const fullSheet = allSheets.find((s) => s.name === 'qryAllEmp360_Full')!;
  assert.equal(fullSheet.rows.length, db.employees.length);
  assert.equal(fullSheet.headers[0], 'EmployeeID');
  assert.equal(fullSheet.headers.length, ALL_EMPLOYEES_360_COLUMNS.length + 1);
});

test('Access .accdb bridge payload includes all 47 tables, 34 queries, canonical names, and zero CHECK rules', () => {
  const db = createSeedDatabase();
  const ddl = parseAccessDdlStatements();
  assert.equal(ddl.createTables.length, SCHEMA_TABLES.length);
  assert.ok(ddl.fkConstraints.length >= 20);

  for (const t of ddl.createTables) {
    assert.equal(t.sql.includes('--'), false, `Comments should be stripped in ${t.tableName}`);
    assert.equal(/\bCHECK\s*\(/i.test(t.sql), false, `Decision 4 violated: CHECK found in ${t.tableName}`);
    assert.equal(/TEXT\(\s*—\s*\)/i.test(t.sql), false, `Invalid TEXT size in ${t.tableName}`);
  }

  const payload = buildAccessRelationalSyncPayload(db);
  const createdNames = payload.createTables.map((t) => t.tableName);
  assert.equal(payload.createTables.length, SCHEMA_TABLES.length + 1);
  assert.ok(createdNames.includes('tblEmployees'));
  assert.ok(createdNames.includes('tblEmployeeFinancial'));
  assert.ok(createdNames.includes('tblEmployeeCompliance'));
  assert.ok(createdNames.includes('tblLeaves'));
  assert.ok(createdNames.includes('tblSettings'));
  assert.equal(createdNames.includes('tblLeaveRequests'), false);

  assert.equal(payload.queries.length, generateAccessQueries().length);
  const empTable = payload.tables.find((t) => t.tableName === 'tblEmployees')!;
  assert.equal(empTable.rows.length, db.employees.length);
  assert.equal(empTable.headers.includes('Photo'), false);
  const settingsTable = payload.tables.find((t) => t.tableName === 'tblSettings')!;
  assert.equal(settingsTable.rows.length, 1);
});

test('Advanced filter helpers match department, request type (leave/permission), and date ranges accurately', () => {
  const db = createSeedDatabase();
  assert.equal(matchesDateRange('2026-12-15', '2026-12-01', '2026-12-31'), true);
  assert.equal(matchesDateRange('2026-11-30', '2026-12-01', '2026-12-31'), false);
  assert.equal(matchesDateRange('', '2026-12-01', '2026-12-31'), false);
  assert.equal(matchesDateOverlap('2026-12-01', '2026-12-10', '2026-12-08', '2026-12-20'), true);
  assert.equal(matchesDateOverlap('2026-11-01', '2026-11-10', '2026-12-01', '2026-12-20'), false);
  assert.equal(matchesEmployeeDept(db, 1, String(db.employees[0].DepartmentID)), true);
  assert.equal(matchesEmployeeDept(db, 1, '999999'), false);
  assert.equal(matchesDirectDept(2, '2'), true);
  assert.equal(matchesDirectDept(null, '2'), false);
  assert.equal(matchesSearchText('معمل', ['فحص المعمل المركزي']), true);
  assert.equal(matchesSearchText('غير موجود', ['فحص المعمل المركزي']), false);

  const noOtRows = buildUnifiedDecisionRows(db, { includeOvertime: false });
  assert.equal(noOtRows.some((r) => r.kind === 'overtime'), false);
  const firstLeave = noOtRows.find((r) => r.kind === 'leave')!;
  const filtered = filterDecisionRows(noOtRows, {
    statusFilter: 'all',
    typeFilter: 'leave',
    searchQuery: '',
    departmentId: String(firstLeave.departmentId),
    dateFrom: firstLeave.dateSort,
    dateTo: firstLeave.endDate,
  });
  assert.ok(filtered.length >= 1);
  assert.ok(filtered.every((r) => r.kind === 'leave' && r.departmentId === firstLeave.departmentId));
});

test('Morning briefing, monthly schedule conflict grid, month lock, and backup reminder work deterministically', () => {
  const db = createSeedDatabase();
  const briefing = computeMorningBriefing(db, '2026-12-19', 7);
  assert.ok(briefing.pendingApprovalsCount >= 0);
  assert.ok(Array.isArray(briefing.items));

  const grid = buildMonthlyScheduleGrid(db, 2026, 11, 'all');
  assert.equal(grid.length, 42);
  assert.equal(grid.filter((c) => c.inCurrentMonth).length, 31);

  // Inject deliberate overlap conflict (employee 1 has attendance AND leave on 2026-12-15)
  const conflictDb = {
    ...db,
    attendance: [
      {
        AttendanceID: 9999,
        EmployeeID: 1,
        ShiftID: 1,
        AttendanceDate: '2026-12-15',
        CheckIn: '08:00',
        CheckOut: '16:00',
        Status: 'حاضر' as const,
        LateMinutes: 0,
        OvertimeHours: 0,
        Source: 'يدوي' as const,
        Notes: '',
      },
    ],
    leaveRequests: [
      {
        LeaveID: 9999,
        EmployeeID: 1,
        LeaveTypeID: 1,
        StartDate: '2026-12-14',
        EndDate: '2026-12-16',
        DaysCount: 3,
        Reason: 'اختبار تعارض',
        Status: 'معتمد' as const,
        RequestDate: '2026-12-10',
        ApprovedBy: 'المدير',
      },
    ],
  };
  const conflictGrid = buildMonthlyScheduleGrid(conflictDb, 2026, 11, 'all');
  const cell15 = conflictGrid.find((c) => c.isoDate === '2026-12-15')!;
  assert.equal(cell15.hasConflict, true);

  const settingsWithLock = { ...db.settings, LockedMonths: ['2026-12', '2026-11'] };
  assert.deepEqual(getLockedMonths(settingsWithLock), ['2026-11', '2026-12']);
  assert.equal(isMonthLocked(settingsWithLock, '2026-12-15'), true);
  assert.equal(isMonthLocked(settingsWithLock, '2027-01-01'), false);
  assert.equal(formatMonthAr('2026-12'), 'ديسمبر 2026');

  const nowMs = Date.parse('2026-12-23T12:00:00Z');
  const overdue = getBackupReminderStatus({
    reminderDays: 7,
    lastBackupIso: '2026-12-10T12:00:00Z',
    nowMs,
    hasData: true,
    ignoreSnooze: true,
  });
  assert.equal(overdue.overdue, true);
  assert.equal(overdue.daysSinceBackup, 13);

  const fresh = getBackupReminderStatus({
    reminderDays: 7,
    lastBackupIso: '2026-12-22T12:00:00Z',
    nowMs,
    hasData: true,
    ignoreSnooze: true,
  });
  assert.equal(fresh.overdue, false);
});

test('Operations suite: EOS settlement, payroll variance, pre-close checklist, ledger, reminders, expiry, data health wizard, letters, recycle bin, and column prefs', () => {
  const db = createSeedDatabase();

  // 1. EOS calculator (day-based, zero invented defaults)
  const eos = calculateEndOfServiceSettlement({
    basicSalary: 3000,
    hireDate: '2020-01-01',
    terminationDate: '2026-01-01',
    remainingLeaveDays: 10,
    workedDaysInFinalMonth: 15,
    pendingLoansDeduction: 500,
    pendingDebtsDeduction: 200,
    otherAdditions: 100,
    otherDeductions: 50,
    rateFirst5DaysPerYear: 15,
    rateAfter5DaysPerYear: 30,
    workingDaysPerMonth: 30,
    reason: 'استقالة',
  });
  assert.equal(eos.dailyRate, 100);
  assert.ok(eos.yearsOfService >= 6);
  assert.equal(eos.leaveCompensation, 1000);
  assert.equal(eos.finalMonthSalary, 1500);
  assert.equal(eos.totalDeductions, 750);
  assert.equal(eos.finalSettlement, Math.round((eos.grossEntitlements - 750) * 100) / 100);

  // Zero rates produce 0 EOS (zero invented defaults!)
  const eosZeroRate = calculateEndOfServiceSettlement({
    basicSalary: 3000,
    hireDate: '2020-01-01',
    terminationDate: '2026-01-01',
    remainingLeaveDays: 0,
    workedDaysInFinalMonth: 0,
    pendingLoansDeduction: 0,
    pendingDebtsDeduction: 0,
    rateFirst5DaysPerYear: 0,
    rateAfter5DaysPerYear: 0,
    workingDaysPerMonth: 30,
    reason: 'استقالة',
  });
  assert.equal(eosZeroRate.eosAmount, 0);

  // 2. Payroll variance
  const variance = comparePayrollMonths(db, '2026-12', '2026-11');
  assert.equal(variance.currentMonth, '2026-12');
  assert.equal(variance.previousMonth, '2026-11');
  assert.ok(Array.isArray(variance.rows));

  // 3. Pre-close checklist
  const checklist = buildPreCloseChecklist(db, '2026-12');
  assert.equal(checklist.items.length, 6);
  assert.equal(checklist.okCount + checklist.warnCount + checklist.blockerCount, 6);

  // 4. Unified employee financial ledger
  const empId = db.employees[0].EmployeeID;
  const ledger = buildEmployeeFinancialLedger(db, empId);
  assert.equal(ledger.employeeId, empId);
  assert.equal(ledger.netBalance, Math.round((ledger.totalCredit - ledger.totalDebit) * 100) / 100);

  // 5. Personal reminders due filter
  const due = getDueReminders(
    [
      { id: '1', title: 'قريب', dueDate: '2026-12-25', priority: 'عاجل', employeeId: null, departmentId: null, notes: '', done: false, createdAt: '2026-12-20' },
      { id: '2', title: 'منجز', dueDate: '2026-12-21', priority: 'عادي', employeeId: null, departmentId: null, notes: '', done: true, createdAt: '2026-12-20' },
      { id: '3', title: 'بعيد', dueDate: '2027-03-01', priority: 'عادي', employeeId: null, departmentId: null, notes: '', done: false, createdAt: '2026-12-20' },
    ],
    '2026-12-23',
    7
  );
  assert.equal(due.length, 1);
  assert.equal(due[0].id, '1');

  // 6. Unified expiry directory
  const expiryItems = buildUnifiedExpiryDirectory(db, '2026-12-19', 365);
  assert.ok(Array.isArray(expiryItems));

  // 7. Enhanced data health wizard detects duplicate National ID & fully-paid active loan
  const dirtyDb = {
    ...db,
    employees: [
      { ...db.employees[0], NationalID: '1234567890' },
      { ...db.employees[1], NationalID: '1234567890' },
      ...db.employees.slice(2),
    ],
    loans: [
      ...db.loans,
      {
        LoanID: 9998,
        EmployeeID: empId,
        TotalAmount: 1000,
        InstallmentsCount: 2,
        MonthlyInstallment: 500,
        PaidAmount: 1000,
        StartMonth: '2026-10',
        Reason: 'اختبار',
        Status: 'نشطة' as const,
      },
    ],
  };
  const wizardIssues = runEnhancedDataHealthScan(dirtyDb, '2026-12-23');
  assert.ok(wizardIssues.some((i) => i.category === 'تكرار الهوية'));
  assert.ok(wizardIssues.some((i) => i.autoFixType === 'normalize_loan_status' && i.loanId === 9998));

  // 8. Letter template placeholder rendering
  const rendered = renderLetterText('شهادة للموظف {الاسم} في {الشركة} براتب {الراتب}', {
    settings: { ...db.settings, CompanyName: 'معمل الفحص المركزي' },
    employee: { ...db.employees[0], FullName: 'أحمد علي' },
    financial: { ...db.employeeFinancial[0], BasicSalary: 5000 },
  });
  assert.equal(rendered, 'شهادة للموظف أحمد علي في معمل الفحص المركزي براتب 5,000');

  // 9. Recycle bin 30-day retention helper
  const rb = createRecycleEntry(
    { entityKind: 'employee', entityLabelAr: 'موظف', recordRef: 'E-1', summary: 'سعيد', payload: {} },
    '2026-12-01T00:00:00.000Z'
  );
  assert.equal(daysUntilRecycleExpiry(rb.expiresAt, '2026-12-11T00:00:00.000Z'), 20);
  assert.equal(daysUntilRecycleExpiry(rb.expiresAt, '2027-02-01T00:00:00.000Z'), 0);

  // 10. Table column preferences ordering & hiding
  const visibleCols = getVisibleOrderedColumns(
    [
      { key: 'a', label: 'أ' },
      { key: 'b', label: 'ب' },
      { key: 'c', label: 'ج' },
    ],
    { order: ['c', 'a', 'b'], hidden: ['b'] }
  );
  assert.deepEqual(visibleCols.map((c) => c.key), ['c', 'a']);
});


