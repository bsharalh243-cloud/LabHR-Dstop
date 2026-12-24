import { RotateCcw, Trash2, X } from 'lucide-react';
import {
  daysUntilRecycleExpiry,
  getRecycleRetentionDays,
  type RecycleBinEntry,
} from '../utils/recycleBin';

interface RecycleBinModalProps {
  entries: RecycleBinEntry[];
  onClose: () => void;
  onRestore: (entry: RecycleBinEntry) => void;
  onDeleteForever: (id: string) => void;
  onPurgeAll: () => void;
}

export function RecycleBinModal({
  entries,
  onClose,
  onRestore,
  onDeleteForever,
  onPurgeAll,
}: RecycleBinModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="سلة المحذوفات المؤقتة"
    >
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                سلة المحذوفات المؤقتة ({entries.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                تُحفظ السجلات المحذوفة محلياً لمدة {getRecycleRetentionDays()} يوماً قبل الإزالة النهائية التلقائية.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onPurgeAll}
                className="px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md"
              >
                إفراغ السلة نهائياً
              </button>
            )}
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

        <div className="p-4 overflow-y-auto flex-1 text-xs">
          {entries.length === 0 ? (
            <div className="text-center py-12 text-slate-500 border border-dashed border-slate-300 rounded-md">
              سلة المحذوفات فارغة — أي سجل يُحذف بالخطأ سيظهر هنا لإمكانية استرجاعه فوراً.
            </div>
          ) : (
            <ul className="space-y-2">
              {entries.map((entry) => {
                const daysLeft = daysUntilRecycleExpiry(entry.expiresAt);
                return (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 rounded-md px-3.5 py-2.5 bg-white hover:bg-slate-50"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 border border-slate-200 rounded text-slate-700">
                          {entry.entityLabelAr}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">{entry.summary}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        المرجع: {entry.recordRef} · حُذف في {entry.deletedAt.slice(0, 16).replace('T', ' ')} · متبقي {daysLeft} يوم للاسترجاع
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestore(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md"
                      >
                        <RotateCcw className="w-3 h-3" />
                        استرجاع
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteForever(entry.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md"
                        title="حذف نهائي لا يمكن التراجع عنه"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
