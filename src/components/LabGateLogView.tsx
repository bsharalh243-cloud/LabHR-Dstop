import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  LogIn,
  LogOut,
  Plus,
  ScanLine,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { HRDatabase, LabEntryExitRecord } from '../types/hr';
import { exportRowsToCsv } from '../utils/hrEngine';
import { matchesDateRange, matchesEmployeeDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface LabGateLogViewProps {
  db: HRDatabase;
  onAddLog: (record: Omit<LabEntryExitRecord, 'EntryExitID' | 'LogCode'>) => void;
  onDeleteLog: (id: number) => void;
}

function nowDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function LabGateLogView({ db, onAddLog, onDeleteLog }: LabGateLogViewProps) {
  const logs = db.labEntryExitLogs ?? [];
  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'دخول' | 'خروج'>('all');
  const [personTypeFilter, setPersonTypeFilter] = useState<'all' | LabEntryExitRecord['PersonType']>('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [quickGateMode, setQuickGateMode] = useState(false);
  const [scanCode, setScanCode] = useState('');
  const [scanFeedback, setScanFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [personType, setPersonType] = useState<LabEntryExitRecord['PersonType']>('موظف');
  const [employeeId, setEmployeeId] = useState('');
  const [personName, setPersonName] = useState('');
  const [nationalOrIdNo, setNationalOrIdNo] = useState('');
  const [direction, setDirection] = useState<'دخول' | 'خروج'>('دخول');
  const [logDate, setLogDate] = useState(nowDate());
  const [logTime, setLogTime] = useState(nowTime());
  const [gateOrLab, setGateOrLab] = useState('');
  const [shiftType, setShiftType] = useState<'نهارية' | 'ليلية' | ''>('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [purpose, setPurpose] = useState('');
  const [permitRef, setPermitRef] = useState('');
  const [recordedBy, setRecordedBy] = useState('');
  const [notes, setNotes] = useState('');

  const gates = useMemo(
    () => Array.from(new Set(logs.map((l) => l.GateOrLab.trim()).filter(Boolean))),
    [logs]
  );

  // Track who is currently inside based on latest movement per unique person key
  const currentlyInside = useMemo(() => {
    const sorted = [...logs].sort((a, b) =>
      `${a.LogDate} ${a.LogTime}`.localeCompare(`${b.LogDate} ${b.LogTime}`) || a.EntryExitID - b.EntryExitID
    );
    const latest = new Map<string, LabEntryExitRecord>();
    for (const log of sorted) {
      const key = log.EmployeeID ? `emp:${log.EmployeeID}` : `name:${log.PersonName.trim().toLowerCase()}`;
      latest.set(key, log);
    }
    return Array.from(latest.values()).filter((l) => l.Direction === 'دخول');
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (directionFilter !== 'all' && l.Direction !== directionFilter) return false;
      if (personTypeFilter !== 'all' && l.PersonType !== personTypeFilter) return false;
      if (deptFilter !== 'all') {
        if (!l.EmployeeID || !matchesEmployeeDept(db.employees, l.EmployeeID, deptFilter)) return false;
      }
      if (!matchesDateRange(l.LogDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return (
        l.LogCode.toLowerCase().includes(q) ||
        l.PersonName.toLowerCase().includes(q) ||
        l.GateOrLab.toLowerCase().includes(q) ||
        l.NationalOrIdNo.toLowerCase().includes(q) ||
        l.VehiclePlate.toLowerCase().includes(q) ||
        l.PermitRef.toLowerCase().includes(q) ||
        l.Purpose.toLowerCase().includes(q)
      );
    });
  }, [logs, db.employees, search, directionFilter, personTypeFilter, deptFilter, dateFrom, dateTo]);

  const today = nowDate();
  const todayEntries = logs.filter((l) => l.LogDate === today && l.Direction === 'دخول').length;
  const todayExits = logs.filter((l) => l.LogDate === today && l.Direction === 'خروج').length;

  const openAdd = (dir: 'دخول' | 'خروج' = 'دخول') => {
    setPersonType('موظف');
    setEmployeeId('');
    setPersonName('');
    setNationalOrIdNo('');
    setDirection(dir);
    setLogDate(nowDate());
    setLogTime(nowTime());
    setGateOrLab('');
    setShiftType('');
    setVehiclePlate('');
    setPurpose('');
    setPermitRef('');
    setRecordedBy('');
    setNotes('');
    setFormOpen(true);
  };

  const handleEmployeeSelect = (empIdStr: string) => {
    setEmployeeId(empIdStr);
    const emp = db.employees.find((e) => e.EmployeeID === Number(empIdStr));
    if (emp) {
      setPersonName(emp.FullName);
      setNationalOrIdNo(emp.NationalID || emp.EmployeeCode);
    }
  };

  const handleQuickExit = (insideRec: LabEntryExitRecord) => {
    onAddLog({
      PersonType: insideRec.PersonType,
      EmployeeID: insideRec.EmployeeID,
      PersonName: insideRec.PersonName,
      NationalOrIdNo: insideRec.NationalOrIdNo,
      Direction: 'خروج',
      LogDate: nowDate(),
      LogTime: nowTime(),
      GateOrLab: insideRec.GateOrLab,
      ShiftType: insideRec.ShiftType,
      VehiclePlate: insideRec.VehiclePlate,
      Purpose: insideRec.Purpose,
      PermitRef: insideRec.PermitRef,
      RecordedBy: insideRec.RecordedBy,
      Notes: 'تسجيل خروج سريع من قائمة المتواجدين داخل المعمل',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) return;
    onAddLog({
      PersonType: personType,
      EmployeeID: personType === 'موظف' && employeeId ? Number(employeeId) : null,
      PersonName: personName.trim(),
      NationalOrIdNo: nationalOrIdNo.trim(),
      Direction: direction,
      LogDate: logDate,
      LogTime: logTime,
      GateOrLab: gateOrLab.trim(),
      ShiftType: shiftType,
      VehiclePlate: vehiclePlate.trim(),
      Purpose: purpose.trim(),
      PermitRef: permitRef.trim(),
      RecordedBy: recordedBy.trim(),
      Notes: notes.trim(),
    });
    setFormOpen(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      `lab-entry-exit-${today}.csv`,
      ['الرمز', 'النوع', 'الاسم', 'الهوية/الرقم', 'الاتجاه', 'التاريخ', 'الوقت', 'البوابة/المعمل', 'الوردية', 'رقم المركبة', 'الغرض', 'التصريح', 'المسجل', 'ملاحظات'],
      filtered.map((l) => [
        l.LogCode,
        l.PersonType,
        l.PersonName,
        l.NationalOrIdNo,
        l.Direction,
        l.LogDate,
        l.LogTime,
        l.GateOrLab,
        l.ShiftType,
        l.VehiclePlate,
        l.Purpose,
        l.PermitRef,
        l.RecordedBy,
        l.Notes,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">الدخول والخروج من وإلى المعمل</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            سجل بوابة المعمل للموظفين والزوار والمقاولين مع متابعة المتواجدين حالياً داخل المعمل لحظياً.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setQuickGateMode((v) => !v);
              setScanFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors ${
              quickGateMode
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ScanLine className="w-4 h-4" />
            {quickGateMode ? 'إغلاق الوضع السريع' : 'وضع البوابة السريع (QR)'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            تصدير CSV
          </button>
          <button
            type="button"
            onClick={() => openAdd('خروج')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-sm font-medium hover:bg-amber-100"
          >
            <LogOut className="w-4 h-4" />
            تسجيل خروج
          </button>
          <button
            type="button"
            onClick={() => openAdd('دخول')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 shadow-xs"
          >
            <LogIn className="w-4 h-4" />
            تسجيل دخول
          </button>
        </div>
      </div>

      {quickGateMode && (
        <div className="bg-white border-2 border-teal-600 rounded-xl p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <ScanLine className="w-4 h-4 text-teal-700" />
                مسح سريع لبوابة المعمل (قارئ QR / رقم وظيفي / بصمة)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                امسح رمز بطاقة الموظف أو اكتب رقمه الوظيفي/اسمه ثم اضغط Enter للتسجيل التلقائي (دخول أو خروج حسب آخر حركة).
              </p>
            </div>
            <div className="text-xs font-bold px-3 py-1.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 tabular-nums">
              متواجدون الآن: {currentlyInside.length}
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = scanCode.trim().toLowerCase();
              if (!q) return;
              const emp = db.employees.find(
                (m) =>
                  m.EmployeeCode.toLowerCase() === q ||
                  m.FingerprintID.toLowerCase() === q ||
                  String(m.EmployeeID) === q ||
                  m.NationalID.toLowerCase() === q ||
                  m.FullName.toLowerCase().includes(q)
              );
              if (!emp) {
                setScanFeedback({ ok: false, text: `لم يتم العثور على موظف مطابق للرمز «${scanCode.trim()}».` });
                return;
              }
              const isInside = currentlyInside.some((c) => c.EmployeeID === emp.EmployeeID);
              const nextDir: 'دخول' | 'خروج' = isInside ? 'خروج' : 'دخول';
              onAddLog({
                PersonType: 'موظف',
                EmployeeID: emp.EmployeeID,
                PersonName: emp.FullName,
                NationalOrIdNo: emp.NationalID || emp.EmployeeCode,
                Direction: nextDir,
                LogDate: nowDate(),
                LogTime: nowTime(),
                GateOrLab: gates[0] || '',
                ShiftType: new Date().getHours() >= 18 || new Date().getHours() < 6 ? 'ليلية' : 'نهارية',
                VehiclePlate: '',
                Purpose: 'تسجيل سريع عبر البوابة',
                PermitRef: '',
                RecordedBy: '',
                Notes: '',
              });
              setScanFeedback({
                ok: true,
                text: `تم تسجيل ${nextDir} فوري لـ «${emp.FullName}» الساعة ${nowTime()}.`,
              });
              setScanCode('');
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              autoFocus
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder="امسح QR أو اكتب الرقم الوظيفي / البصمة / الاسم..."
              className="flex-1 min-w-[240px] px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-lg whitespace-nowrap"
            >
              تسجيل تلقائي (دخول/خروج)
            </button>
          </form>
          {scanFeedback && (
            <div
              className={`text-xs font-medium px-3 py-2 rounded-md border ${
                scanFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {scanFeedback.text}
            </div>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">متواجدون داخل المعمل الآن</p>
          <p className="text-2xl font-bold text-teal-700 mt-1 mono-num" dir="ltr">{currentlyInside.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">عمليات الدخول اليوم</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 mono-num" dir="ltr">{todayEntries}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">عمليات الخروج اليوم</p>
          <p className="text-2xl font-bold text-amber-700 mt-1 mono-num" dir="ltr">{todayExits}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">إجمالي الحركات المسجلة</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 mono-num" dir="ltr">{logs.length}</p>
        </div>
      </div>

      {/* Currently inside live list */}
      {currentlyInside.length > 0 && (
        <div className="bg-white border border-teal-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">المتواجدون داخل المعمل حالياً ({currentlyInside.length})</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {currentlyInside.map((p) => (
              <div key={p.EntryExitID} className="flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2.5 bg-teal-50/40">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{p.PersonName}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {p.PersonType}
                    {p.GateOrLab ? ` · ${p.GateOrLab}` : ''}
                    {p.ShiftType ? ` · وردية ${p.ShiftType}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-400 mono-num" dir="ltr">
                    دخول: {p.LogDate} {p.LogTime}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleQuickExit(p)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  خروج
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <AdvancedFilterBar
        storageKey="gate_log"
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="بحث بالاسم، البوابة، الهوية، المركبة أو رقم التصريح..."
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={filtered.length}
        totalCount={logs.length}
        onClear={() => {
          setSearch('');
          setDirectionFilter('all');
          setPersonTypeFilter('all');
          setDeptFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
        extraControls={
          <>
            <select
              aria-label="تصفية حسب اتجاه الحركة"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as 'all' | 'دخول' | 'خروج')}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="all">دخول وخروج</option>
              <option value="دخول">دخول فقط</option>
              <option value="خروج">خروج فقط</option>
            </select>
            <select
              aria-label="تصفية حسب الصفة"
              value={personTypeFilter}
              onChange={(e) => setPersonTypeFilter(e.target.value as 'all' | LabEntryExitRecord['PersonType'])}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="all">الكل (موظف/زائر/مقاول)</option>
              <option value="موظف">موظف</option>
              <option value="زائر">زائر</option>
              <option value="مقاول">مقاول</option>
            </select>
          </>
        }
      />

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <ArrowLeftRight className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">لا توجد حركات دخول أو خروج مسجلة</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">سجل أول حركة دخول أو خروج من وإلى المعمل لبدء التتبع اليومي.</p>
            <button
              type="button"
              onClick={() => openAdd('دخول')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
            >
              <Plus className="w-4 h-4" />
              تسجيل حركة جديدة
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                <tr>
                  <th className="text-right py-3 px-4 font-semibold">الرمز</th>
                  <th className="text-right py-3 px-4 font-semibold">الحركة</th>
                  <th className="text-right py-3 px-4 font-semibold">الاسم</th>
                  <th className="text-right py-3 px-4 font-semibold">الصفة</th>
                  <th className="text-right py-3 px-4 font-semibold">التاريخ والوقت</th>
                  <th className="text-right py-3 px-4 font-semibold">البوابة / المعمل</th>
                  <th className="text-right py-3 px-4 font-semibold">الوردية</th>
                  <th className="text-right py-3 px-4 font-semibold">المركبة / التصريح</th>
                  <th className="text-right py-3 px-4 font-semibold">الغرض</th>
                  <th className="text-right py-3 px-4 font-semibold">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((rec) => (
                  <tr key={rec.EntryExitID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 mono-num whitespace-nowrap text-xs font-semibold text-slate-700" dir="ltr">
                      {rec.LogCode}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold ${
                          rec.Direction === 'دخول'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {rec.Direction === 'دخول' ? <LogIn className="w-3 h-3" /> : <LogOut className="w-3 h-3" />}
                        {rec.Direction}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{rec.PersonName}</div>
                      {rec.NationalOrIdNo && (
                        <div className="text-[11px] text-slate-400 mono-num" dir="ltr">{rec.NationalOrIdNo}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{rec.PersonType}</td>
                    <td className="py-3 px-4 mono-num whitespace-nowrap text-xs text-slate-700" dir="ltr">
                      {rec.LogDate} {rec.LogTime}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{rec.GateOrLab || '—'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{rec.ShiftType || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {rec.VehiclePlate && <div className="mono-num" dir="ltr">{rec.VehiclePlate}</div>}
                      {rec.PermitRef && <div className="text-slate-400 mono-num" dir="ltr">{rec.PermitRef}</div>}
                      {!rec.VehiclePlate && !rec.PermitRef && '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-[200px] truncate">{rec.Purpose || '—'}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onDeleteLog(rec.EntryExitID)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        title="حذف السجل"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                {direction === 'دخول' ? 'تسجيل دخول إلى المعمل' : 'تسجيل خروج من المعمل'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 rounded-lg hover:bg-slate-200 text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اتجاه الحركة</label>
                  <select value={direction} onChange={(e) => setDirection(e.target.value as 'دخول' | 'خروج')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="دخول">دخول إلى المعمل</option>
                    <option value="خروج">خروج من المعمل</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">صفة الشخص</label>
                  <select value={personType} onChange={(e) => setPersonType(e.target.value as LabEntryExitRecord['PersonType'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="موظف">موظف</option>
                    <option value="زائر">زائر</option>
                    <option value="مقاول">مقاول</option>
                  </select>
                </div>
                {personType === 'موظف' && db.employees.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">اختيار من قائمة الموظفين (اختياري)</label>
                    <select value={employeeId} onChange={(e) => handleEmployeeSelect(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                      <option value="">— اختر موظفاً أو أدخل الاسم يدوياً —</option>
                      {db.employees.map((emp) => (
                        <option key={emp.EmployeeID} value={emp.EmployeeID}>{emp.EmployeeCode} — {emp.FullName}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الاسم الكامل</label>
                  <input type="text" required value={personName} onChange={(e) => setPersonName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الهوية / الرقم الوظيفي</label>
                  <input type="text" value={nationalOrIdNo} onChange={(e) => setNationalOrIdNo(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">التاريخ</label>
                  <input type="date" required value={logDate} onChange={(e) => setLogDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الوقت</label>
                  <input type="time" required value={logTime} onChange={(e) => setLogTime(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">البوابة / المعمل</label>
                  <input type="text" list="lab-gates" value={gateOrLab} onChange={(e) => setGateOrLab(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  <datalist id="lab-gates">
                    {gates.map((g) => <option key={g} value={g} />)}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الوردية</label>
                  <select value={shiftType} onChange={(e) => setShiftType(e.target.value as 'نهارية' | 'ليلية' | '')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="">— غير محددة —</option>
                    <option value="نهارية">نهارية</option>
                    <option value="ليلية">ليلية</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">لوحة المركبة</label>
                  <input type="text" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم التصريح</label>
                  <input type="text" value={permitRef} onChange={(e) => setPermitRef(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الغرض من الدخول / الخروج</label>
                  <input type="text" value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">مسجل الحركة / موظف البوابة</label>
                  <input type="text" value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظات</label>
                  <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50">
                  إلغاء
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800">
                  حفظ الحركة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
