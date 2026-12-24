import { useEffect, useState } from 'react';
import { Check, Plus, Printer, RotateCcw, ShieldCheck, Trash2, X } from 'lucide-react';
import type {
  Holiday,
  HRDatabase,
  LeaveRequest,
  OvertimeRequest,
  PermissionRequest,
} from '../types/hr';
import { daysBetween, getEmployeeLeaveSummary } from '../utils/hrEngine';
import { getActiveCatalogNames } from '../utils/masterControl';
import type { DecisionStatus, DecisionTarget } from '../utils/decisionReview';
import {
  matchesDateOverlap,
  matchesDateRange,
  matchesEmployeeDept,
  matchesSearchText,
} from '../utils/filterHelpers';
import { BulkDecisionReviewView } from './BulkDecisionReviewView';
import { AdvancedFilterBar } from './AdvancedFilterBar';
import { LeaveDecisionPrintModal } from './LeaveDecisionPrintModal';

export type LeavesTabId = 'bulk_review' | 'leaves' | 'overtime' | 'permissions' | 'holidays' | 'balances';

interface LeavesViewProps {
  db: HRDatabase;
  initialTab?: LeavesTabId;
  canCreate?: boolean;
  canApprove?: boolean;
  canDelete?: boolean;
  onAddLeave: (req: Omit<LeaveRequest, 'LeaveID'>) => void;
  onLeaveAction: (leaveId: number, status: LeaveRequest['Status'], notes?: string) => void;
  onDeleteLeave: (leaveId: number) => void;
  onAddPermission: (perm: Omit<PermissionRequest, 'PermissionID'>) => void;
  onPermissionAction: (permissionId: number, status: PermissionRequest['Status'], notes?: string) => void;
  onDeletePermission: (permissionId: number) => void;
  onAddOvertime: (req: Omit<OvertimeRequest, 'OvertimeID'>) => void;
  onOvertimeAction: (overtimeId: number, status: OvertimeRequest['Status'], notes?: string) => void;
  onDeleteOvertime: (overtimeId: number) => void;
  onBulkDecisionAction: (targets: DecisionTarget[], status: DecisionStatus, bulkNotes: string) => void;
  onDeleteDecision: (target: DecisionTarget) => void;
  onAddHoliday?: (holiday: Omit<Holiday, 'HolidayID'>) => void;
  onDeleteHoliday?: (holidayId: number) => void;
  onNotify?: (type: 'success' | 'info' | 'error', text: string) => void;
}

