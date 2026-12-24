import { CheckCircle2, AlertTriangle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  const isError = toast.type === 'error';
  const toneClasses = isError
    ? 'bg-red-50 border-red-200 text-red-900'
    : toast.type === 'info'
      ? 'bg-slate-900 border-slate-800 text-white'
      : 'bg-teal-900 border-teal-800 text-white';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`fixed bottom-5 left-5 z-50 max-w-md flex items-start gap-3 px-4 py-3 rounded-lg border shadow-lg text-sm transition-opacity ${toneClasses}`}
    >
      {isError ? (
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-300" />
      )}
      <p className="leading-relaxed flex-1">{toast.text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="إغلاق التنبيه"
        className="opacity-75 hover:opacity-100 transition-opacity shrink-0 mt-0.5"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
