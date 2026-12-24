import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileWarning,
  Landmark,
  SunMedium,
} from 'lucide-react';
import type { HRDatabase, NavSectionId } from '../types/hr';
import { computeMorningBriefing, type BriefingItem } from '../utils/morningBriefing';
import { getDueReminders, type PersonalReminder } from '../utils/operationsSuite';

interface MorningBriefingPanelProps {
  db: HRDatabase;
  reminders?: PersonalReminder[];
  onOpenReminders?: () => void;
  onNavigate: (section: NavSectionId) => void;
}

function getItemIcon(category: BriefingItem['category']) {
  switch (category) {
    case 'approvals':
      return CalendarClock;
    case 'compliance':
      return FileWarning;
    case 'debts':
      return Landmark;
    case 'remittances':
      return CreditCard;
    case 'gate':
      return ArrowLeftRight;
    case 'visits':
    case 'leaves':
    default:
      return AlertTriangle;
  }
}

export function MorningBriefingPanel({
  db,
  reminders = [],
  onOpenReminders,
  onNavigate,
}: MorningBriefingPanelProps) {
  const today = new Date().toISOString().slice(0, 10);
  const briefing = useMemo(
    () => computeMorningBriefing(db, today, 7),
    [db, today]
  );
  const dueReminders = useMemo(
    () => getDueReminders(reminders, today, 7),
    [reminders, today]
  );

  const totalCount = briefing.totalAlerts + dueReminders.length;

  return (
    <section
      aria-label="الملخص الصباحي والتنبيهات الاستباقية"
      className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center">
            <SunMedium className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              الملخص الصباحي والتنبيهات الاستباقية
            </h2>
            <p className="text-[11px] text-slate-500">
              متابعة فورية لليوم والأيام السبعة القادمة (أوفلاين من بياناتك المسجلة فقط)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onOpenReminders && (
            <button
              type="button"
              onClick={onOpenReminders}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md border border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100"
            >
              <BellRing className="w-3.5 h-3.5" />
              التذكيرات ({dueReminders.length})
            </button>
          )}
          <span className="text-xs font-medium px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-slate-700 tabular-nums">
            {totalCount === 0
              ? 'لا توجد تنبيهات عاجلة'
              : `${totalCount} بند يحتاج متابعة`}
          </span>
        </div>
      </div>

      {briefing.items.length === 0 && dueReminders.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            كل الأمور مستقرة اليوم — لا توجد طلبات معلّقة أو وثائق قريبة الانتهاء أو ديون مستحقة أو تذكيرات خلال الأيام السبعة القادمة.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {briefing.items.map((item) => {
            const Icon = getItemIcon(item.category);
            const tone =
              item.severity === 'urgent'
                ? 'border-rose-200 bg-rose-50/60 hover:bg-rose-50 text-rose-800'
                : item.severity === 'warning'
                  ? 'border-amber-200 bg-amber-50/60 hover:bg-amber-50 text-amber-800'
                  : 'border-sky-200 bg-sky-50/60 hover:bg-sky-50 text-sky-800';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.targetSection)}
                className={`text-right border rounded-md p-3 transition-colors flex flex-col gap-1.5 ${tone}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.title}</span>
                  </span>
                  <span className="text-sm font-bold tabular-nums">{item.count}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] opacity-85">
                  <span className="truncate">{item.detail}</span>
                  <ArrowLeft className="w-3 h-3 shrink-0" />
                </div>
              </button>
            );
          })}

          {dueReminders.slice(0, 3).map((rem) => (
            <button
              key={rem.id}
              type="button"
              onClick={() => onOpenReminders?.()}
              className={`text-right border rounded-md p-3 transition-colors flex flex-col gap-1.5 ${
                rem.priority === 'عاجل'
                  ? 'border-rose-200 bg-rose-50/60 text-rose-800'
                  : 'border-indigo-200 bg-indigo-50/60 text-indigo-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold truncate">
                  <BellRing className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{rem.title}</span>
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/70 shrink-0">
                  تذكير
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] opacity-85">
                <span className="tabular-nums">الموعد: {rem.dueDate || 'اليوم'}</span>
                <ArrowLeft className="w-3 h-3 shrink-0" />
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