export function LeavesView({
  db,
  initialTab = 'bulk_review',
  canCreate = true,
  canApprove = true,
  canDelete = true,
  onAddLeave,
  onLeaveAction,
  onDeleteLeave,
  onAddPermission,
  onPermissionAction,
  onDeletePermission,
  onAddOvertime,
  onBulkDecisionAction,
  onDeleteDecision,
  onAddHoliday,
  onDeleteHoliday,
  onNotify,
}: LeavesViewProps) {
  const [tab, setTab] = useState<LeavesTabId>(initialTab === 'overtime' ? 'bulk_review' : initialTab);
  const [printTarget, setPrintTarget] = useState<
    | { kind: 'leave'; leave: LeaveRequest }
    | { kind: 'permission'; permission: PermissionRequest }
    | null
  >(null);
  const [showForm, setShowForm] = useState(false);

  // Advanced filters shared across Leaves / Permissions / Holidays / Balances tabs
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [requestTypeFilter, setRequestTypeFilter] = useState<'all' | 'leave' | 'permission'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    setTab(initialTab === 'overtime' ? 'bulk_review' : initialTab);
  }, [initialTab]);

  const today = new Date().toISOString().slice(0, 10);
  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [leaveTypeId, setLeaveTypeId] = useState(String(db.leaveTypes[0]?.LeaveTypeID ?? ''));
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState('');

  const [permDate, setPermDate] = useState(today);
  const [fromTime, setFromTime] = useState('10:00');
  const [toTime, setToTime] = useState('12:00');
  const [permHours, setPermHours] = useState('1');
  const [permType, setPermType] = useState<PermissionRequest['PermissionType']>('خروج شخصي');

  const [holidayName, setHolidayName] = useState('');
  const [holidayDate, setHolidayDate] = useState(today);
  const [holidayType, setHolidayType] = useState<Holiday['HolidayType']>('وطنية');
  const [holidayProjectId, setHolidayProjectId] = useState('');
  const [holidayNotes, setHolidayNotes] = useState('');

  const holidays = db.holidays ?? [];
  const projects = db.projects ?? [];
  const pendingDecisionCount =
    db.leaveRequests.filter((r) => r.Status === 'قيد الانتظار').length +
    db.permissions.filter((p) => p.Status === 'قيد الانتظار').length;

  const filteredLeaves = db.leaveRequests.filter((req) => {
    if (requestTypeFilter === 'permission') return false;
    if (!matchesEmployeeDept(db, req.EmployeeID, departmentFilter)) return false;
    if (!matchesDateOverlap(req.StartDate, req.EndDate, dateFrom, dateTo)) return false;
    const emp = db.employees.find((e) => e.EmployeeID === req.EmployeeID);
    const lt = db.leaveTypes.find((t) => t.LeaveTypeID === req.LeaveTypeID);
    return matchesSearchText(searchQuery, [
      emp?.FullName,
      emp?.EmployeeCode,
      lt?.TypeName,
      req.Reason,
      req.Status,
    ]);
  });

  const filteredPermissions = db.permissions.filter((perm) => {
    if (requestTypeFilter === 'leave') return false;
    if (!matchesEmployeeDept(db, perm.EmployeeID, departmentFilter)) return false;
    if (!matchesDateRange(perm.PermissionDate, dateFrom, dateTo)) return false;
    const emp = db.employees.find((e) => e.EmployeeID === perm.EmployeeID);
    return matchesSearchText(searchQuery, [
      emp?.FullName,
      emp?.EmployeeCode,
      perm.PermissionType,
      perm.Reason,
      perm.Status,
    ]);
  });

  const filteredHolidays = holidays.filter((h) => {
    if (!matchesDateRange(h.HolidayDate, dateFrom, dateTo)) return false;
    return matchesSearchText(searchQuery, [h.HolidayName, h.HolidayType, h.Notes]);
  });

  const filteredEmployeesForBalance = db.employees.filter((emp) => {
    if (!matchesEmployeeDept(db, emp.EmployeeID, departmentFilter)) return false;
    return matchesSearchText(searchQuery, [emp.FullName, emp.EmployeeCode]);
  });

  const handleSaveLeave = (e: React.FormEvent) => {
    e.preventDefault();
    const days = Math.max(1, daysBetween(startDate, endDate) + 1);
    onAddLeave({
      EmployeeID: Number(empId),
      LeaveTypeID: Number(leaveTypeId),
      StartDate: startDate,
      EndDate: endDate,
      DaysCount: days,
      Reason: reason.trim(),
      Status: 'قيد الانتظار',
      RequestDate: '2026-12-19',
      ApprovedBy: '',
    });
    setReason('');
    setShowForm(false);
  };

  const handleSavePerm = (e: React.FormEvent) => {
    e.preventDefault();
    onAddPermission({
      EmployeeID: Number(empId),
      PermissionDate: permDate,
      FromTime: fromTime,
      ToTime: toTime,
      HoursCount: Number(permHours) || 1,
      PermissionType: permType,
      Reason: reason.trim(),
      Status: 'قيد الانتظار',
    });
    setReason('');
    setShowForm(false);
  };

  const handleSaveHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddHoliday || !holidayName.trim()) return;
    onAddHoliday({
      HolidayName: holidayName.trim(),
      HolidayDate: holidayDate,
      HolidayType: holidayType,
      AppliesToAll: !holidayProjectId,
      ProjectID: holidayProjectId ? Number(holidayProjectId) : null,
      Notes: holidayNotes.trim(),
    });
    setHolidayName('');
    setHolidayNotes('');
    setShowForm(false);
  };

  const statusTone = (st: string) =>
    st === 'معتمد' ? 'text-emerald-700' : st === 'مرفوض' ? 'text-red-700' : 'text-amber-700';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              الإجازات والمأذونيات والعطلات
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              مراجعة جماعية للقرارات، طلبات الإجازات، المأذونيات، والعطلات الرسمية — الاحتساب بالأيام فقط.
            </p>
          </div>
          {tab !== 'balances' &&
            tab !== 'bulk_review' &&
            canCreate &&
            (tab !== 'holidays' || Boolean(onAddHoliday)) && (
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                {tab === 'leaves'
                  ? 'طلب إجازة'
                  : tab === 'permissions'
                    ? 'طلب مأذونية'
                    : 'عطلة رسمية'}
              </button>
            )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setTab('bulk_review');
              setShowForm(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap ${
              tab === 'bulk_review'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/60'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            المراجعة الجماعية للقرارات
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded tabular-nums ${
                tab === 'bulk_review'
                  ? 'bg-amber-400 text-slate-900 font-bold'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingDecisionCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('leaves');
              setShowForm(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
              tab === 'leaves' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            طلبات الإجازات ({db.leaveRequests.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('permissions');
              setShowForm(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
              tab === 'permissions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            المأذونيات ({db.permissions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('holidays');
              setShowForm(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
              tab === 'holidays' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            العطلات الرسمية ({holidays.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('balances');
              setShowForm(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
              tab === 'balances' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            الأرصدة السنوية
          </button>
        </div>
      </div>

      {tab === 'bulk_review' && (
        <BulkDecisionReviewView
          db={db}
          canCreate={canCreate}
          canApprove={canApprove}
          canDelete={canDelete}
          onBulkDecisionAction={onBulkDecisionAction}
          onAddOvertime={onAddOvertime}
          onDeleteDecision={onDeleteDecision}
          onNotify={onNotify}
        />
      )}

      {showForm && tab === 'leaves' && (
        <form onSubmit={handleSaveLeave} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              نوع الإجازة
              <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.leaveTypes.map((lt) => (
                  <option key={lt.LeaveTypeID} value={lt.LeaveTypeID}>
                    {lt.TypeName} ({lt.IsPaid ? 'مدفوعة' : 'بدون راتب'})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              من تاريخ
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              إلى تاريخ
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            السبب
            <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-teal-700 text-white rounded-md">
              إرسال الطلب
            </button>
          </div>
        </form>
      )}

      {showForm && tab === 'permissions' && (
        <form onSubmit={handleSavePerm} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              النوع
              <select value={permType} onChange={(e) => setPermType(e.target.value as PermissionRequest['PermissionType'])} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {getActiveCatalogNames(db, 'permissionTypes').map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              التاريخ
              <input type="date" value={permDate} onChange={(e) => setPermDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-medium text-slate-700">
                من
                <input type="time" value={fromTime} onChange={(e) => setFromTime(e.target.value)} className="mt-1 w-full px-2 py-2 text-sm border border-slate-300 rounded-md" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                إلى
                <input type="time" value={toTime} onChange={(e) => setToTime(e.target.value)} className="mt-1 w-full px-2 py-2 text-sm border border-slate-300 rounded-md" />
              </label>
            </div>
            <label className="text-xs font-medium text-slate-700">
              عدد الساعات
              <input type="number" step="0.5" value={permHours} onChange={(e) => setPermHours(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            السبب
            <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-teal-700 text-white rounded-md">
              حفظ المأذونية
            </button>
          </div>
        </form>
      )}

      {showForm && tab === 'holidays' && onAddHoliday && (
        <form onSubmit={handleSaveHoliday} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs font-medium text-slate-700">
              اسم العطلة / المناسبة
              <input
                type="text"
                required
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                placeholder="مثال: يوم التأسيس"
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              التاريخ
              <input
                type="date"
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              النوع
              <select
                value={holidayType}
                onChange={(e) => setHolidayType(e.target.value as Holiday['HolidayType'])}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {getActiveCatalogNames(db, 'holidayTypes').map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              نطاق التطبيق
              <select
                value={holidayProjectId}
                onChange={(e) => setHolidayProjectId(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="">جميع الموظفين والمشاريع</option>
                {projects.map((p) => (
                  <option key={p.ProjectID} value={p.ProjectID}>
                    مشروع: {p.ProjectName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            ملاحظات
            <input
              type="text"
              value={holidayNotes}
              onChange={(e) => setHolidayNotes(e.target.value)}
              placeholder="ملاحظات اختيارية..."
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-teal-700 text-white rounded-md">
              حفظ العطلة
            </button>
          </div>
        </form>
      )}

      {tab !== 'bulk_review' && (
      <div className="space-y-3">
        <AdvancedFilterBar
          storageKey="leaves"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="بحث بالموظف أو السبب أو النوع..."
          departments={db.departments}
          departmentId={departmentFilter}
          onDepartmentChange={setDepartmentFilter}
          requestType={requestTypeFilter}
          onRequestTypeChange={
            tab === 'leaves' || tab === 'permissions'
              ? (val) => {
                  const next = val as 'all' | 'leave' | 'permission';
                  setRequestTypeFilter(next);
                  if (next === 'leave') setTab('leaves');
                  else if (next === 'permission') setTab('permissions');
                }
              : undefined
          }
          requestTypeOptions={[
            { value: 'all', label: 'كل الأنواع (إجازة / مأذونية)' },
            { value: 'leave', label: 'إجازة' },
            { value: 'permission', label: 'مأذونية' },
          ]}
          dateFrom={dateFrom}
          onDateFromChange={setDateFrom}
          dateTo={dateTo}
          onDateToChange={setDateTo}
          totalCount={
            tab === 'leaves'
              ? db.leaveRequests.length
              : tab === 'permissions'
                ? db.permissions.length
                : tab === 'holidays'
                  ? holidays.length
                  : db.employees.length
          }
          filteredCount={
            tab === 'leaves'
              ? filteredLeaves.length
              : tab === 'permissions'
                ? filteredPermissions.length
                : tab === 'holidays'
                  ? filteredHolidays.length
                  : filteredEmployeesForBalance.length
          }
        />
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'leaves' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">نوع الإجازة</th>
                  <th className="py-3 px-4">الفترة</th>
                  <th className="py-3 px-4 text-center">الأيام</th>
                  <th className="py-3 px-4">السبب</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeaves.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                      لا توجد طلبات إجازة مطابقة للفلاتر المحددة.
                    </td>
                  </tr>
                ) : filteredLeaves.map((req) => {
                  const emp = db.employees.find((e) => e.EmployeeID === req.EmployeeID);
                  const lt = db.leaveTypes.find((t) => t.LeaveTypeID === req.LeaveTypeID);
                  return (
                    <tr key={req.LeaveID} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-900">{emp?.FullName}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {lt?.TypeName} · {lt?.IsPaid ? 'مدفوعة' : 'بدون راتب'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span dir="ltr" className="mono-num">{req.StartDate}</span>{' '}
                        <span className="text-slate-400">إلى</span>{' '}
                        <span dir="ltr" className="mono-num">{req.EndDate}</span>
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums font-medium">{req.DaysCount}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{req.Reason || '—'}</td>
                      <td className={`py-3 px-4 text-xs font-semibold ${statusTone(req.Status)}`}>{req.Status}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {canApprove && (req.Status === 'قيد الانتظار' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onLeaveAction(req.LeaveID, 'معتمد')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-teal-700 text-white rounded hover:bg-teal-800"
                              >
                                <Check className="w-3 h-3" /> اعتماد
                              </button>
                              <button
                                type="button"
                                onClick={() => onLeaveAction(req.LeaveID, 'مرفوض')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-red-50 hover:text-red-700"
                              >
                                <X className="w-3 h-3" /> رفض
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onLeaveAction(req.LeaveID, 'قيد الانتظار')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-slate-200 text-slate-600 rounded hover:bg-slate-100"
                            >
                              <RotateCcw className="w-3 h-3" /> تراجع
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setPrintTarget({ kind: 'leave', leave: req })}
                            aria-label={`طباعة قرار إجازة ${emp?.FullName ?? req.LeaveID}`}
                            title="طباعة قرار الإجازة (A4)"
                            className="p-1 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteLeave(req.LeaveID)}
                              aria-label={`حذف إجازة ${emp?.FullName ?? req.LeaveID}`}
                              className="p-1 text-slate-400 hover:text-red-700 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === 'permissions' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">النوع</th>
                  <th className="py-3 px-4">التاريخ والوقت</th>
                  <th className="py-3 px-4 text-center">المدة</th>
                  <th className="py-3 px-4">السبب</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPermissions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                      لا توجد مأذونيات مطابقة للفلاتر المحددة.
                    </td>
                  </tr>
                ) : filteredPermissions.map((perm) => {
                  const emp = db.employees.find((e) => e.EmployeeID === perm.EmployeeID);
                  return (
                    <tr key={perm.PermissionID} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-900">{emp?.FullName}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">{perm.PermissionType}</td>
                      <td className="py-3 px-4 mono-num text-xs text-slate-600">
                        {perm.PermissionDate} · {perm.FromTime}-{perm.ToTime}
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums font-medium">{perm.HoursCount}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{perm.Reason || '—'}</td>
                      <td className={`py-3 px-4 text-xs font-semibold ${statusTone(perm.Status)}`}>{perm.Status}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {canApprove && (perm.Status === 'قيد الانتظار' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onPermissionAction(perm.PermissionID, 'معتمد')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-teal-700 text-white rounded hover:bg-teal-800"
                              >
                                <Check className="w-3 h-3" /> اعتماد
                              </button>
                              <button
                                type="button"
                                onClick={() => onPermissionAction(perm.PermissionID, 'مرفوض')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-red-50 hover:text-red-700"
                              >
                                <X className="w-3 h-3" /> رفض
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onPermissionAction(perm.PermissionID, 'قيد الانتظار')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-slate-200 text-slate-600 rounded hover:bg-slate-100"
                            >
                              <RotateCcw className="w-3 h-3" /> تراجع
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setPrintTarget({ kind: 'permission', permission: perm })}
                            aria-label={`طباعة أمر مأذونية ${emp?.FullName ?? perm.PermissionID}`}
                            title="طباعة أمر المأذونية (A4)"
                            className="p-1 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeletePermission(perm.PermissionID)}
                              aria-label={`حذف مأذونية ${emp?.FullName ?? perm.PermissionID}`}
                              className="p-1 text-slate-400 hover:text-red-700 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === 'holidays' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">العطلة / المناسبة</th>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">النوع</th>
                  <th className="py-3 px-4">نطاق التطبيق</th>
                  <th className="py-3 px-4">ملاحظات</th>
                  {canDelete && onDeleteHoliday && <th className="py-3 px-3">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHolidays.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                      لا توجد عطلات رسمية مسجلة مطابقة للفلاتر.
                    </td>
                  </tr>
                ) : (
                  filteredHolidays.map((h) => {
                    const proj = !h.AppliesToAll && h.ProjectID
                      ? projects.find((p) => p.ProjectID === h.ProjectID)?.ProjectName ?? `مشروع #${h.ProjectID}`
                      : 'جميع الموظفين والمشاريع';
                    return (
                      <tr key={h.HolidayID} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-semibold text-slate-900">{h.HolidayName}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          <span dir="ltr" className="mono-num">{h.HolidayDate}</span>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-teal-800">{h.HolidayType}</td>
                        <td className="py-3 px-4 text-xs text-slate-700">{proj}</td>
                        <td className="py-3 px-4 text-xs text-slate-500">{h.Notes || '—'}</td>
                        {canDelete && onDeleteHoliday && (
                          <td className="py-3 px-3">
                            <button
                              type="button"
                              onClick={() => onDeleteHoliday(h.HolidayID)}
                              aria-label={`حذف عطلة ${h.HolidayName}`}
                              className="p-1 text-slate-400 hover:text-red-700 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'balances' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4 text-center">الاستحقاق السنوي</th>
                  <th className="py-3 px-4 text-center">المستهلك (مدفوع)</th>
                  <th className="py-3 px-4 text-center">بدون راتب</th>
                  <th className="py-3 px-4 text-center">قيد الانتظار</th>
                  <th className="py-3 px-4 text-center">الرصيد المتبقي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployeesForBalance.map((emp) => {
                  const sum = getEmployeeLeaveSummary(db, emp.EmployeeID, new Date().getFullYear());
                  return (
                    <tr key={emp.EmployeeID} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-900">{emp.FullName}</td>
                      <td className="py-3 px-4 text-center tabular-nums">{sum.entitlement}</td>
                      <td className="py-3 px-4 text-center tabular-nums text-slate-600">{sum.usedPaidDays}</td>
                      <td className="py-3 px-4 text-center tabular-nums text-amber-700">{sum.usedUnpaidDays}</td>
                      <td className="py-3 px-4 text-center tabular-nums text-slate-500">{sum.pendingDays}</td>
                      <td className="py-3 px-4 text-center tabular-nums font-bold text-teal-800">{sum.remainingPaidDays}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
      </div>
      )}

      {printTarget && (() => {
        const empId = printTarget.kind === 'leave' ? printTarget.leave.EmployeeID : printTarget.permission.EmployeeID;
        const emp = db.employees.find((e) => e.EmployeeID === empId);
        const dept = db.departments.find((d) => d.DepartmentID === emp?.DepartmentID);
        const pos = db.positions.find((p) => p.PositionID === emp?.PositionID);
        const lt = printTarget.kind === 'leave'
          ? db.leaveTypes.find((t) => t.LeaveTypeID === printTarget.leave.LeaveTypeID)
          : undefined;
        return (
          <LeaveDecisionPrintModal
            kind={printTarget.kind}
            leave={printTarget.kind === 'leave' ? printTarget.leave : undefined}
            permission={printTarget.kind === 'permission' ? printTarget.permission : undefined}
            employee={emp}
            department={dept}
            position={pos}
            leaveType={lt}
            settings={db.settings}
            onClose={() => setPrintTarget(null)}
          />
        );
      })()}
    </div>
  );
}
