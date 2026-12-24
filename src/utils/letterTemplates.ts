import { readSystemMetadata, writeSystemMetadata } from './systemMetadataStore';
import type {
  Department,
  EmployeeCore,
  EmployeeFinancial,
  Position,
  SystemSettings,
} from '../types/hr';

export interface LetterTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  isBuiltIn?: boolean;
  updatedAt: string;
}

export const LETTER_PLACEHOLDERS: Array<{ token: string; label: string }> = [
  { token: '{الشركة}', label: 'اسم المنشأة/المعمل' },
  { token: '{تاريخ_اليوم}', label: 'تاريخ اليوم' },
  { token: '{الاسم}', label: 'اسم الموظف الكامل' },
  { token: '{الرقم_الوظيفي}', label: 'الرقم الوظيفي' },
  { token: '{رقم_الهوية}', label: 'رقم الهوية' },
  { token: '{الجنسية}', label: 'الجنسية' },
  { token: '{الإدارة}', label: 'القسم / الإدارة' },
  { token: '{الوظيفة}', label: 'المسمى الوظيفي' },
  { token: '{تاريخ_التعيين}', label: 'تاريخ التعيين' },
  { token: '{تاريخ_إنهاء_الخدمة}', label: 'تاريخ إنهاء الخدمة' },
  { token: '{الراتب}', label: 'الراتب الأساسي' },
  { token: '{العملة}', label: 'العملة' },
  { token: '{الهاتف}', label: 'رقم الجوال' },
  { token: '{السبب}', label: 'السبب / ملاحظة مخصصة' },
];

const STORAGE_KEY = 'labhr_letter_templates_v1';

export function getDefaultLetterTemplates(): LetterTemplate[] {
  const now = new Date().toISOString().slice(0, 10);
  return [
    {
      id: 'tpl_salary_cert',
      name: 'شهادة راتب',
      subject: 'شهادة تعريف بالراتب',
      isBuiltIn: true,
      updatedAt: now,
      body:
        'إلى من يهمه الأمر،\n\n' +
        'تشهد إدارة {الشركة} بأن الموظف/ة: {الاسم} (رقم وظيفي: {الرقم_الوظيفي}، رقم الهوية: {رقم_الهوية}، الجنسية: {الجنسية}) يعمل لدينا بوظيفة: {الوظيفة} في قسم: {الإدارة} منذ تاريخ {تاريخ_التعيين}، ولا يزال على رأس عمله حتى تاريخه.\n\n' +
        'يتقاضى الموظف/ة راتباً أساسياً شهرياً قدره: {الراتب} {العملة}.\n\n' +
        'أُعطيت هذه الشهادة بناءً على طلب الموظف/ة لتقديمها إلى من يهمه الأمر دون أدنى مسؤولية على المنشأة.\n\n' +
        'حُرر بتاريخ: {تاريخ_اليوم}',
    },
    {
      id: 'tpl_experience_cert',
      name: 'شهادة خبرة',
      subject: 'شهادة خبرة عملية',
      isBuiltIn: true,
      updatedAt: now,
      body:
        'إلى من يهمه الأمر،\n\n' +
        'تشهد إدارة {الشركة} بأن الموظف/ة: {الاسم} (رقم وظيفي: {الرقم_الوظيفي}، رقم الهوية: {رقم_الهوية}) قد عمل لدينا بوظيفة: {الوظيفة} ضمن إدارة: {الإدارة} خلال الفترة من {تاريخ_التعيين} وحتى {تاريخ_إنهاء_الخدمة}.\n\n' +
        'وخلال فترة عمله قام بأداء مهامه الوظيفية وفق الأنظمة والتعليمات المعتمدة.\n\n' +
        'نتمنى له دوام التوفيق والنجاح في مسيرته المهنية.\n\n' +
        'حُرر بتاريخ: {تاريخ_اليوم}',
    },
    {
      id: 'tpl_intro_letter',
      name: 'خطاب تعريف بالموظف',
      subject: 'خطاب تعريف رسمي',
      isBuiltIn: true,
      updatedAt: now,
      body:
        'السادة المحترمين،\n\n' +
        'تحية طيبة وبعد،\n\n' +
        'نفيدكم بأن الموظف/ة: {الاسم} (الرقم الوظيفي: {الرقم_الوظيفي}، الجوال: {الهاتف}) هو أحد منسوبي {الشركة} ويعمل بوظيفة: {الوظيفة} في قسم: {الإدارة} منذ {تاريخ_التعيين}.\n\n' +
        'الغرض من الخطاب: {السبب}\n\n' +
        'وتفضلوا بقبول فائق الاحترام والتقدير.\n\n' +
        'حُرر بتاريخ: {تاريخ_اليوم}',
    },
    {
      id: 'tpl_warning_letter',
      name: 'خطاب إنذار',
      subject: 'إنذار إداري رسمي',
      isBuiltIn: true,
      updatedAt: now,
      body:
        'المكرم/ة: {الاسم}\n' +
        'الرقم الوظيفي: {الرقم_الوظيفي} — الإدارة: {الإدارة} — الوظيفة: {الوظيفة}\n\n' +
        'تحية طيبة وبعد،\n\n' +
        'نود توجيه هذا الإنذار الرسمي بشأن: {السبب}.\n\n' +
        'نأمل الالتزام التام باللوائح وأنظمة العمل المعتمدة في {الشركة} وعدم تكرار ذلك مستقبلاً تفادياً لاتخاذ الإجراءات الإدارية النظامية.\n\n' +
        'تاريخ التحرير: {تاريخ_اليوم}',
    },
    {
      id: 'tpl_clearance',
      name: 'خطاب إخلاء طرف',
      subject: 'إخلاء طرف ومخالصة عُهد',
      isBuiltIn: true,
      updatedAt: now,
      body:
        'إلى جميع الإدارات والأقسام المعنية،\n\n' +
        'نفيدكم بأن الموظف/ة: {الاسم} (رقم وظيفي: {الرقم_الوظيفي}، رقم الهوية: {رقم_الهوية}) قد أنهى علاقة العمل لدى {الشركة} بتاريخ {تاريخ_إنهاء_الخدمة}.\n\n' +
        'السبب: {السبب}\n\n' +
        'يُرجى التأكد من استلام كافة العُهد والأصول والوثائق وتسوية كافة الالتزامات المالية قبل إغلاق ملف الموظف/ة.\n\n' +
        'تاريخ الإصدار: {تاريخ_اليوم}',
    },
  ];
}

