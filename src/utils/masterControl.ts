import type {
  Allowance,
  Bonus,
  CatalogItem,
  CatalogKey,
  DeductionCalcMethod,
  DeductionRecord,
  DeductionType,
  EmployeeFinancial,
  HRDatabase,
  SystemCatalogs,
} from '../types/hr';

function roundMoneyLocal(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export const CATALOG_META: Record<
  CatalogKey,
  { label: string; description: string; hasPaidFlag?: boolean; hasSalaryEffect?: boolean }
> = {
  allowanceTypes: {
    label: 'أنواع البدلات',
    description: 'تظهر مباشرة في نموذج العقود والبدلات والعمليات الجماعية.',
  },
  permissionTypes: {
    label: 'أنواع المأذونيات',
    description: 'تظهر مباشرة في شاشة طلبات الاستئذان والمأذونيات.',
  },
  attendanceTypes: {
    label: 'أنواع الحضور والغياب',
    description: 'تحدد الحالات المتاحة وأثرها المالي في احتساب الرواتب.',
    hasSalaryEffect: true,
  },
  bonusTypes: {
    label: 'أنواع المكافآت',
    description: 'قائمة أنواع المكافآت والحوافز المرتبطة بمسير الرواتب.',
  },
  penaltyTypes: {
    label: 'أنواع الجزاءات',
    description: 'قائمة المخالفات والجزاءات الإدارية والمالية.',
  },
  holidayTypes: {
    label: 'أنواع العطلات',
    description: 'تصنيفات العطلات الرسمية والدينية والإدارية والخاصة بالمشاريع.',
  },
  careTypes: {
    label: 'أنواع الرعاية',
    description: 'تصنيفات الرعاية الطبية والاجتماعية والإعاشة المنفصلة عن الرواتب.',
  },
};

export function createDefaultCatalogs(): SystemCatalogs {
  return {
    allowanceTypes: [
      { id: 1, name: 'سكن', code: 'HOUSING', isActive: true },
      { id: 2, name: 'مواصلات', code: 'TRANS', isActive: true },
      { id: 3, name: 'طبيعة عمل', code: 'NATURE', isActive: true },
      { id: 4, name: 'اتصالات', code: 'TELECOM', isActive: true },
      { id: 5, name: 'إعاشة', code: 'FOOD', isActive: true },
      { id: 6, name: 'بدل إشراف', code: 'SUPERV', isActive: true },
      { id: 7, name: 'بدل ميدان', code: 'FIELD', isActive: true },
      { id: 8, name: 'أخرى', code: 'OTHER', isActive: true },
    ],
    permissionTypes: [
      { id: 1, name: 'خروج شخصي', code: 'PERS', isActive: true },
      { id: 2, name: 'مراجعة طبية', code: 'MED', isActive: true },
      { id: 3, name: 'مهمة عمل', code: 'MISSION', isActive: true },
      { id: 4, name: 'تأخير مسموح', code: 'GRACE', isActive: true },
    ],
    attendanceTypes: [
      { id: 1, name: 'حاضر', code: 'P', salaryEffect: 'none', isActive: true },
      { id: 2, name: 'متأخر', code: 'L', salaryEffect: 'deduct_hour', isActive: true },
      { id: 3, name: 'غائب', code: 'A', salaryEffect: 'deduct_day', isActive: true },
      { id: 4, name: 'إجازة', code: 'LV', salaryEffect: 'none', isActive: true },
      { id: 5, name: 'عطلة رسمية', code: 'HOL', salaryEffect: 'none', isActive: true },
      { id: 6, name: 'مهمة عمل خارجية', code: 'TRV', salaryEffect: 'none', isActive: true },
    ],
    bonusTypes: [
      { id: 1, name: 'مكافأة أداء', code: 'PERF', isActive: true },
      { id: 2, name: 'مكافأة إنجاز مشروع', code: 'PROJ', isActive: true },
      { id: 3, name: 'عمولة مبيعات', code: 'COMM', isActive: true },
      { id: 4, name: 'حافز التزام وحضور', code: 'ATT', isActive: true },
      { id: 5, name: 'مكافأة سنوية / عيد', code: 'ANNUAL', isActive: true },
    ],
    penaltyTypes: [
      { id: 1, name: 'جزاء إداري', code: 'ADM', isActive: true },
      { id: 2, name: 'تأخر متكرر', code: 'LATE', isActive: true },
      { id: 3, name: 'مخالفة سلامة مهنية', code: 'HSE', isActive: true },
      { id: 4, name: 'تقصير في تسليم مهام', code: 'TASK', isActive: true },
      { id: 5, name: 'خصم تلف عهدة', code: 'ASSET', isActive: true },
    ],
    holidayTypes: [
      { id: 1, name: 'وطنية', code: 'NAT', isActive: true },
      { id: 2, name: 'دينية', code: 'REL', isActive: true },
      { id: 3, name: 'إدارية', code: 'ADM', isActive: true },
      { id: 4, name: 'مشروع خاص', code: 'PRJ', isActive: true },
    ],
    careTypes: [
      { id: 1, name: 'طبي', code: 'MED', isActive: true },
      { id: 2, name: 'اجتماعي', code: 'SOC', isActive: true },
      { id: 3, name: 'مساعدة طارئة', code: 'EMG', isActive: true },
      { id: 4, name: 'تأمين إضافي', code: 'INS', isActive: true },
      { id: 5, name: 'ضيافة وإعاشة', code: 'HOSP', isActive: true },
      { id: 6, name: 'أخرى', code: 'OTH', isActive: true },
    ],
  };
}

export function createDefaultDeductionTypes(): DeductionType[] {
  return [
    { DeductionTypeID: 1, TypeName: 'تأمينات اجتماعية (GOSI)', CalcMethod: 'percent', DefaultValue: 9.75, IsRecurring: true, IsActive: true, Notes: 'نسبة مستقطعة شهرياً من الأساسي.' },
    { DeductionTypeID: 2, TypeName: 'خصم إداري عام', CalcMethod: 'fixed', DefaultValue: 200, IsRecurring: false, IsActive: true, Notes: 'خصم مبلغ مقطوع لشهر محدد.' },
    { DeductionTypeID: 3, TypeName: 'خصم تأمين طبي عائلي', CalcMethod: 'fixed', DefaultValue: 350, IsRecurring: true, IsActive: true, Notes: 'مساهمة إضافية شهرية.' },
    { DeductionTypeID: 4, TypeName: 'خصم عجز عهدة / صندوق', CalcMethod: 'fixed', DefaultValue: 500, IsRecurring: false, IsActive: true, Notes: '' },
    { DeductionTypeID: 5, TypeName: 'استقطاع صندوق تكافل', CalcMethod: 'percent', DefaultValue: 1, IsRecurring: true, IsActive: true, Notes: '' },
    { DeductionTypeID: 6, TypeName: 'خصم سكن / إعاشة', CalcMethod: 'fixed', DefaultValue: 400, IsRecurring: true, IsActive: true, Notes: '' },
  ];
}

export function getCatalogItems(db: HRDatabase, key: CatalogKey): CatalogItem[] {
  const fromDb = db.catalogs?.[key];
  if (Array.isArray(fromDb) && fromDb.length > 0) return fromDb;
  return createDefaultCatalogs()[key];
}

export function getActiveCatalogNames(db: HRDatabase, key: CatalogKey): string[] {
  const items = getCatalogItems(db, key).filter((i) => i.isActive);
  return items.length > 0 ? items.map((i) => i.name) : createDefaultCatalogs()[key].map((i) => i.name);
}

export function computeDeductionAmount(
  calcMethod: DeductionCalcMethod,
  value: number,
  basicSalary: number
): number {
  const safeVal = Math.max(0, Number.isFinite(value) ? value : 0);
  const safeBasic = Math.max(0, Number.isFinite(basicSalary) ? basicSalary : 0);
  if (calcMethod === 'percent') {
    return roundMoneyLocal((safeBasic * safeVal) / 100);
  }
  return roundMoneyLocal(safeVal);
}

export function getEmployeeCustomDeductionsForMonth(
  db: HRDatabase,
  employeeId: number,
  month: string,
  basicSalary: number
): number {
  const list = db.deductions ?? [];
  let sum = 0;
  for (const ded of list) {
    if (ded.EmployeeID !== employeeId) continue;
    if (!ded.IsRecurring && ded.Month !== month) continue;
    sum += computeDeductionAmount(ded.CalcMethod, ded.Value, basicSalary);
  }
  return roundMoneyLocal(sum);
}

export type BulkActionType =
  | 'salary_raise'
  | 'mass_deduction'
  | 'mass_bonus'
  | 'mass_allowance'
  | 'mass_leave_days';

export interface BulkActionParams {
  actionType: BulkActionType;
  target: 'all' | number; // 'all' أو DepartmentID
  calcMethod: DeductionCalcMethod | 'set' | 'add';
  value: number;
  month: string;
  labelName: string;
  reason: string;
  isRecurring?: boolean;
  isFixed?: boolean;
  dateIssued: string;
}

export interface BulkPreviewRow {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  currentValue: number;
  delta: number;
  newValue: number;
}

export interface BulkPreviewResult {
  rows: BulkPreviewRow[];
  affectedCount: number;
  totalFinancialDelta: number;
  unit: string;
  summary: string;
}

function getTargetEmployees(db: HRDatabase, target: 'all' | number) {
  return db.employees.filter((e) => {
    if (!e.IsActive || e.Status === 'منتهي') return false;
    if (target === 'all') return true;
    return e.DepartmentID === target;
  });
}

function getOrDefaultFinancial(db: HRDatabase, employeeId: number): EmployeeFinancial {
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

export function previewBulkAction(db: HRDatabase, params: BulkActionParams): BulkPreviewResult {
  const targets = getTargetEmployees(db, params.target);
  const val = Number.isFinite(params.value) ? params.value : 0;
  const rows: BulkPreviewRow[] = [];
  let totalFinancialDelta = 0;

  for (const emp of targets) {
    const fin = getOrDefaultFinancial(db, emp.EmployeeID);
    const deptName = db.departments.find((d) => d.DepartmentID === emp.DepartmentID)?.DepartmentName ?? '—';

    if (params.actionType === 'salary_raise') {
      const delta =
        params.calcMethod === 'percent'
          ? roundMoneyLocal((fin.BasicSalary * val) / 100)
          : roundMoneyLocal(val);
      const next = roundMoneyLocal(Math.max(0, fin.BasicSalary + delta));
      totalFinancialDelta += next - fin.BasicSalary;
      rows.push({
        employeeId: emp.EmployeeID,
        employeeCode: emp.EmployeeCode,
        employeeName: emp.FullName,
        departmentName: deptName,
        currentValue: fin.BasicSalary,
        delta: next - fin.BasicSalary,
        newValue: next,
      });
    } else if (params.actionType === 'mass_deduction') {
      const amt = computeDeductionAmount(
        params.calcMethod === 'percent' ? 'percent' : 'fixed',
        Math.max(0, val),
        fin.BasicSalary
      );
      totalFinancialDelta -= amt;
      rows.push({
        employeeId: emp.EmployeeID,
        employeeCode: emp.EmployeeCode,
        employeeName: emp.FullName,
        departmentName: deptName,
        currentValue: fin.BasicSalary,
        delta: -amt,
        newValue: roundMoneyLocal(fin.BasicSalary - amt),
      });
    } else if (params.actionType === 'mass_bonus') {
      const amt = computeDeductionAmount(
        params.calcMethod === 'percent' ? 'percent' : 'fixed',
        Math.max(0, val),
        fin.BasicSalary
      );
      totalFinancialDelta += amt;
      rows.push({
        employeeId: emp.EmployeeID,
        employeeCode: emp.EmployeeCode,
        employeeName: emp.FullName,
        departmentName: deptName,
        currentValue: fin.BasicSalary,
        delta: amt,
        newValue: roundMoneyLocal(fin.BasicSalary + amt),
      });
    } else if (params.actionType === 'mass_allowance') {
      const amt = computeDeductionAmount(
        params.calcMethod === 'percent' ? 'percent' : 'fixed',
        Math.max(0, val),
        fin.BasicSalary
      );
      totalFinancialDelta += amt;
      rows.push({
        employeeId: emp.EmployeeID,
        employeeCode: emp.EmployeeCode,
        employeeName: emp.FullName,
        departmentName: deptName,
        currentValue: fin.BasicSalary,
        delta: amt,
        newValue: roundMoneyLocal(fin.BasicSalary + amt),
      });
    } else if (params.actionType === 'mass_leave_days') {
      const cur = fin.AnnualLeaveEntitlement || 0;
      const next = params.calcMethod === 'add' ? Math.max(0, cur + val) : Math.max(0, val);
      totalFinancialDelta += next - cur;
      rows.push({
        employeeId: emp.EmployeeID,
        employeeCode: emp.EmployeeCode,
        employeeName: emp.FullName,
        departmentName: deptName,
        currentValue: cur,
        delta: next - cur,
        newValue: next,
      });
    }
  }

  const unit = params.actionType === 'mass_leave_days' ? 'يوم' : db.settings.Currency;
  const scopeLabel =
    params.target === 'all'
      ? 'جميع الموظفين النشطين'
      : `إدارة ${db.departments.find((d) => d.DepartmentID === params.target)?.DepartmentName ?? ''}`;

  const actionLabels: Record<BulkActionType, string> = {
    salary_raise: 'تعديل الراتب الأساسي',
    mass_deduction: 'تطبيق خصم جماعي',
    mass_bonus: 'صرف مكافأة جماعية',
    mass_allowance: 'إضافة بدل جماعي',
    mass_leave_days: 'تحديث مدة الإجازة السنوية',
  };

  return {
    rows,
    affectedCount: rows.length,
    totalFinancialDelta: roundMoneyLocal(totalFinancialDelta),
    unit,
    summary: `${actionLabels[params.actionType]} لـ ${rows.length} موظف (${scopeLabel})`,
  };
}

export function applyBulkAction(
  db: HRDatabase,
  params: BulkActionParams
): {
  nextDb: HRDatabase;
  affectedCount: number;
  totalFinancialDelta: number;
  summary: string;
} {
  const preview = previewBulkAction(db, params);
  if (preview.affectedCount === 0) {
    return {
      nextDb: db,
      affectedCount: 0,
      totalFinancialDelta: 0,
      summary: 'لا يوجد موظفون مطابقون للنطاق المحدد.',
    };
  }

  const targetIds = new Set(preview.rows.map((r) => r.employeeId));
  const rowMap = new Map(preview.rows.map((r) => [r.employeeId, r]));

  let nextFinancial = [...db.employeeFinancial];
  let nextDeductions: DeductionRecord[] = [...(db.deductions ?? [])];
  let nextBonuses: Bonus[] = [...db.bonuses];
  let nextAllowances: Allowance[] = [...db.allowances];

  if (params.actionType === 'salary_raise' || params.actionType === 'mass_leave_days') {
    const existingIds = new Set(nextFinancial.map((f) => f.EmployeeID));
    nextFinancial = nextFinancial.map((f) => {
      const row = rowMap.get(f.EmployeeID);
      if (!row) return f;
      return params.actionType === 'salary_raise'
        ? { ...f, BasicSalary: row.newValue }
        : { ...f, AnnualLeaveEntitlement: row.newValue };
    });
    for (const id of targetIds) {
      if (!existingIds.has(id)) {
        const base = getOrDefaultFinancial(db, id);
        const row = rowMap.get(id)!;
        nextFinancial.push(
          params.actionType === 'salary_raise'
            ? { ...base, BasicSalary: row.newValue }
            : { ...base, AnnualLeaveEntitlement: row.newValue }
        );
      }
    }
  } else if (params.actionType === 'mass_deduction') {
    let nextId = Math.max(0, ...nextDeductions.map((d) => d.DeductionID)) + 1;
    const method: DeductionCalcMethod = params.calcMethod === 'percent' ? 'percent' : 'fixed';
    for (const row of preview.rows) {
      const computed = Math.abs(row.delta);
      nextDeductions.push({
        DeductionID: nextId++,
        EmployeeID: row.employeeId,
        Month: params.month,
        DeductionTypeID: null,
        DeductionTypeName: params.labelName.trim() || 'خصم جماعي',
        CalcMethod: method,
        Value: Math.max(0, params.value),
        ComputedAmount: computed,
        IsRecurring: Boolean(params.isRecurring),
        Reason: params.reason.trim() || 'عملية خصم جماعية من مركز التحكم',
        DateIssued: params.dateIssued,
      });
    }
  } else if (params.actionType === 'mass_bonus') {
    let nextId = Math.max(0, ...nextBonuses.map((b) => b.BonusID)) + 1;
    for (const row of preview.rows) {
      nextBonuses.push({
        BonusID: nextId++,
        EmployeeID: row.employeeId,
        Month: params.month,
        BonusType: params.labelName.trim() || 'مكافأة جماعية',
        Amount: Math.abs(row.delta),
        Reason: params.reason.trim() || 'مكافأة جماعية من مركز التحكم',
        DateIssued: params.dateIssued,
      });
    }
  } else if (params.actionType === 'mass_allowance') {
    let nextId = Math.max(0, ...nextAllowances.map((a) => a.AllowanceID)) + 1;
    for (const row of preview.rows) {
      nextAllowances.push({
        AllowanceID: nextId++,
        EmployeeID: row.employeeId,
        AllowanceType: params.labelName.trim() || 'أخرى',
        Amount: Math.abs(row.delta),
        IsFixed: params.isFixed ?? true,
        EffectiveDate: params.dateIssued,
        Notes: params.reason.trim() || 'بدل جماعي من مركز التحكم',
      });
    }
  }

  return {
    nextDb: {
      ...db,
      employeeFinancial: nextFinancial,
      deductions: nextDeductions,
      bonuses: nextBonuses,
      allowances: nextAllowances,
    },
    affectedCount: preview.affectedCount,
    totalFinancialDelta: preview.totalFinancialDelta,
    summary: preview.summary,
  };
}
