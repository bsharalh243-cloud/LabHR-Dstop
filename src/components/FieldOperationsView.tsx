import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building,
  CalendarRange,
  CheckCircle2,
  FlaskConical,
  LogOut,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  HRDatabase,
  LabMove,
  Project,
  ProjectStatus,
  Site,
  WorkCycle,
} from '../types/hr';
import { formatCurrency } from '../utils/hrEngine';
import {
  computeLabMoveDays,
  computeProjectBudgetMetrics,
  computeWorkCycleDays,
  findOpenLabMoveConflict,
  findOverlappingWorkCycles,
} from '../utils/fieldOpsAndGovernance';
import { matchesDateOverlap, matchesEmployeeDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

type FieldTab = 'projects' | 'sites' | 'cycles' | 'lab';

interface FieldOperationsViewProps {
  db: HRDatabase;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAddProject: (p: Omit<Project, 'ProjectID' | 'ProjectCode'>) => void;
  onUpdateProject: (p: Project) => void;
  onDeleteProject: (id: number) => void;
  onAddSite: (s: Omit<Site, 'SiteID'>) => void;
  onUpdateSiteStatus: (id: number, status: Site['Status']) => void;
  onDeleteSite: (id: number) => void;
  onAddWorkCycle: (c: Omit<WorkCycle, 'CycleID' | 'CycleCode'>) => void;
  onUpdateWorkCycleStatus: (id: number, status: WorkCycle['Status']) => void;
  onDeleteWorkCycle: (id: number) => void;
  onAddLabMove: (m: Omit<LabMove, 'LabMoveID' | 'MoveCode'>) => void;
  onCloseLabMove: (id: number, exitDate: string) => void;
  onDeleteLabMove: (id: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const PROJECT_STATUSES: ProjectStatus[] = ['مخطط', 'نشط', 'متوقف', 'مكتمل', 'ملغى'];

export function FieldOperationsView({
  db,
  canCreate,
  canEdit,
  canDelete,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
  onAddSite,
  onUpdateSiteStatus,
  onDeleteSite,
  onAddWorkCycle,
  onUpdateWorkCycleStatus,
  onDeleteWorkCycle,
  onAddLabMove,
  onCloseLabMove,
  onDeleteLabMove,
  onNotify,
}: FieldOperationsViewProps) {
  const [tab, setTab] = useState<FieldTab>('sites');
  const [showForm, setShowForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const cur = db.settings.Currency;
  const today = new Date().toISOString().slice(0, 10);

  const projects = db.projects ?? [];
  const sites = db.sites ?? [];
  const cycles = db.workCycles ?? [];
  const labMoves = db.labMoves ?? [];

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (deptFilter !== 'all' && (!p.ManagerID || !matchesEmployeeDept(db.employees, p.ManagerID, deptFilter))) return false;
      if (!matchesDateOverlap(p.StartDate, p.EndDate || today, dateFrom, dateTo)) return false;
      if (!q) return true;
      return p.ProjectCode.toLowerCase().includes(q) || p.ProjectName.toLowerCase().includes(q) || (p.ClientName ?? '').toLowerCase().includes(q) || (p.MainLocation ?? '').toLowerCase().includes(q);
    });
  }, [projects, db.employees, searchQuery, deptFilter, dateFrom, dateTo, today]);

  const filteredSites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sites.filter((s) => {
      if (deptFilter !== 'all' && (!s.SupervisorID || !matchesEmployeeDept(db.employees, s.SupervisorID, deptFilter))) return false;
      if (!q) return true;
      return s.SiteCode.toLowerCase().includes(q) || s.SiteName.toLowerCase().includes(q) || s.Region.toLowerCase().includes(q) || s.City.toLowerCase().includes(q);
    });
  }, [sites, db.employees, searchQuery, deptFilter]);

  const filteredCycles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cycles.filter((c) => {
      if (!matchesEmployeeDept(db.employees, c.EmployeeID, deptFilter)) return false;
      if (!matchesDateOverlap(c.WorkStartDate, c.RestEndDate || c.WorkEndDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID);
      return c.CycleCode.toLowerCase().includes(q) || (emp?.FullName ?? '').toLowerCase().includes(q) || c.Status.toLowerCase().includes(q);
    });
  }, [cycles, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredLabMoves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return labMoves.filter((m) => {
      if (!matchesEmployeeDept(db.employees, m.EmployeeID, deptFilter)) return false;
      if (!matchesDateOverlap(m.EntryDate, m.ExitDate || today, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === m.EmployeeID);
      return m.MoveCode.toLowerCase().includes(q) || m.LabName.toLowerCase().includes(q) || (emp?.FullName ?? '').toLowerCase().includes(q) || (m.Reason ?? '').toLowerCase().includes(q);
    });
  }, [labMoves, db.employees, searchQuery, deptFilter, dateFrom, dateTo, today]);

  // Project form
  const [pName, setPName] = useState('');
  const [pClient, setPClient] = useState('');
  const [pLoc, setPLoc] = useState('');
  const [pStart, setPStart] = useState(today);
  const [pEnd, setPEnd] = useState('');
  const [pBudget, setPBudget] = useState('');
  const [pManager, setPManager] = useState(String(db.employees[0]?.EmployeeID ?? ''));

  // Site form
  const [sCode, setSCode] = useState('');
  const [sName, setSName] = useState('');
  const [sProject, setSProject] = useState(String(projects[0]?.ProjectID ?? ''));
  const [sRegion, setSRegion] = useState('');
  const [sCity, setSCity] = useState('');
  const [sSup, setSSup] = useState(String(db.employees[0]?.EmployeeID ?? ''));

  // Work cycle form
  const [cEmp, setCEmp] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [cProj, setCProj] = useState(String(projects[0]?.ProjectID ?? ''));
  const [cSite, setCSite] = useState(String(sites[0]?.SiteID ?? ''));
  const [cWStart, setCWStart] = useState(today);
  const [cWEnd, setCWEnd] = useState('');
  const [cRStart, setCRStart] = useState('');
  const [cREnd, setCREnd] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Lab move form
  const [lEmp, setLEmp] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [lName, setLName] = useState('');
  const [lProj, setLProj] = useState(String(projects[0]?.ProjectID ?? ''));
  const [lSite, setLSite] = useState(String(sites[0]?.SiteID ?? ''));
  const [lEntry, setLEntry] = useState(today);
  const [lType, setLType] = useState<LabMove['MoveType']>('دخول');
  const [lReason, setLReason] = useState('');

  const empName = (id: number | null) =>
    id ? db.employees.find((e) => e.EmployeeID === id)?.FullName ?? '—' : '—';
  const projName = (id: number | null) =>
    id ? projects.find((p) => p.ProjectID === id)?.ProjectName ?? '—' : '—';
  const siteName = (id: number | null) =>
    id ? sites.find((s) => s.SiteID === id)?.SiteName ?? '—' : '—';

  const insideCount = labMoves.filter((m) => m.Status === 'مفتوح' && !m.ExitDate).length;
  const exitedCount = labMoves.filter((m) => m.Status === 'مغلق' || Boolean(m.ExitDate)).length;
  const totalLabDays = labMoves.reduce((s, m) => s + computeLabMoveDays(m).days, 0);
  const totalBudget = projects.reduce((s, p) => s + (p.ApprovedBudget || 0), 0);
  const totalSpent = projects.reduce((s, p) => s + (p.ActualSpent || 0), 0);

  const cyclePreview = computeWorkCycleDays({
    WorkStartDate: cWStart,
    WorkEndDate: cWEnd,
    RestStartDate: cRStart,
    RestEndDate: cREnd,
  });
  const cycleConflicts = findOverlappingWorkCycles(cycles, {
    CycleCode: '',
    EmployeeID: Number(cEmp),
    ProjectID: cProj ? Number(cProj) : null,
    SiteID: cSite ? Number(cSite) : null,
    WorkStartDate: cWStart,
    WorkEndDate: cWEnd,
    RestStartDate: cRStart,
    RestEndDate: cREnd,
    Status: 'مخطط',
    Notes: '',
  });
  const labConflict = findOpenLabMoveConflict(labMoves, Number(lEmp));

  const submitProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) {
      onNotify('error', 'يرجى إدخال اسم المشروع.');
      return;
    }
    onAddProject({
      ProjectName: pName.trim(),
      ClientName: pClient.trim(),
      MainLocation: pLoc.trim(),
      StartDate: pStart,
      EndDate: pEnd,
      ManagerID: pManager ? Number(pManager) : null,
      Status: 'نشط',
      ApprovedBudget: Number(pBudget) || 0,
      ActualSpent: 0,
      Notes: '',
    });
    setPName('');
    setPClient('');
    setPLoc('');
    setShowForm(false);
  };

  const submitSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) {
      onNotify('error', 'يرجى إدخال اسم الموقع.');
      return;
    }
    onAddSite({
      SiteCode: sCode.trim() || `SITE-${Date.now().toString().slice(-4)}`,
      SiteName: sName.trim(),
      ProjectID: sProject ? Number(sProject) : 0,
      Region: sRegion.trim(),
      City: sCity.trim(),
      Status: 'نشط',
      StartDate: today,
      EndDate: '',
      SupervisorID: sSup ? Number(sSup) : null,
      Notes: '',
    });
    setSCode('');
    setSName('');
    setShowForm(false);
  };

  const submitCycle = (e: React.FormEvent) => {
    e.preventDefault();
    if (cycleConflicts.length > 0) {
      onNotify('error', `تعارض في التواريخ مع الدورة ${cycleConflicts[0].CycleCode} لنفس الموظف.`);
      return;
    }
    onAddWorkCycle({
      EmployeeID: Number(cEmp),
      ProjectID: cProj ? Number(cProj) : null,
      SiteID: cSite ? Number(cSite) : null,
      WorkStartDate: cWStart,
      WorkEndDate: cWEnd,
      RestStartDate: cRStart,
      RestEndDate: cREnd,
      Status: 'قيد التنفيذ',
      Notes: cNotes.trim(),
    });
    setCNotes('');
    setShowForm(false);
  };

  const submitLab = (e: React.FormEvent) => {
    e.preventDefault();
    if (labConflict) {
      onNotify('error', `للموظف حركة معمل مفتوحة بالفعل (${labConflict.MoveCode}) — سجّل خروجاً أولاً.`);
      return;
    }
    onAddLabMove({
      EmployeeID: Number(lEmp),
      LabName: lName.trim(),
      ProjectID: lProj ? Number(lProj) : null,
      SiteID: lSite ? Number(lSite) : null,
      EntryDate: lEntry,
      ExitDate: '',
      MoveType: lType,
      Reason: lReason.trim(),
      Status: 'مفتوح',
      Notes: '',
    });
    setLReason('');
    setShowForm(false);
  };

  const statusTone = (status: string) => {
    if (status === 'نشط' || status === 'مفتوح' || status === 'قيد التنفيذ' || status === 'مكتمل') {
      return 'text-teal-800';
    }
    if (status === 'متوقف' || status === 'معلق' || status === 'مخطط') return 'text-amber-700';
    if (status === 'ملغى' || status === 'مغلق') return 'text-slate-500';
    return 'text-slate-700';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">المواقع والعمل الميداني</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            إدارة المواقع الميدانية ودورات العمل (عمل/راحة) وتحركات المعمل بالأيام.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md shrink-0"
          >
            <Plus className="w-4 h-4" />
            {tab === 'projects'
              ? 'مشروع جديد'
              : tab === 'sites'
                ? 'موقع جديد'
                : tab === 'cycles'
                  ? 'دورة عمل جديدة'
                  : 'تسجيل دخول معمل'}
          </button>
        )}
      </div>

      {/* Live Executive Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">المشاريع النشطة / الإجمالي</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {projects.filter((p) => p.Status === 'نشط').length}
            <span className="text-sm font-normal text-slate-400"> / {projects.length}</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">{sites.length} مواقع ميدانية مسجلة</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">الميزانية المعتمدة مقابل المصروف</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrency(totalSpent, cur)}
          </div>
          <div className="text-xs text-slate-500 mt-1">من أصل {formatCurrency(totalBudget, cur)}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">الدورات الميدانية النشطة</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {cycles.filter((c) => c.Status === 'قيد التنفيذ').length}
          </div>
          <div className="text-xs text-slate-500 mt-1">الراحة الدورية لا تُحتسب غياباً</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">الموجودون داخل المعمل حالياً</div>
          <div className="text-2xl font-bold text-teal-800 tabular-nums mt-1">{insideCount}</div>
          <div className="text-xs text-slate-500 mt-1">
            مغادرون: {exitedCount} · إجمالي {totalLabDays} يوم إقامة
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-md w-fit">
        {(
          [
            { id: 'sites', label: `المواقع (${sites.length})`, icon: MapPin },
            { id: 'cycles', label: `دورات العمل (${cycles.length})`, icon: CalendarRange },
            { id: 'lab', label: `تحركات المعمل (${labMoves.length})`, icon: FlaskConical },
            { id: 'projects', label: `نطاقات العمل / الميزانيات (${projects.length})`, icon: Building },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setShowForm(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <AdvancedFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث بالموقع، المشروع، الموظف، الرمز أو المعمل..."
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={
          tab === 'sites' ? filteredSites.length
            : tab === 'cycles' ? filteredCycles.length
              : tab === 'lab' ? filteredLabMoves.length
                : filteredProjects.length
        }
        onClear={() => {
          setSearchQuery('');
          setDeptFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
      />

      {/* Add Forms */}
      {showForm && tab === 'projects' && (
        <form onSubmit={submitProject} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">إضافة مشروع ميداني جديد</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              اسم المشروع *
              <input value={pName} onChange={(e) => setPName(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              العميل / الجهة
              <input value={pClient} onChange={(e) => setPClient(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              الموقع الرئيسي
              <input value={pLoc} onChange={(e) => setPLoc(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              مدير المشروع
              <select value={pManager} onChange={(e) => setPManager(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="">غير محدد</option>
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              الميزانية المعتمدة ({cur})
              <input type="number" value={pBudget} onChange={(e) => setPBudget(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              تاريخ البداية
              <input type="date" value={pStart} onChange={(e) => setPStart(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              تاريخ النهاية
              <input type="date" value={pEnd} onChange={(e) => setPEnd(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md">حفظ المشروع</button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md">إلغاء</button>
          </div>
        </form>
      )}

      {showForm && tab === 'sites' && (
        <form onSubmit={submitSite} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">إضافة موقع عمل ميداني</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="text-xs font-medium text-slate-700">
              رمز الموقع
              <input value={sCode} onChange={(e) => setSCode(e.target.value)} placeholder="SITE-DMM-01" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              اسم الموقع *
              <input value={sName} onChange={(e) => setSName(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              المشروع المرتبط *
              <select value={sProject} onChange={(e) => setSProject(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {projects.map((p) => (
                  <option key={p.ProjectID} value={p.ProjectID}>{p.ProjectCode} — {p.ProjectName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              المنطقة
              <input value={sRegion} onChange={(e) => setSRegion(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              المدينة
              <input value={sCity} onChange={(e) => setSCity(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              المسؤول عن الموقع
              <select value={sSup} onChange={(e) => setSSup(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="">غير محدد</option>
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md">حفظ الموقع</button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md">إلغاء</button>
          </div>
        </form>
      )}

      {showForm && tab === 'cycles' && (
        <form onSubmit={submitCycle} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">تسجيل دورة عمل ميدانية (عمل + راحة بالأيام)</h2>
            <span className="text-xs text-slate-600 tabular-nums">
              أيام العمل: <strong>{cyclePreview.workDays}</strong> · الراحة: <strong>{cyclePreview.restDays}</strong> · الإجمالي: <strong>{cyclePreview.totalDays} يوم</strong>
            </span>
          </div>
          {cycleConflicts.length > 0 && (
            <div className="flex items-center gap-2 p-3 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-md">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              تعارض: توجد دورة عمل أخرى متداخلة لنفس الموظف ({cycleConflicts[0].CycleCode}). عدّل التواريخ قبل الحفظ.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select value={cEmp} onChange={(e) => setCEmp(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              المشروع
              <select value={cProj} onChange={(e) => setCProj(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="">بدون مشروع</option>
                {projects.map((p) => (
                  <option key={p.ProjectID} value={p.ProjectID}>{p.ProjectName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              الموقع
              <select value={cSite} onChange={(e) => setCSite(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="">بدون موقع</option>
                {sites.map((s) => (
                  <option key={s.SiteID} value={s.SiteID}>{s.SiteName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              بداية العمل
              <input type="date" value={cWStart} onChange={(e) => setCWStart(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              نهاية العمل
              <input type="date" value={cWEnd} onChange={(e) => setCWEnd(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              بداية الراحة الدورية
              <input type="date" value={cRStart} onChange={(e) => setCRStart(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              نهاية الراحة الدورية
              <input type="date" value={cREnd} onChange={(e) => setCREnd(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700 sm:col-span-4">
              ملاحظات
              <input value={cNotes} onChange={(e) => setCNotes(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md">حفظ الدورة الميدانية</button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md">إلغاء</button>
          </div>
        </form>
      )}

      {showForm && tab === 'lab' && (
        <form onSubmit={submitLab} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">تسجيل حركة دخول معمل / مخيم ميداني</h2>
          {labConflict && (
            <div className="flex items-center gap-2 p-3 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-md">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              تنبيه: الموظف مسجل بالفعل داخل ({labConflict.LabName}) بالحركة {labConflict.MoveCode}. سجّل خروجه أولاً.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select value={lEmp} onChange={(e) => setLEmp(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              اسم المعمل / المخيم
              <input value={lName} onChange={(e) => setLName(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              تاريخ الدخول
              <input type="date" value={lEntry} onChange={(e) => setLEntry(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              المشروع
              <select value={lProj} onChange={(e) => setLProj(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="">بدون</option>
                {projects.map((p) => (
                  <option key={p.ProjectID} value={p.ProjectID}>{p.ProjectName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              نوع الحركة
              <select value={lType} onChange={(e) => setLType(e.target.value as LabMove['MoveType'])} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="دخول">دخول</option>
                <option value="تحويل">تحويل</option>
                <option value="فحص دوري">فحص دوري</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              الموقع
              <select value={lSite} onChange={(e) => setLSite(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="">بدون</option>
                {sites.map((s) => (
                  <option key={s.SiteID} value={s.SiteID}>{s.SiteName}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700 sm:col-span-3">
              سبب الحركة
              <input value={lReason} onChange={(e) => setLReason(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md">تسجيل الدخول</button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md">إلغاء</button>
          </div>
        </form>
      )}

      {/* PROJECTS TABLE */}
      {tab === 'projects' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">الرمز</th>
                  <th className="py-3 px-4 font-semibold">المشروع / العميل</th>
                  <th className="py-3 px-4 font-semibold">المدير</th>
                  <th className="py-3 px-4 font-semibold">الفترة</th>
                  <th className="py-3 px-4 font-semibold">الميزانية والتنفيذ</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProjects.map((p) => {
                  const bm = computeProjectBudgetMetrics(p);
                  return (
                    <tr key={p.ProjectID} className="hover:bg-slate-50">
                      <td className="py-3 px-4 mono-num text-xs font-semibold text-slate-700 whitespace-nowrap"><span dir="ltr" className="inline-block">{p.ProjectCode}</span></td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.ProjectName}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{p.ClientName || '—'} · {p.MainLocation || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{empName(p.ManagerID)}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span dir="ltr" className="mono-num">{p.StartDate}</span>{' '}
                        <span className="text-slate-400">إلى</span>{' '}
                        <span dir="ltr" className="mono-num">{p.EndDate || 'مفتوح'}</span>
                      </td>
                      <td className="py-3 px-4 min-w-[230px]">
                        <div className="flex justify-between text-xs tabular-nums mb-1 whitespace-nowrap gap-3">
                          <span className="font-semibold text-slate-900">{formatCurrency(p.ActualSpent, cur)}</span>
                          <span className={bm.isOverBudget ? 'text-red-700 font-semibold' : 'text-slate-500'}>{bm.utilizationPct}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${bm.isOverBudget ? 'bg-red-600' : 'bg-teal-700'}`}
                            style={{ width: `${Math.min(100, bm.utilizationPct)}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 tabular-nums flex flex-wrap gap-x-2">
                          <span className="whitespace-nowrap">المعتمد: {formatCurrency(p.ApprovedBudget, cur)}</span>
                          <span className="text-slate-300">·</span>
                          <span className="whitespace-nowrap">المتبقي: {formatCurrency(bm.remaining, cur)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {canEdit ? (
                          <select
                            aria-label={`حالة المشروع ${p.ProjectName}`}
                            value={p.Status}
                            onChange={(e) => onUpdateProject({ ...p, Status: e.target.value as ProjectStatus })}
                            className={`px-2 py-1 text-xs font-semibold border border-slate-200 rounded bg-white ${statusTone(p.Status)}`}
                          >
                            {PROJECT_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        ) : (
                          <span className={`text-xs font-semibold ${statusTone(p.Status)}`}>{p.Status}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteProject(p.ProjectID)}
                            aria-label={`حذف مشروع ${p.ProjectName}`}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SITES TABLE */}
      {tab === 'sites' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">الرمز</th>
                  <th className="py-3 px-4 font-semibold">اسم الموقع</th>
                  <th className="py-3 px-4 font-semibold">المشروع</th>
                  <th className="py-3 px-4 font-semibold">المنطقة / المدينة</th>
                  <th className="py-3 px-4 font-semibold">المسؤول</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSites.map((s) => (
                  <tr key={s.SiteID} className="hover:bg-slate-50">
                    <td className="py-3 px-4 mono-num text-xs font-semibold text-slate-700">{s.SiteCode}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{s.SiteName}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{projName(s.ProjectID)}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{s.Region} — {s.City}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{empName(s.SupervisorID)}</td>
                    <td className="py-3 px-4">
                      {canEdit ? (
                        <select
                          aria-label={`حالة الموقع ${s.SiteName}`}
                          value={s.Status}
                          onChange={(e) => onUpdateSiteStatus(s.SiteID, e.target.value as Site['Status'])}
                          className={`px-2 py-1 text-xs font-semibold border border-slate-200 rounded bg-white ${statusTone(s.Status)}`}
                        >
                          <option value="نشط">نشط</option>
                          <option value="معلق">معلق</option>
                          <option value="مغلق">مغلق</option>
                        </select>
                      ) : (
                        <span className={`text-xs font-semibold ${statusTone(s.Status)}`}>{s.Status}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteSite(s.SiteID)}
                          aria-label={`حذف موقع ${s.SiteName}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* WORK CYCLES TABLE */}
      {tab === 'cycles' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">رقم الدورة</th>
                  <th className="py-3 px-4 font-semibold">الموظف</th>
                  <th className="py-3 px-4 font-semibold">المشروع / الموقع</th>
                  <th className="py-3 px-4 font-semibold">فترة العمل</th>
                  <th className="py-3 px-4 font-semibold">فترة الراحة الدورية</th>
                  <th className="py-3 px-4 font-semibold text-center">الإجمالي (أيام)</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCycles.map((c) => {
                  const m = computeWorkCycleDays(c);
                  return (
                    <tr key={c.CycleID} className="hover:bg-slate-50">
                      <td className="py-3 px-4 mono-num text-xs font-semibold text-slate-700 whitespace-nowrap"><span dir="ltr" className="inline-block">{c.CycleCode}</span></td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{empName(c.EmployeeID)}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{projName(c.ProjectID)}</div>
                        <div className="text-slate-400">{siteName(c.SiteID)}</div>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div><span dir="ltr" className="mono-num">{c.WorkStartDate}</span> <span className="text-slate-400">إلى</span> <span dir="ltr" className="mono-num">{c.WorkEndDate}</span></div>
                        <div className="text-teal-800 font-semibold mt-0.5 tabular-nums">{m.workDays} يوم عمل</div>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div><span dir="ltr" className="mono-num">{c.RestStartDate || '—'}</span> <span className="text-slate-400">إلى</span> <span dir="ltr" className="mono-num">{c.RestEndDate || '—'}</span></div>
                        <div className="text-slate-600 mt-0.5 tabular-nums">{m.restDays} يوم راحة (مدفوعة)</div>
                      </td>
                      <td className="py-3 px-4 text-center font-bold tabular-nums text-slate-900">{m.totalDays}</td>
                      <td className="py-3 px-4">
                        {canEdit ? (
                          <select
                            aria-label={`حالة الدورة ${c.CycleCode}`}
                            value={c.Status}
                            onChange={(e) => onUpdateWorkCycleStatus(c.CycleID, e.target.value as WorkCycle['Status'])}
                            className={`px-2 py-1 text-xs font-semibold border border-slate-200 rounded bg-white ${statusTone(c.Status)}`}
                          >
                            <option value="مخطط">مخطط</option>
                            <option value="قيد التنفيذ">قيد التنفيذ</option>
                            <option value="مكتمل">مكتمل</option>
                            <option value="ملغى">ملغى</option>
                          </select>
                        ) : (
                          <span className={`text-xs font-semibold ${statusTone(c.Status)}`}>{c.Status}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteWorkCycle(c.CycleID)}
                            aria-label={`حذف دورة ${c.CycleCode}`}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            تُحتسب دورات العمل الميدانية بالأيام فقط (تاريخ النهاية − تاريخ البداية + 1) ولا تُخصم أيام الراحة الدورية كغياب.
          </div>
        </div>
      )}

      {/* LAB MOVES TABLE */}
      {tab === 'lab' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">الرمز</th>
                  <th className="py-3 px-4 font-semibold">الموظف</th>
                  <th className="py-3 px-4 font-semibold">المعمل / المخيم</th>
                  <th className="py-3 px-4 font-semibold">تاريخ الدخول</th>
                  <th className="py-3 px-4 font-semibold">تاريخ الخروج</th>
                  <th className="py-3 px-4 font-semibold text-center">أيام الإقامة</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLabMoves.map((m) => {
                  const info = computeLabMoveDays(m);
                  return (
                    <tr key={m.LabMoveID} className="hover:bg-slate-50">
                      <td className="py-3 px-4 mono-num text-xs font-semibold text-slate-700">{m.MoveCode}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{empName(m.EmployeeID)}</div>
                        <div className="text-xs text-slate-500">{m.Reason || m.MoveType}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <div>{m.LabName}</div>
                        <div className="text-slate-400">{projName(m.ProjectID)}</div>
                      </td>
                      <td className="py-3 px-4 text-xs"><span dir="ltr" className="mono-num">{m.EntryDate}</span></td>
                      <td className="py-3 px-4 text-xs">
                        {m.ExitDate ? (
                          <span dir="ltr" className="mono-num">{m.ExitDate}</span>
                        ) : (
                          <span className="text-amber-700 font-medium">موجود حالياً</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-bold tabular-nums text-slate-900">{info.days}</td>
                      <td className={`py-3 px-4 text-xs font-semibold ${statusTone(m.Status)}`}>
                        {m.Status === 'مفتوح' ? 'داخل المعمل' : 'مغادر'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          {m.Status === 'مفتوح' && canEdit && (
                            <button
                              type="button"
                              onClick={() => onCloseLabMove(m.LabMoveID, today)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              تسجيل خروج
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteLabMove(m.LabMoveID)}
                              aria-label={`حذف حركة ${m.MoveCode}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
