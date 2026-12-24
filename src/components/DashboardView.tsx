import { useMemo, useState } from 'react';
import { ArrowLeft, Check, FileBarChart2, ShieldCheck, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { HRDatabase, NavSectionId } from '../types/hr';
import { formatCurrency, getExpiringComplianceItems } from '../utils/hrEngine';
import { computeComprehensiveAnalytics, runDataDoctor } from '../utils/analyticsAndDoctor';
import { matchesDateOverlap, matchesDateRange, matchesEmployeeDept } from '../utils/filterHelpers';
import { Avatar } from './Avatar';
import { AdvancedFilterBar } from './AdvancedFilterBar';
import { MorningBriefingPanel } from './MorningBriefingPanel';
import type { PersonalReminder } from '../utils/operationsSuite';

interface DashboardViewProps {
  db: HRDatabase;
  reminders?: PersonalReminder[];
  onOpenReminders?: () => void;
  onNavigate: (section: NavSectionId) => void;
  onOpenEmployee: (employeeId: number) => void;
  onLeaveAction: (leaveId: number, status: 'معتمد' | 'مرفوض') => void;
  onPermissionAction: (permissionId: number, status: 'معتمد' | 'مرفوض') => void;
  onOpenBulkReview?: () => void;
}

const PIE_COLORS = ['#0f766e', '#0f172a', '#0284c7', '#d97706', '#64748b'];

export function DashboardView({
  db,
  reminders,
  onOpenReminders,
  onNavigate,
  onOpenEmployee,
  onLeaveAction,
  onPermissionAction,
  onOpenBulkReview,
}: DashboardViewProps) {
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [requestTypeFilter, setRequestTypeFilter] = useState<'all' | 'leave' | 'permission'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const activePayrollMonth = db.settings.ActivePayrollMonth;

  const filteredDb = useMemo<HRDatabase>(() => {
    const emps =
      departmentFilter === 'all'
        ? db.employees
        : db.employees.filter((e) => String(e.DepartmentID) === departmentFilter);
    const empIds = new Set(emps.map((e) => e.EmployeeID));
    return {
      ...db,
      employees: emps,
      employeeFinancial: db.employeeFinancial.filter((f) => empIds.has(f.EmployeeID)),
      employeeCompliance: db.employeeCompliance.filter((c) => empIds.has(c.EmployeeID)),
      payroll: db.payroll.filter((p) => empIds.has(p.EmployeeID)),
      attendance: db.attendance.filter(
        (a) => empIds.has(a.EmployeeID) && matchesDateRange(a.AttendanceDate, dateFrom, dateTo)
      ),
      leaveRequests:
        requestTypeFilter === 'permission'
          ? []
          : db.leaveRequests.filter(
              (l) => empIds.has(l.EmployeeID) && matchesDateOverlap(l.StartDate, l.EndDate, dateFrom, dateTo)
            ),
      permissions:
        requestTypeFilter === 'leave'
          ? []
          : db.permissions.filter(
              (p) => empIds.has(p.EmployeeID) && matchesDateRange(p.PermissionDate, dateFrom, dateTo)
            ),
      loans: db.loans.filter((l) => empIds.has(l.EmployeeID)),
      assets: db.assets.filter((a) => !a.EmployeeID || empIds.has(a.EmployeeID)),
      appraisals: db.appraisals.filter(
        (a) => empIds.has(a.EmployeeID) && matchesDateRange(a.ReviewDate, dateFrom, dateTo)
      ),
      training: db.training.filter(
        (t) => empIds.has(t.EmployeeID) && matchesDateRange(t.StartDate, dateFrom, dateTo)
      ),
      careRecords: (db.careRecords ?? []).filter(
        (c) => empIds.has(c.EmployeeID) && matchesDateRange(c.CareDate, dateFrom, dateTo)
      ),
      workCycles: (db.workCycles ?? []).filter(
        (w) => empIds.has(w.EmployeeID) && matchesDateOverlap(w.WorkStartDate, w.WorkEndDate, dateFrom, dateTo)
      ),
      labMoves: (db.labMoves ?? []).filter(
        (m) => empIds.has(m.EmployeeID) && matchesDateOverlap(m.EntryDate, m.ExitDate, dateFrom, dateTo)
      ),
    };
  }, [db, departmentFilter, requestTypeFilter, dateFrom, dateTo]);

  const analytics = useMemo(() => computeComprehensiveAnalytics(filteredDb), [filteredDb]);
  const issues = useMemo(() => runDataDoctor(db), [db]);
  const alerts = useMemo(
    () =>
      getExpiringComplianceItems(
        filteredDb,
        new Date().toISOString().slice(0, 10),
        db.settings.ComplianceAlertDays
      ),
    [filteredDb, db.settings.ComplianceAlertDays]
  );

  const pendingLeaves = filteredDb.leaveRequests.filter(
    (l) => l.Status === 'قيد الانتظار' && matchesEmployeeDept(db, l.EmployeeID, departmentFilter)
  );
  const pendingPermissions = filteredDb.permissions.filter(
    (p) => p.Status === 'قيد الانتظار' && matchesEmployeeDept(db, p.EmployeeID, departmentFilter)
  );
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const latestAttendanceDate =
    [...new Set(filteredDb.attendance.map((a) => a.AttendanceDate))].sort().pop() || '';
  const latestAtt = filteredDb.attendance.filter((a) => a.AttendanceDate === latestAttendanceDate);
  const onTimeCount = latestAtt.filter((a) => a.Status === 'حاضر').length;
  const absentCount = latestAtt.filter((a) => a.Status === 'غائب').length;
  const lateCount = latestAtt.filter((a) => a.Status === 'متأخر').length;

  const cur = db.settings.Currency;
  const fmtInt = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">لوحة المعلومات والإحصائيات التنفيذية</h1>
          <p className="text-sm text-slate-500 mt-1">
            {db.settings.CompanyName ? `${db.settings.CompanyName} · ` : ''}شهر المسير النشط{' '}
            <span className="mono-num text-slate-700 font-medium">{activePayrollMonth}</span> · تقسيم معياري معتمد (1:1)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
          >
            <FileBarChart2 className="w-4 h-4" />
            مركز التقارير الشامل
          </button>
          <button
            type="button"
            onClick={() => onNavigate('payroll')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap"
          >
            مراجعة مسير الرواتب
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Advanced Global Dashboard Filters */}
      <AdvancedFilterBar
        storageKey="dashboard"
        departments={db.departments}
        departmentId={departmentFilter}
        onDepartmentChange={setDepartmentFilter}
        requestType={requestTypeFilter}
        onRequestTypeChange={(v) => setRequestTypeFilter(v as 'all' | 'leave' | 'permission')}
        requestTypeOptions={[
          { value: 'all', label: 'كل الطلبات (إجازة / مأذونية)' },
          { value: 'leave', label: 'إجازة' },
          { value: 'permission', label: 'مأذونية' },
        ]}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
      />

      {/* Morning Operational Briefing & Proactive Alerts */}
      <MorningBriefingPanel
        db={db}
        reminders={reminders}
        onOpenReminders={onOpenReminders}
        onNavigate={onNavigate}
      />

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">الموظفون النشطون</div>
          <div className="text-3xl font-bold text-slate-900 tabular-nums mt-2">{analytics.activeEmployees}</div>
          <div className="text-xs text-slate-500 mt-2">
            {db.departments.length} إدارات · {db.positions.length} وظائف · {analytics.probationCount} تجربة
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">صافي مسير الرواتب</div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-2 flex items-baseline gap-2">
            <span>{fmtInt(analytics.totalNetPayroll)}</span>
            <span className="text-sm font-medium text-slate-500">{cur}</span>
          </div>
          <div className="text-xs text-slate-500 mt-2 tabular-nums">
            المتوسط: {formatCurrency(analytics.avgNetSalary, cur)} · الوسيط: {fmtInt(analytics.medianNetSalary)}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">معدل الانضباط في الحضور</div>
          <div className="text-3xl font-bold text-slate-900 tabular-nums mt-2">
            <span dir="ltr" className="inline-block">{analytics.punctualityRate}%</span>
          </div>
          <div className="text-xs text-slate-500 mt-2 tabular-nums">
            أيام الغياب المسجلة: {analytics.attendanceTrend.reduce((s, d) => s + d.absent, 0)} يوم · الاحتساب بالأيام
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">رصيد السلف المتبقي</div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-2 flex items-baseline gap-2">
            <span>{fmtInt(analytics.loansRemaining)}</span>
            <span className="text-sm font-medium text-slate-500">{cur}</span>
          </div>
          <div className="text-xs text-slate-500 mt-2 tabular-nums">
            تحصيل <span dir="ltr" className="inline-block">{analytics.loansCollectionRate}%</span> · {analytics.activeLoansCount} سلف نشطة
          </div>
        </div>
      </div>

      {/* Secondary Executive Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200 text-xs">
        <button
          type="button"
          onClick={() => onNavigate('leaves')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500">طلبات بانتظار الاعتماد</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {pendingLeaves.length + pendingPermissions.length}
          </div>
          <div className="text-slate-500 mt-1">{pendingLeaves.length} إجازات · {pendingPermissions.length} مأذونيات</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('performance')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500">متوسط تقييم الأداء</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {analytics.avgAppraisalScore > 0 ? `${analytics.avgAppraisalScore}/100` : '—'}
          </div>
          <div className="text-slate-500 mt-1">{analytics.totalTrainingHours} ساعة تدريب · {analytics.completedTrainingCount} مكتملة</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500">العهد والأصول قيد الاستخدام</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{analytics.assetsInCustody}</div>
          <div className="text-slate-500 mt-1">من أصل {analytics.assetsTotal} · {analytics.assetsMaintenance} صيانة</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span>جودة وصحة البيانات</span>
          </div>
          <div className={`text-xl font-bold tabular-nums mt-1 ${errorCount > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
            {analytics.dataHealthScore}% · {errorCount === 0 && warningCount === 0 ? 'سليمة' : `${errorCount + warningCount} ملاحظات`}
          </div>
          <div className="text-slate-500 mt-1">جاهزية الامتثال: {analytics.complianceReadinessPct}%</div>
        </button>
      </div>

      {/* Tertiary Strip: Field Operations, Projects, Lab & Care */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200 text-xs">
        <button
          type="button"
          onClick={() => onNavigate('fieldops')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500">المشاريع والميزانية المستهلكة</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            <span dir="ltr" className="inline-block">{analytics.projectsUtilizationPct}%</span>
          </div>
          <div className="text-slate-500 mt-1 tabular-nums">
            {analytics.projectsActive} نشط · {fmtInt(analytics.projectsSpentTotal)} من {fmtInt(analytics.projectsBudgetTotal)} {cur}
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('fieldops')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500">دورات العمل الميدانية</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{analytics.activeWorkCyclesCount} نشطة</div>
          <div className="text-slate-500 mt-1 tabular-nums">
            {analytics.totalCycleWorkDays} يوم عمل · {analytics.totalCycleRestDays} يوم راحة
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('fieldops')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500">الموجودون داخل المعمل حالياً</div>
          <div className="text-xl font-bold text-teal-800 tabular-nums mt-1">{analytics.labInsideNow}</div>
          <div className="text-slate-500 mt-1 tabular-nums">
            {analytics.sitesCount} مواقع · إجمالي {analytics.totalLabStayDays} يوم إقامة
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="p-4 text-right hover:bg-slate-50 transition-colors"
        >
          <div className="text-slate-500">الرعاية والعطلات الرسمية</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {fmtInt(analytics.careTotalAmount)} <span className="text-xs font-medium text-slate-500">{cur}</span>
          </div>
          <div className="text-slate-500 mt-1">
            {analytics.careRecordsCount} سجل رعاية · {analytics.holidaysTotal} عطلات رسمية
          </div>
        </button>
      </div>

      {/* Charts Row 1: Department Payroll Bar & Payroll Components */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">صافي الرواتب حسب الإدارات</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                مقارنة التكلفة الشهرية الفعلية لكل إدارة{cur ? ` (${cur})` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
            >
              التقرير التفصيلي
            </button>
          </div>
          <div className="h-[260px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byDepartment} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [formatCurrency(Number(value) || 0, cur), String(name)]}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload as { name?: string; sharePct?: number } | undefined;
                    return row ? `${row.name ?? ''} (${row.sharePct ?? 0}%)` : '';
                  }}
                  contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="basicSum" name="الأساسي" fill="#0f172a" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="netSum" name="الصافي" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">توزيع مكونات مسير الرواتب</h2>
            <p className="text-xs text-slate-500 mt-0.5">الأساسي مقابل البدلات والمكافآت والاستقطاعات (بالأيام)</p>
          </div>
          <div className="h-[210px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.payrollComponents.filter((p) => p.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {analytics.payrollComponents
                    .filter((p) => p.value > 0)
                    .map((entry, idx) => (
                      <Cell key={entry.name} fill={entry.color ?? PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                </Pie>
                <Tooltip
                  formatter={(val: unknown) => formatCurrency(Number(val) || 0, cur)}
                  contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-col divide-y divide-slate-100 pt-2 border-t border-slate-100 text-xs">
            {analytics.payrollComponents.map((comp) => (
              <div key={comp.name} className="flex items-center justify-between gap-3 py-1.5 min-w-0">
                <span className="text-slate-600 flex items-center gap-2 truncate">
                  <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: comp.color }} />
                  {comp.name}
                </span>
                <span className="font-semibold text-slate-900 tabular-nums shrink-0" dir="ltr">
                  {fmtInt(comp.value)} <span className="font-normal text-slate-400">{cur}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Charts Row 2: Daily Attendance Trend & Workforce Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">اتجاه الحضور والانضباط اليومي</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {latestAttendanceDate ? (
                  <>آخر يوم (<span className="mono-num">{latestAttendanceDate}</span>):{' '}</>
                ) : (
                  'لا توجد سجلات حضور بعد · '
                )}
                <strong className="text-emerald-700">{onTimeCount} في الموعد</strong> ·{' '}
                <strong className="text-amber-700">{lateCount} متأخر</strong> ·{' '}
                <strong className="text-red-700">{absentCount} غائب</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
            >
              سجل الحضور
            </button>
          </div>
          <div className="h-[230px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.attendanceTrend} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="onTime" name="في الموعد" stackId="att" fill="#0f766e" maxBarSize={36} />
                <Bar dataKey="late" name="متأخر" stackId="att" fill="#d97706" maxBarSize={36} />
                <Bar dataKey="absent" name="غائب" stackId="att" fill="#dc2626" maxBarSize={36} />
                <Bar dataKey="leave" name="إجازة" stackId="att" fill="#64748b" radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">توزيع الموظفين حسب الأقدمية والنوع</h2>
            <p className="text-xs text-slate-500 mt-0.5">تحليل القوى العاملة النشطة ({analytics.activeEmployees} موظفاً)</p>
          </div>
          <div className="h-[180px] w-full my-2" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byTenure} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }} />
                <Bar dataKey="value" name="الموظفون" fill="#0f172a" radius={[0, 4, 4, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="text-slate-500">حسب الجنس: </span>
              <span className="font-medium text-slate-800">
                {analytics.byGender.map((g) => `${g.name} (${g.value})`).join(' · ')}
              </span>
            </div>
            <div className="text-left">
              <span className="text-slate-500">التوظيف: </span>
              <span className="font-medium text-slate-800">
                {analytics.byEmploymentType.slice(0, 2).map((t) => `${t.name} (${t.value})`).join(' · ')}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Charts Row 3: Projects Budget vs Actual & Salary Brackets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">ميزانيات المشاريع: المعتمد مقابل المصروف الفعلي</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                الإجمالي المعتمد: {formatCurrency(analytics.projectsBudgetTotal, cur)} · المتبقي: {formatCurrency(analytics.projectsRemainingBudget, cur)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fieldops')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
            >
              إدارة المشاريع
            </button>
          </div>
          <div className="h-[240px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.projectBudgetSeries} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [formatCurrency(Number(value) || 0, cur), String(name)]}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload as { name?: string; utilizationPct?: number } | undefined;
                    return row ? `${row.name ?? ''} (${row.utilizationPct ?? 0}%)` : '';
                  }}
                  contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="budget" name="الميزانية المعتمدة" fill="#0f172a" radius={[4, 4, 0, 0]} maxBarSize={34} />
                <Bar dataKey="spent" name="المصروف الفعلي" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">توزيع شرائح الرواتب الأساسية</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              نطاق الرواتب الفعلية{cur ? ` (${cur})` : ''}
            </p>
          </div>
          <div className="h-[190px] w-full my-2" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.salaryBrackets} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }} />
                <Bar dataKey="value" name="عدد الموظفين" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs text-center tabular-nums">
            <div>
              <div className="text-slate-400">الأدنى</div>
              <div className="font-semibold text-slate-900">{fmtInt(analytics.minBasicSalary)}</div>
            </div>
            <div>
              <div className="text-slate-400">الوسيط الصافي</div>
              <div className="font-semibold text-teal-800">{fmtInt(analytics.medianNetSalary)}</div>
            </div>
            <div>
              <div className="text-slate-400">الأعلى</div>
              <div className="font-semibold text-slate-900">{fmtInt(analytics.maxBasicSalary)}</div>
            </div>
          </div>
        </section>
      </div>

      {/* Charts Row 4: Department Efficiency (Punctuality vs Appraisal) & Leaves/Care */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">مؤشر الانضباط مقابل تقييم الأداء حسب الإدارة</h2>
            <p className="text-xs text-slate-500 mt-0.5">مقارنة مئوية مباشرة لمساعدة الإدارة في توجيه التطوير والحوافز</p>
          </div>
          <div className="h-[220px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byDepartment} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  formatter={(v: unknown, n: unknown) => [`${v}%`, String(n)]}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload as { name?: string } | undefined;
                    return row?.name ?? '';
                  }}
                  contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="attendanceRate" name="نسبة الالتزام بالحضور" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="avgScore" name="متوسط تقييم الأداء" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">أيام الإجازات حسب النوع</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">{analytics.totalLeavesCount} طلبات إجمالي</p>
          </div>
          <div className="h-[175px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={analytics.leavesByType} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={2}>
                  {analytics.leavesByType.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#cbd5e1', textAlign: 'right' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1 text-[11px] pt-2 border-t border-slate-100">
            {analytics.leavesByType.map((lv, idx) => (
              <div key={lv.name} className="flex justify-between gap-2">
                <span className="flex items-center gap-1.5 text-slate-600 truncate">
                  <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                  {lv.name}
                </span>
                <span className="font-semibold tabular-nums text-slate-900">{lv.value} يوم</span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">مصروفات الرعاية حسب الفئة</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">منفصلة عن مسير الرواتب</p>
          </div>
          {analytics.careByType.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">لا توجد سجلات رعاية</div>
          ) : (
            <div className="space-y-3 my-auto">
              {analytics.careByType.map((item) => {
                const pct = analytics.careTotalAmount > 0 ? Math.round((item.value / analytics.careTotalAmount) * 100) : 0;
                return (
                  <div key={item.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800">{item.name}</span>
                      <span className="tabular-nums text-slate-600">{formatCurrency(item.value, cur)}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-teal-700" style={{ width: `${Math.max(6, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
              <div className="pt-2 border-t border-slate-100 flex justify-between text-xs">
                <span className="text-slate-500">إجمالي الرعاية</span>
                <strong className="text-teal-800 tabular-nums">{formatCurrency(analytics.careTotalAmount, cur)}</strong>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Main Two-Column Operational Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">صندوق الموافقات السريعة (إجازات ومأذونيات)</h2>
            <div className="flex items-center gap-3">
              {onOpenBulkReview && (
                <button
                  type="button"
                  onClick={onOpenBulkReview}
                  className="text-xs font-bold text-indigo-700 hover:text-indigo-900 whitespace-nowrap"
                >
                  المراجعة الجماعية
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('leaves')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                إدارة الإجازات
              </button>
            </div>
          </div>
          {pendingLeaves.length === 0 && pendingPermissions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              تم البت في جميع طلبات الإجازات والمأذونيات.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingLeaves.map((req) => {
                const emp = db.employees.find((e) => e.EmployeeID === req.EmployeeID);
                const lt = db.leaveTypes.find((t) => t.LeaveTypeID === req.LeaveTypeID);
                return (
                  <div key={`lv-${req.LeaveID}`} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={emp?.Photo} name={emp?.FullName ?? 'موظف'} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {emp?.FullName}
                          <span className="text-xs font-normal text-slate-500 mr-2">· {lt?.TypeName}</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          <span className="mono-num">{req.StartDate}</span> إلى{' '}
                          <span className="mono-num">{req.EndDate}</span> ({req.DaysCount} أيام) · {req.Reason}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLeaveAction(req.LeaveID, 'معتمد')}
                        aria-label={`اعتماد إجازة ${emp?.FullName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        اعتماد
                      </button>
                      <button
                        type="button"
                        onClick={() => onLeaveAction(req.LeaveID, 'مرفوض')}
                        aria-label={`رفض إجازة ${emp?.FullName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-700 rounded-md transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        رفض
                      </button>
                    </div>
                  </div>
                );
              })}

              {pendingPermissions.map((perm) => {
                const emp = db.employees.find((e) => e.EmployeeID === perm.EmployeeID);
                return (
                  <div key={`pm-${perm.PermissionID}`} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={emp?.Photo} name={emp?.FullName ?? 'موظف'} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {emp?.FullName}
                          <span className="text-xs font-normal text-slate-500 mr-2">
                            · مأذونية ({perm.PermissionType})
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          <span className="mono-num">{perm.PermissionDate}</span> ·{' '}
                          <span className="mono-num">{perm.FromTime}-{perm.ToTime}</span> ({perm.HoursCount} ساعات) ·{' '}
                          {perm.Reason}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onPermissionAction(perm.PermissionID, 'معتمد')}
                        aria-label={`اعتماد مأذونية ${emp?.FullName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        اعتماد
                      </button>
                      <button
                        type="button"
                        onClick={() => onPermissionAction(perm.PermissionID, 'مرفوض')}
                        aria-label={`رفض مأذونية ${emp?.FullName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-700 rounded-md transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        رفض
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Compliance Expiry Alerts */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">تنبيهات الهويات والتأمين والرخص</h2>
            <span className="text-xs text-slate-500 tabular-nums">خلال {db.settings.ComplianceAlertDays} يوماً</span>
          </div>
          {alerts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              لا توجد مستندات أو رخص قريبة الانتهاء حالياً.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {alerts.slice(0, 6).map((alert) => {
                const severityClass =
                  alert.severity === 'منتهي'
                    ? 'text-red-700'
                    : alert.severity === 'عاجل'
                      ? 'text-amber-700'
                      : 'text-slate-600';
                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => onOpenEmployee(alert.employeeId)}
                    className="w-full px-5 py-3 text-right hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{alert.employeeName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {alert.category} · <span className="mono-num">{alert.expiryDate}</span>
                      </div>
                    </div>
                    <div className={`text-xs font-semibold tabular-nums shrink-0 ${severityClass}`}>
                      {alert.daysRemaining < 0
                        ? `منتهي منذ ${Math.abs(alert.daysRemaining)} أيام`
                        : `متبقي ${alert.daysRemaining} أيام`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Insight Spotlight: Top Late / Absent Employees */}
      {analytics.topLateEmployees.length > 0 && (
        <div className="grid grid-cols-1 gap-6">
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">الأكثر تسجيلاً لأيام التأخر والغياب</h2>
              <span className="text-[11px] text-amber-700 font-medium">أيام حالة التأخر وأيام الغياب</span>
            </div>
            <div className="divide-y divide-slate-100">
              {analytics.topLateEmployees.map((emp) => (
                <button
                  key={emp.employeeId}
                  type="button"
                  onClick={() => onOpenEmployee(emp.employeeId)}
                  className="w-full px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-right text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{emp.name}</div>
                    <div className="text-[11px] text-slate-500">{emp.department}</div>
                  </div>
                  <div className="text-left shrink-0 tabular-nums">
                    <div className="font-bold text-amber-700">{emp.value} يوم تأخر</div>
                    {emp.secondary > 0 && <div className="text-[11px] text-red-700">{emp.secondary} يوم غياب</div>}
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
