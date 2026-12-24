import { useMemo, useState } from 'react';
import { FileSignature, Printer } from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import { formatCurrency, getEmployeeFinancial } from '../utils/hrEngine';

export type LetterTemplateId =
  | 'salary_certificate'
  | 'employment_verification'
  | 'experience_certificate'
  | 'probation_confirmation'
  | 'admin_notice_clearance';

interface LetterTemplateMeta {
  id: LetterTemplateId;
  title: string;
  subtitle: string;
  defaultRecipient: string;
  showSalaryDefault: boolean;
}

const LETTER_TEMPLATES: LetterTemplateMeta[] = [
  {
    id: 'salary_certificate',
    title: 'شهادة راتب مفصّلة',
    subtitle: 'تفصيل الأساسي والبدلات الثابتة وإجمالي الراتب للبنوك والجهات التمويلية',
    defaultRecipient: 'السادة / البنك المحترم — لمن يهمه الأمر',
    showSalaryDefault: true,
  },
  {
    id: 'employment_verification',
    title: 'خطاب تعريف بالعمل',
    subtitle: 'إثبات أن الموظف على رأس العمل حالياً مع خيار إظهار أو إخفاء الراتب',
    defaultRecipient: 'إلى من يهمه الأمر',
    showSalaryDefault: false,
  },
  {
    id: 'experience_certificate',
    title: 'شهادة خبرة وعمل',
    subtitle: 'توثيق فترة الخدمة والمسمى الوظيفي والإدارة وحسن السيرة والأداء',
    defaultRecipient: 'إلى من يهمه الأمر',
    showSalaryDefault: false,
  },
  {
    id: 'probation_confirmation',
    title: 'خطاب تثبيت بعد فترة التجربة',
    subtitle: 'إشعار رسمي باجتياز فترة التجربة وتثبيت الموظف بالعمل',
    defaultRecipient: 'الأخ / الأخت الموظف المحترم',
    showSalaryDefault: true,
  },
  {
    id: 'admin_notice_clearance',
    title: 'نموذج إخلاء طرف / إشعار إداري',
    subtitle: 'إشعار إداري موثق أو شهادة إخلاء طرف ومطابقة العهد والسلف',
    defaultRecipient: 'الأستاذ / الإدارة المعنية المحترمين',
    showSalaryDefault: false,
  },
];

interface HRLettersViewProps {
  db: HRDatabase;
}

