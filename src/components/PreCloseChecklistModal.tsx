import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { HRDatabase, NavSectionId } from '../types/hr';
import { buildPreCloseChecklist } from '../utils/operationsSuite';

interface PreCloseChecklistModalProps {
  db: HRDatabase;
  month: string;
  onClose: () => void;
  onConfirmLock: (reason: string) => void;
  onNavigate?: (section: NavSectionId) => void;
}

export function PreCloseChecklistModal({
  db,
  month,
  onClose,
  onConfirmLock,
  onNavigate,
}: PreCloseChecklistModalProps) {
  const [reason, setReason] = useState<string>('');
  const checklist = useMemo(() => buildPreCloseChecklist(db, month), [db, month]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="قائمة التحقق الآلية قبل إقفال الشهر"
    >
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden text-right">
        <div className="flex items-center justify-between px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              قائمة التحقق الآلية قبل إقفال شهر {month}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div
            className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-md border ${
              checklist.readyToLock
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span className="font-semibold">
              {checklist.readyToLock
                ? 'الشهر جاهز مبدئياً للإقفال الآمن.'
                : `يوجد ${checklist.blockerCount} عنصر حرج يُفضّل معالجته قبل إقفال الشهر.`}
            </span>
            <span className="tabular-nums text-[11px] font-medium">
              {checklist.okCount} سليم · {checklist.warnCount} تنبيه · {checklist.blockerCount} حرج
            </span>
          </div>

          <ul className="space-y-2">
            {checklist.items.map((item) => {
              const Icon =
                item.status === 'ok'
                  ? CheckCircle2
                  : item.status === 'blocker'
                    ? ShieldAlert
                    : AlertTriangle;
              const style =
                item.status === 'ok'
                  ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                  : item.status === 'blocker'
                    ? 'border-rose-200 bg-rose-50/60 text-rose-800'
                    : 'border-amber-200 bg-amber-50/60 text-amber-800';
              return (
                <li
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-2 border rounded-md px-3.5 py-2.5 ${style}`}
                >
                  <div className="flex items-start gap-2">
                    <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">{item.title}</div>
                      <div className="text-[11px] opacity-85">{item.detail}</div>
                    </div>
                  </div>
                  {item.count > 0 && onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(item.targetSection);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md"
                    >
                      انتقال للمراجعة
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          <label className="block space-y-1">
            <span className="font-medium text-slate-700">ملاحظة / سبب الإقفال (يُحفظ في سجل التدقيق)</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={`إقفال مسير شهر ${month} بعد المراجعة`}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50"
            >
              إلغاء ومراجعة لاحقاً
            </button>
            <button
              type="button"
              onClick={() => onConfirmLock(reason.trim() || `إقفال مسير شهر ${month}`)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
            >
              <Lock className="w-3.5 h-3.5" />
              تأكيد قفل الشهر {month}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
