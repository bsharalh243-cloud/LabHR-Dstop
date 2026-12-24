import { useMemo, useState } from 'react';
import { BarChart3, CalendarClock, Download, FileSignature, Printer, Users } from 'lucide-react';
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
import type { HRDatabase } from '../types/hr';
import {
  daysBetween,
  exportRowsToCsv,
  formatCurrency,
  getEmployeeCompliance,
  getEmployeeFinancial,
  getEmployeeLeaveSummary,
  getExpiringComplianceItems,
} from '../utils/hrEngine';
import { computeComprehensiveAnalytics } from '../utils/analyticsAndDoctor';
import { HRLettersView } from './HRLettersView';
import { Employee360QueryView } from './Employee360QueryView';
import { AdvancedFilterBar } from './AdvancedFilterBar';
import { matchesDateOverlap, matchesDateRange, matchesDirectDept } from '../utils/filterHelpers';
import { ExpiryDirectoryPanel } from './ExpiryDirectoryPanel';

interface ReportsCenterViewProps {
  db: HRDatabase;
  onOpenEmployee: (employeeId: number) => void;
  onOpenLetterGenerator?: (employeeId?: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type ReportId =
  | 'executive_summary_360'
  | 'employees_master'
  | 'payroll_detail'
  | 'payroll_dept'
  | 'payroll_bank_wps'
  | 'projects_budget'
  | 'sites_directory'
  | 'work_cycles'
  | 'lab_movements'
  | 'attendance_detail'
  | 'leaves_balances'
  | 'holidays_calendar'
  | 'loans_status'
  | 'rewards_penalties'
  | 'care_records'
  | 'compliance_alerts'
  | 'assets_custody'
  | 'performance_training'
  | 'eos_history'
  | 'expenses_report'
  | 'assistance_report'
  | 'lab_gate_log'
  | 'visits_schedule'
  | 'debts_remittances'
  | 'employee_attachments'
  | 'audit_trail';

const REPORT_CATALOG: Array<{ id: ReportId; title: string; group: string; desc: string }> = [
  { id: 'executive_summary_360', title: 'التقرير التنفيذي الشامل 360°', group: 'القيادة والمؤشرات', desc: 'لقطة كاملة لجميع مؤشرات القوى العاملة والرواتب والمواقع والامتثال وجودة البيانات.' },
  { id: 'employees_master', title: 'السجل الشامل للموظفين (1:1)', group: 'الموظفون والهيكل', desc: 'دمج الجداول الثلاثة المقسمة مع الإدارات والوظائف والبيانات البنكية.' },
  { id: 'employee_attachments', title: 'تقرير مرفقات الموظفين المؤرشفة', group: 'الموظفون والهيكل', desc: 'حصر جميع الملفات والمرفقات المرفوعة لملفات الموظفين وتصنيفاتها وأحجامها.' },
  { id: 'payroll_detail', title: 'كشف مسير الرواتب التفصيلي', group: 'الرواتب والمالية', desc: 'تفصيل الأساسي والبدلات والمكافآت والاستقطاعات بالأيام والصافي لكل موظف.' },
  { id: 'payroll_dept', title: 'ملخص تكلفة الرواتب حسب الإدارات', group: 'الرواتب والمالية', desc: 'إجمالي الموظفين وتكلفة الرواتب والحصة المئوية ومؤشرات الانضباط والأداء.' },
  { id: 'payroll_bank_wps', title: 'كشف التحويل البنكي / حماية الأجور (WPS)', group: 'الرواتب والمالية', desc: 'ملف جاهز للصرف البنكي يتضمن البنك والآيبان وطريقة الدفع وصافي الراتب.' },
  { id: 'loans_status', title: 'تقرير السلف والأقساط المتبقية', group: 'الرواتب والمالية', desc: 'إجمالي السلف، المسدد، المتبقي، ونسبة التحصيل.' },
  { id: 'rewards_penalties', title: 'تقرير المكافآت والجزاءات', group: 'الرواتب والمالية', desc: 'مقارنة شاملة للمكافآت الممنوحة والخصومات الإدارية.' },
  { id: 'care_records', title: 'تقرير سجل الرعاية الاجتماعية والطبية', group: 'الرواتب والمالية', desc: 'سجل منفصل محاسبياً عن مسير الرواتب لتتبع الرعاية الطبية والضيافة.' },
  { id: 'assistance_report', title: 'تقرير المساعدات المالية والعينية', group: 'الرواتب والمالية', desc: 'حصر جميع المساعدات المصروفة والمعتمدة للموظفين والمستفيدين.' },
  { id: 'expenses_report', title: 'تقرير المصروفات والنفقات', group: 'المصروفات والمديونيات', desc: 'تفصيل النفقات والمصروفات التشغيلية حسب الفئة وطريقة الدفع والحالة.' },
  { id: 'debts_remittances', title: 'تقرير المديونيات والحوالات', group: 'المصروفات والمديونيات', desc: 'متابعة الديون (لنا / علينا) والدفعات المسددة والحوالات الصادرة والواردة.' },
  { id: 'projects_budget', title: 'تقرير نطاقات العمل والميزانيات', group: 'المواقع والميدان', desc: 'مقارنة الميزانية المعتمدة بالمصروف الفعلي والمتبقي.' },
  { id: 'sites_directory', title: 'تقرير مواقع العمل الميدانية', group: 'المواقع والميدان', desc: 'دليل المواقع الميدانية والمناطق والمشرفين.' },
  { id: 'work_cycles', title: 'تقرير دورات العمل والراحة الدورية', group: 'المواقع والميدان', desc: 'احتساب أيام العمل الفعلي والراحة الدورية المدفوعة بدون خصم غياب.' },
  { id: 'lab_movements', title: 'تقرير تحركات المعمل ومدة الإقامة', group: 'المواقع والميدان', desc: 'تتبع إقامة الموظفين في المعامل والمخيمات الميدانية بالأيام.' },
  { id: 'lab_gate_log', title: 'تقرير الدخول والخروج من وإلى المعمل', group: 'المواقع والميدان', desc: 'سجل البوابة التفصيلي للموظفين والزوار والمقاولين والمركبات والوردية.' },
  { id: 'attendance_detail', title: 'تقرير الحضور والورديات والتأخير', group: 'الحضور والإجازات', desc: 'سجل الحضور التفصيلي ومعدلات الانضباط والورديتين النهارية والليلية.' },
  { id: 'leaves_balances', title: 'تقرير أرصدة وطلبات الإجازات', group: 'الحضور والإجازات', desc: 'المستحق السنوي والمستهلك المدفوع وغير المدفوع والمتبقي لكل موظف.' },
  { id: 'visits_schedule', title: 'تقرير جدولة الزيارات والإجازات', group: 'الحضور والإجازات', desc: 'الجدول الزمني الموحد للزيارات المجدولة والإجازات والعطلات الرسمية.' },
  { id: 'holidays_calendar', title: 'تقرير تقويم العطلات الرسمية', group: 'الحضور والإجازات', desc: 'العطلات الوطنية والخاصة ونطاق تطبيقها.' },
  { id: 'performance_training', title: 'تقرير تقييم الأداء والتدريب', group: 'الأداء والتطوير', desc: 'نتائج التقييمات الدورية مع ساعات التدريب والشهادات.' },
  { id: 'eos_history', title: 'تقرير تسويات نهاية الخدمة', group: 'الأداء والتطوير', desc: 'المستحقات المحسوبة وبدل الإجازات وخصومات السلف.' },
  { id: 'compliance_alerts', title: 'تقرير الوثائق والصلاحية والتنبيهات', group: 'الامتثال والحوكمة', desc: 'الهويات والتأمين الصحي والرخص المنتهية أو القريبة من الانتهاء.' },
  { id: 'assets_custody', title: 'تقرير العهد والأصول المسلمة', group: 'الامتثال والحوكمة', desc: 'حصر العهد المستلمة والمرتجعة وتحت الصيانة لإخلاء الطرف.' },
  { id: 'audit_trail', title: 'تقرير سجل التدقيق والتغييرات', group: 'الامتثال والحوكمة', desc: 'توثيق كامل لحركات الإضافة والتعديل والحذف والاعتماد.' },
];

const CHART_COLORS = ['#0f766e', '#0f172a', '#0284c7', '#d97706', '#dc2626', '#64748b'];

function inclusiveDays(a?: string, b?: string): number {
  if (!a || !b) return 0;
  const diff = daysBetween(a, b);
  return diff >= 0 ? diff + 1 : 0;
}

export function ReportsCenterView({ db, onOpenEmployee, onOpenLetterGenerator, onNotify }: ReportsCenterViewProps) {
  const [centerMode, setCenterMode] = useState<'reports' | 'dossier360' | 'letters' | 'expiry'>('reports');
  const [selectedReport, setSelectedReport] = useState<ReportId>('executive_summary_360');
  const [selectedGroup, setSelectedGroup] = useState<string>('الكل');
  const [deptFilter, setDeptFilter] = useState('all');
  const [requestTypeFilter, setRequestTypeFilter] = useState<'all' | 'leave' | 'permission'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showChart, setShowChart] = useState(true);

  const cur = db.settings.Currency;
  const analytics = useMemo(() => computeComprehensiveAnalytics(db), [db]);
  const meta = REPORT_CATALOG.find((r) => r.id === selectedReport) ?? REPORT_CATALOG[0];

  const groups = useMemo(
    () => ['الكل', ...Array.from(new Set(REPORT_CATALOG.map((r) => r.group)))],
    []
  );
  const filteredCatalog = useMemo(
    () => (selectedGroup === 'الكل' ? REPORT_CATALOG : REPORT_CATALOG.filter((r) => r.group === selectedGroup)),
    [selectedGroup]
  );

  const getEmp = (id: number) => db.employees.find((e) => e.EmployeeID === id);
  const getDept = (id?: number) => db.departments.find((d) => d.DepartmentID === id)?.DepartmentName ?? '—';
  const getPos = (id?: number) => db.positions.find((p) => p.PositionID === id)?.PositionName ?? '—';
  const getProj = (id?: number | null) =>
    id ? (db.projects ?? []).find((p) => p.ProjectID === id)?.ProjectName ?? '—' : '—';
  const getSite = (id?: number | null) =>
    id ? (db.sites ?? []).find((s) => s.SiteID === id)?.SiteName ?? '—' : '—';

  const reportData = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const matchesDept = (empId?: number) => {
      if (deptFilter === 'all') return true;
      const emp = empId !== undefined ? getEmp(empId) : undefined;
      return String(emp?.DepartmentID) === deptFilter;
    };
    const matchesSearch = (cells: Array<string | number>) => {
      if (!q) return true;
      return cells.some((c) => String(c).toLowerCase().includes(q));
    };

    let headers: string[] = [];
    let rows: Array<{ key: string; employeeId?: number; cells: Array<string | number> }> = [];
    let summary: Array<{ label: string; value: string }> = [];

    if (selectedReport === 'executive_summary_360') {
      headers = ['المحور', 'المؤشر التنفيذي', 'القيمة الحالية', 'ملاحظة تحليلية'];
      rows = [
        { key: 'ex-1', cells: ['القوى العاملة', 'الموظفون النشطون', analytics.activeEmployees, `من إجمالي ${analytics.totalEmployees} سجل موظف`] },
        { key: 'ex-2', cells: ['الهيكل', 'الإدارات / الوظائف', `${db.departments.length} / ${db.positions.length}`, `${analytics.probationCount} تحت التجربة · ${analytics.terminatedCount} منتهي`] },
        { key: 'ex-3', cells: ['الرواتب', 'إجمالي صافي المسير', formatCurrency(analytics.totalNetPayroll, cur), `المتوسط: ${formatCurrency(analytics.avgNetSalary, cur)} · الوسيط: ${formatCurrency(analytics.medianNetSalary, cur)}`] },
        { key: 'ex-4', cells: ['الرواتب', 'الأساسي / البدلات / الاستقطاعات', `${formatCurrency(analytics.totalBasicSalary, cur)} / ${formatCurrency(analytics.totalAllowances, cur)}`, `الاستقطاعات: ${formatCurrency(analytics.totalDeductions, cur)}`] },
        { key: 'ex-5', cells: ['الالتزام الشهري', 'الرواتب + الرعاية', formatCurrency(analytics.totalMonthlyLiability, cur), `الرعاية منفصلة محاسبياً: ${formatCurrency(analytics.careTotalAmount, cur)}`] },
        { key: 'ex-6', cells: ['المشاريع', 'الميزانية المعتمدة مقابل المصروف', `${formatCurrency(analytics.projectsSpentTotal, cur)} / ${formatCurrency(analytics.projectsBudgetTotal, cur)}`, `نسبة التنفيذ: ${analytics.projectsUtilizationPct}% · تجاوزات: ${analytics.projectsOverBudgetCount}`] },
        { key: 'ex-7', cells: ['الميدان', 'المواقع ودورات العمل', `${analytics.sitesCount} مواقع / ${analytics.activeWorkCyclesCount} دورات نشطة`, `${analytics.totalCycleWorkDays} يوم عمل · ${analytics.totalCycleRestDays} يوم راحة`] },
        { key: 'ex-8', cells: ['المعمل', 'المتواجدون داخل المعمل حالياً', analytics.labInsideNow, `مغادرون: ${analytics.labExitedCount} · إجمالي إقامة: ${analytics.totalLabStayDays} يوم`] },
        { key: 'ex-9', cells: ['الحضور', 'معدل الالتزام بالدوام', `${analytics.punctualityRate}%`, `أيام حالة التأخر: ${analytics.totalLateDays}`] },
        { key: 'ex-10', cells: ['الإجازات', 'طلبات معلقة / أيام معتمدة', `${analytics.pendingLeavesCount + analytics.pendingPermissionsCount} معلقة`, `${analytics.totalApprovedLeaveDays} يوم إجازة معتمد · ${analytics.holidaysTotal} عطلات رسمية`] },
        { key: 'ex-11', cells: ['السلف والعهد', 'رصيد السلف المتبقي', formatCurrency(analytics.loansRemaining, cur), `تحصيل: ${analytics.loansCollectionRate}% · عهد قيد الاستخدام: ${analytics.assetsInCustody}`] },
        { key: 'ex-12', cells: ['الأداء والتدريب', 'متوسط التقييم وساعات التدريب', `${analytics.avgAppraisalScore}/100`, `${analytics.totalTrainingHours} ساعة · ${analytics.completedTrainingCount} مكتملة`] },
        { key: 'ex-13', cells: ['الامتثال والعقود', 'جاهزية الوثائق والعقود', `${analytics.complianceReadinessPct}%`, `عقود سارية: ${analytics.contractsActiveCount} · منتهية الصلاحية: ${analytics.complianceExpiredCount}`] },
        { key: 'ex-14', cells: ['الحوكمة', 'مؤشر جودة وسلامة البيانات', `${analytics.dataHealthScore}%`, 'مطابقة تقسيم 1:1 والقرارات الأربعة المعتمدة'] },
      ].filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'الالتزام الشهري الإجمالي', value: formatCurrency(analytics.totalMonthlyLiability, cur) },
        { label: 'تنفيذ ميزانيات المشاريع', value: `${analytics.projectsUtilizationPct}%` },
        { label: 'جودة وسلامة البيانات', value: `${analytics.dataHealthScore}%` },
      ];
    } else if (selectedReport === 'employees_master') {
      headers = ['الرمز', 'الاسم الكامل', 'الإدارة', 'الوظيفة', 'الحالة', 'نوع التوظيف', 'الجوال', 'تاريخ التعيين', 'الأساسي', 'البنك'];
      rows = db.employees
        .filter((e) => matchesDept(e.EmployeeID) && matchesDateRange(e.HireDate, dateFrom, dateTo))
        .map((e) => {
          const fin = getEmployeeFinancial(db, e.EmployeeID);
          return {
            key: `e-${e.EmployeeID}`,
            employeeId: e.EmployeeID,
            cells: [
              e.EmployeeCode,
              e.FullName,
              getDept(e.DepartmentID),
              getPos(e.PositionID),
              e.Status,
              e.EmploymentType,
              e.Mobile,
              e.HireDate,
              formatCurrency(fin.BasicSalary, cur),
              fin.BankName || '—',
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'عدد السجلات', value: String(rows.length) },
        { label: 'الموظفون النشطون', value: String(analytics.activeEmployees) },
        { label: 'نطاق الأساسي', value: `${formatCurrency(analytics.minBasicSalary, cur)} – ${formatCurrency(analytics.maxBasicSalary, cur)}` },
      ];
    } else if (selectedReport === 'payroll_detail') {
      const month = db.settings.ActivePayrollMonth;
      const items = db.payroll.filter((p) => p.PayrollMonth === month && matchesDept(p.EmployeeID));
      headers = ['الرمز', 'الموظف', 'الإدارة', 'الأساسي', 'البدلات', 'المكافآت', 'أيام الغياب', 'الاستقطاعات', 'السلف', 'الصافي', 'الحالة'];
      rows = items
        .map((p) => {
          const e = getEmp(p.EmployeeID);
          return {
            key: `p-${p.PayrollDetailID}`,
            employeeId: p.EmployeeID,
            cells: [
              e?.EmployeeCode ?? '',
              e?.FullName ?? '',
              getDept(e?.DepartmentID),
              formatCurrency(p.BasicSalary, cur),
              formatCurrency(p.TotalAllowances, cur),
              formatCurrency(p.BonusesAmount, cur),
              p.AbsenceDays,
              formatCurrency(p.TotalDeductions, cur),
              formatCurrency(p.LoanInstallment, cur),
              formatCurrency(p.NetSalary, cur),
              p.Status,
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي الأساسي', value: formatCurrency(analytics.totalBasicSalary, cur) },
        { label: 'إجمالي الاستقطاعات', value: formatCurrency(analytics.totalDeductions, cur) },
        { label: 'صافي المسير', value: formatCurrency(analytics.totalNetPayroll, cur) },
      ];
    } else if (selectedReport === 'payroll_dept') {
      headers = ['الرمز', 'الإدارة', 'الموظفون', 'الأساسي', 'الصافي', 'الحصة %', 'المتوسط', 'الالتزام %', 'تأخير', 'غياب', 'التقييم'];
      rows = analytics.byDepartment
        .filter((d) => deptFilter === 'all' || String(d.departmentId) === deptFilter)
        .map((d) => ({
          key: `d-${d.departmentId}`,
          cells: [
            d.code,
            d.name,
            d.headcount,
            formatCurrency(d.basicSum, cur),
            formatCurrency(d.netSum, cur),
            `${d.sharePct}%`,
            formatCurrency(d.avgSalary, cur),
            `${d.attendanceRate}%`,
            `${d.lateMinutes} د`,
            d.absenceDays,
            d.avgScore > 0 ? `${d.avgScore}/100` : '—',
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'عدد الإدارات', value: String(rows.length) },
        { label: 'إجمالي الصافي', value: formatCurrency(analytics.totalNetPayroll, cur) },
        { label: 'الوسيط الصافي', value: formatCurrency(analytics.medianNetSalary, cur) },
      ];
    } else if (selectedReport === 'payroll_bank_wps') {
      const month = db.settings.ActivePayrollMonth;
      headers = ['الرمز', 'الموظف', 'رقم الهوية', 'البنك', 'الآيبان', 'طريقة الدفع', 'الصافي', 'الحالة'];
      rows = db.payroll
        .filter((p) => p.PayrollMonth === month && matchesDept(p.EmployeeID))
        .map((p) => {
          const e = getEmp(p.EmployeeID);
          const fin = getEmployeeFinancial(db, p.EmployeeID);
          return {
            key: `wps-${p.PayrollDetailID}`,
            employeeId: p.EmployeeID,
            cells: [
              e?.EmployeeCode ?? '',
              e?.FullName ?? '',
              e?.NationalID ?? '—',
              fin.BankName || '—',
              fin.IBAN || '—',
              fin.PaymentMethod,
              formatCurrency(p.NetSalary, cur),
              p.Status,
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'عدد التحويلات', value: String(rows.length) },
        { label: 'إجمالي الصرف البنكي', value: formatCurrency(analytics.totalNetPayroll, cur) },
        { label: 'شهر الحماية (WPS)', value: month },
      ];
    } else if (selectedReport === 'projects_budget') {
      headers = ['الرمز', 'المشروع', 'العميل', 'المدير', 'المعتمد', 'المصروف', 'المتبقي', 'نسبة التنفيذ', 'الحالة'];
      rows = (db.projects ?? [])
        .map((p) => {
          const rem = (p.ApprovedBudget || 0) - (p.ActualSpent || 0);
          const pct = p.ApprovedBudget > 0 ? Math.round((p.ActualSpent / p.ApprovedBudget) * 1000) / 10 : 0;
          return {
            key: `prj-${p.ProjectID}`,
            cells: [
              p.ProjectCode,
              p.ProjectName,
              p.ClientName || '—',
              p.ManagerID ? getEmp(p.ManagerID)?.FullName ?? '—' : '—',
              formatCurrency(p.ApprovedBudget, cur),
              formatCurrency(p.ActualSpent, cur),
              formatCurrency(rem, cur),
              `${pct}%`,
              p.Status,
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'الميزانية المعتمدة', value: formatCurrency(analytics.projectsBudgetTotal, cur) },
        { label: 'المصروف الفعلي', value: formatCurrency(analytics.projectsSpentTotal, cur) },
        { label: 'نسبة التنفيذ الإجمالية', value: `${analytics.projectsUtilizationPct}%` },
      ];
    } else if (selectedReport === 'sites_directory') {
      headers = ['رمز الموقع', 'اسم الموقع', 'المشروع المرتبط', 'المنطقة', 'المدينة', 'المشرف', 'الحالة'];
      rows = (db.sites ?? [])
        .map((s) => ({
          key: `st-${s.SiteID}`,
          cells: [
            s.SiteCode,
            s.SiteName,
            getProj(s.ProjectID),
            s.Region,
            s.City,
            s.SupervisorID ? getEmp(s.SupervisorID)?.FullName ?? '—' : '—',
            s.Status,
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي المواقع', value: String(analytics.sitesCount) },
        { label: 'المشاريع المرتبطة', value: String(analytics.projectsTotal) },
        { label: 'مواقع نشطة', value: String((db.sites ?? []).filter((s) => s.Status === 'نشط').length) },
      ];
    } else if (selectedReport === 'work_cycles') {
      headers = ['الدورة', 'الموظف', 'المشروع', 'الموقع', 'بداية العمل', 'نهاية العمل', 'أيام عمل', 'أيام راحة', 'الإجمالي', 'الحالة'];
      rows = (db.workCycles ?? [])
        .filter((c) => matchesDept(c.EmployeeID) && matchesDateOverlap(c.WorkStartDate, c.RestEndDate || c.WorkEndDate, dateFrom, dateTo))
        .map((c) => {
          const wd = inclusiveDays(c.WorkStartDate, c.WorkEndDate);
          const rd = inclusiveDays(c.RestStartDate, c.RestEndDate);
          return {
            key: `cyc-${c.CycleID}`,
            employeeId: c.EmployeeID,
            cells: [
              c.CycleCode,
              getEmp(c.EmployeeID)?.FullName ?? '—',
              getProj(c.ProjectID),
              getSite(c.SiteID),
              c.WorkStartDate,
              c.WorkEndDate,
              wd,
              rd,
              wd + rd,
              c.Status,
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'الدورات النشطة', value: String(analytics.activeWorkCyclesCount) },
        { label: 'إجمالي أيام العمل', value: `${analytics.totalCycleWorkDays} يوم` },
        { label: 'إجمالي أيام الراحة', value: `${analytics.totalCycleRestDays} يوم` },
      ];
    } else if (selectedReport === 'lab_movements') {
      const todayStr = new Date().toISOString().slice(0, 10);
      headers = ['الرمز', 'الموظف', 'المعمل / المخيم', 'المشروع', 'الدخول', 'الخروج', 'أيام الإقامة', 'النوع', 'الحالة'];
      rows = (db.labMoves ?? [])
        .filter((m) => matchesDept(m.EmployeeID) && matchesDateOverlap(m.EntryDate, m.ExitDate || todayStr, dateFrom, dateTo))
        .map((m) => ({
          key: `lab-${m.LabMoveID}`,
          employeeId: m.EmployeeID,
          cells: [
            m.MoveCode,
            getEmp(m.EmployeeID)?.FullName ?? '—',
            m.LabName,
            getProj(m.ProjectID),
            m.EntryDate,
            m.ExitDate || 'موجود حالياً',
            inclusiveDays(m.EntryDate, m.ExitDate || todayStr),
            m.MoveType,
            m.Status,
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'داخل المعمل الآن', value: String(analytics.labInsideNow) },
        { label: 'مغادرون', value: String(analytics.labExitedCount) },
        { label: 'إجمالي أيام الإقامة', value: `${analytics.totalLabStayDays} يوم` },
      ];
    } else if (selectedReport === 'attendance_detail') {
      headers = ['التاريخ', 'الموظف', 'الإدارة', 'الوردية', 'الحضور', 'الانصراف', 'الحالة', 'المصدر'];
      const filteredAtt = db.attendance.filter((a) => matchesDept(a.EmployeeID) && matchesDateRange(a.AttendanceDate, dateFrom, dateTo));
      rows = filteredAtt
        .map((a) => {
          const e = getEmp(a.EmployeeID);
          const sh = db.shifts.find((s) => s.ShiftID === a.ShiftID);
          return {
            key: `a-${a.AttendanceID}`,
            employeeId: a.EmployeeID,
            cells: [
              a.AttendanceDate,
              e?.FullName ?? '',
              getDept(e?.DepartmentID),
              sh?.ShiftName ?? '—',
              a.CheckIn || '—',
              a.CheckOut || '—',
              a.Status,
              a.Source,
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'عدد السجلات', value: String(filteredAtt.length) },
        { label: 'معدل الالتزام', value: `${analytics.punctualityRate}%` },
        { label: 'أيام حالة التأخر', value: `${filteredAtt.filter((a) => a.Status === 'متأخر').length} يوم` },
      ];
    } else if (selectedReport === 'leaves_balances') {
      headers = ['الرمز', 'الموظف', 'الإدارة', 'الاستحقاق السنوي', 'مستهلك مدفوع', 'مستهلك بدون راتب', 'قيد الانتظار', 'المتبقي المدفوع'];
      rows = db.employees
        .filter((e) => e.IsActive && matchesDept(e.EmployeeID))
        .map((e) => {
          const ls = getEmployeeLeaveSummary(db, e.EmployeeID);
          return {
            key: `lv-${e.EmployeeID}`,
            employeeId: e.EmployeeID,
            cells: [
              e.EmployeeCode,
              e.FullName,
              getDept(e.DepartmentID),
              ls.entitlement,
              ls.usedPaidDays,
              ls.usedUnpaidDays,
              ls.pendingDays,
              ls.remainingPaidDays,
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي الطلبات', value: String(analytics.totalLeavesCount) },
        { label: 'الأيام المعتمدة', value: String(analytics.totalApprovedLeaveDays) },
        { label: 'بانتظار الاعتماد', value: String(analytics.pendingLeavesCount) },
      ];
    } else if (selectedReport === 'holidays_calendar') {
      headers = ['التاريخ', 'العطلة / المناسبة', 'النوع', 'نطاق التطبيق', 'ملاحظات'];
      rows = (db.holidays ?? [])
        .filter((h) => matchesDateRange(h.HolidayDate, dateFrom, dateTo))
        .map((h) => ({
          key: `hol-${h.HolidayID}`,
          cells: [
            h.HolidayDate,
            h.HolidayName,
            h.HolidayType,
            h.AppliesToAll ? 'جميع الموظفين والمشاريع' : getProj(h.ProjectID),
            h.Notes || '—',
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي العطلات', value: String(rows.length) },
        { label: 'عطلات عامة للجميع', value: String((db.holidays ?? []).filter((h) => h.AppliesToAll).length) },
        { label: 'خاصة بمشروع', value: String((db.holidays ?? []).filter((h) => !h.AppliesToAll).length) },
      ];
    } else if (selectedReport === 'loans_status') {
      headers = ['#', 'الموظف', 'الإدارة', 'الإجمالي', 'الأقساط', 'القسط الشهري', 'المسدد', 'المتبقي', 'شهر البدء', 'الحالة'];
      rows = db.loans
        .filter((l) => matchesDept(l.EmployeeID))
        .map((l) => {
          const e = getEmp(l.EmployeeID);
          return {
            key: `ln-${l.LoanID}`,
            employeeId: l.EmployeeID,
            cells: [
              l.LoanID,
              e?.FullName ?? '',
              getDept(e?.DepartmentID),
              formatCurrency(l.TotalAmount, cur),
              l.InstallmentsCount,
              formatCurrency(l.MonthlyInstallment, cur),
              formatCurrency(l.PaidAmount, cur),
              formatCurrency(Math.max(0, l.TotalAmount - l.PaidAmount), cur),
              l.StartMonth,
              l.Status,
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي المصروف', value: formatCurrency(analytics.loansIssued, cur) },
        { label: 'المتبقي للتحصيل', value: formatCurrency(analytics.loansRemaining, cur) },
        { label: 'نسبة التحصيل', value: `${analytics.loansCollectionRate}%` },
      ];
    } else if (selectedReport === 'rewards_penalties') {
      headers = ['النوع', 'التاريخ', 'الشهر', 'الموظف', 'الإدارة', 'البند', 'المبلغ', 'السبب'];
      const bRows = db.bonuses
        .filter((b) => matchesDept(b.EmployeeID))
        .map((b) => {
          const e = getEmp(b.EmployeeID);
          return {
            key: `b-${b.BonusID}`,
            employeeId: b.EmployeeID,
            cells: ['مكافأة', b.DateIssued, b.Month, e?.FullName ?? '', getDept(e?.DepartmentID), b.BonusType, formatCurrency(b.Amount, cur), b.Reason || '—'],
          };
        });
      const pRows = db.penalties
        .filter((p) => matchesDept(p.EmployeeID))
        .map((p) => {
          const e = getEmp(p.EmployeeID);
          return {
            key: `pn-${p.PenaltyID}`,
            employeeId: p.EmployeeID,
            cells: ['جزاء', p.DateIssued, p.Month, e?.FullName ?? '', getDept(e?.DepartmentID), p.PenaltyType, formatCurrency(p.Amount, cur), p.Reason || '—'],
          };
        });
      rows = [...bRows, ...pRows].filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي المكافآت', value: formatCurrency(analytics.totalBonuses, cur) },
        { label: 'إجمالي الجزاءات', value: formatCurrency(analytics.totalPenalties, cur) },
        { label: 'الصافي', value: formatCurrency(analytics.totalBonuses - analytics.totalPenalties, cur) },
      ];
    } else if (selectedReport === 'care_records') {
      headers = ['المرجع', 'التاريخ', 'الموظف', 'النوع', 'المستفيد', 'مقدم الخدمة', 'المبلغ', 'الحالة', 'ملاحظات'];
      rows = (db.careRecords ?? [])
        .filter((c) => !c.EmployeeID || matchesDept(c.EmployeeID))
        .map((c) => ({
          key: `cr-${c.CareID}`,
          employeeId: c.EmployeeID ?? undefined,
          cells: [
            c.CareCode,
            c.CareDate,
            c.EmployeeID ? getEmp(c.EmployeeID)?.FullName ?? '—' : 'عام',
            c.CareType,
            c.Beneficiary || '—',
            c.Provider || '—',
            formatCurrency(c.Amount, cur),
            c.Status,
            c.Notes || '—',
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'عدد السجلات', value: String(analytics.careRecordsCount) },
        { label: 'إجمالي الرعاية', value: formatCurrency(analytics.careTotalAmount, cur) },
        { label: 'حساب منفصل', value: 'خارج مسير الرواتب' },
      ];
    } else if (selectedReport === 'compliance_alerts') {
      const todayIsoStr = new Date().toISOString().slice(0, 10);
      const alerts = getExpiringComplianceItems(db, todayIsoStr, db.settings.ComplianceAlertDays);
      headers = ['الرمز', 'الموظف', 'الإدارة', 'البند', 'تاريخ الانتهاء', 'الأيام المتبقية', 'الأولوية', 'رقم التأمين'];
      rows = alerts
        .filter((a) => matchesDept(a.employeeId))
        .map((a) => {
          const e = getEmp(a.employeeId);
          const fin = getEmployeeFinancial(db, a.employeeId);
          const comp = getEmployeeCompliance(db, a.employeeId);
          return {
            key: a.id,
            employeeId: a.employeeId,
            cells: [
              a.employeeCode,
              a.employeeName,
              getDept(e?.DepartmentID),
              a.category,
              a.expiryDate,
              a.daysRemaining,
              a.severity,
              fin.HealthInsuranceNo || comp.ProfessionalLicenseNo || '—',
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'جاهزية الامتثال', value: `${analytics.complianceReadinessPct}%` },
        { label: 'منتهية الصلاحية', value: String(analytics.complianceExpiredCount) },
        { label: 'إجمالي التنبيهات', value: String(analytics.complianceAlertsTotal) },
      ];
    } else if (selectedReport === 'assets_custody') {
      headers = ['#', 'الموظف', 'الإدارة', 'الأصل', 'الرقم التسلسلي', 'الفئة', 'تاريخ التسليم', 'الإرجاع', 'الحالة'];
      rows = db.assets
        .filter((a) => matchesDept(a.EmployeeID))
        .map((a) => {
          const e = getEmp(a.EmployeeID);
          return {
            key: `as-${a.AssetID}`,
            employeeId: a.EmployeeID,
            cells: [a.AssetID, e?.FullName ?? '', getDept(e?.DepartmentID), a.AssetName, a.SerialNo || '—', a.Category, a.HandoverDate, a.ReturnDate || '—', a.Status],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'قيد العهدة', value: String(analytics.assetsInCustody) },
        { label: 'مرتجعة', value: String(analytics.assetsReturned) },
        { label: 'تحت الصيانة', value: String(analytics.assetsMaintenance) },
      ];
    } else if (selectedReport === 'performance_training') {
      headers = ['النوع', 'الموظف', 'الإدارة', 'الفترة / الدورة', 'الجهة / المراجع', 'الدرجة / الساعات', 'التقدير / الحالة'];
      const apRows = db.appraisals
        .filter((ap) => matchesDept(ap.EmployeeID))
        .map((ap) => {
          const e = getEmp(ap.EmployeeID);
          return {
            key: `ap-${ap.AppraisalID}`,
            employeeId: ap.EmployeeID,
            cells: ['تقييم', e?.FullName ?? '', getDept(e?.DepartmentID), ap.Period, ap.ReviewerName, `${ap.Score}/100`, ap.Rating],
          };
        });
      const trRows = db.training
        .filter((tr) => matchesDept(tr.EmployeeID))
        .map((tr) => {
          const e = getEmp(tr.EmployeeID);
          return {
            key: `tr-${tr.TrainingID}`,
            employeeId: tr.EmployeeID,
            cells: ['تدريب', e?.FullName ?? '', getDept(e?.DepartmentID), tr.CourseTitle, tr.Provider, `${tr.Hours} س`, tr.Status],
          };
        });
      rows = [...apRows, ...trRows].filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'متوسط التقييم', value: `${analytics.avgAppraisalScore}/100` },
        { label: 'ساعات التدريب', value: `${analytics.totalTrainingHours} س` },
        { label: 'الدورات المكتملة', value: String(analytics.completedTrainingCount) },
      ];
    } else if (selectedReport === 'eos_history') {
      headers = ['#', 'الموظف', 'تاريخ الإنهاء', 'السبب', 'سنوات الخدمة', 'مكافأة الخدمة', 'تعويض الإجازة', 'خصم السلف', 'الصافي'];
      rows = db.terminations
        .filter((t) => matchesDept(t.EmployeeID))
        .map((t) => {
          const e = getEmp(t.EmployeeID);
          return {
            key: `eos-${t.TerminationID}`,
            employeeId: t.EmployeeID,
            cells: [
              t.TerminationID,
              e?.FullName ?? '',
              t.TerminationDate,
              t.Reason,
              t.YearsOfService,
              formatCurrency(t.EOSAmount, cur),
              formatCurrency(t.LeaveCompensation, cur),
              formatCurrency(t.PendingLoansDeduction, cur),
              formatCurrency(t.FinalSettlement, cur),
            ],
          };
        })
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'عدد التسويات', value: String(db.terminations.length) },
        {
          label: 'إجمالي التسويات',
          value: formatCurrency(db.terminations.reduce((s, t) => s + t.FinalSettlement, 0), cur),
        },
        { label: 'متوسط التسوية', value: formatCurrency(db.terminations.length > 0 ? db.terminations.reduce((s, t) => s + t.FinalSettlement, 0) / db.terminations.length : 0, cur) },
      ];
    } else if (selectedReport === 'expenses_report') {
      const list = (db.expenses ?? []).filter(
        (x) => matchesDirectDept(x.DepartmentID, deptFilter) && matchesDateRange(x.ExpenseDate, dateFrom, dateTo)
      );
      headers = ['المرجع', 'التاريخ', 'الوصف', 'الفئة', 'المستفيد', 'طريقة الدفع', 'المبلغ', 'الحالة'];
      rows = list
        .map((x) => ({
          key: `exp-${x.ExpenseID}`,
          cells: [x.ExpenseCode, x.ExpenseDate, x.Description, x.Category || '—', x.Beneficiary || '—', x.PaymentMethod || '—', formatCurrency(x.Amount, cur), x.Status],
        }))
        .filter((r) => matchesSearch(r.cells));
      const total = list.reduce((s, x) => s + (x.Amount || 0), 0);
      const paid = list.filter((x) => x.Status === 'مدفوع').reduce((s, x) => s + (x.Amount || 0), 0);
      summary = [
        { label: 'عدد المصروفات', value: String(list.length) },
        { label: 'إجمالي المصروفات', value: formatCurrency(total, cur) },
        { label: 'المدفوع فعلياً', value: formatCurrency(paid, cur) },
      ];
    } else if (selectedReport === 'assistance_report') {
      const list = (db.assistanceRecords ?? []).filter(
        (a) => (deptFilter === 'all' || (a.EmployeeID !== null && matchesDept(a.EmployeeID))) && matchesDateRange(a.AssistanceDate, dateFrom, dateTo)
      );
      headers = ['المرجع', 'التاريخ', 'المستلم', 'الموظف المرتبط', 'نوع المساعدة', 'المبلغ', 'المعتمد', 'الحالة'];
      rows = list
        .map((a) => ({
          key: `ast-${a.AssistanceID}`,
          employeeId: a.EmployeeID ?? undefined,
          cells: [
            a.AssistanceCode,
            a.AssistanceDate,
            a.RecipientName,
            a.EmployeeID ? getEmp(a.EmployeeID)?.FullName ?? '—' : '—',
            a.AssistanceType || '—',
            formatCurrency(a.Amount, cur),
            a.ApprovedBy || '—',
            a.Status,
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      const total = list.reduce((s, a) => s + (a.Amount || 0), 0);
      summary = [
        { label: 'عدد المساعدات', value: String(list.length) },
        { label: 'إجمالي المساعدات', value: formatCurrency(total, cur) },
        { label: 'المصروف', value: formatCurrency(list.filter((a) => a.Status === 'مصروف').reduce((s, a) => s + (a.Amount || 0), 0), cur) },
      ];
    } else if (selectedReport === 'lab_gate_log') {
      const list = (db.labEntryExitLogs ?? []).filter(
        (g) => (deptFilter === 'all' || (g.EmployeeID !== null && matchesDept(g.EmployeeID))) && matchesDateRange(g.LogDate, dateFrom, dateTo)
      );
      headers = ['المرجع', 'التاريخ', 'الوقت', 'الحركة', 'الشخص', 'الصفة', 'البوابة/المعمل', 'الوردية', 'الغرض', 'المركبة', 'المسؤول'];
      rows = list
        .map((g) => ({
          key: `gt-${g.EntryExitID}`,
          employeeId: g.EmployeeID ?? undefined,
          cells: [
            g.LogCode,
            g.LogDate,
            g.LogTime || '—',
            g.Direction,
            g.PersonName,
            g.PersonType,
            g.GateOrLab || '—',
            g.ShiftType || '—',
            g.Purpose || '—',
            g.VehiclePlate || '—',
            g.RecordedBy || '—',
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي الحركات', value: String(list.length) },
        { label: 'حركات الدخول', value: String(list.filter((g) => g.Direction === 'دخول').length) },
        { label: 'حركات الخروج', value: String(list.filter((g) => g.Direction === 'خروج').length) },
      ];
    } else if (selectedReport === 'visits_schedule') {
      const visits = (db.scheduledVisits ?? []).filter(
        (v) => (deptFilter === 'all' || (v.HostEmployeeID !== null && matchesDept(v.HostEmployeeID))) && matchesDateRange(v.VisitDate, dateFrom, dateTo)
      );
      const filteredLeaves = db.leaveRequests.filter(
        (l) => matchesDept(l.EmployeeID) && matchesDateOverlap(l.StartDate, l.EndDate, dateFrom, dateTo)
      );
      const filteredPerms = (db.permissions ?? []).filter(
        (p) => matchesDept(p.EmployeeID) && matchesDateRange(p.PermissionDate, dateFrom, dateTo)
      );
      headers = ['النوع', 'التاريخ', 'العنوان / الاسم', 'الجهة / التفاصيل', 'الوقت / المدة', 'المسؤول', 'الحالة'];
      const vRows = requestTypeFilter === 'all'
        ? visits.map((v) => ({
            key: `vis-${v.VisitID}`,
            cells: ['زيارة', v.VisitDate, v.VisitorName, v.Organization || v.Purpose || '—', v.StartTime ? `${v.StartTime}${v.EndTime ? ` - ${v.EndTime}` : ''}` : '—', v.HostEmployeeID ? getEmp(v.HostEmployeeID)?.FullName ?? '—' : '—', v.Status],
          }))
        : [];
      const lRows = requestTypeFilter === 'all' || requestTypeFilter === 'leave'
        ? filteredLeaves.map((l) => ({
            key: `lvs-${l.LeaveID}`,
            employeeId: l.EmployeeID,
            cells: ['إجازة', l.StartDate, getEmp(l.EmployeeID)?.FullName ?? '—', l.Reason || '—', `${l.DaysCount} يوم`, l.ApprovedBy || '—', l.Status],
          }))
        : [];
      const pRows = requestTypeFilter === 'all' || requestTypeFilter === 'permission'
        ? filteredPerms.map((p) => ({
            key: `prm-${p.PermissionID}`,
            employeeId: p.EmployeeID,
            cells: ['مأذونية', p.PermissionDate, getEmp(p.EmployeeID)?.FullName ?? '—', `${p.PermissionType}${p.Reason ? ` — ${p.Reason}` : ''}`, p.FromTime ? `${p.FromTime}-${p.ToTime}` : '—', '—', p.Status],
          }))
        : [];
      rows = [...vRows, ...lRows, ...pRows].filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'الزيارات المجدولة', value: String(vRows.length) },
        { label: 'طلبات الإجازات', value: String(lRows.length) },
        { label: 'المأذونيات', value: String(pRows.length) },
      ];
    } else if (selectedReport === 'debts_remittances') {
      const debts = (db.debts ?? []).filter(
        (d) => (deptFilter === 'all' || (d.EmployeeID !== null && matchesDept(d.EmployeeID))) && matchesDateRange(d.CreatedDate || d.DueDate, dateFrom, dateTo)
      );
      const rems = (db.remittances ?? []).filter(
        (rm) => (deptFilter === 'all' || (rm.EmployeeID !== null && matchesDept(rm.EmployeeID))) && matchesDateRange(rm.RemittanceDate, dateFrom, dateTo)
      );
      headers = ['النوع', 'المرجع', 'التاريخ', 'الطرف', 'الاتجاه / الفئة', 'المبلغ', 'المسدد', 'المتبقي', 'الحالة'];
      const dRows = debts.map((d) => ({
        key: `dbt-${d.DebtID}`,
        cells: [
          'مديونية',
          d.DebtCode,
          d.DueDate || d.CreatedDate || '—',
          d.PartyName,
          d.Direction,
          formatCurrency(d.TotalAmount, cur),
          formatCurrency(d.PaidAmount, cur),
          formatCurrency(Math.max(0, d.TotalAmount - d.PaidAmount), cur),
          d.Status,
        ],
      }));
      const rRows = rems.map((rm) => ({
        key: `rem-${rm.RemittanceID}`,
        cells: [
          'حوالة',
          rm.RemittanceCode,
          rm.RemittanceDate,
          rm.Direction === 'صادرة' ? rm.RecipientName || rm.SenderName : rm.SenderName || rm.RecipientName,
          `${rm.Direction} (${rm.Channel || '—'})`,
          formatCurrency(rm.Amount, rm.Currency || cur),
          '—',
          '—',
          rm.Status,
        ],
      }));
      rows = [...dRows, ...rRows].filter((r) => matchesSearch(r.cells));
      const remOwed = debts.filter((d) => d.Direction === 'علينا').reduce((s, d) => s + Math.max(0, d.TotalAmount - d.PaidAmount), 0);
      const remDue = debts.filter((d) => d.Direction === 'لنا').reduce((s, d) => s + Math.max(0, d.TotalAmount - d.PaidAmount), 0);
      summary = [
        { label: 'متبقي لنا', value: formatCurrency(remDue, cur) },
        { label: 'متبقي علينا', value: formatCurrency(remOwed, cur) },
        { label: 'عدد الحوالات', value: String(rems.length) },
      ];
    } else if (selectedReport === 'employee_attachments') {
      const list = (db.attachments ?? []).filter((a) => matchesDept(a.EmployeeID) && matchesDateRange(a.UploadedAt, dateFrom, dateTo));
      headers = ['الرقم', 'الموظف', 'عنوان المرفق', 'التصنيف', 'اسم الملف', 'تاريخ الرفع', 'الحجم (كيلوبايت)'];
      rows = list
        .map((a) => ({
          key: `att-${a.AttachmentID}`,
          employeeId: a.EmployeeID,
          cells: [
            a.AttachmentID,
            getEmp(a.EmployeeID)?.FullName ?? '—',
            a.Title,
            a.Category || '—',
            a.FileName,
            a.UploadedAt,
            Math.max(1, Math.round((a.SizeBytes || 0) / 1024)),
          ],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [
        { label: 'إجمالي المرفقات', value: String(list.length) },
        { label: 'الحجم الإجمالي (ك.ب)', value: String(Math.round(list.reduce((s, a) => s + (a.SizeBytes || 0), 0) / 1024)) },
        { label: 'الموظفون بمرفقات', value: String(new Set(list.map((a) => a.EmployeeID)).size) },
      ];
    } else if (selectedReport === 'audit_trail') {
      headers = ['#', 'الوقت', 'المستخدم', 'الإجراء', 'الجدول', 'المرجع', 'التفاصيل'];
      rows = db.auditLog
        .filter((l) => matchesDateRange(l.Timestamp, dateFrom, dateTo))
        .map((l) => ({
          key: `au-${l.AuditID}`,
          cells: [l.AuditID, l.Timestamp, l.UserName, l.Action, l.EntityTable, l.RecordRef, l.Details],
        }))
        .filter((r) => matchesSearch(r.cells));
      summary = [{ label: 'إجمالي الحركات المسجلة', value: String(rows.length) }];
    }

    return { headers, rows, summary };
  }, [analytics, cur, db, deptFilter, requestTypeFilter, dateFrom, dateTo, searchTerm, selectedReport]);

  const handleExport = () => {
    exportRowsToCsv(
      `report_${selectedReport}_${db.settings.ActivePayrollMonth}.csv`,
      reportData.headers,
      reportData.rows.map((r) => r.cells)
    );
    onNotify('success', `تم تصدير تقرير "${meta.title}" بصيغة CSV.`);
  };

  const renderEmbeddedChart = () => {
    if (!showChart) return null;

    if (selectedReport === 'executive_summary_360') {
      return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-5 border-b border-slate-200 bg-slate-50/40">
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-800 mb-2">توزيع صافي الرواتب حسب الإدارة</div>
            <div className="h-[200px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.byDepartment}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: unknown) => formatCurrency(Number(v) || 0, cur)} />
                  <Bar dataKey="netSum" name="الصافي" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-800 mb-2">ميزانية المشاريع مقابل المصروف الفعلي</div>
            <div className="h-[200px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.projectBudgetSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: unknown) => formatCurrency(Number(v) || 0, cur)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="budget" name="المعتمد" fill="#0f172a" radius={[3, 3, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="spent" name="المصروف" fill="#0f766e" radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'payroll_dept' || selectedReport === 'payroll_detail' || selectedReport === 'payroll_bank_wps') {
      return (
        <div className="p-5 border-b border-slate-200 bg-slate-50/40">
          <div className="text-xs font-semibold text-slate-800 mb-2">تحليل بياني للرواتب حسب الإدارة</div>
          <div className="h-[210px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byDepartment}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: unknown) => formatCurrency(Number(v) || 0, cur)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="basicSum" name="الأساسي" fill="#0f172a" radius={[3, 3, 0, 0]} maxBarSize={30} />
                <Bar dataKey="netSum" name="الصافي" fill="#0f766e" radius={[3, 3, 0, 0]} maxBarSize={30} />
                <Bar dataKey="deductionsSum" name="الاستقطاعات" fill="#dc2626" radius={[3, 3, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      );
    }

    if (selectedReport === 'projects_budget') {
      return (
        <div className="p-5 border-b border-slate-200 bg-slate-50/40">
          <div className="text-xs font-semibold text-slate-800 mb-2">الميزانية المعتمدة مقابل المصروف الفعلي</div>
          <div className="h-[210px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.projectBudgetSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: unknown) => formatCurrency(Number(v) || 0, cur)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="budget" name="المعتمد" fill="#0f172a" radius={[3, 3, 0, 0]} maxBarSize={34} />
                <Bar dataKey="spent" name="المصروف" fill="#0f766e" radius={[3, 3, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      );
    }

    if (selectedReport === 'attendance_detail') {
      return (
        <div className="p-5 border-b border-slate-200 bg-slate-50/40">
          <div className="text-xs font-semibold text-slate-800 mb-2">اتجاه الحضور اليومي</div>
          <div className="h-[200px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.attendanceTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="shortDate" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="onTime" name="حاضر" stackId="a" fill="#0f766e" maxBarSize={34} />
                <Bar dataKey="late" name="متأخر" stackId="a" fill="#d97706" maxBarSize={34} />
                <Bar dataKey="absent" name="غائب" stackId="a" fill="#dc2626" maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      );
    }

    if (selectedReport === 'leaves_balances' || selectedReport === 'care_records' || selectedReport === 'performance_training' || selectedReport === 'employees_master') {
      const data =
        selectedReport === 'leaves_balances'
          ? analytics.leavesByType
          : selectedReport === 'care_records'
            ? analytics.careByType
            : selectedReport === 'performance_training'
              ? analytics.ratingsDistribution
              : analytics.byNationality;
      const title =
        selectedReport === 'leaves_balances'
          ? 'توزيع أيام الإجازات حسب النوع'
          : selectedReport === 'care_records'
            ? 'توزيع مصروفات الرعاية حسب الفئة'
            : selectedReport === 'performance_training'
              ? 'توزيع تقديرات الأداء'
              : 'توزيع الموظفين النشطين حسب الجنسية';
      if (data.length === 0) return null;
      return (
        <div className="p-5 border-b border-slate-200 bg-slate-50/40">
          <div className="text-xs font-semibold text-slate-800 mb-2">{title}</div>
          <div className="h-[190px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                  {data.map((entry, idx) => (
                    <Cell key={entry.name} fill={entry.color ?? CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {centerMode === 'reports'
              ? 'مركز التقارير والإحصائيات الشامل'
              : centerMode === 'dossier360'
                ? 'الاستعلام والتقرير الشامل للموظف والموظفين (360°)'
                : 'منشئ الخطابات والشهادات الرسمية'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {centerMode === 'reports'
              ? `${REPORT_CATALOG.length} تقريراً تنفيذياً وتشغيلياً مع رسوم بيانية تفاعلية جاهزة للفلترة والطباعة والتصدير بصيغة CSV / Excel.`
              : centerMode === 'dossier360'
                ? 'استعلام وتقرير شامل 360° يجمع كل بيانات وارتباطات الموظف الواحد أو جميع الموظفين عبر كافة وحدات النظام والمحاسبة والتدقيق.'
                : 'إصدار وطباعة شهادات الراتب وخطابات التعريف بالعمل وشهادات الخبرة والتثبيت وإخلاء الطرف بترويسة الشركة الرسمية.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => setCenterMode('reports')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                centerMode === 'reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              التقارير ({REPORT_CATALOG.length})
            </button>
            <button
              type="button"
              onClick={() => setCenterMode('dossier360')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded whitespace-nowrap ${
                centerMode === 'dossier360' ? 'bg-teal-700 text-white shadow-sm' : 'text-teal-800 hover:bg-teal-50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              استعلام وملف 360° (موظف / الكل)
            </button>
            <button
              type="button"
              onClick={() => setCenterMode('letters')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                centerMode === 'letters' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <FileSignature className="w-3.5 h-3.5" />
              الخطابات والشهادات الرسمية
            </button>
            <button
              type="button"
              onClick={() => setCenterMode('expiry')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                centerMode === 'expiry' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              دليل تجديد الوثائق والعقود
            </button>
          </div>
          {centerMode === 'reports' && (
            <>
              <button
                type="button"
                onClick={() => setShowChart((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border rounded-md whitespace-nowrap ${
                  showChart ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                {showChart ? 'إخفاء الرسم البياني' : 'إظهار الرسم البياني'}
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                تصدير CSV / Excel
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                طباعة التقرير
              </button>
            </>
          )}
        </div>
      </div>

      {centerMode === 'letters' ? (
        <HRLettersView db={db} />
      ) : centerMode === 'expiry' ? (
        <ExpiryDirectoryPanel db={db} onGenerateLetter={onOpenLetterGenerator} />
      ) : centerMode === 'dossier360' ? (
        <Employee360QueryView
          db={db}
          onOpenEmployee={onOpenEmployee}
          onNotify={onNotify}
        />
      ) : (
        <>

      {/* Group filter tabs */}
      <div className="flex flex-wrap items-center gap-1.5 no-print">
        {groups.map((grp) => (
          <button
            key={grp}
            type="button"
            onClick={() => setSelectedGroup(grp)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              selectedGroup === grp
                ? 'bg-teal-700 border-teal-700 text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {grp}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-5 items-start">
        {/* Report Selector Sidebar */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden no-print">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
            قائمة التقارير ({filteredCatalog.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredCatalog.map((r) => {
              const active = r.id === selectedReport;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedReport(r.id)}
                  className={`w-full px-4 py-3 text-right transition-colors ${
                    active ? 'bg-teal-50 text-teal-900' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold leading-snug">{r.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{r.group}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Printable Report Canvas */}
        <div className="min-w-0 space-y-4">
          {/* Filters */}
          <div className="no-print">
            <AdvancedFilterBar
              searchQuery={searchTerm}
              onSearchChange={setSearchTerm}
              searchPlaceholder="بحث داخل التقرير..."
              departments={db.departments}
              departmentId={deptFilter}
              onDepartmentChange={setDeptFilter}
              requestType={selectedReport === 'visits_schedule' ? requestTypeFilter : undefined}
              onRequestTypeChange={
                selectedReport === 'visits_schedule'
                  ? (v) => setRequestTypeFilter(v as 'all' | 'leave' | 'permission')
                  : undefined
              }
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              resultCount={reportData.rows.length}
              onClear={() => {
                setSearchTerm('');
                setDeptFilter('all');
                setRequestTypeFilter('all');
                setDateFrom('');
                setDateTo('');
              }}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {/* Official Report Header */}
            <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {db.settings.CompanyName}
                  {db.settings.CommercialReg ? ` · س.ت: ${db.settings.CommercialReg}` : ''}
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">{meta.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{meta.desc}</p>
              </div>
              <div className="text-xs text-slate-500 sm:text-left tabular-nums">
                <div>شهر المسير: <span className="mono-num text-slate-800">{db.settings.ActivePayrollMonth}</span></div>
                <div className="mt-0.5">عدد الصفوف: <strong className="text-slate-800">{reportData.rows.length}</strong></div>
              </div>
            </div>

            {/* Summary KPI Strip */}
            {reportData.summary.length > 0 && (
              <div
                className={`grid grid-cols-1 border-b border-slate-200 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 ${
                  reportData.summary.length >= 3
                    ? 'sm:grid-cols-3'
                    : reportData.summary.length === 2
                      ? 'sm:grid-cols-2'
                      : 'sm:grid-cols-1'
                }`}
              >
                {reportData.summary.map((s) => (
                  <div key={s.label} className="px-5 py-3.5">
                    <div className="text-[11px] font-medium text-slate-500">{s.label}</div>
                    <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{s.value}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Embedded Live Chart */}
            {renderEmbeddedChart()}

            {/* Table */}
            <div className="overflow-x-auto">
              {reportData.rows.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  لا توجد بيانات مطابقة لمعايير البحث أو التصفية الحالية.
                </div>
              ) : (
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      {reportData.headers.map((h) => (
                        <th key={h} className="py-2.5 px-2.5 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportData.rows.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => row.employeeId && onOpenEmployee(row.employeeId)}
                        className={row.employeeId ? 'hover:bg-teal-50/40 cursor-pointer' : 'hover:bg-slate-50/60'}
                      >
                        {row.cells.map((cell, idx) => (
                          <td key={idx} className="py-2.5 px-2.5 text-slate-800 whitespace-nowrap tabular-nums">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Print Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500 flex items-center justify-between gap-4">
              <span>{db.settings.ReportFooterText || db.settings.CompanyName || 'نظام شؤون أفراد المعمل'}</span>
              <span className="mono-num">{new Date().toISOString().slice(0, 10)}</span>
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
