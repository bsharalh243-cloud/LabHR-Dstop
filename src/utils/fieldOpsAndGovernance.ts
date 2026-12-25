import type {
  HRDatabase,
  LabMove,
  NumberSeriesItem,
  PermissionKey,
  Project,
  SystemUser,
  UserRole,
  WorkCycle,
} from '../types/hr';
import { daysBetween, roundMoney } from './hrEngine';

export interface WorkCycleMetrics {
  workDays: number;
  restDays: number;
  totalDays: number;
}

/** حساب أيام العمل وأيام الراحة الدورية وإجمالي الدورة الميدانية (بدون استخدام الساعات والدقائق) */
export function computeWorkCycleDays(cycle: Pick<WorkCycle, 'WorkStartDate' | 'WorkEndDate' | 'RestStartDate' | 'RestEndDate'>): WorkCycleMetrics {
  const workDays =
    cycle.WorkStartDate && cycle.WorkEndDate
      ? Math.max(0, daysBetween(cycle.WorkStartDate, cycle.WorkEndDate) + 1)
      : 0;
  const restDays =
    cycle.RestStartDate && cycle.RestEndDate
      ? Math.max(0, daysBetween(cycle.RestStartDate, cycle.RestEndDate) + 1)
      : 0;
  return {
    workDays,
    restDays,
    totalDays: workDays + restDays,
  };
}

function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  if (!aStart || !aEnd || !bStart || !bEnd) return false;
  return aStart <= bEnd && bStart <= aEnd;
}

/** كشف تعارض أو تداخل دورات العمل الميدانية للموظف نفسه */
export function findOverlappingWorkCycles(
  cycles: WorkCycle[],
  candidate: Omit<WorkCycle, 'CycleID'> & { CycleID?: number }
): WorkCycle[] {
  if (candidate.Status === 'ملغى') return [];
  const candStart = candidate.WorkStartDate;
  const candEnd = candidate.RestEndDate || candidate.WorkEndDate;
  return cycles.filter((c) => {
    if (candidate.CycleID !== undefined && c.CycleID === candidate.CycleID) return false;
    if (c.EmployeeID !== candidate.EmployeeID || c.Status === 'ملغى') return false;
    const cStart = c.WorkStartDate;
    const cEnd = c.RestEndDate || c.WorkEndDate;
    return rangesOverlap(cStart, cEnd, candStart, candEnd);
  });
}

/** حساب أيام الإقامة داخل المعمل أو المخيم الميداني */
export function computeLabMoveDays(
  move: Pick<LabMove, 'EntryDate' | 'ExitDate'>,
  referenceDateIso = new Date().toISOString().slice(0, 10)
): { days: number; isCurrentlyInside: boolean } {
  if (!move.EntryDate) return { days: 0, isCurrentlyInside: false };
  const isCurrentlyInside = !move.ExitDate;
  const endDate = move.ExitDate || referenceDateIso;
  const days = Math.max(1, daysBetween(move.EntryDate, endDate) + 1);
  return { days, isCurrentlyInside };
}

/** منع وجود حركتي دخول معمل مفتوحتين متعارضتين لنفس الموظف */
export function findOpenLabMoveConflict(
  moves: LabMove[],
  employeeId: number,
  excludeMoveId?: number
): LabMove | null {
  return (
    moves.find(
      (m) =>
        m.EmployeeID === employeeId &&
        m.Status === 'مفتوح' &&
        !m.ExitDate &&
        (excludeMoveId === undefined || m.LabMoveID !== excludeMoveId)
    ) ?? null
  );
}

/** تحليل الميزانية ومؤشر التنفيذ للمشاريع */
export function computeProjectBudgetMetrics(project: Project): {
  remaining: number;
  utilizationPct: number;
  isOverBudget: boolean;
} {
  const budget = Math.max(0, project.ApprovedBudget || 0);
  const spent = Math.max(0, project.ActualSpent || 0);
  const remaining = roundMoney(budget - spent);
  const utilizationPct = budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0;
  return {
    remaining,
    utilizationPct,
    isOverBudget: spent > budget && budget > 0,
  };
}

