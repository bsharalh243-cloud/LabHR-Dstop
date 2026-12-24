import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, ShieldAlert, Wrench } from 'lucide-react';
import type { HRDatabase, NavSectionId } from '../types/hr';
import { runEnhancedDataHealthScan, type DataHealthIssue } from '../utils/operationsSuite';

interface DataHealthWizardPanelProps {
  db: HRDatabase;
  onNavigate?: (section: NavSectionId) => void;
  onAutoFixIssue?: (issue: DataHealthIssue) => void;
}

export function DataHealthWizardPanel({
  db,
  onNavigate,
  onAutoFixIssue,
}: DataHealthWizardPanelProps) {
  const [catFilter, setCatFilter] = useState<string>('الكل');
  const [fixedNotice, setFixedNotice] = useState<string>('');

  const issues = useMemo(() => runEnhancedDataHealthScan(db), [db]);
  const categories = useMemo(
    () => Array.from(new Set(issues.map((i) => i.category))),
    [issues]
  );

  const visible =
    catFilter === 'الكل' ? issues : issues.filter((i) => i.category === catFilter);

  const errorsCount = issues.filter((i) => i.severity === 'error').length;
  const warningsCount = issues.filter((i) => i.severity === 'warning').length;
  const autoFixableCount = issues.filter((i) => Boolean(i.autoFixType)).length;

  const handleFixAll = () => {
    if (!onAutoFixIssue) return;
    const fixable = issues.filter((i) => Boolean(i.autoFixType));
    fixable.forEach((i) => onAutoFixIssue(i));
    setFixedNotice(`تم تطبيق ${fixable.length} إصلاحاً تلقائياً بنجاح.`);
    setTimeout(() => setFixedNotice(''), 3000);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-teal-700" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              معالج إصلاح صحة البيانات والتكرارات (Data Health Wizard)
            </h3>
            <p className="text-[11px] text-slate-500">
              يفحص تكرار الهوية والبصمة، نقص الإدارة أو الراتب، الحضور قبل التعيين، وفوارق حالات السلف والمديونيات.
            </p>
          </div>
        </div>
        {autoFixableCount > 0 && onAutoFixIssue && (
          <button
            type="button"
            onClick={handleFixAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
          >
            <Wrench className="w-3.5 h-3.5" />
            إصلاح الكل تلقائياً ({autoFixableCount})
          </button>
        )}
      </div>

      {fixedNotice && (
        <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
          <CheckCircle2 className="w-4 h-4" />
          {fixedNotice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="border border-rose-200 bg-rose-50 rounded-md p-3">
          <div className="text-rose-800">أخطاء حرجة (تكرار / يتيم)</div>
          <div className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">{errorsCount}</div>
        </div>
        <div className="border border-amber-200 bg-amber-50 rounded-md p-3">
          <div className="text-amber-800">تنبيهات جودة البيانات</div>
          <div className="text-xl font-bold text-amber-700 tabular-nums mt-0.5">{warningsCount}</div>
        </div>
        <div className="border border-teal-200 bg-teal-50 rounded-md p-3">
          <div className="text-teal-800">قابلة للإصلاح بنقرة واحدة</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{autoFixableCount}</div>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter('الكل')}
            className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
              catFilter === 'الكل'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            الكل ({issues.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                catFilter === cat
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              {cat} ({issues.filter((i) => i.category === cat).length})
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-4">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span className="font-medium">
            قاعدة البيانات نظيفة تماماً — لم يتم العثور على تكرارات أو تعارضات أو فوارق أرصدة.
          </span>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((issue) => (
            <li
              key={issue.id}
              className={`flex flex-wrap items-center justify-between gap-2 border rounded-md px-3.5 py-2.5 ${
                issue.severity === 'error'
                  ? 'border-rose-200 bg-rose-50/60 text-rose-900'
                  : 'border-amber-200 bg-amber-50/60 text-amber-900'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {issue.severity === 'error' ? (
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold flex flex-wrap items-center gap-1.5">
                    <span>{issue.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 bg-white/80 border border-slate-200 rounded text-slate-700">
                      {issue.category}
                    </span>
                  </div>
                  <div className="text-[11px] opacity-85">{issue.detail}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {issue.autoFixType && onAutoFixIssue && (
                  <button
                    type="button"
                    onClick={() => onAutoFixIssue(issue)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
                  >
                    إصلاح الآن
                  </button>
                )}
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate(issue.targetSection)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md"
                  >
                    مراجعة
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