export function loadLetterTemplates(): LetterTemplate[] {
  if (typeof window === 'undefined') return getDefaultLetterTemplates();
  try {
    const raw = readSystemMetadata(STORAGE_KEY);
    if (!raw) return getDefaultLetterTemplates();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return getDefaultLetterTemplates();
    return parsed;
  } catch {
    return getDefaultLetterTemplates();
  }
}

export function saveLetterTemplates(templates: LetterTemplate[]): void {
  if (typeof window === 'undefined') return;
  try {
    writeSystemMetadata(STORAGE_KEY, JSON.stringify(templates));
  } catch {
    // ignore storage quota errors
  }
}

export function renderLetterText(
  text: string,
  context: {
    settings: SystemSettings;
    employee: EmployeeCore;
    financial?: EmployeeFinancial;
    department?: Department;
    position?: Position;
    customReason?: string;
    todayIso?: string;
  }
): string {
  const { settings, employee, financial, department, position, customReason, todayIso } = context;
  const today = todayIso || new Date().toISOString().slice(0, 10);
  const salaryFormatted =
    financial && Number.isFinite(financial.BasicSalary)
      ? financial.BasicSalary.toLocaleString('en-US')
      : '0';

  const replacements: Record<string, string> = {
    '{الشركة}': settings.CompanyName || '—',
    '{تاريخ_اليوم}': today,
    '{الاسم}': employee.FullName || '—',
    '{الرقم_الوظيفي}': employee.EmployeeCode || String(employee.EmployeeID),
    '{رقم_الهوية}': employee.NationalID || '—',
    '{الجنسية}': employee.Nationality || '—',
    '{الإدارة}': department?.DepartmentName || '—',
    '{الوظيفة}': position?.PositionName || '—',
    '{تاريخ_التعيين}': employee.HireDate || '—',
    '{تاريخ_إنهاء_الخدمة}': employee.TerminationDate || today,
    '{الراتب}': salaryFormatted,
    '{العملة}': settings.Currency || '',
    '{الهاتف}': employee.Mobile || '—',
    '{السبب}': (customReason || '').trim() || employee.TerminationReason || '—',
  };

  let out = text;
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out;
}
