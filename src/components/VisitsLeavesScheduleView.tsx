import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { HRDatabase, ScheduledVisitRecord } from '../types/hr';
import { exportRowsToCsv } from '../utils/hrEngine';
import { matchesDateOverlap, matchesDateRange, matchesEmployeeDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';
import { MonthlyScheduleCalendar } from './MonthlyScheduleCalendar';

interface VisitsLeavesScheduleViewProps {
  db: HRDatabase;
  onAddVisit: (record: Omit<ScheduledVisitRecord, 'VisitID' | 'VisitCode'>) => void;
  onUpdateVisit: (record: ScheduledVisitRecord) => void;
  onDeleteVisit: (id: number) => void;
  onNavigateLeaves: () => void;
}

const VISIT_STATUS_BADGE: Record<ScheduledVisitRecord['Status'], string> = {
  مجدول: 'bg-sky-50 text-sky-700 border-sky-200',
  مؤكد: 'bg-teal-50 text-teal-700 border-teal-200',
  مكتمل: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ملغي: 'bg-rose-50 text-rose-700 border-rose-200',
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function VisitsLeavesScheduleView({
  db,
  onAddVisit,
  onUpdateVisit,
  onDeleteVisit,
  onNavigateLeaves,
}: VisitsLeavesScheduleViewProps) {
  const visits = db.scheduledVisits ?? [];
  const leaves = db.leaveRequests;
  const permissions = db.permissions ?? [];
  const holidays = db.holidays ?? [];

  const [tab, setTab] = useState<'timeline' | 'calendar' | 'visits' | 'leaves'>('timeline');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [requestTypeFilter, setRequestTypeFilter] = useState<'all' | 'visit' | 'leave' | 'permission'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduledVisitRecord | null>(null);

  const [visitorName, setVisitorName] = useState('');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [hostEmployeeId, setHostEmployeeId] = useState('');
  const [visitDate, setVisitDate] = useState(todayIso());
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [location, setLocation] = useState('');
  const [purpose, setPurpose] = useState('');
  const [status, setStatus] = useState<ScheduledVisitRecord['Status']>('مجدول');
  const [notes, setNotes] = useState('');

  const filteredVisits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits
      .filter((v) => {
        if (requestTypeFilter !== 'all' && requestTypeFilter !== 'visit') return false;
        if (deptFilter !== 'all') {
          if (!v.HostEmployeeID || !matchesEmployeeDept(db.employees, v.HostEmployeeID, deptFilter)) return false;
        }
        if (!matchesDateRange(v.VisitDate, dateFrom, dateTo)) return false;
        if (!q) return true;
        return (
          v.VisitCode.toLowerCase().includes(q) ||
          v.VisitorName.toLowerCase().includes(q) ||
          v.Organization.toLowerCase().includes(q) ||
          v.Location.toLowerCase().includes(q) ||
          v.Purpose.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.VisitDate.localeCompare(b.VisitDate));
  }, [visits, db.employees, search, deptFilter, requestTypeFilter, dateFrom, dateTo]);

  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaves
      .filter((l) => {
        if (requestTypeFilter !== 'all' && requestTypeFilter !== 'leave') return false;
        if (!matchesEmployeeDept(db.employees, l.EmployeeID, deptFilter)) return false;
        if (!matchesDateOverlap(l.StartDate, l.EndDate, dateFrom, dateTo)) return false;
        if (!q) return true;
        const emp = db.employees.find((e) => e.EmployeeID === l.EmployeeID);
        return (
          (emp?.FullName ?? '').toLowerCase().includes(q) ||
          l.Reason.toLowerCase().includes(q) ||
          l.Status.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.StartDate.localeCompare(b.StartDate));
  }, [leaves, db.employees, search, deptFilter, requestTypeFilter, dateFrom, dateTo]);

  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return permissions
      .filter((p) => {
        if (requestTypeFilter !== 'all' && requestTypeFilter !== 'permission') return false;
        if (!matchesEmployeeDept(db.employees, p.EmployeeID, deptFilter)) return false;
        if (!matchesDateRange(p.PermissionDate, dateFrom, dateTo)) return false;
        if (!q) return true;
        const emp = db.employees.find((e) => e.EmployeeID === p.EmployeeID);
        return (
          (emp?.FullName ?? '').toLowerCase().includes(q) ||
          p.PermissionType.toLowerCase().includes(q) ||
          p.Reason.toLowerCase().includes(q) ||
          p.Status.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.PermissionDate.localeCompare(b.PermissionDate));
  }, [permissions, db.employees, search, deptFilter, requestTypeFilter, dateFrom, dateTo]);

  const timelineItems = useMemo(() => {
    const items: Array<{
      id: string;
      date: string;
      endDate?: string;
      kind: 'زيارة' | 'إجازة' | 'مأذونية' | 'عطلة';
      title: string;
      subtitle: string;
      status: string;
      timeRange?: string;
    }> = [];

    for (const v of filteredVisits) {
      const host = db.employees.find((e) => e.EmployeeID === v.HostEmployeeID);
      items.push({
        id: `v-${v.VisitID}`,
        date: v.VisitDate,
        kind: 'زيارة',
        title: `${v.VisitorName}${v.Organization ? ` — ${v.Organization}` : ''}`,
        subtitle: [v.Purpose, v.Location, host ? `المستضيف: ${host.FullName}` : ''].filter(Boolean).join(' · '),
        status: v.Status,
        timeRange: v.StartTime ? `${v.StartTime}${v.EndTime ? ` - ${v.EndTime}` : ''}` : undefined,
      });
    }

    for (const l of filteredLeaves) {
      const emp = db.employees.find((e) => e.EmployeeID === l.EmployeeID);
      const lt = db.leaveTypes.find((t) => t.LeaveTypeID === l.LeaveTypeID);
      items.push({
        id: `l-${l.LeaveID}`,
        date: l.StartDate,
        endDate: l.EndDate,
        kind: 'إجازة',
        title: `${emp?.FullName ?? `موظف #${l.EmployeeID}`}${lt ? ` — ${lt.TypeName}` : ''}`,
        subtitle: [`${l.DaysCount} يوم`, l.Reason].filter(Boolean).join(' · '),
        status: l.Status,
      });
    }

    for (const p of filteredPermissions) {
      const emp = db.employees.find((e) => e.EmployeeID === p.EmployeeID);
      items.push({
        id: `p-${p.PermissionID}`,
        date: p.PermissionDate,
        kind: 'مأذونية',
        title: `${emp?.FullName ?? `موظف #${p.EmployeeID}`} — ${p.PermissionType}`,
        subtitle: p.Reason || '',
        status: p.Status,
        timeRange: p.FromTime ? `${p.FromTime}${p.ToTime ? ` - ${p.ToTime}` : ''}` : undefined,
      });
    }

    if (requestTypeFilter === 'all' && deptFilter === 'all') {
      for (const h of holidays) {
        if (!matchesDateRange(h.HolidayDate, dateFrom, dateTo)) continue;
        if (search.trim() && !h.HolidayName.toLowerCase().includes(search.trim().toLowerCase())) continue;
        items.push({
          id: `h-${h.HolidayID}`,
          date: h.HolidayDate,
          kind: 'عطلة',
          title: h.HolidayName,
          subtitle: h.HolidayType,
          status: 'عطلة رسمية',
        });
      }
    }

    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredVisits, filteredLeaves, filteredPermissions, holidays, db.employees, db.leaveTypes, requestTypeFilter, deptFilter, dateFrom, dateTo, search]);

  const openAdd = () => {
    setEditing(null);
    setVisitorName('');
    setOrganization('');
    setPhone('');
    setHostEmployeeId('');
    setVisitDate(todayIso());
    setStartTime('');
    setEndTime('');
    setLocation('');
    setPurpose('');
    setStatus('مجدول');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (rec: ScheduledVisitRecord) => {
    setEditing(rec);
    setVisitorName(rec.VisitorName);
    setOrganization(rec.Organization);
    setPhone(rec.Phone);
    setHostEmployeeId(rec.HostEmployeeID ? String(rec.HostEmployeeID) : '');
    setVisitDate(rec.VisitDate);
    setStartTime(rec.StartTime);
    setEndTime(rec.EndTime);
    setLocation(rec.Location);
    setPurpose(rec.Purpose);
    setStatus(rec.Status);
    setNotes(rec.Notes);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || !visitDate) return;
    const payload = {
      VisitorName: visitorName.trim(),
      Organization: organization.trim(),
      Phone: phone.trim(),
      HostEmployeeID: hostEmployeeId ? Number(hostEmployeeId) : null,
      VisitDate: visitDate,
      StartTime: startTime,
      EndTime: endTime,
      Location: location.trim(),
      Purpose: purpose.trim(),
      Status: status,
      Notes: notes.trim(),
    };
    if (editing) {
      onUpdateVisit({ ...editing, ...payload });
    } else {
      onAddVisit(payload);
    }
    setFormOpen(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      `visits-leaves-schedule-${todayIso()}.csv`,
      ['النوع', 'التاريخ', 'تاريخ الانتهاء', 'العنوان', 'التفاصيل', 'الوقت', 'الحالة'],
      timelineItems.map((it) => [it.kind, it.date, it.endDate ?? '', it.title, it.subtitle, it.timeRange ?? '', it.status])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">جدولة الزيارات والإجازات</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            لوحة زمنية موحدة تجمع الزيارات المجدولة مع الإجازات والعطلات الرسمية لتفادي التعارضات.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={timelineItems.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            تصدير الجدول
          </button>
          <button
            type="button"
            onClick={onNavigateLeaves}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            <UserCheck className="w-4 h-4" />
            إدارة الإجازات
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            جدولة زيارة جديدة
          </button>
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">الزيارات المجدولة</p>
          <p className="text-2xl font-bold text-sky-700 mt-1 mono-num" dir="ltr">{visits.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">زيارات مؤكدة</p>
          <p className="text-2xl font-bold text-teal-700 mt-1 mono-num" dir="ltr">
            {visits.filter((v) => v.Status === 'مؤكد').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">الإجازات في الجدول</p>
          <p className="text-2xl font-bold text-amber-700 mt-1 mono-num" dir="ltr">{leaves.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">العطلات المسجلة</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 mono-num" dir="ltr">{holidays.length}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
        {([
          ['timeline', `الجدول الزمني الموحد (${timelineItems.length})`],
          ['calendar', 'التقويم الشهري والورديات'],
          ['visits', `الزيارات (${filteredVisits.length})`],
          ['leaves', `الإجازات (${filteredLeaves.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              tab === key ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <AdvancedFilterBar
        storageKey="schedule"
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="بحث في الجدول الزمني، الزيارات، الإجازات والمأذونيات..."
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        requestType={requestTypeFilter}
        onRequestTypeChange={(v) => setRequestTypeFilter(v as 'all' | 'visit' | 'leave' | 'permission')}
        requestTypeOptions={[
          { value: 'all', label: 'جميع الأنواع' },
          { value: 'visit', label: 'زيارة' },
          { value: 'leave', label: 'إجازة' },
          { value: 'permission', label: 'مأذونية' },
        ]}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={tab === 'visits' ? filteredVisits.length : tab === 'leaves' ? filteredLeaves.length : timelineItems.length}
        totalCount={tab === 'visits' ? visits.length : tab === 'leaves' ? leaves.length : visits.length + leaves.length + permissions.length + holidays.length}
        onClear={() => {
          setSearch('');
          setDeptFilter('all');
          setRequestTypeFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
      />

      {/* Visual Monthly Calendar */}
      {tab === 'calendar' && (
        <MonthlyScheduleCalendar db={db} departmentFilter={deptFilter} />
      )}

      {/* Timeline */}
      {tab === 'timeline' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {timelineItems.length === 0 ? (
            <div className="p-12 text-center">
              <CalendarDays className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700">الجدول الزمني فارغ حالياً</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">أضف زيارة جديدة أو سجّل إجازات الموظفين لتظهر هنا مرتبة زمنياً.</p>
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
              >
                <Plus className="w-4 h-4" />
                جدولة أول زيارة
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {timelineItems.map((it) => (
                <div key={it.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-md border text-xs font-semibold ${
                        it.kind === 'زيارة'
                          ? 'bg-sky-50 text-sky-700 border-sky-200'
                          : it.kind === 'إجازة'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : it.kind === 'مأذونية'
                              ? 'bg-teal-50 text-teal-700 border-teal-200'
                              : 'bg-purple-50 text-purple-700 border-purple-200'
                      }`}
                    >
                      {it.kind}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900">{it.title}</div>
                      {it.subtitle && <div className="text-xs text-slate-500 mt-0.5">{it.subtitle}</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-left mono-num text-xs text-slate-600" dir="ltr">
                      <div className="font-semibold text-slate-800">
                        {it.date}{it.endDate && it.endDate !== it.date ? ` → ${it.endDate}` : ''}
                      </div>
                      {it.timeRange && <div className="text-slate-400">{it.timeRange}</div>}
                    </div>
                    <span className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-700">
                      {it.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Visits Table */}
      {tab === 'visits' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {filteredVisits.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">لا توجد زيارات مجدولة.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                  <tr>
                    <th className="text-right py-3 px-4 font-semibold">الرمز</th>
                    <th className="text-right py-3 px-4 font-semibold">الزائر والجهة</th>
                    <th className="text-right py-3 px-4 font-semibold">التاريخ والوقت</th>
                    <th className="text-right py-3 px-4 font-semibold">المكان</th>
                    <th className="text-right py-3 px-4 font-semibold">المستضيف</th>
                    <th className="text-right py-3 px-4 font-semibold">الغرض</th>
                    <th className="text-right py-3 px-4 font-semibold">الحالة</th>
                    <th className="text-right py-3 px-4 font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVisits.map((v) => {
                    const host = db.employees.find((e) => e.EmployeeID === v.HostEmployeeID);
                    return (
                      <tr key={v.VisitID} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-xs font-semibold text-slate-700" dir="ltr">{v.VisitCode}</td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{v.VisitorName}</div>
                          {v.Organization && <div className="text-xs text-slate-500">{v.Organization}</div>}
                        </td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-xs text-slate-700" dir="ltr">
                          {v.VisitDate}{v.StartTime ? ` · ${v.StartTime}${v.EndTime ? `-${v.EndTime}` : ''}` : ''}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{v.Location || '—'}</td>
                        <td className="py-3 px-4 text-slate-700">{host?.FullName ?? '—'}</td>
                        <td className="py-3 px-4 text-slate-600">{v.Purpose || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-medium ${VISIT_STATUS_BADGE[v.Status]}`}>
                            {v.Status}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            {v.Status !== 'مكتمل' && v.Status !== 'ملغي' && (
                              <button
                                type="button"
                                title="تحديد كمكتمل"
                                onClick={() => onUpdateVisit({ ...v, Status: 'مكتمل' })}
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            <button type="button" onClick={() => openEdit(v)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => onDeleteVisit(v.VisitID)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Leaves summary table */}
      {tab === 'leaves' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {filteredLeaves.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">لا توجد إجازات مسجلة.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                  <tr>
                    <th className="text-right py-3 px-4 font-semibold">الموظف</th>
                    <th className="text-right py-3 px-4 font-semibold">النوع</th>
                    <th className="text-right py-3 px-4 font-semibold">من</th>
                    <th className="text-right py-3 px-4 font-semibold">إلى</th>
                    <th className="text-right py-3 px-4 font-semibold">الأيام</th>
                    <th className="text-right py-3 px-4 font-semibold">السبب</th>
                    <th className="text-right py-3 px-4 font-semibold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLeaves.map((l) => {
                    const emp = db.employees.find((e) => e.EmployeeID === l.EmployeeID);
                    const lt = db.leaveTypes.find((t) => t.LeaveTypeID === l.LeaveTypeID);
                    return (
                      <tr key={l.LeaveID} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-medium text-slate-900">{emp?.FullName ?? `#${l.EmployeeID}`}</td>
                        <td className="py-3 px-4 text-slate-700">{lt?.TypeName ?? '—'}</td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-xs" dir="ltr">{l.StartDate}</td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-xs" dir="ltr">{l.EndDate}</td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap">{l.DaysCount}</td>
                        <td className="py-3 px-4 text-slate-600">{l.Reason || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">{l.Status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Visit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? `تعديل زيارة ${editing.VisitCode}` : 'جدولة زيارة جديدة'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 rounded-lg hover:bg-slate-200 text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اسم الزائر</label>
                  <input type="text" required value={visitorName} onChange={(e) => setVisitorName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الجهة / الشركة</label>
                  <input type="text" value={organization} onChange={(e) => setOrganization(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم التواصل</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الموظف المستضيف</label>
                  <select value={hostEmployeeId} onChange={(e) => setHostEmployeeId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="">— غير محدد —</option>
                    {db.employees.map((e) => (
                      <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ الزيارة</label>
                  <input type="date" required value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">من الساعة</label>
                    <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">إلى الساعة</label>
                    <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المكان / القاعة / الموقع</label>
                  <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الحالة</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value as ScheduledVisitRecord['Status'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="مجدول">مجدول</option>
                    <option value="مؤكد">مؤكد</option>
                    <option value="مكتمل">مكتمل</option>
                    <option value="ملغي">ملغي</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الغرض من الزيارة</label>
                  <input type="text" value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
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
                  {editing ? 'حفظ التعديلات' : 'حفظ الزيارة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
