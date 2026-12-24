import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Columns3, Printer, RotateCcw } from 'lucide-react';
import {
  resetTableColumnPref,
  saveTableColumnPref,
  type ColumnDef,
  type TableColumnPreference,
} from '../utils/columnPrefs';

interface TableColumnCustomizerProps {
  tableId: string;
  columns: ColumnDef[];
  pref: TableColumnPreference;
  onChange: (next: TableColumnPreference) => void;
  onPrintCurrentView?: () => void;
}

export function TableColumnCustomizer({
  tableId,
  columns,
  pref,
  onChange,
  onPrintCurrentView,
}: TableColumnCustomizerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const colMap = new Map(columns.map((c) => [c.key, c]));
  const hiddenSet = new Set(pref.hidden);

  const commit = (next: TableColumnPreference) => {
    onChange(next);
    saveTableColumnPref(tableId, next);
  };

  const toggleCol = (key: string) => {
    const visibleCount = pref.order.filter((k) => !hiddenSet.has(k)).length;
    if (!hiddenSet.has(key) && visibleCount <= 1) return; // keep at least 1 column
    const nextHidden = hiddenSet.has(key)
      ? pref.hidden.filter((k) => k !== key)
      : [...pref.hidden, key];
    commit({ order: pref.order, hidden: nextHidden });
  };

  const moveCol = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pref.order.length) return;
    const nextOrder = [...pref.order];
    const tmp = nextOrder[index];
    nextOrder[index] = nextOrder[target];
    nextOrder[target] = tmp;
    commit({ order: nextOrder, hidden: pref.hidden });
  };

  const handleReset = () => {
    resetTableColumnPref(tableId);
    onChange({
      order: columns.map((c) => c.key),
      hidden: columns.filter((c) => c.defaultVisible === false).map((c) => c.key),
    });
  };

  return (
    <div ref={rootRef} className="relative inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
        title="تخصيص إظهار/ترتيب أعمدة الجدول"
      >
        <Columns3 className="w-3.5 h-3.5" />
        الأعمدة
      </button>

      {onPrintCurrentView && (
        <button
          type="button"
          onClick={onPrintCurrentView}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          title="طباعة نتيجة البحث والفلترة الحالية فقط بترويسة المعمل"
        >
          <Printer className="w-3.5 h-3.5" />
          طباعة الجدول
        </button>
      )}

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-64 bg-white border border-slate-200 rounded-md shadow-lg p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
            <span className="font-bold text-slate-900">تخصيص الأعمدة</span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-[11px] text-teal-700 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              إعادة ضبط
            </button>
          </div>
          <ul className="max-h-60 overflow-y-auto space-y-1">
            {pref.order.map((key, idx) => {
              const col = colMap.get(key);
              if (!col) return null;
              const visible = !hiddenSet.has(key);
              return (
                <li
                  key={key}
                  className="flex items-center justify-between gap-1 px-1.5 py-1 rounded hover:bg-slate-50"
                >
                  <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => toggleCol(key)}
                    />
                    <span className="truncate text-slate-800">{col.label}</span>
                  </label>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveCol(idx, -1)}
                      disabled={idx === 0}
                      className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      aria-label={`تحريك ${col.label} للأعلى`}
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveCol(idx, 1)}
                      disabled={idx === pref.order.length - 1}
                      className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      aria-label={`تحريك ${col.label} للأسفل`}
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-100">
            تُحفظ اختياراتك تلقائياً على هذا الجهاز (أوفلاين).
          </p>
        </div>
      )}
    </div>
  );
}