/** خدمة الترقيم التلقائي الموحدة — لا تعتمد على عدد السجلات ولا تعيد استخدام الأرقام المحذوفة */
export function generateNextDocNumber(
  seriesList: NumberSeriesItem[],
  seriesKey: string,
  year = String(new Date().getFullYear())
): { code: string; nextSeries: NumberSeriesItem[] } {
  const target = seriesList.find((s) => s.SeriesKey === seriesKey);
  if (!target) {
    const code = `${seriesKey}-${year}-0001`;
    const newSeries: NumberSeriesItem = {
      SeriesKey: seriesKey,
      ArabicLabel: seriesKey,
      Prefix: seriesKey,
      IncludeYear: true,
      NextNumber: 2,
      Padding: 4,
      LastIssued: code,
    };
    return {
      code,
      nextSeries: [...seriesList, newSeries],
    };
  }
  const numStr = String(target.NextNumber).padStart(target.Padding || 4, '0');
  const code = target.IncludeYear ? `${target.Prefix}-${year}-${numStr}` : `${target.Prefix}-${numStr}`;
  const nextSeries = seriesList.map((s) =>
    s.SeriesKey === seriesKey
      ? { ...s, NextNumber: s.NextNumber + 1, LastIssued: code }
      : s
  );
  return { code, nextSeries };
}

export function generateNextUniqueDocNumber(
  seriesList: NumberSeriesItem[],
  seriesKey: string,
  existingNumbers: string[],
  year = String(new Date().getFullYear())
): { code: string; nextSeries: NumberSeriesItem[] } {
  const usedNumbers = new Set(existingNumbers.map((number) => number.trim().toLowerCase()));
  let result = generateNextDocNumber(seriesList, seriesKey, year);
  while (usedNumbers.has(result.code.trim().toLowerCase())) {
    result = generateNextDocNumber(result.nextSeries, seriesKey, year);
  }
  return result;
}

/** مصفوفة الصلاحيات حسب الدور الوظيفي (تُطبق على الواجهة وعلى منطق الحفظ/الحذف) */
export const ROLE_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  'مدير النظام': ['view', 'create', 'edit', 'delete', 'approve', 'pay', 'export', 'admin'],
  'الإدارة العليا': ['view', 'approve', 'export'],
  'الموارد البشرية': ['view', 'create', 'edit', 'delete', 'approve', 'export'],
  'المالية': ['view', 'create', 'edit', 'approve', 'pay', 'export'],
  'مدير المشروع': ['view', 'create', 'edit', 'export'],
  'أمين العهدة': ['view', 'create', 'edit', 'export'],
  'مراقب (قراءة فقط)': ['view'],
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  'مدير النظام': 'صلاحيات كاملة لإدارة النظام والمستخدمين والإعدادات وسجل التدقيق.',
  'الإدارة العليا': 'استعراض كافة اللوحات والتقارير واعتماد الطلبات والمسيرات.',
  'الموارد البشرية': 'إدارة ملفات الموظفين والهيكل والحضور والإجازات والعمل الميداني.',
  'المالية': 'إدارة الرواتب والصرف والسلف والبدلات والتسويات والتقارير المالية.',
  'مدير المشروع': 'متابعة المشاريع والمواقع ودورات العمل وحركة المعمل وتصدير التقارير.',
  'أمين العهدة': 'تسليم واسترجاع العهد والأصول ومتابعة حركة المعمل والصيانة.',
  'مراقب (قراءة فقط)': 'استعراض ومراجعة البيانات فقط دون أي تعديل أو حذف أو اعتماد.',
};

export function getActiveUser(db: HRDatabase): SystemUser | null {
  const users = db.users ?? [];
  if (users.length === 0) return null;
  return users.find((u) => u.UserID === db.activeUserId) ?? users[0];
}

export function hasPermission(user: SystemUser | null | undefined, perm: PermissionKey): boolean {
  if (!user) return true; // التوافق الخلفي إن لم يُضبط مستخدم بعد
  if (user.Status !== 'نشط') return false;
  return ROLE_PERMISSIONS[user.Role]?.includes(perm) ?? false;
}

/** مراحل استيراد CSV مع التحقق المرحلي قبل الإدخال الفعلي (القسم 28) */
export interface ImportStagingRow {
  rowNumber: number;
  employeeCode: string;
  fullName: string;
  nationalId: string;
  nationality: string;
  gender: 'ذكر' | 'أنثى';
  mobile: string;
  hireDate: string;
  departmentCode: string;
  positionName: string;
  basicSalary: number;
  status: 'valid' | 'warning' | 'error';
  messages: string[];
}

