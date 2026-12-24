import { Keyboard, X } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'فتح البحث السريع في كامل النظام والانتقال الفوري' },
  { keys: 'Ctrl + Shift + D', desc: 'التبديل بين الوضع النهاري والوضع الليلي للوردية المسائية' },
  { keys: 'Alt + R', desc: 'فتح لوحة المهام والتذكيرات الشخصية اليومية' },
  { keys: 'Alt + B', desc: 'فتح سلة المحذوفات المؤقتة والاسترجاع الفوري' },
  { keys: '?', desc: 'عرض نافذة اختصارات لوحة المفاتيح' },
  { keys: 'Esc', desc: 'إغلاق النوافذ المنبثقة أو إلغاء الإدخال السريع' },
];

export function KeyboardShortcutsModal({ onClose }: KeyboardShortcutsModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Keyboard className="w-4 h-4 text-teal-700" />
            اختصارات لوحة المفاتيح
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1 text-slate-500 hover:text-slate-800 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="divide-y divide-slate-100 text-xs">
          {SHORTCUTS.map((s) => (
            <li key={s.keys} className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-700">{s.desc}</span>
              <kbd className="mono-num px-2 py-0.5 text-[11px] bg-slate-100 border border-slate-300 rounded text-slate-800 whitespace-nowrap">
                {s.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <p className="text-[11px] text-slate-500">
          تعمل جميع الاختصارات محلياً دون الحاجة للاتصال بالإنترنت.
        </p>
      </div>
    </div>
  );
}
