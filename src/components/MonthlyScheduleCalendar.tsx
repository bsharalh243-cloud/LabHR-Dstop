import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import {
  buildMonthlyScheduleGrid,
  type CalendarDayCell,
  type CalendarDayEvent,
} from '../utils/morningBriefing';

interface MonthlyScheduleCalendarProps {
  db: HRDatabase;
  departmentFilter: string;
}

const WEEKDAYS_AR = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

const MONTHS_AR = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function getEventBadgeClass(kind: CalendarDayEvent['kind']): string {
  switch (kind) {
    case 'day_shift':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'night_shift':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'leave':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'permission':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'holiday':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'visit':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
}

function getEventKindLabel(kind: CalendarDayEvent['kind']): string {
  switch (kind) {
    case 'day_shift':
      return 'وردية نهارية';
    case 'night_shift':
      return 'وردية ليلية';
    case 'leave':
      return 'إجازة';
    case 'permission':
      return 'مأذونية';
    case 'holiday':
      return 'عطلة رسمية';
    case 'visit':
      return 'زيارة';
  }
}

export function MonthlyScheduleCalendar({
  db,
  departmentFilter,
}: MonthlyScheduleCalendarProps) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedCell, setSelectedCell] = useState<CalendarDayCell | null>(null);

  const cells = useMemo(
    () => buildMonthlyScheduleGrid(db, year, month, departmentFilter),
    [db, year, month, departmentFilter]
  );

  const conflictDays = useMemo(
    () => cells.filter((c) => c.inCurrentMonth && c.hasConflict).length,
    [cells]
  );

  const todayIso = now.toISOString().slice(0, 10);

  const goPrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedCell(null);
  };

  const goNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedCell(null);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="الشهر السابق"
            className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-50 text-slate-700"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="text-sm font-bold text-slate-900 min-w-[130px] text-center">
            {MONTHS_AR[month]} {year}
          </div>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="الشهر التالي"
            className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-50 text-slate-700"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setYear(now.getFullYear());
              setMonth(now.getMonth());
              setSelectedCell(null);
            }}
            className="px-2.5 py-1 text-xs border border-slate-300 rounded-md hover:bg-slate-50 text-slate-700"
          >
            اليوم
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2 py-0.5 rounded border bg-sky-50 text-sky-800 border-sky-200">نهارية</span>
          <span className="px-2 py-0.5 rounded border bg-indigo-50 text-indigo-800 border-indigo-200">ليلية</span>
          <span className="px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">إجازة</span>
          <span className="px-2 py-0.5 rounded border bg-teal-50 text-teal-800 border-teal-200">مأذونية</span>
          <span className="px-2 py-0.5 rounded border bg-emerald-50 text-emerald-800 border-emerald-200">زيارة</span>
          <span className="px-2 py-0.5 rounded border bg-rose-50 text-rose-800 border-rose-200">عطلة</span>
          {conflictDays > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-red-50 text-red-800 border-red-300 font-semibold">
              <AlertTriangle className="w-3 h-3" />
              {conflictDays} يوم تعارض
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[700px]">
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS_AR.map((w) => (
              <div
                key={w}
                className="text-center text-xs font-semibold text-slate-600 py-1.5 bg-slate-50 rounded border border-slate-200"
              >
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isToday = cell.isoDate === todayIso;
              const isSelected = selectedCell?.isoDate === cell.isoDate;
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => setSelectedCell(cell)}
                  className={`min-h-[96px] text-right p-1.5 rounded-md border flex flex-col gap-1 transition-colors ${
                    !cell.inCurrentMonth
                      ? 'bg-slate-50/50 border-slate-100 opacity-55'
                      : cell.hasConflict
                        ? 'bg-rose-50/40 border-rose-300 hover:bg-rose-50'
                        : isSelected
                          ? 'bg-teal-50/60 border-teal-500'
                          : 'bg-white border-slate-200 hover:border-teal-400'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                        isToday ? 'bg-teal-700 text-white' : 'text-slate-700'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {cell.hasConflict && (
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-rose-600 shrink-0"
                        aria-label={cell.conflictNote}
                      />
                    )}
                  </div>

                  <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                    {cell.events.slice(0, 3).map((ev) => (
                      <div
                        key={ev.id}
                        className={`text-[10px] leading-tight px-1 py-0.5 rounded border truncate ${getEventBadgeClass(ev.kind)}`}
                        title={`${getEventKindLabel(ev.kind)}: ${ev.title}`}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {cell.events.length > 3 && (
                      <div className="text-[10px] font-medium text-slate-500 px-1">
                        +{cell.events.length - 3} إضافية
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {selectedCell && (
        <div className="border border-slate-200 bg-slate-50 rounded-md p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                تفاصيل يوم <span className="mono-num">{selectedCell.isoDate}</span>
              </h3>
              {selectedCell.conflictNote && (
                <p className="text-[11px] font-medium text-rose-700 mt-0.5 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {selectedCell.conflictNote}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedCell(null)}
              aria-label="إغلاق التفاصيل"
              className="p-1 text-slate-500 hover:text-slate-800 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedCell.events.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد ورديات أو إجازات أو زيارات مسجلة لهذا اليوم.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {selectedCell.events.map((ev) => (
                <div
                  key={ev.id}
                  className={`p-2 rounded border text-xs ${getEventBadgeClass(ev.kind)}`}
                >
                  <div className="font-semibold flex items-center justify-between gap-2">
                    <span className="truncate">{ev.title}</span>
                    <span className="text-[10px] opacity-80 whitespace-nowrap">
                      {getEventKindLabel(ev.kind)}
                    </span>
                  </div>
                  {ev.subtitle && (
                    <div className="text-[10px] opacity-80 mt-0.5 truncate">{ev.subtitle}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