export function HRLettersView({ db }: HRLettersViewProps) {
  const [templateId, setTemplateId] = useState<LetterTemplateId>('salary_certificate');
  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [recipient, setRecipient] = useState(LETTER_TEMPLATES[0].defaultRecipient);
  const [showSalary, setShowSalary] = useState(true);
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [refNo, setRefNo] = useState('');
  const [signatory, setSignatory] = useState(db.settings.DefaultAdminName || '');
  const [customNote, setCustomNote] = useState('');

  const meta = LETTER_TEMPLATES.find((t) => t.id === templateId) ?? LETTER_TEMPLATES[0];
  const emp = db.employees.find((e) => e.EmployeeID === Number(empId)) ?? db.employees[0];
  const fin = useMemo(
    () => (emp ? getEmployeeFinancial(db, emp.EmployeeID) : null),
    [db, emp]
  );

  const deptName = emp ? db.departments.find((d) => d.DepartmentID === emp.DepartmentID)?.DepartmentName ?? '—' : '—';
  const posName = emp ? db.positions.find((p) => p.PositionID === emp.PositionID)?.PositionName ?? '—' : '—';
  const fixedAllowances = useMemo(() => {
    if (!emp) return [];
    return db.allowances.filter((a) => a.EmployeeID === emp.EmployeeID && a.IsFixed);
  }, [db.allowances, emp]);

  const totalAllowances = fixedAllowances.reduce((s, a) => s + a.Amount, 0);
  const totalPackage = (fin?.BasicSalary ?? 0) + totalAllowances;
  const activeAssets = emp ? db.assets.filter((a) => a.EmployeeID === emp.EmployeeID && a.Status === 'مستلم') : [];
  const activeLoanRem = emp
    ? db.loans
        .filter((l) => l.EmployeeID === emp.EmployeeID && l.Status === 'نشطة')
        .reduce((s, l) => s + Math.max(0, l.TotalAmount - l.PaidAmount), 0)
    : 0;

  const handleSelectTemplate = (id: LetterTemplateId) => {
    const next = LETTER_TEMPLATES.find((t) => t.id === id);
    if (!next) return;
    setTemplateId(id);
    setRecipient(next.defaultRecipient);
    setShowSalary(next.showSalaryDefault);
  };

  if (!emp || !fin) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        لا يوجد موظفون لإصدار الخطابات والشهادات.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Controls Panel (hidden on print) */}
      <div className="lg:col-span-4 space-y-4 no-print">
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileSignature className="w-4 h-4 text-teal-700" />
            اختر نموذج الخطاب الرسمي
          </h2>
          <div className="space-y-1.5">
            {LETTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSelectTemplate(tpl.id)}
                className={`w-full text-right px-3 py-2.5 rounded-md border transition-colors ${
                  templateId === tpl.id
                    ? 'bg-teal-50 border-teal-600 text-teal-950'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="text-xs font-bold">{tpl.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{tpl.subtitle}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <label className="block text-xs font-medium text-slate-700">
            الموظف المعني
            <select
              value={empId}
              onChange={(e) => setEmpId(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              {db.employees.map((e) => (
                <option key={e.EmployeeID} value={e.EmployeeID}>
                  {e.FullName} ({e.EmployeeCode})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700">
            موجّه إلى
            <input
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-700">
              الرقم المرجعي
              <input
                type="text"
                dir="ltr"
                value={refNo}
                onChange={(e) => setRefNo(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md mono-num text-left"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              تاريخ الإصدار
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md mono-num"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            صفة الموقّع المعتمد
            <input
              type="text"
              value={signatory}
              onChange={(e) => setSignatory(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={showSalary}
              onChange={(e) => setShowSalary(e.target.checked)}
            />
            تضمين تفاصيل الراتب والبدلات في الخطاب
          </label>

          <label className="block text-xs font-medium text-slate-700">
            فقرة أو ملاحظة إضافية (اختياري)
            <textarea
              rows={2}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="مثال: أُعدّ هذا الخطاب بناءً على طلب الموظف لتقديمه إلى الجهة المعنية."
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          </label>

          <button
            type="button"
            onClick={() => window.print()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
          >
            <Printer className="w-4 h-4" />
            طباعة / حفظ كـ PDF
          </button>
        </div>
      </div>

      {/* Live Printable Official Arabic Letter Sheet */}
      <div className="lg:col-span-8 bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden print:border-0 print:shadow-none print:rounded-none">
        <div className="p-8 sm:p-10 space-y-8 text-slate-900 leading-relaxed">
          {/* Official Letterhead */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5 gap-4">
            <div className="flex items-start gap-3">
              {db.settings.CompanyLogo && (
                <img
                  src={db.settings.CompanyLogo}
                  alt={db.settings.CompanyName || 'شعار المنشأة'}
                  className="w-12 h-12 object-contain rounded border border-slate-200 bg-white shrink-0"
                />
              )}
              <div className="space-y-1">
                <div className="text-xl font-bold text-slate-900">{db.settings.CompanyName || 'نظام شؤون أفراد المعمل'}</div>
                {db.settings.CompanySubtitle && (
                  <div className="text-xs text-slate-600">{db.settings.CompanySubtitle}</div>
                )}
                {(db.settings.CompanyAddress || db.settings.CommercialReg) && (
                  <div className="text-[11px] text-slate-500">
                    {db.settings.CompanyAddress || ''}
                    {db.settings.CommercialReg ? `${db.settings.CompanyAddress ? ' · ' : ''}سجل تجاري: ${db.settings.CommercialReg}` : ''}
                  </div>
                )}
              </div>
            </div>
            <div className="text-left text-xs text-slate-600 space-y-1 shrink-0">
              <div>
                الرقم المرجعي: <strong dir="ltr" className="mono-num text-slate-900">{refNo}</strong>
              </div>
              <div>
                التاريخ: <strong dir="ltr" className="mono-num text-slate-900">{issueDate}</strong>
              </div>
              <div>إدارة شؤون الموظفين</div>
            </div>
          </div>

          {/* Document Title */}
          <div className="text-center space-y-1.5">
            <h2 className="text-xl font-bold text-teal-900 underline decoration-teal-700/40 underline-offset-8">
              {meta.title}
            </h2>
          </div>

          {/* Recipient & Greeting */}
          <div className="space-y-2 text-sm">
            <div className="font-bold text-slate-900">{recipient}</div>
            <div>السلام عليكم ورحمة الله وبركاته،،،</div>
          </div>

          {/* Dynamic Body */}
          <div className="space-y-4 text-sm text-slate-800">
            {templateId === 'salary_certificate' && (
              <p>
                تشهد <strong>{db.settings.CompanyName}</strong> بأن الأستاذ/ة{' '}
                <strong>{emp.FullName}</strong>، {emp.Nationality || ''} الجنسية، حامل رقم الهوية{' '}
                <strong dir="ltr" className="mono-num">{emp.NationalID || '—'}</strong>، والرقم الوظيفي{' '}
                <strong dir="ltr" className="mono-num">{emp.EmployeeCode}</strong>، يعمل لدينا بوظيفة{' '}
                <strong>{posName}</strong> ضمن <strong>{deptName}</strong> منذ تاريخ{' '}
                <strong dir="ltr" className="mono-num">{emp.HireDate}</strong> ولا يزال على رأس العمل حتى تاريخه.
              </p>
            )}

            {templateId === 'employment_verification' && (
              <p>
                تفيد <strong>{db.settings.CompanyName}</strong> بأن الأستاذ/ة{' '}
                <strong>{emp.FullName}</strong> (رقم وظيفي{' '}
                <strong dir="ltr" className="mono-num">{emp.EmployeeCode}</strong>، هوية{' '}
                <strong dir="ltr" className="mono-num">{emp.NationalID || '—'}</strong>) يعمل لدينا حالياً بمسمى{' '}
                <strong>{posName}</strong> في <strong>{deptName}</strong> منذ تاريخ{' '}
                <strong dir="ltr" className="mono-num">{emp.HireDate}</strong>، بنوع تعاقد{' '}
                <strong>{emp.EmploymentType}</strong> وحالته الوظيفية الحالية <strong>{emp.Status}</strong>.
              </p>
            )}

            {templateId === 'experience_certificate' && (
              <p>
                تشهد <strong>{db.settings.CompanyName}</strong> بأن الأستاذ/ة{' '}
                <strong>{emp.FullName}</strong> (رقم وظيفي{' '}
                <strong dir="ltr" className="mono-num">{emp.EmployeeCode}</strong>) قد عمل لدى شركتنا اعتباراً من تاريخ{' '}
                <strong dir="ltr" className="mono-num">{emp.HireDate}</strong> وحتى تاريخ{' '}
                <strong dir="ltr" className="mono-num">{issueDate}</strong>، وشغل وظيفة{' '}
                <strong>{posName}</strong> في <strong>{deptName}</strong>، وقد أظهر خلال فترة عمله التزاماً وكفاءةً مهنيةً وحسن تعاون مع فريق العمل.
              </p>
            )}

            {templateId === 'probation_confirmation' && (
              <p>
                يسر إدارة <strong>{db.settings.CompanyName}</strong> إبلاغكم بنجاحكم في اجتياز فترة التجربة المقررة،
                وبناءً على تقييم الأداء الإيجابي الصادر من إدارتكم المباشرة (<strong>{deptName}</strong>)،
                تقرر تثبيتكم رسمياً في وظيفة <strong>{posName}</strong> اعتباراً من تاريخ{' '}
                <strong dir="ltr" className="mono-num">{issueDate}</strong>، متمنين لكم دوام التوفيق والنجاح.
              </p>
            )}

            {templateId === 'admin_notice_clearance' && (
              <div className="space-y-3">
                <p>
                  بموجب هذا المستند الرسمي، يتم توثيق حالة العهد والسلف والالتزامات المسجلة على الأستاذ/ة{' '}
                  <strong>{emp.FullName}</strong> (رقم وظيفي{' '}
                  <strong dir="ltr" className="mono-num">{emp.EmployeeCode}</strong>) — <strong>{posName}</strong> /{' '}
                  <strong>{deptName}</strong> كما بتاريخ{' '}
                  <strong dir="ltr" className="mono-num">{issueDate}</strong>:
                </p>
                <table className="w-full text-xs border border-slate-300">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="py-2 px-3 border border-slate-300 text-right">البند الرقابي</th>
                      <th className="py-2 px-3 border border-slate-300 text-right">الحالة المسجلة في النظام</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-2 px-3 border border-slate-300 font-semibold">العهد والأصول غير المرتجعة</td>
                      <td className="py-2 px-3 border border-slate-300">
                        {activeAssets.length === 0
                          ? 'خالي الطرف — لا توجد عهد قيد الاستلام'
                          : `توجد ${activeAssets.length} عهدة نشطة: ${activeAssets.map((a) => a.AssetName).join('، ')}`}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 border border-slate-300 font-semibold">رصيد السلف النشطة المتبقي</td>
                      <td className="py-2 px-3 border border-slate-300 tabular-nums">
                        {activeLoanRem === 0
                          ? 'خالي الطرف — لا توجد سلف قائمة'
                          : formatCurrency(activeLoanRem, db.settings.Currency)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Optional Salary Breakdown Table */}
            {showSalary && (
              <div className="pt-2">
                <div className="text-xs font-bold text-slate-900 mb-2">
                  بيان الراتب الشهري والبدلات الثابتة:
                </div>
                <table className="w-full text-xs border border-slate-300">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="py-2 px-3 border border-slate-300 text-right">البند</th>
                      <th className="py-2 px-3 border border-slate-300 text-left">المبلغ الشهري</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-2 px-3 border border-slate-300">الراتب الأساسي</td>
                      <td className="py-2 px-3 border border-slate-300 text-left tabular-nums font-medium">
                        {formatCurrency(fin.BasicSalary, db.settings.Currency)}
                      </td>
                    </tr>
                    {fixedAllowances.map((a) => (
                      <tr key={a.AllowanceID}>
                        <td className="py-2 px-3 border border-slate-300">بدل {a.AllowanceType}</td>
                        <td className="py-2 px-3 border border-slate-300 text-left tabular-nums font-medium">
                          {formatCurrency(a.Amount, db.settings.Currency)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-teal-50/60 font-bold text-teal-950">
                      <td className="py-2.5 px-3 border border-slate-300">إجمالي الراتب الشهري</td>
                      <td className="py-2.5 px-3 border border-slate-300 text-left tabular-nums">
                        {formatCurrency(totalPackage, db.settings.Currency)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                {fin.IBAN && (
                  <div className="text-[11px] text-slate-600 mt-2">
                    البنك المحوّل إليه: <strong>{fin.BankName || '—'}</strong> · الآيبان:{' '}
                    <span dir="ltr" className="mono-num">{fin.IBAN}</span>
                  </div>
                )}
              </div>
            )}

            <p className="text-slate-700">
              {customNote.trim() ||
                'وقد أُعدّ هذا الخطاب بناءً على طلب الموظف لتقديمه إلى الجهة المعنية دون أدنى مسؤولية مالية أو قانونية على الشركة تجاه الغير.'}
            </p>
          </div>

          {/* Closing & Signatures */}
          <div className="pt-4 space-y-10">
            <div className="text-sm text-slate-800">وتفضلوا بقبول فائق الاحترام والتقدير،،،</div>
            <div className="grid grid-cols-2 gap-8 items-end">
              <div className="space-y-10">
                <div>
                  <div className="text-xs font-bold text-slate-900">{signatory}</div>
                  <div className="text-xs text-slate-500">{db.settings.CompanyName}</div>
                </div>
                <div className="border-t border-slate-400 pt-1 text-[11px] text-slate-500 w-44">
                  التوقيع والختم الرسمي
                </div>
              </div>
              <div className="flex justify-end">
                <div className="w-28 h-28 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center text-center text-[10px] text-slate-400 px-2">
                  مكان الختم الرسمي للشركة
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-slate-200 pt-3 text-[10px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>{db.settings.ReportFooterText || db.settings.CompanyName}</span>
            <span>
              {db.settings.CompanyPhone ? `هاتف: ${db.settings.CompanyPhone}` : ''}
              {db.settings.CompanyEmail ? ` · ${db.settings.CompanyEmail}` : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
