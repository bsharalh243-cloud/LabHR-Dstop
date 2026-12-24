import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, HRDatabase } from '../types/hr';
import { getActiveCatalogNames } from '../utils/masterControl';
import {
  buildAttendanceRecordsFromStaged,
  downloadAttendanceImportTemplate,
  parseAttendanceFileBuffer,
  type StagedAttendanceRow,
} from '../utils/excelWorkbook';
import { matchesDateRange, matchesEmployeeDept, matchesSearchText } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface AttendanceViewProps {
  db: HRDatabase;
  onAddAttendance: (record: Omit<AttendanceRecord, 'AttendanceID'>) => void;
  onUpdateAttendance: (record: AttendanceRecord) => void;
  onDeleteAttendance: (attendanceId: number) => void;
  onImportAttendanceBatch?: (
    records: Array<Omit<AttendanceRecord, 'AttendanceID'>>,
    overwriteDuplicates: boolean
  ) => void;
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AttendanceView({
  db,
  onAddAttendance,
  onUpdateAttendance,
  onDeleteAttendance,
  onImportAttendanceBatch,
  onNotify,
}: AttendanceViewProps) {
  const attendanceTypes = getActiveCatalogNames(db, 'attendanceTypes');
  const [showQuickRow, setShowQuickRow] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [savedFlashId, setSavedFlashId] = useState<number | null>(null);

  // Quick inline add row state
  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [shiftId, setShiftId] = useState(String(db.shifts[0]?.ShiftID ?? ''));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<AttendanceStatus>(attendanceTypes[0] ?? 'حاضر');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [notes, setNotes] = useState('');

  // Excel / CSV importer modal state
  const [showImporter, setShowImporter] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [stagedRows, setStagedRows] = useState<StagedAttendanceRow[]>([]);
  const [stagedSummary, setStagedSummary] = useState<{ total: number; valid: number; warning: number; error: number } | null>(null);
  const [overwriteDuplicates, setOverwriteDuplicates] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = db.attendance
    .filter((a) => {
      if (statusFilter !== 'all' && a.Status !== statusFilter) return false;
      if (!matchesEmployeeDept(db, a.EmployeeID, departmentFilter)) return false;
      if (!matchesDateRange(a.AttendanceDate, dateFrom, dateTo)) return false;
      const emp = db.employees.find((e) => e.EmployeeID === a.EmployeeID);
      return matchesSearchText(searchQuery, [
        emp?.FullName,
        emp?.EmployeeCode,
        a.Status,
        a.Notes,
        a.AttendanceDate,
      ]);
    })
    .sort((a, b) => b.AttendanceDate.localeCompare(a.AttendanceDate));

  const triggerSavedFlash = (id: number) => {
    setSavedFlashId(id);
    window.setTimeout(() => {
      setSavedFlashId((curr) => (curr === id ? null : curr));
    }, 900);
  };

  const inlinePatch = (att: AttendanceRecord, patch: Partial<AttendanceRecord>) => {
    const next: AttendanceRecord = { ...att, ...patch };
    if (patch.Status === 'غائب') {
      next.CheckIn = '';
      next.CheckOut = '';
    }
    onUpdateAttendance(next);
    triggerSavedFlash(att.AttendanceID);
  };

  const handleQuickSave = () => {
    onAddAttendance({
      EmployeeID: Number(empId),
      ShiftID: Number(shiftId),
      AttendanceDate: date,
      CheckIn: status === 'غائب' ? '' : checkIn,
      CheckOut: status === 'غائب' ? '' : checkOut,
      Status: status,
      LateMinutes: 0,
      OvertimeHours: 0,
      Source: 'يدوي',
      Notes: notes.trim(),
    });
    setNotes('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseAttendanceFileBuffer(db, buffer);
      setImportFileName(file.name);
      setStagedRows(parsed.rows);
      setStagedSummary(parsed.summary);
      if (parsed.rows.length === 0) {
        onNotify?.('error', 'لم يتم العثور على صفوف صالحة داخل الملف المرفوع.');
      }
    } catch {
      onNotify?.('error', 'تعذر قراءة الملف. تأكد أنه بصيغة Excel (.xlsx / .xls) أو CSV.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = () => {
    const records = buildAttendanceRecordsFromStaged(stagedRows, overwriteDuplicates);
    if (records.length === 0) {
      onNotify?.('info', 'لا توجد سجلات جاهزة للاستيراد.');
      return;
    }
    if (onImportAttendanceBatch) {
      onImportAttendanceBatch(records, overwriteDuplicates);
    } else {
      records.forEach((rec) => onAddAttendance(rec));
    }
    setStagedRows([]);
    setStagedSummary(null);
    setImportFileName('');
    setShowImporter(false);
  };

  const filterOptions = ['all', ...attendanceTypes.slice(0, 6)];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">الحضور والانصراف والورديات</h1>
          <p className="text-sm text-slate-500 mt-1">
            تحرير جدولي مباشر (مثل Excel) لكل الحقول مع استيراد ملفات البصمة وExcel، ويُرحّل تلقائياً لمسير الرواتب.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowImporter(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            استيراد بصمة / Excel
          </button>
          <button
            type="button"
            onClick={() => setShowQuickRow((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showQuickRow ? 'إخفاء سطر الإدخال' : 'إدخال سطر سريع'}
          </button>
        </div>
      </div>

      {/* Shifts Summary Strip — Day & Night shifts */}
      <div className="grid grid-cols-1 md:grid-cols-2 bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-200">
        {db.shifts.length > 0 ? (
          db.shifts.map((s) => (
            <div key={s.ShiftID} className="p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900">{s.ShiftName}</div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  <span className="mono-num">{s.StartTime} - {s.EndTime}</span> · {s.WorkHoursPerDay} س · سماح {s.GraceMinutes} د
                </div>
              </div>
            </div>
          ))
        ) : (
          <>
            <div className="p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {db.settings.DayShiftName || 'الوردية النهارية'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {db.settings.DayShiftStart && db.settings.DayShiftEnd
                    ? `${db.settings.DayShiftStart} - ${db.settings.DayShiftEnd}`
                    : 'يمكن ضبط مواعيد الوردية النهارية من الإعدادات'}
                </div>
              </div>
            </div>
            <div className="p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {db.settings.NightShiftName || 'الوردية الليلية'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {db.settings.NightShiftStart && db.settings.NightShiftEnd
                    ? `${db.settings.NightShiftStart} - ${db.settings.NightShiftEnd}`
                    : 'يمكن ضبط مواعيد الوردية الليلية من الإعدادات'}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Advanced Filters */}
      <AdvancedFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث باسم الموظف أو الرمز أو الملاحظة..."
        departments={db.departments}
        departmentId={departmentFilter}
        onDepartmentChange={setDepartmentFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        totalCount={db.attendance.length}
        filteredCount={filtered.length}
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto max-w-full">
          {filterOptions.map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                statusFilter === val ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {val === 'all' ? `الكل (${db.attendance.length})` : val}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500">
          الاحتساب بالأيام فقط (لا توجد ساعات عمل إضافي) — عدّل أي خلية مباشرة وسيُحفظ التغيير فوراً
        </div>
      </div>

      {/* Inline Spreadsheet Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right min-w-[980px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-2 w-[128px]">التاريخ</th>
                <th className="py-2.5 px-2 w-[210px]">الموظف / الوردية</th>
                <th className="py-2.5 px-1.5 w-[104px]">حضور</th>
                <th className="py-2.5 px-1.5 w-[104px]">انصراف</th>
                <th className="py-2.5 px-1.5 w-[126px]">الحالة</th>
                <th className="py-2.5 px-2 min-w-[165px]">ملاحظات</th>
                <th className="py-2.5 px-1.5 w-[56px] text-center">المصدر</th>
                <th className="py-2.5 px-1.5 w-[56px] text-center">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Fast Spreadsheet Add Row */}
              {showQuickRow && (
                <tr className="bg-teal-50/60 border-b-2 border-teal-200">
                  <td className="py-2 px-2">
                    <input
                      type="date"
                      aria-label="تاريخ السجل الجديد"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-1.5 py-1 text-xs border border-teal-300 rounded bg-white mono-num"
                    />
                  </td>
                  <td className="py-2 px-2 space-y-1">
                    <select
                      aria-label="موظف السجل الجديد"
                      value={empId}
                      onChange={(e) => setEmpId(e.target.value)}
                      className="w-full px-1.5 py-1 text-xs border border-teal-300 rounded bg-white font-medium"
                    >
                      {db.employees.map((e) => (
                        <option key={e.EmployeeID} value={e.EmployeeID}>
                          {e.FullName} ({e.FingerprintID})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="وردية السجل الجديد"
                      value={shiftId}
                      onChange={(e) => setShiftId(e.target.value)}
                      className="w-full px-1.5 py-0.5 text-[11px] border border-teal-200 rounded bg-white text-slate-600"
                    >
                      {db.shifts.map((s) => (
                        <option key={s.ShiftID} value={s.ShiftID}>
                          {s.ShiftName}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 px-1.5">
                    <input
                      type="time"
                      aria-label="وقت الحضور الجديد"
                      value={checkIn}
                      onChange={(e) => setCheckIn(e.target.value)}
                      disabled={status === 'غائب'}
                      className="w-full px-1.5 py-1 text-xs border border-teal-300 rounded bg-white mono-num disabled:bg-slate-100"
                    />
                  </td>
                  <td className="py-2 px-1.5">
                    <input
                      type="time"
                      aria-label="وقت الانصراف الجديد"
                      value={checkOut}
                      onChange={(e) => setCheckOut(e.target.value)}
                      disabled={status === 'غائب'}
                      className="w-full px-1.5 py-1 text-xs border border-teal-300 rounded bg-white mono-num disabled:bg-slate-100"
                    />
                  </td>
                  <td className="py-2 px-1.5">
                    <select
                      aria-label="حالة السجل الجديد"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as AttendanceStatus)}
                      className="w-full px-1.5 py-1 text-xs font-semibold border border-teal-300 rounded bg-white text-slate-900"
                    >
                      {attendanceTypes.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 px-1.5">
                    <input
                      type="text"
                      placeholder="ملاحظة سريعة..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleQuickSave();
                      }}
                      className="w-full px-2 py-1 text-xs border border-teal-300 rounded bg-white"
                    />
                  </td>
                  <td className="py-2 px-2 text-center text-[11px] font-medium text-teal-800">يدوي</td>
                  <td className="py-2 px-2 text-center">
                    <button
                      type="button"
                      onClick={handleQuickSave}
                      title="إضافة السجل"
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      أضف
                    </button>
                  </td>
                </tr>
              )}

              {filtered.map((att) => {
                const emp = db.employees.find((e) => e.EmployeeID === att.EmployeeID);
                const statusColor =
                  att.Status === 'حاضر'
                    ? 'text-emerald-700'
                    : att.Status === 'متأخر'
                      ? 'text-amber-700'
                      : att.Status === 'غائب'
                        ? 'text-red-700'
                        : 'text-slate-700';
                const rowSaved = savedFlashId === att.AttendanceID;
                const statusChoices = attendanceTypes.includes(att.Status)
                  ? attendanceTypes
                  : [att.Status, ...attendanceTypes];

                return (
                  <tr
                    key={att.AttendanceID}
                    className={`transition-colors ${rowSaved ? 'bg-emerald-50/60' : 'hover:bg-slate-50/80'}`}
                  >
                    <td className="py-2 px-2">
                      <input
                        type="date"
                        aria-label={`تاريخ حضور ${emp?.FullName ?? att.AttendanceID}`}
                        value={att.AttendanceDate}
                        onChange={(e) => {
                          if (e.target.value) inlinePatch(att, { AttendanceDate: e.target.value });
                        }}
                        className="w-full px-1.5 py-1 text-xs border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent mono-num"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900 text-xs flex items-center gap-1.5">
                        <span className="truncate">{emp?.FullName ?? `#${att.EmployeeID}`}</span>
                        {rowSaved && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {db.shifts.find((s) => s.ShiftID === att.ShiftID)?.ShiftName ?? '—'}
                      </div>
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="time"
                        aria-label={`وقت حضور ${emp?.FullName ?? att.AttendanceID}`}
                        value={att.CheckIn}
                        disabled={att.Status === 'غائب'}
                        onChange={(e) => inlinePatch(att, { CheckIn: e.target.value })}
                        className="w-full px-1.5 py-1 text-xs border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent mono-num disabled:opacity-40"
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="time"
                        aria-label={`وقت انصراف ${emp?.FullName ?? att.AttendanceID}`}
                        value={att.CheckOut}
                        disabled={att.Status === 'غائب'}
                        onChange={(e) => inlinePatch(att, { CheckOut: e.target.value })}
                        className="w-full px-1.5 py-1 text-xs border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent mono-num disabled:opacity-40"
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <select
                        aria-label={`حالة حضور ${emp?.FullName ?? att.AttendanceID}`}
                        value={att.Status}
                        onChange={(e) => inlinePatch(att, { Status: e.target.value as AttendanceStatus })}
                        className={`w-full text-xs font-semibold bg-transparent border border-slate-200 hover:border-slate-400 focus:border-teal-600 focus:bg-white rounded px-1.5 py-1 ${statusColor}`}
                      >
                        {statusChoices.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="text"
                        aria-label={`ملاحظات حضور ${emp?.FullName ?? att.AttendanceID}`}
                        defaultValue={att.Notes}
                        key={`note-${att.AttendanceID}-${att.Notes}`}
                        placeholder="—"
                        onBlur={(e) => {
                          const nextNote = e.target.value.trim();
                          if (nextNote !== att.Notes) inlinePatch(att, { Notes: nextNote });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        }}
                        className="w-full px-2 py-1 text-xs border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent text-slate-600"
                      />
                    </td>
                    <td className="py-2 px-2 text-center text-[11px] text-slate-500 whitespace-nowrap">{att.Source}</td>
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteAttendance(att.AttendanceID)}
                        aria-label={`حذف سجل حضور ${emp?.FullName ?? att.AttendanceID}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Excel / CSV Fingerprint Importer Modal */}
      {showImporter && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="استيراد ملف بصمة الحضور أو Excel"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                  استيراد سجلات البصمة والحضور من Excel / CSV
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  يدعم المطابقة التلقائية برقم البصمة (<span dir="ltr" className="mono-num">FingerprintID</span>) أو الرقم الوظيفي أو الاسم. تُسجّل حالة الحضور بالأيام، ولا تُستخدم دقائق أو ساعات في احتساب الراتب.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImporter(false)}
                aria-label="إغلاق نافذة الاستيراد"
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md"
                  >
                    <Upload className="w-4 h-4" />
                    اختيار ملف (.xlsx / .csv)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadAttendanceImportTemplate(db);
                      onNotify?.('success', 'تم تنزيل قالب Excel لحضور وبصمة الموظفين.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    تنزيل قالب جاهز (.xlsx)
                  </button>
                </div>
                {importFileName && (
                  <div className="text-xs text-slate-600">
                    الملف: <strong dir="ltr" className="mono-num text-slate-900">{importFileName}</strong>
                  </div>
                )}
              </div>

              {stagedSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-[11px] text-slate-500">إجمالي الصفوف</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums">{stagedSummary.total}</div>
                  </div>
                  <div className="border border-emerald-200 bg-emerald-50/50 rounded-md p-3">
                    <div className="text-[11px] text-emerald-700">جاهز للاستيراد</div>
                    <div className="text-lg font-bold text-emerald-800 tabular-nums">{stagedSummary.valid}</div>
                  </div>
                  <div className="border border-amber-200 bg-amber-50/50 rounded-md p-3">
                    <div className="text-[11px] text-amber-700">مكرر (تحذير)</div>
                    <div className="text-lg font-bold text-amber-800 tabular-nums">{stagedSummary.warning}</div>
                  </div>
                  <div className="border border-red-200 bg-red-50/50 rounded-md p-3">
                    <div className="text-[11px] text-red-700">خطأ (يُتجاهل)</div>
                    <div className="text-lg font-bold text-red-800 tabular-nums">{stagedSummary.error}</div>
                  </div>
                </div>
              )}

              {stagedRows.length > 0 ? (
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-xs text-right">
                      <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 sticky top-0">
                        <tr>
                          <th className="py-2 px-3">السطر</th>
                          <th className="py-2 px-3">الموظف المطابق</th>
                          <th className="py-2 px-3">التاريخ</th>
                          <th className="py-2 px-3">حضور / انصراف</th>
                          <th className="py-2 px-3">الحالة</th>
                          <th className="py-2 px-3">نتيجة الفحص</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {stagedRows.map((row) => (
                          <tr
                            key={row.rowNum}
                            className={
                              row.severity === 'error'
                                ? 'bg-red-50/50'
                                : row.severity === 'warning'
                                  ? 'bg-amber-50/40'
                                  : ''
                            }
                          >
                            <td className="py-2 px-3 mono-num text-slate-500">{row.rowNum}</td>
                            <td className="py-2 px-3 font-medium text-slate-900">
                              {row.employeeName}
                              <span dir="ltr" className="mono-num text-[10px] text-slate-400 mr-1.5">
                                ({row.rawRef})
                              </span>
                            </td>
                            <td className="py-2 px-3 mono-num">{row.attendanceDate || '—'}</td>
                            <td className="py-2 px-3 mono-num">
                              {row.checkIn || '—'} / {row.checkOut || '—'}
                            </td>
                            <td className="py-2 px-3">{row.status}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  row.severity === 'valid'
                                    ? 'text-emerald-700'
                                    : row.severity === 'warning'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                }`}
                              >
                                {row.severity === 'valid' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                {row.severity === 'warning' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                                {row.severity === 'error' && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                                {row.message}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="border border-dashed border-slate-300 rounded-lg p-8 text-center text-xs text-slate-500 space-y-2">
                  <div className="font-semibold text-slate-700">الأعمدة المدعومة (بالعربية أو الإنجليزية):</div>
                  <div dir="ltr" className="mono-num text-[11px] text-slate-500">
                    FingerprintID · EmployeeCode · FullName · AttendanceDate · Status · Notes
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={overwriteDuplicates}
                  onChange={(e) => setOverwriteDuplicates(e.target.checked)}
                />
                تحديث واستبدال السجلات المكررة لنفس الموظف والتاريخ
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImporter(false)}
                  className="px-4 py-2 text-xs border border-slate-300 bg-white rounded-md"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={
                    stagedRows.filter(
                      (r) => r.employeeId !== null && (r.severity === 'valid' || (overwriteDuplicates && r.severity === 'warning'))
                    ).length === 0
                  }
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  تأكيد الاستيراد وإعادة الاحتساب
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