export function parseCsvText(raw: string): string[][] {
  const lines = raw
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  });
}

export function validateEmployeeImportCsv(db: HRDatabase, csvText: string): {
  rows: ImportStagingRow[];
  summary: { total: number; valid: number; warning: number; error: number };
} {
  const parsed = parseCsvText(csvText);
  if (parsed.length === 0) {
    return { rows: [], summary: { total: 0, valid: 0, warning: 0, error: 0 } };
  }

  // تخطي سطر العنوان إذا كان يبدو كترويسة عربية أو إنجليزية
  const firstRowJoined = parsed[0].join(' ').toLowerCase();
  const hasHeader =
    firstRowJoined.includes('code') ||
    firstRowJoined.includes('name') ||
    firstRowJoined.includes('الاسم') ||
    firstRowJoined.includes('الرقم');
  const dataLines = hasHeader ? parsed.slice(1) : parsed;

  const existingCodes = new Set(db.employees.map((e) => e.EmployeeCode.trim().toUpperCase()));
  const seenCodesInBatch = new Set<string>();
  const deptCodes = new Set(db.departments.map((d) => d.DepartmentCode.trim().toUpperCase()));

  const rows: ImportStagingRow[] = dataLines.map((cols, idx) => {
    const messages: string[] = [];
    let status: ImportStagingRow['status'] = 'valid';

    const employeeCode = (cols[0] ?? '').trim();
    const fullName = (cols[1] ?? '').trim();
    const nationalId = (cols[2] ?? '').trim();
    const nationality = (cols[3] ?? '').trim();
    const genderRaw = (cols[4] ?? 'ذكر').trim();
    const gender: 'ذكر' | 'أنثى' = genderRaw.includes('أنث') || genderRaw.toLowerCase() === 'f' ? 'أنثى' : 'ذكر';
    const mobile = (cols[5] ?? '').trim();
    const hireDate = (cols[6] ?? '').trim();
    const departmentCode = (cols[7] ?? db.departments[0]?.DepartmentCode ?? '').trim().toUpperCase();
    const positionName = (cols[8] ?? db.positions[0]?.PositionName ?? '').trim();
    const salaryNum = Number((cols[9] ?? '0').replace(/,/g, '').trim());
    const basicSalary = Number.isFinite(salaryNum) ? salaryNum : 0;

    if (!fullName) {
      status = 'error';
      messages.push('الاسم الكامل مطلوب.');
    }
    if (!employeeCode) {
      status = 'error';
      messages.push('الرقم الوظيفي مطلوب.');
    } else if (existingCodes.has(employeeCode.toUpperCase())) {
      status = 'error';
      messages.push(`الرقم الوظيفي (${employeeCode}) موجود مسبقاً في قاعدة البيانات.`);
    } else if (seenCodesInBatch.has(employeeCode.toUpperCase())) {
      status = 'error';
      messages.push(`الرقم الوظيفي (${employeeCode}) مكرر داخل نفس الملف.`);
    } else {
      seenCodesInBatch.add(employeeCode.toUpperCase());
    }

    if (hireDate && !/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) {
      if (status !== 'error') status = 'warning';
      messages.push('صيغة التاريخ غير قياسية (يفضل YYYY-MM-DD).');
    }

    if (!deptCodes.has(departmentCode)) {
      if (status !== 'error') status = 'warning';
      messages.push(`رمز الإدارة (${departmentCode}) غير موجود — سيُربط بأول إدارة متاحة.`);
    }

    if (basicSalary < 0) {
      if (status !== 'error') status = 'warning';
      messages.push('الراتب سالب — يُقبل حسب القرار 4 مع تنبيه للمراجعة.');
    }

    if (!nationalId) {
      if (status !== 'error') status = 'warning';
      messages.push('رقم الهوية فارغ (يمكن استكماله لاحقاً).');
    }

    if (messages.length === 0) messages.push('سجل سليم وجاهز للاستيراد.');

    return {
      rowNumber: idx + (hasHeader ? 2 : 1),
      employeeCode,
      fullName,
      nationalId,
      nationality,
      gender,
      mobile,
      hireDate,
      departmentCode,
      positionName,
      basicSalary,
      status,
      messages,
    };
  });

  return {
    rows,
    summary: {
      total: rows.length,
      valid: rows.filter((r) => r.status === 'valid').length,
      warning: rows.filter((r) => r.status === 'warning').length,
      error: rows.filter((r) => r.status === 'error').length,
    },
  };
}

