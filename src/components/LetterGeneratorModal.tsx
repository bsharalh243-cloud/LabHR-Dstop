import { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Printer, RotateCcw, Save, Trash2, X } from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import {
  getDefaultLetterTemplates,
  LETTER_PLACEHOLDERS,
  loadLetterTemplates,
  renderLetterText,
  saveLetterTemplates,
  type LetterTemplate,
} from '../utils/letterTemplates';

interface LetterGeneratorModalProps {
  db: HRDatabase;
  initialEmployeeId?: number;
  initialTemplateId?: string;
  onClose: () => void;
}

export function LetterGeneratorModal({
  db,
  initialEmployeeId,
  initialTemplateId,
  onClose,
}: LetterGeneratorModalProps) {
  const [templates, setTemplates] = useState<LetterTemplate[]>(() => loadLetterTemplates());
  useEffect(() => {
    const refresh = () => setTemplates(loadLetterTemplates());
    refresh();
    window.addEventListener('labhr:system-metadata-changed', refresh);
    return () => window.removeEventListener('labhr:system-metadata-changed', refresh);
  }, []);
  const [selectedTplId, setSelectedTplId] = useState<string>(
    initialTemplateId || templates[0]?.id || 'tpl_salary_cert'
  );
  const [selectedEmpId, setSelectedEmpId] = useState<number>(
    initialEmployeeId || db.employees[0]?.EmployeeID || 0
  );
  const [customReason, setCustomReason] = useState<string>('');
  const [editingTemplate, setEditingTemplate] = useState<boolean>(false);
  const [draftName, setDraftName] = useState<string>('');
  const [draftSubject, setDraftSubject] = useState<string>('');
  const [draftBody, setDraftBody] = useState<string>('');
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);

  const activeTemplate = templates.find((t) => t.id === selectedTplId) || templates[0];
  const employee = db.employees.find((e) => e.EmployeeID === selectedEmpId);
  const financial = db.employeeFinancial.find((f) => f.EmployeeID === selectedEmpId);
  const department = employee
    ? db.departments.find((d) => d.DepartmentID === employee.DepartmentID)
    : undefined;
  const position = employee
    ? db.positions.find((p) => p.PositionID === employee.PositionID)
    : undefined;

  const renderedSubject = useMemo(
    () =>
      activeTemplate && employee
        ? renderLetterText(activeTemplate.subject, {
            settings: db.settings,
            employee,
            financial,
            department,
            position,
            customReason,
          })
        : activeTemplate?.subject || '',
    [activeTemplate, db.settings, employee, financial, department, position, customReason]
  );

  const renderedBody = useMemo(
    () =>
      activeTemplate && employee
        ? renderLetterText(activeTemplate.body, {
            settings: db.settings,
            employee,
            financial,
            department,
            position,
            customReason,
          })
        : activeTemplate?.body || '',
    [activeTemplate, db.settings, employee, financial, department, position, customReason]
  );

  const startEdit = () => {
    if (!activeTemplate) return;
    setIsCreatingNew(false);
    setDraftName(activeTemplate.name);
    setDraftSubject(activeTemplate.subject);
    setDraftBody(activeTemplate.body);
    setEditingTemplate(true);
  };

  const startNew = () => {
    setIsCreatingNew(true);
    setDraftName('');
    setDraftSubject('');
    setDraftBody('إلى من يهمه الأمر،\n\nنفيدكم بأن الموظف/ة: {الاسم} ...\n\nحُرر بتاريخ: {تاريخ_اليوم}');
    setEditingTemplate(true);
  };

  const saveDraft = () => {
    if (!draftName.trim() || !draftBody.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    let next: LetterTemplate[];
    if (isCreatingNew) {
      const created: LetterTemplate = {
        id: `tpl_custom_${Date.now()}`,
        name: draftName.trim(),
        subject: draftSubject.trim() || draftName.trim(),
        body: draftBody,
        updatedAt: today,
      };
      next = [...templates, created];
      setSelectedTplId(created.id);
    } else {
      next = templates.map((t) =>
        t.id === activeTemplate.id
          ? { ...t, name: draftName.trim(), subject: draftSubject.trim() || draftName.trim(), body: draftBody, updatedAt: today }
          : t
      );
    }
    setTemplates(next);
    saveLetterTemplates(next);
    setEditingTemplate(false);
  };

  const deleteCurrent = () => {
    if (!activeTemplate || templates.length <= 1) return;
    const next = templates.filter((t) => t.id !== activeTemplate.id);
    setTemplates(next);
    saveLetterTemplates(next);
    setSelectedTplId(next[0].id);
  };

  const resetDefaults = () => {
    const defaults = getDefaultLetterTemplates();
    setTemplates(defaults);
    saveLetterTemplates(defaults);
    setSelectedTplId(defaults[0].id);
    setEditingTemplate(false);
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto print-sheet-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="مولّد الخطابات والشهادات الرسمية"
    >
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-4xl my-6 overflow-hidden print-sheet-page">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              مولّد الخطابات والشهادات الرسمية (قوالب A4 جاهزة)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={startNew}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              قالب جديد
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!employee || editingTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              طباعة الخطاب A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Controls */}
          <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">القالب الرسمي</span>
              <select
                value={selectedTplId}
                onChange={(e) => {
                  setSelectedTplId(e.target.value);
                  setEditingTemplate(false);
                }}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">الموظف</span>
              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
              >
                <option value={0}>— اختر موظفاً —</option>
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName} ({e.EmployeeCode || e.EmployeeID})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">السبب / الغرض (يعوّض &#123;السبب&#125;)</span>
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="اختياري..."
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
              />
            </label>
            <div className="sm:col-span-3 flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={startEdit}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md"
              >
                تعديل هذا القالب
              </button>
              {templates.length > 1 && (
                <button
                  type="button"
                  onClick={deleteCurrent}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-md"
                >
                  <Trash2 className="w-3 h-3" />
                  حذف القالب
                </button>
              )}
              <button
                type="button"
                onClick={resetDefaults}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="w-3 h-3" />
                استعادة القوالب الأساسية
              </button>
            </div>
          </div>

          {editingTemplate ? (
            <div className="no-print border border-teal-200 bg-teal-50/40 rounded-md p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">اسم القالب</span>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="مثال: خطاب مباشرة عمل"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">عنوان / موضوع الخطاب</span>
                  <input
                    type="text"
                    value={draftSubject}
                    onChange={(e) => setDraftSubject(e.target.value)}
                    placeholder="مثال: إشعار مباشرة عمل"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                  />
                </label>
              </div>
              <div className="space-y-1">
                <span className="font-semibold text-slate-700 block">
                  المتغيرات المتاحة (اضغط للإدراج داخل النص):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {LETTER_PLACEHOLDERS.map((p) => (
                    <button
                      key={p.token}
                      type="button"
                      onClick={() => setDraftBody((prev) => `${prev} ${p.token}`)}
                      className="px-2 py-0.5 text-[11px] bg-white border border-slate-300 rounded hover:border-teal-500 hover:text-teal-700"
                      title={p.label}
                    >
                      {p.token}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={9}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md leading-relaxed"
              />
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setEditingTemplate(false)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={saveDraft}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                >
                  <Save className="w-3.5 h-3.5" />
                  حفظ القالب محلياً
                </button>
              </div>
            </div>
          ) : !employee ? (
            <div className="text-center py-12 text-xs text-slate-500 border border-dashed border-slate-300 rounded-md">
              اختر موظفاً من القائمة أعلاه لمعاينة الخطاب وطباعته على ورق A4 رسمي.
            </div>
          ) : (
            <article className="border border-slate-200 rounded-md p-8 bg-white space-y-6 min-h-[540px] flex flex-col justify-between">
              <div className="space-y-6">
                {/* Official Letterhead */}
                <div className="flex items-center justify-between border-b-2 border-teal-700 pb-4">
                  <div className="flex items-center gap-3">
                    {db.settings.CompanyLogo && (
                      <img
                        src={db.settings.CompanyLogo}
                        alt="شعار المنشأة"
                        className="w-14 h-14 object-contain border border-slate-200 rounded-md p-1 bg-white"
                      />
                    )}
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {db.settings.CompanyName || 'نظام شؤون أفراد المعمل'}
                      </h3>
                      {db.settings.CompanySubtitle && (
                        <p className="text-xs text-slate-500">{db.settings.CompanySubtitle}</p>
                      )}
                      {db.settings.CompanyAddress && (
                        <p className="text-[11px] text-slate-500">{db.settings.CompanyAddress}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-left text-[11px] text-slate-600 space-y-0.5">
                    <div>التاريخ: {today}</div>
                    <div>
                      الرقم المرجعي: LTR-{employee.EmployeeCode || employee.EmployeeID}
                    </div>
                    {db.settings.CommercialReg && <div>س.ت: {db.settings.CommercialReg}</div>}
                  </div>
                </div>

                {/* Subject */}
                <div className="text-center py-2">
                  <span className="inline-block text-base font-bold text-slate-900 border-b-2 border-teal-700 px-6 pb-1">
                    {renderedSubject}
                  </span>
                </div>

                {/* Body */}
                <div className="text-sm text-slate-800 leading-8 whitespace-pre-line px-2">
                  {renderedBody}
                </div>
              </div>

              {/* Signatures & Footer */}
              <div className="pt-10 space-y-6">
                <div className="grid grid-cols-3 gap-6 text-center text-xs text-slate-700">
                  <div className="space-y-8">
                    <div className="font-semibold">{db.settings.SignatureRightLabel || 'إعداد / شؤون الموظفين'}</div>
                    <div className="border-t border-slate-400 pt-1 text-[11px] text-slate-500">التوقيع</div>
                  </div>
                  <div className="space-y-8">
                    <div className="font-semibold">{db.settings.SignatureCenterLabel || 'اعتماد الإدارة'}</div>
                    <div className="border-t border-slate-400 pt-1 text-[11px] text-slate-500">الختم الرسمي</div>
                  </div>
                  <div className="space-y-8">
                    <div className="font-semibold">{db.settings.SignatureLeftLabel || 'توقيع المستلم'}</div>
                    <div className="border-t border-slate-400 pt-1 text-[11px] text-slate-500">{employee.FullName}</div>
                  </div>
                </div>
                {db.settings.ReportFooterText && (
                  <p className="text-center text-[10px] text-slate-500 border-t border-slate-200 pt-3">
                    {db.settings.ReportFooterText}
                  </p>
                )}
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
