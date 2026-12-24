import { useMemo, useState } from 'react';
import { CalendarClock, FileText, Printer } from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import {
  buildUnifiedExpiryDirectory,
  type ExpiryUrgency,
  type UnifiedExpiryItem,
} from '../utils/operationsSuite';
import { printCurrentTableHtml } from '../utils/columnPrefs';

interface ExpiryDirectoryPanelProps {
  db: HRDatabase;
  onGenerateLetter?: (employeeId: number) => void;
}

export function ExpiryDirectoryPanel({ db, onGenerateLetter }: ExpiryDirectoryPanelProps) {
  const [horizonDays, setHorizonDays] = useState<number>(90);
  const [urgencyFilter, setUrgencyFilter] = useState<'الكل' | ExpiryUrgency>('الكل');
  const [deptFilter, setDeptFilter] = useState<string>('الكل');
  const [kindFilter, setKindFilter] = useState<'الكل' | UnifiedExpiryItem['sourceKind']>('الكل');
  const [search, setSearch] = useState<string>('');

  const allItems = useMemo(
    () => buildUnifiedExpiryDirectory(db, new Date().toISOString().slice(0, 10), horizonDays),
    [db, horizonDays]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (urgencyFilter !== 'الكل' && item.urgency !== urgencyFilter) return false;
      if (deptFilter !== 'الكل' && String(item.departmentId) !== deptFilter) return false;
      if (kindFilter !== 'الكل' && item.sourceKind !== kindFilter) return false;
      if (
        q &&
        !item.employeeName.toLowerCase().includes(q) &&
        !item.title.toLowerCase().includes(q) &&
        !item.departmentName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allItems, urgencyFilter, deptFilter, kindFilter, search]);

  const counts = useMemo(
    () => ({
      expired: allItems.filter((i) => i.urgency === 'منتهي').length,
      week: allItems.filter((i) => i.urgency === 'خلال 7 أيام').length,
      month: allItems.filter((i) => i.urgency === 'خلال 30 يوماً').length,
    }),
    [allItems]
  );

  const handlePrint = () => {
    printCurrentTableHtml({
      title: 'دليل تجديد الوثائق والعقود الموحّد',
      subtitle: `الأفق الزمني: ${horizonDays} يوماً · عرض ${visible.length} بند`,
      settings: db.settings,
      headers: ['النوع', 'الموظف', 'الإدارة', 'الوصف', 'تاريخ الانتهاء', 'المتبقي (أيام)', 'الأولوية'],
      rows: visible.map((i) => [
        i.sourceKind,
        i.employeeName,
        i.departmentName,
        i.title,
        i.expiryDate,
        i.daysLeft < 0 ? `منتهي منذ ${Math.abs(i.daysLeft)} يوم` : `${i.daysLeft} يوم`,
        i.urgency,
      ]),
    });
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-teal-700" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">دليل تجديد الوثائق والعقود الموحّد</h3>
            <p className="text-[11px] text-slate-500">
              يجمع العقود والهويات والتأمين الصحي والرخص ومستندات الموظفين مرتبة حسب الأولوية.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
        >
          <Printer className="w-3.5 h-3.5" />
          طباعة الدليل
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="border border-rose-200 bg-rose-50 rounded-md p-3">
          <div className="text-rose-800">منتهية الصلاحية</div>
          <div className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">{counts.expired}</div>
        </div>
        <div className="border border-amber-200 bg-amber-50 rounded-md p-3">
          <div className="text-amber-800">تنتهي خلال 7 أيام</div>
          <div className="text-xl font-bold text-amber-700 tabular-nums mt-0.5">{counts.week}</div>
        </div>
        <div className="border border-sky-200 bg-sky-50 rounded-md p-3">
          <div className="text-sky-800">تنتهي خلال 30 يوماً</div>
          <div className="text-xl font-bold text-sky-700 tabular-nums mt-0.5">{counts.month}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-white border border-slate-200 rounded-md p-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث بالموظف أو الوثيقة..."
          className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
        />
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
        >
          <option value="الكل">جميع الأقسام</option>
          {db.departments.map((d) => (
            <option key={d.DepartmentID} value={String(d.DepartmentID)}>
              {d.DepartmentName}
            </option>
          ))}
        </select>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as 'الكل' | UnifiedExpiryItem['sourceKind'])}
          className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
        >
          <option value="الكل">كل أنواع الوثائق</option>
          <option value="عقد">عقود</option>
          <option value="هوية">هويات</option>
          <option value="تأمين صحي">تأمين صحي</option>
          <option value="رخصة مهنية">رخص مهنية</option>
          <option value="رخصة قيادة">رخص قيادة</option>
          <option value="مستند">مستندات عامة</option>
        </select>
        <select
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value as 'الكل' | ExpiryUrgency)}
          className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
        >
          <option value="الكل">كل الأولويات</option>
          <option value="منتهي">منتهي</option>
          <option value="خلال 7 أيام">خلال 7 أيام</option>
          <option value="خلال 30 يوماً">خلال 30 يوماً</option>
          <option value="لاحقاً">لاحقاً</option>
        </select>
        <select
          value={horizonDays}
          onChange={(e) => setHorizonDays(Number(e.target.value))}
          className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
        >
          <option value={30}>خلال 30 يوماً</option>
          <option value={60}>خلال 60 يوماً</option>
          <option value={90}>خلال 90 يوماً</option>
          <option value={180}>خلال 180 يوماً</option>
          <option value={365}>خلال سنة</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
            <tr>
              <th className="px-3 py-2 text-right">النوع</th>
              <th className="px-3 py-2 text-right">الموظف</th>
              <th className="px-3 py-2 text-right">الإدارة</th>
              <th className="px-3 py-2 text-right">الوثيقة / العقد</th>
              <th className="px-3 py-2 text-right">تاريخ الانتهاء</th>
              <th className="px-3 py-2 text-right">المتبقي</th>
              <th className="px-3 py-2 text-right">الأولوية</th>
              {onGenerateLetter && <th className="px-3 py-2 text-right">إجراء</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={onGenerateLetter ? 8 : 7} className="px-4 py-10 text-center text-slate-500">
                  لا توجد وثائق أو عقود منتهية أو قريبة الانتهاء ضمن المعايير الحالية.
                </td>
              </tr>
            ) : (
              visible.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium whitespace-nowrap">{item.sourceKind}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{item.employeeName}</td>
                  <td className="px-3 py-2 text-slate-600">{item.departmentName}</td>
                  <td className="px-3 py-2">{item.title}</td>
                  <td className="px-3 py-2 tabular-nums whitespace-nowrap">{item.expiryDate}</td>
                  <td className="px-3 py-2 tabular-nums font-medium whitespace-nowrap">
                    {item.daysLeft < 0
                      ? `منتهي (${Math.abs(item.daysLeft)} يوم)`
                      : `${item.daysLeft} يوم`}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                        item.urgency === 'منتهي'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : item.urgency === 'خلال 7 أيام'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : item.urgency === 'خلال 30 يوماً'
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {item.urgency}
                    </span>
                  </td>
                  {onGenerateLetter && (
                    <td className="px-3 py-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onGenerateLetter(item.employeeId)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded"
                      >
                        <FileText className="w-3 h-3" />
                        خطاب
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