/** مصفوفة المطابقة بين البرومت التنفيذي العالمي والنظام الفعلي */
export interface SpecCoverageRow {
  domain: string;
  itemsCovered: string;
  status: 'مكتمل' | 'مدعوم جزئياً' | 'خارج نطاق الموارد البشرية (توسعة مستقبلية)';
  notes: string;
}

export const PROMPT_COVERAGE_MATRIX: SpecCoverageRow[] = [
  {
    domain: 'الموارد البشرية والهيكل التنظيمي (الأقسام 6، 7)',
    itemsCovered: 'الموظفون (تقسيم 1:1)، الإدارات، الشجرة التنظيمية، المناصب، المؤهلات، الخبرات، المستندات',
    status: 'مكتمل',
    notes: 'ملتزم بالكامل بالقرارات 1 و2 و3 و4 المعتمدة مسبقاً.',
  },
  {
    domain: 'المشاريع والمواقع والعمل الميداني والمعمل (الأقسام 8، 9، 11)',
    itemsCovered: 'إدارة المشاريع والميزانيات، المواقع المتعددة، دورات العمل (عمل/راحة) مع كشف التداخل، حركة دخول وخروج المعمل',
    status: 'مكتمل',
    notes: 'مبني بالكامل بحسابات الأيام دون فرض الساعات على الدورات الميدانية.',
  },
  {
    domain: 'الحضور والإجازات والمأذونيات والعطلات (الأقسام 10، 12)',
    itemsCovered: 'الحضور والورديات، الإجازات بدورة اعتماد وتراجع، المأذونيات الإدارية، تقويم العطلات الرسمية والمشروطة بمشروع',
    status: 'مكتمل',
    notes: 'يربط الإجازات غير المدفوعة والغياب تلقائياً بمسير الرواتب.',
  },
  {
    domain: 'الرواتب والبدلات والخصومات والرعاية والسلف والعهد (الأقسام 13، 14، 19)',
    itemsCovered: 'مسير الرواتب الآلي، البدلات، الجزاءات، الرعاية المنفصلة محاسبياً، السلف، العهد والأصول، نهاية الخدمة',
    status: 'مكتمل',
    notes: 'يدعم مسودة ← اعتماد ← صرف ← إعادة فتح للتصحيح مع حفظ نقاط استعادة.',
  },
  {
    domain: 'المستخدمون والصلاحيات والترقيم الموحد والاستيراد (الأقسام 23–28)',
    itemsCovered: 'الأدوار الوظيفية (7 أدوار)، صلاحيات فعلية، ترقيم تلقائي غير قابل للتكرار، استيراد CSV بمرحلة فحص، بحث شامل',
    status: 'مكتمل',
    notes: 'مع توضيح حدود الحماية المحلية في Access عند وجود وصول مباشر للملف.',
  },
  {
    domain: 'بنية Microsoft Access المقسمة (FE/BE) والتوثيق (الأقسام 2، 30–37)',
    itemsCovered: 'منشئ PowerShell/BAT، استعلامات SQL، وحدات VBA، نماذج وتقارير عربية RTL، قاموس البيانات، دليل فصل FE/BE',
    status: 'مكتمل',
    notes: 'يُنفَّذ ملف البناء محلياً على Windows + MS Access لإنتاج ملف .accdb.',
  },
  {
    domain: 'المحاسبة العامة والمخازن والمشتريات (الأقسام 15–18)',
    itemsCovered: 'دليل الحسابات الشجري، القيود اليومية المزدوجة، ميزان المراجعة والقوائم، سندات القبض والصرف والتسوية، الموردون وأوامر وفواتير الشراء، المستودعات وحركات المخزون وتنبيهات النفاد',
    status: 'مكتمل',
    notes: 'مربوط بالرواتب والمشاريع ومزامن بالكامل مع أستوديو Microsoft Access (10 جداول إضافية) مع قيود متوازنة وحماية الرصيد المخزني.',
  },
];
