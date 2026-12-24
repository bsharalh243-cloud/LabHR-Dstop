import { RotateCcw, X } from 'lucide-react';
import type { RecycleBinEntry } from '../utils/recycleBin';

interface UndoToastBarProps {
  entry: RecycleBinEntry | null;
  onUndo: (entry: RecycleBinEntry) => void;
  onDismiss: () => void;
}

export function UndoToastBar({ entry, onUndo, onDismiss }: UndoToastBarProps) {
  if (!entry) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-5 left-5 z-50 bg-slate-900 text-white border border-slate-700 shadow-xl rounded-lg px-4 py-2.5 flex items-center gap-3 text-xs max-w-md"
    >
      <div className="min-w-0 flex-1">
        <div className="font-semibold truncate">
          تم نقل «{entry.summary}» إلى سلة المحذوفات
        </div>
        <div className="text-[11px] text-slate-300">
          {entry.entityLabelAr} — يمكنك التراجع الآن أو الاسترجاع لاحقاً خلال 30 يوماً.
        </div>
      </div>
      <button
        type="button"
        onClick={() => onUndo(entry)}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white rounded-md shrink-0"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        تراجع
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="p-1 text-slate-400 hover:text-white rounded"
        aria-label="إغلاق الإشعار"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
