import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Hash,
  History,
  Info,
  Layers,
  MinusCircle,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  UserCog,
  Wrench,
  Zap,
} from 'lucide-react';
import type {
  HRDatabase,
  NavSectionId,
  NumberSeriesItem,
  RecoverySnapshot,
  SystemSettings,
  SystemUser,
  UserRole,
} from '../types/hr';
import {
  BulkActionsPanel,
  DeductionsPanel,
  LeaveEntitlementsPanel,
  MasterCatalogsPanel,
  type MasterControlHandlers,
} from './MasterControlView';
import { runDataDoctor } from '../utils/analyticsAndDoctor';
import {
  ROLE_DESCRIPTIONS,
  ROLE_PERMISSIONS,
  getActiveUser,
  validateEmployeeImportCsv,
  type ImportStagingRow,
} from '../utils/fieldOpsAndGovernance';
import { exportRowsToCsv } from '../utils/hrEngine';
import { exportFullAccessWorkbook } from '../utils/excelWorkbook';
import {
  deleteAutoBackupSnapshot,
  readAutoBackups,
  saveAutoBackupSnapshot,
  type AutoBackupSnapshot,
} from '../utils/autoBackup';
import type { AccessBridgeStatus } from '../utils/accessBridge';
import { AccessDatabasePanel } from './AccessDatabasePanel';
import { DataHealthWizardPanel } from './DataHealthWizardPanel';
import type { DataHealthIssue } from '../utils/operationsSuite';

interface SettingsAuditViewProps {
  db: HRDatabase;
  snapshots: RecoverySnapshot[];
  canAdmin?: boolean;
  onUpdateSettings: (next: SystemSettings) => void;
  onApplyDoctorFix: (issueId: string) => void;
  onAutoFixWizardIssue?: (issue: DataHealthIssue) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onOpenEmployee: (employeeId: number) => void;
  onNavigate: (nav: NavSectionId) => void;
  onExportBackup: () => void;
  onImportBackup: (data: HRDatabase) => void;
  onResetSeed: () => void;
  onUpdateNumberSeries?: (series: NumberSeriesItem) => void;
  onAddUser?: (user: Omit<SystemUser, 'UserID' | 'LastLogin'>) => void;
  onUpdateUser?: (user: SystemUser) => void;
  onSwitchActiveUser?: (userId: number) => void;
  onImportEmployeesBatch?: (rows: ImportStagingRow[]) => void;
  masterControl?: MasterControlHandlers;
  accessStatus?: AccessBridgeStatus;
  accessSaving?: boolean;
  onRefreshAccessStatus?: () => Promise<void>;
  onForceSaveToAccess?: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type SettingsTab =
  | 'general'
  | 'catalogs'
  | 'deductions'
  | 'leave_days'
  | 'bulk'
  | 'formulas'
  | 'users'
  | 'numbering'
  | 'import'
  | 'doctor'
  | 'audit';

export function SettingsAuditView({
  db,
  snapshots,
  canAdmin = true,
  onUpdateSettings,
  onApplyDoctorFix,
  onAutoFixWizardIssue,
  onRestoreSnapshot,
  onOpenEmployee,
  onNavigate,
  onExportBackup,
  onImportBackup,
  onResetSeed,
  onUpdateNumberSeries,
  onAddUser,
  onUpdateUser,
  onSwitchActiveUser,
  onImportEmployeesBatch,
  masterControl,
  accessStatus,
  accessSaving = false,
  onRefreshAccessStatus,
  onForceSaveToAccess,
  onNotify,
}: SettingsAuditViewProps) {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [form, setForm] = useState<SystemSettings>({
    ...db.settings,
    TableDensity: db.settings.TableDensity ?? 'comfortable',
    AccentTheme: db.settings.AccentTheme ?? 'teal',
    FlexibleEntryMode: db.settings.FlexibleEntryMode ?? true,
    ConfirmBeforeDelete: db.settings.ConfirmBeforeDelete ?? true,
  });
  const logoFileRef = useRef<HTMLInputElement>(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [autoBackups, setAutoBackups] = useState<AutoBackupSnapshot[]>(() => readAutoBackups());
  useEffect(() => {
    const refresh = () => setAutoBackups(readAutoBackups());
    window.addEventListener('labhr:system-metadata-changed', refresh);
    return () => window.removeEventListener('labhr:system-metadata-changed', refresh);
  }, []);
  const accessDbSizeKb = Math.max(0, accessStatus?.dbSizeKb || 0);
  const accessDbCapacityKb = 2 * 1024 * 1024;
  const accessDbUsagePct = Math.min(100, Math.round((accessDbSizeKb / accessDbCapacityKb) * 100));
  const fileRef = useRef<HTMLInputElement>(null);
  const csvFileRef = useRef<HTMLInputElement>(null);

  // Governance: New User state
  const [newUserName, setNewUserName] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('مراقب (قراءة فقط)');

  // CSV Import staging state
  const [csvText, setCsvText] = useState('');
  const [stagedImport, setStagedImport] = useState<{
    rows: ImportStagingRow[];
    summary: { total: number; valid: number; warning: number; error: number };
  } | null>(null);

  const activeUser = getActiveUser(db);
  const users = db.users ?? [];
  const numberSeries = db.numberSeries ?? [];

  useEffect(() => {
    setForm((prev) => ({ ...prev, ...db.settings }));
  }, [db.settings]);

  const issues = useMemo(() => runDataDoctor(db), [db]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return db.auditLog;
    return db.auditLog.filter(
      (a) =>
        a.Action.toLowerCase().includes(q) ||
        a.EntityTable.toLowerCase().includes(q) ||
        a.Details.toLowerCase().includes(q) ||
        a.UserName.toLowerCase().includes(q)
    );
  }, [auditSearch, db.auditLog]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(form);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result)) as HRDatabase | { data?: HRDatabase };
        const parsed = ('data' in raw && raw.data ? raw.data : raw) as HRDatabase;
        if (!parsed.employees || !parsed.departments || !parsed.employeeFinancial) {
          onNotify('error', 'ملف النسخة الاحتياطية غير صالح أو لا يطابق بنية النظام.');
          return;
        }
        onImportBackup(parsed);
      } catch {
        onNotify('error', 'تعذر قراءة ملف JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setCsvText(content);
      setStagedImport(validateEmployeeImportCsv(db, content));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleStageCsv = () => {
    if (!csvText.trim()) {
      onNotify('error', 'الرجاء لصق محتوى CSV أو اختيار ملف أولاً.');
      return;
    }
    const result = validateEmployeeImportCsv(db, csvText);
    setStagedImport(result);
    onNotify('info', `تم فحص ${result.summary.total} صف: ${result.summary.valid} سليم، ${result.summary.warning} تنبيه، ${result.summary.error} خطأ.`);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('error', 'يرجى اختيار ملف صورة صالح (PNG / JPG / SVG / WebP).');
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify('error', 'حجم الشعار كبير جداً؛ يرجى اختيار صورة أقل من 2 ميجابايت.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const next = { ...form, CompanyLogo: dataUrl };
      setForm(next);
      onUpdateSettings(next);
      onNotify('success', 'تم رفع شعار الشركة وحفظه محلياً بنجاح.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    exportRowsToCsv(
      'LabHR_Employees_Import_Template.csv',
      ['EmployeeCode', 'FullName', 'NationalID', 'Nationality', 'Gender', 'Mobile', 'HireDate', 'DepartmentCode', 'PositionName', 'BasicSalary'],
      []
    );
    onNotify('success', 'تم تنزيل قالب استيراد الموظفين الفارغ (رؤوس الأعمدة فقط بدون بيانات تجريبية).');
  };

  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddUser || !newUserName.trim() || !newFullName.trim()) return;
    onAddUser({
      Username: newUserName.trim(),
      FullName: newFullName.trim(),
      Role: newRole,
      Status: 'نشط',
      Notes: '',
    });
    setNewUserName('');
    setNewFullName('');
  };

  const ROLES_LIST: UserRole[] = [
    'مدير النظام',
    'الإدارة العليا',
    'الموارد البشرية',
    'المالية',
    'مدير المشروع',
    'أمين العهدة',
    'مراقب (قراءة فقط)',
  ];

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'general', label: 'إعدادات الشركة', icon: SlidersHorizontal },
    ...(masterControl
      ? [
          { id: 'catalogs' as SettingsTab, label: 'الأنواع والقوائم المرجعية', icon: Layers },
          { id: 'deductions' as SettingsTab, label: `الخصومات المباشرة (${(db.deductions ?? []).length})`, icon: MinusCircle },
          { id: 'leave_days' as SettingsTab, label: 'مدد الإجازات لكل موظف', icon: CalendarDays },
          { id: 'bulk' as SettingsTab, label: 'العمليات الجماعية', icon: Zap },
        ]
      : []),
    { id: 'formulas', label: 'معادلات الرواتب', icon: Wrench },
    { id: 'users', label: `المستخدمون (${users.length})`, icon: UserCog },
    { id: 'numbering', label: `الترقيم الموحد (${numberSeries.length})`, icon: Hash },
    { id: 'import', label: 'استيراد CSV', icon: FileSpreadsheet },
    { id: 'doctor', label: `فحص البيانات (${issues.length})`, icon: ShieldCheck },
    { id: 'audit', label: `قاعدة البيانات والتدقيق (${snapshots.length})`, icon: History },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            مركز التحكم والإعدادات وفحص البيانات
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            تحكم كامل ببيانات الشركة، معاملات الرواتب ونهاية الخدمة، فحص وإصلاح الأخطاء تلقائياً، ونقاط الاستعادة الزمنية.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-1.5 flex flex-wrap items-center gap-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: General Company & UI Preferences */}
      {tab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSave} className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              هوية المنشأة وتخصيص النظام (<span className="mono-num text-sm font-normal text-slate-500">tblSettings</span>)
            </h2>

            {/* شعار الشركة المرفوع محلياً من الجهاز */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                {form.CompanyLogo ? (
                  <img src={form.CompanyLogo} alt="شعار الشركة" className="w-full h-full object-contain p-1" />
                ) : (
                  <span className="text-[11px] text-slate-400 text-center px-1">لا يوجد شعار</span>
                )}
              </div>
              <div className="flex-1 space-y-1.5">
                <div className="text-sm font-semibold text-slate-800">شعار الشركة / المعمل</div>
                <p className="text-xs text-slate-500">
                  يُرفع كصورة من جهازك ويُحفظ محلياً ليظهر في القائمة الجانبية وترويسة كافة التقارير والخطابات المطبوعة (حد أقصى 2MB).
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {form.CompanyLogo ? 'تغيير الشعار' : 'رفع شعار من الجهاز'}
                  </button>
                  {form.CompanyLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...form, CompanyLogo: '' };
                        setForm(next);
                        onUpdateSettings(next);
                        onNotify('info', 'تمت إزالة شعار الشركة.');
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-red-200 bg-white text-red-700 hover:bg-red-50 rounded-md"
                    >
                      إزالة الشعار
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="text-xs font-medium text-slate-700">
                اسم الشركة / المنشأة
                <input
                  type="text"
                  value={form.CompanyName}
                  onChange={(e) => setForm({ ...form, CompanyName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                الوصف الفرعي / النشاط
                <input
                  type="text"
                  value={form.CompanySubtitle ?? ''}
                  onChange={(e) => setForm({ ...form, CompanySubtitle: e.target.value })}
                  placeholder="مثال: إدارة شؤون الأفراد والرواتب"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                العملة الافتراضية
                <input
                  type="text"
                  value={form.Currency}
                  onChange={(e) => setForm({ ...form, Currency: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                رقم السجل التجاري (للتقارير)
                <input
                  type="text"
                  value={form.CommercialReg ?? ''}
                  onChange={(e) => setForm({ ...form, CommercialReg: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                الهاتف الرسمي
                <input
                  type="text"
                  value={form.CompanyPhone ?? ''}
                  onChange={(e) => setForm({ ...form, CompanyPhone: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                البريد الرسمي
                <input
                  type="text"
                  value={form.CompanyEmail ?? ''}
                  onChange={(e) => setForm({ ...form, CompanyEmail: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num"
                />
              </label>
              <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                العنوان (يظهر في ترويسة التقارير المطبوعة)
                <input
                  type="text"
                  value={form.CompanyAddress ?? ''}
                  onChange={(e) => setForm({ ...form, CompanyAddress: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                اسم المشرف المسجل في سجل التدقيق
                <input
                  type="text"
                  value={form.DefaultAdminName ?? ''}
                  onChange={(e) => setForm({ ...form, DefaultAdminName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                نص تذييل التقارير المطبوعة
                <input
                  type="text"
                  value={form.ReportFooterText ?? ''}
                  onChange={(e) => setForm({ ...form, ReportFooterText: e.target.value })}
                  placeholder="مثال: وثيقة داخلية سرية — إدارة الموارد البشرية"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                كثافة عرض الجداول
                <select
                  value={form.TableDensity ?? 'comfortable'}
                  onChange={(e) => setForm({ ...form, TableDensity: e.target.value as 'comfortable' | 'compact' })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="comfortable">مريح (قياسي)</option>
                  <option value="compact">مضغوط (لعرض أكبر عدد من السجلات)</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700">
                شهر المسير النشط
                <input
                  type="month"
                  value={form.ActivePayrollMonth}
                  onChange={(e) => setForm({ ...form, ActivePayrollMonth: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num"
                />
              </label>
              <div className="text-xs font-medium text-slate-700 sm:col-span-2">
                <span>سمة الألوان الأساسية للواجهة</span>
                <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'teal', label: 'الزيتي التنفيذي', swatch: 'bg-[#0f766e]' },
                      { id: 'navy', label: 'الأزرق الملكي', swatch: 'bg-[#1e3a8a]' },
                      { id: 'emerald', label: 'الزمردي السعودي', swatch: 'bg-[#047857]' },
                      { id: 'slate', label: 'الرمادي الفحمي', swatch: 'bg-[#334155]' },
                    ] as const
                  ).map((t) => {
                    const active = (form.AccentTheme ?? 'teal') === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setForm({ ...form, AccentTheme: t.id });
                          document.documentElement.dataset.theme = t.id;
                        }}
                        className={`flex items-center gap-2 px-3 py-2 rounded-md border text-xs font-medium transition-colors ${
                          active
                            ? 'border-slate-900 bg-slate-50 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${t.swatch}`} aria-hidden="true" />
                        <span className="truncate">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.FlexibleEntryMode ?? true}
                  onChange={(e) => setForm({ ...form, FlexibleEntryMode: e.target.checked })}
                  className="rounded border-slate-300 text-teal-700"
                />
                تفعيل وضع الإدخال المرن (مطابق للقرار 4 بدون قيود صلبة)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.ConfirmBeforeDelete ?? true}
                  onChange={(e) => setForm({ ...form, ConfirmBeforeDelete: e.target.checked })}
                  className="rounded border-slate-300 text-teal-700"
                />
                تنبيهات الحماية قبل حذف السجلات
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                حفظ وتطبيق فوراً
              </button>
            </div>
          </form>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">النسخ الاحتياطي داخل Access والتصدير</h2>
              <p className="text-xs text-slate-600 leading-relaxed mt-1">
                تُحفظ نقاط الاستعادة والبيانات المساندة داخل حالة قاعدة Access، مع نسخ تعافٍ دورية على القرص وبصمة تحقق (<span dir="ltr" className="mono-num">Checksum</span>).
              </p>
            </div>

            {/* Storage quota meter */}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">حجم ملف قاعدة Access</span>
                <span dir="ltr" className="mono-num font-bold text-slate-900">
                  {accessDbSizeKb.toFixed(1)} KB / 2048 MB
                </span>
              </div>
              <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${accessDbUsagePct > 80 ? 'bg-red-600' : accessDbUsagePct > 55 ? 'bg-amber-500' : 'bg-teal-700'}`}
                  style={{ width: `${accessDbUsagePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>النقاط المحفوظة: <strong className="tabular-nums text-slate-800">{autoBackups.length} / 15</strong></span>
                <span>{autoBackups[0] ? `آخر حفظ: ${new Date(autoBackups[0].createdAt).toLocaleTimeString('ar-SA')}` : 'لا توجد لقطات بعد'}</span>
              </div>
            </div>

            {/* Auto backup toggle & frequency */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
                <span>تفعيل النسخ الاحتياطي التلقائي</span>
                <input
                  type="checkbox"
                  checked={form.AutoBackupEnabled ?? true}
                  onChange={(e) => {
                    const next = { ...form, AutoBackupEnabled: e.target.checked };
                    setForm(next);
                    onUpdateSettings(next);
                  }}
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
                <span>دورية اللقطة التلقائية</span>
                <select
                  aria-label="دورية النسخ الاحتياطي التلقائي"
                  value={String(form.AutoBackupMinutes ?? 5)}
                  onChange={(e) => {
                    const next = { ...form, AutoBackupMinutes: Number(e.target.value) || 5 };
                    setForm(next);
                    onUpdateSettings(next);
                  }}
                  className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                >
                  <option value="2">كل 2 دقيقة</option>
                  <option value="5">كل 5 دقائق</option>
                  <option value="15">كل 15 دقيقة</option>
                  <option value="30">كل 30 دقيقة</option>
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = saveAutoBackupSnapshot(db, 'نقطة حفظ يدوية فورية', 'manual');
                  setAutoBackups(res.snapshots);
                  if (res.saved) {
                    onNotify('success', `تم إنشاء نقطة حفظ محلية (${res.latest?.checksum ?? ''}).`);
                  } else {
                    onNotify('error', 'تعذر إنشاء نقطة حفظ محلية.');
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                <ShieldCheck className="w-4 h-4" />
                إنشاء نقطة حفظ فورية الآن
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = exportFullAccessWorkbook(db);
                  onNotify('success', `تم تصدير مصنّف Excel كامل (${res.sheetsCount} ورقة / ${res.totalRows} سجل).`);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md"
              >
                <FileSpreadsheet className="w-4 h-4" />
                تصدير مصنّف Excel كامل (.xlsx)
              </button>
              <button
                type="button"
                onClick={onExportBackup}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md"
              >
                <Download className="w-4 h-4" />
                تصدير نسخة احتياطية مؤرخة (JSON)
              </button>
              <input ref={fileRef} type="file" accept="application/json" onChange={handleFileChange} className="hidden" />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md"
              >
                <Upload className="w-4 h-4" />
                استعادة من ملف JSON
              </button>
              <button
                type="button"
                onClick={onResetSeed}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-red-200 text-red-700 hover:bg-red-50 rounded-md"
              >
                <RotateCcw className="w-4 h-4" />
                تفريغ كافة البيانات والبدء من جديد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Full Admin Formulas, Ratios, Shifts & Calculation Rules */}
      {tab === 'formulas' && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-6 space-y-6 max-w-5xl">
          <div>
            <h2 className="text-base font-semibold text-slate-900">التحكم الكامل بالمعادلات والنسب وقواعد الحسابات والورديات</h2>
            <p className="text-xs text-slate-500 mt-1">
              لا يفرض النظام أي نسب أو أرقام ثابتة مخترعة. يحدد مدير النظام كافة القيم أدناه، وعند الحفظ يُعاد احتساب مسير الرواتب تلقائياً.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1.5">قواعد الرواتب والحضور والخصم (الاحتساب بالأيام)</h3>
            <p className="text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-3 py-2">
              لا توجد ساعات عمل إضافي في النظام — يتم الاحتساب المالي والدوام بالأيام فقط.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="text-xs font-medium text-slate-700">
                أيام العمل الشهرية (لحساب اليومية)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.WorkingDaysPerMonth || ''}
                  onChange={(e) => setForm({ ...form, WorkingDaysPerMonth: Number(e.target.value) || 0 })}
                  placeholder="أدخل القيمة"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                معامل خصم يوم الغياب
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.AbsenceDeductionFactor ?? ''}
                  onChange={(e) => setForm({ ...form, AbsenceDeductionFactor: Number(e.target.value) || 0 })}
                  placeholder="أدخل المعامل"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                معامل خصم الإجازة بدون راتب
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.UnpaidLeaveFactor ?? ''}
                  onChange={(e) => setForm({ ...form, UnpaidLeaveFactor: Number(e.target.value) || 0 })}
                  placeholder="أدخل المعامل"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                نسبة بدل الوردية الليلية (%)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.NightShiftBonusRate ?? ''}
                  onChange={(e) => setForm({ ...form, NightShiftBonusRate: Number(e.target.value) || 0 })}
                  placeholder="أدخل النسبة %"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                نسبة التأمينات (%)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.SocialInsuranceRate ?? ''}
                  onChange={(e) => setForm({ ...form, SocialInsuranceRate: Number(e.target.value) || 0 })}
                  placeholder="أدخل النسبة %"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                نسبة الضريبة (%)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.TaxRate ?? ''}
                  onChange={(e) => setForm({ ...form, TaxRate: Number(e.target.value) || 0 })}
                  placeholder="أدخل النسبة %"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                الرصيد السنوي الافتراضي للإجازة (يوم)
                <input
                  type="number"
                  min="0"
                  value={form.DefaultAnnualLeaveDays || ''}
                  onChange={(e) => setForm({ ...form, DefaultAnnualLeaveDays: Number(e.target.value) || 0 })}
                  placeholder="أدخل عدد الأيام"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                مدة فترة التجربة الافتراضية (يوم)
                <input
                  type="number"
                  min="0"
                  value={form.ProbationDefaultDays || ''}
                  onChange={(e) => setForm({ ...form, ProbationDefaultDays: Number(e.target.value) || 0 })}
                  placeholder="أدخل عدد الأيام"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                مكافأة نهاية الخدمة (أول 5 سنوات — شهور/سنة)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.EosFirst5YearsRate ?? ''}
                  onChange={(e) => setForm({ ...form, EosFirst5YearsRate: Number(e.target.value) || 0 })}
                  placeholder="أدخل المعامل"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                مكافأة نهاية الخدمة (بعد 5 سنوات — شهور/سنة)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.EosAfter5YearsRate ?? ''}
                  onChange={(e) => setForm({ ...form, EosAfter5YearsRate: Number(e.target.value) || 0 })}
                  placeholder="أدخل المعامل"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1.5">إعداد الورديتين (نهارية وليلية)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="text-xs font-medium text-slate-700">
                اسم الوردية النهارية
                <input type="text" value={form.DayShiftName ?? ''} onChange={(e) => setForm({ ...form, DayShiftName: e.target.value })} placeholder="الوردية النهارية" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                بداية النهارية
                <input type="time" value={form.DayShiftStart ?? ''} onChange={(e) => setForm({ ...form, DayShiftStart: e.target.value })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" dir="ltr" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                نهاية النهارية
                <input type="time" value={form.DayShiftEnd ?? ''} onChange={(e) => setForm({ ...form, DayShiftEnd: e.target.value })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" dir="ltr" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                اسم الوردية الليلية
                <input type="text" value={form.NightShiftName ?? ''} onChange={(e) => setForm({ ...form, NightShiftName: e.target.value })} placeholder="الوردية الليلية" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                بداية الليلية
                <input type="time" value={form.NightShiftStart ?? ''} onChange={(e) => setForm({ ...form, NightShiftStart: e.target.value })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" dir="ltr" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                نهاية الليلية
                <input type="time" value={form.NightShiftEnd ?? ''} onChange={(e) => setForm({ ...form, NightShiftEnd: e.target.value })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" dir="ltr" />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1.5">نوافذ التنبيه وتسميات التوقيعات في التقارير</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="text-xs font-medium text-slate-700">
                تنبيه انتهاء المستندات (يوم)
                <input type="number" min="0" value={form.ComplianceAlertDays || ''} onChange={(e) => setForm({ ...form, ComplianceAlertDays: Number(e.target.value) || 0 })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                تنبيه استحقاق المديونيات (يوم)
                <input type="number" min="0" value={form.DebtAlertDays || ''} onChange={(e) => setForm({ ...form, DebtAlertDays: Number(e.target.value) || 0 })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                تنبيه الزيارات القادمة (يوم)
                <input type="number" min="0" value={form.VisitReminderDays || ''} onChange={(e) => setForm({ ...form, VisitReminderDays: Number(e.target.value) || 0 })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                مسمى التوقيع الأيمن في الطباعة
                <input type="text" value={form.SignatureRightLabel ?? ''} onChange={(e) => setForm({ ...form, SignatureRightLabel: e.target.value })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                مسمى التوقيع الأوسط في الطباعة
                <input type="text" value={form.SignatureCenterLabel ?? ''} onChange={(e) => setForm({ ...form, SignatureCenterLabel: e.target.value })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                مسمى التوقيع الأيسر في الطباعة
                <input type="text" value={form.SignatureLeftLabel ?? ''} onChange={(e) => setForm({ ...form, SignatureLeftLabel: e.target.value })} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
            >
              حفظ القواعد والمعادلات وإعادة احتساب المسير
            </button>
          </div>
        </form>
      )}

      {/* Tab 3: Users & RBAC */}
      {tab === 'users' && (
        <div className="space-y-6">
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900 leading-relaxed">
            <strong>ملاحظة أمنية صادقة:</strong> تطبق الصلاحيات هنا فعلياً على الواجهة وإجراءات الإضافة والتعديل والحذف والاعتماد والصرف. عند استخدام ملف Microsoft Access المحلي، تبقى الحماية على مستوى التطبيق فقط؛ لفرض أمان قوي ضد الوصول المباشر لملف البيانات يلزم استخدام خادم خلفي مثل SQL Server.
          </div>

          {canAdmin && onAddUser && (
            <form onSubmit={handleAddUserSubmit} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">إضافة مستخدم جديد (<span dir="ltr" className="mono-num text-xs text-slate-500">tblUsers</span>)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                <label className="text-xs font-medium text-slate-700">
                  اسم الدخول (Username)
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="audit.ali"
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-left"
                  />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الاسم الكامل
                  <input
                    type="text"
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="مثال: علي منصور الدوسري"
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الدور الوظيفي
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {ROLES_LIST.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
                >
                  إضافة المستخدم
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">المستخدمون المسجلون وتبديل الجلسة النشطة</h2>
              <span className="text-xs text-slate-500">
                الجلسة الحالية: <strong className="text-teal-800">{activeUser?.FullName ?? '—'}</strong> ({activeUser?.Role ?? '—'})
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">الاسم الكامل</th>
                    <th className="py-3 px-4">اسم الدخول</th>
                    <th className="py-3 px-4">الدور الوظيفي</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">آخر دخول</th>
                    <th className="py-3 px-4">تجربة الدور</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isCurrent = activeUser?.UserID === u.UserID;
                    return (
                      <tr key={u.UserID} className={isCurrent ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'}>
                        <td className="py-3 px-4 font-semibold text-slate-900">{u.FullName}</td>
                        <td className="py-3 px-4 mono-num text-xs text-slate-600"><span dir="ltr">{u.Username}</span></td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`دور المستخدم ${u.FullName}`}
                            value={u.Role}
                            disabled={!canAdmin || !onUpdateUser}
                            onChange={(e) => onUpdateUser?.({ ...u, Role: e.target.value as UserRole })}
                            className="text-xs font-medium bg-white border border-slate-200 rounded px-2 py-1 disabled:opacity-60"
                          >
                            {ROLES_LIST.map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`حالة المستخدم ${u.FullName}`}
                            value={u.Status}
                            disabled={!canAdmin || !onUpdateUser}
                            onChange={(e) => onUpdateUser?.({ ...u, Status: e.target.value as SystemUser['Status'] })}
                            className={`text-xs font-semibold bg-white border border-slate-200 rounded px-2 py-1 disabled:opacity-60 ${
                              u.Status === 'نشط' ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            <option value="نشط">نشط</option>
                            <option value="موقوف">موقوف</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 mono-num text-xs text-slate-500"><span dir="ltr">{u.LastLogin || '—'}</span></td>
                        <td className="py-3 px-4">
                          {isCurrent ? (
                            <span className="text-xs font-semibold text-teal-800">نشط الآن</span>
                          ) : (
                            onSwitchActiveUser && (
                              <button
                                type="button"
                                disabled={u.Status !== 'نشط'}
                                onClick={() => onSwitchActiveUser(u.UserID)}
                                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-100 rounded disabled:opacity-40"
                              >
                                تفعيل الجلسة
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">مصفوفة الصلاحيات المعتمدة (7 أدوار وظيفية)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">الدور</th>
                    <th className="py-2.5 px-3">الوصف</th>
                    <th className="py-2.5 px-2 text-center">عرض</th>
                    <th className="py-2.5 px-2 text-center">إضافة</th>
                    <th className="py-2.5 px-2 text-center">تعديل</th>
                    <th className="py-2.5 px-2 text-center">حذف</th>
                    <th className="py-2.5 px-2 text-center">اعتماد</th>
                    <th className="py-2.5 px-2 text-center">صرف</th>
                    <th className="py-2.5 px-2 text-center">تصدير</th>
                    <th className="py-2.5 px-2 text-center">إدارة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ROLES_LIST.map((role) => {
                    const perms = ROLE_PERMISSIONS[role];
                    return (
                      <tr key={role}>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">{role}</td>
                        <td className="py-2.5 px-3 text-slate-600">{ROLE_DESCRIPTIONS[role]}</td>
                        {(['view', 'create', 'edit', 'delete', 'approve', 'pay', 'export', 'admin'] as const).map((k) => (
                          <td key={k} className="py-2.5 px-2 text-center font-bold">
                            {perms.includes(k) ? <span className="text-emerald-700">✓</span> : <span className="text-slate-300">—</span>}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Unified Document Numbering Series */}
      {tab === 'numbering' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              سلسلة الترقيم التلقائي الموحدة (<span dir="ltr" className="mono-num text-sm font-normal text-slate-500">tblNumberSeries</span>)
            </h2>
            <p className="text-xs text-slate-500">
              لا يعتمد النظام على عدد السجلات ولا يعيد استخدام الأرقام المحذوفة؛ كل مستند جديد (موظف، مشروع، دورة عمل، معمل، رعاية) يحصل على رقم تسلسلي فريد تلقائياً.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">المفتاح</th>
                  <th className="py-3 px-4">المستند</th>
                  <th className="py-3 px-4">البادئة (Prefix)</th>
                  <th className="py-3 px-4 text-center">طول الرقم</th>
                  <th className="py-3 px-4 text-center">تضمين السنة</th>
                  <th className="py-3 px-4 text-center">الرقم التالي</th>
                  <th className="py-3 px-4">آخر رقم صادر</th>
                  <th className="py-3 px-4">معاينة التالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {numberSeries.map((s) => {
                  const preview = s.IncludeYear
                    ? `${s.Prefix}-2026-${String(s.NextNumber).padStart(s.Padding || 4, '0')}`
                    : `${s.Prefix}-${String(s.NextNumber).padStart(s.Padding || 4, '0')}`;
                  return (
                    <tr key={s.SeriesKey} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 mono-num text-xs font-semibold text-slate-800"><span dir="ltr">{s.SeriesKey}</span></td>
                      <td className="py-3 px-4 text-slate-900">{s.ArabicLabel}</td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          aria-label={`بادئة ${s.SeriesKey}`}
                          value={s.Prefix}
                          disabled={!canAdmin || !onUpdateNumberSeries}
                          onChange={(e) => onUpdateNumberSeries?.({ ...s, Prefix: e.target.value.toUpperCase() })}
                          className="w-24 px-2 py-1 text-xs border border-slate-200 rounded mono-num disabled:opacity-60"
                        />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <input
                          type="number"
                          min={2}
                          max={8}
                          aria-label={`طول رقم ${s.SeriesKey}`}
                          value={s.Padding}
                          disabled={!canAdmin || !onUpdateNumberSeries}
                          onChange={(e) => onUpdateNumberSeries?.({ ...s, Padding: Math.max(2, Number(e.target.value) || 4) })}
                          className="w-16 px-2 py-1 text-xs border border-slate-200 rounded text-center tabular-nums disabled:opacity-60"
                        />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          aria-label={`تضمين السنة ${s.SeriesKey}`}
                          checked={s.IncludeYear}
                          disabled={!canAdmin || !onUpdateNumberSeries}
                          onChange={(e) => onUpdateNumberSeries?.({ ...s, IncludeYear: e.target.checked })}
                          className="rounded border-slate-300 text-teal-700 disabled:opacity-60"
                        />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <input
                          type="number"
                          min={1}
                          aria-label={`الرقم التالي ${s.SeriesKey}`}
                          value={s.NextNumber}
                          disabled={!canAdmin || !onUpdateNumberSeries}
                          onChange={(e) => onUpdateNumberSeries?.({ ...s, NextNumber: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-20 px-2 py-1 text-xs border border-slate-200 rounded text-center tabular-nums disabled:opacity-60"
                        />
                      </td>
                      <td className="py-3 px-4 mono-num text-xs text-slate-500"><span dir="ltr">{s.LastIssued || '—'}</span></td>
                      <td className="py-3 px-4 mono-num text-xs font-bold text-teal-800"><span dir="ltr">{preview}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: Staged CSV Import Pipeline */}
      {tab === 'import' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">استيراد الموظفين عبر مرحلة فحص وتحقق (Staging Import)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  لا يُدخل أي سجل مباشرة إلى القاعدة قبل فحص التكرار والأخطاء وعرض تقرير المعاينة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  تنزيل قالب CSV
                </button>
                <input ref={csvFileRef} type="file" accept=".csv,text/csv,text/plain" onChange={handleCsvFileChange} className="hidden" />
                <button
                  type="button"
                  onClick={() => csvFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md"
                >
                  <Upload className="w-3.5 h-3.5" />
                  اختيار ملف CSV
                </button>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 leading-relaxed">
              الأعمدة المطلوبة (مفصولة بفاصلة):{' '}
              <span dir="ltr" className="mono-num text-slate-700">
                EmployeeCode,FullName,NationalID,Nationality,Gender,Mobile,HireDate,DepartmentCode,PositionName,BasicSalary
              </span>
            </div>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'EmployeeCode,FullName,NationalID,Nationality,Gender,Mobile,HireDate,DepartmentCode,PositionName,BasicSalary\nEMP-101,Majid Al-Otaibi,1098765432,Saudi,Male,0551234567,2026-12-20,HR,Operations Coordinator,9500'}
              dir="ltr"
              className="w-full p-3 text-xs font-mono border border-slate-300 rounded-md text-left bg-slate-50/70"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleStageCsv}
                className="px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                فحص ومعاينة البيانات قبل الاستيراد
              </button>
            </div>
          </div>

          {stagedImport && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span>الإجمالي: <strong className="tabular-nums">{stagedImport.summary.total}</strong></span>
                  <span className="text-emerald-700">سليم: <strong className="tabular-nums">{stagedImport.summary.valid}</strong></span>
                  <span className="text-amber-700">تنبيه: <strong className="tabular-nums">{stagedImport.summary.warning}</strong></span>
                  <span className="text-red-700">خطأ (يُستبعد): <strong className="tabular-nums">{stagedImport.summary.error}</strong></span>
                </div>
                {onImportEmployeesBatch && canAdmin && (stagedImport.summary.valid + stagedImport.summary.warning > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      const importable = stagedImport.rows.filter((r) => r.status !== 'error');
                      onImportEmployeesBatch(importable);
                      setStagedImport(null);
                      setCsvText('');
                    }}
                    className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
                  >
                    اعتماد واستيراد ({stagedImport.summary.valid + stagedImport.summary.warning}) سجل
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3">الصف</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3">الرقم الوظيفي</th>
                      <th className="py-2.5 px-3">الاسم الكامل</th>
                      <th className="py-2.5 px-3">الإدارة</th>
                      <th className="py-2.5 px-3">الراتب</th>
                      <th className="py-2.5 px-3">نتيجة الفحص</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stagedImport.rows.map((r) => (
                      <tr key={`${r.rowNumber}-${r.employeeCode}`} className={r.status === 'error' ? 'bg-red-50/40' : r.status === 'warning' ? 'bg-amber-50/30' : ''}>
                        <td className="py-2.5 px-3 tabular-nums">{r.rowNumber}</td>
                        <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                          r.status === 'valid' ? 'text-emerald-700' : r.status === 'warning' ? 'text-amber-700' : 'text-red-700'
                        }`}>
                          {r.status === 'valid' ? 'سليم' : r.status === 'warning' ? 'تنبيه' : 'خطأ'}
                        </td>
                        <td className="py-2.5 px-3 mono-num"><span dir="ltr">{r.employeeCode || '—'}</span></td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{r.fullName || '—'}</td>
                        <td className="py-2.5 px-3 mono-num">{r.departmentCode}</td>
                        <td className="py-2.5 px-3 tabular-nums">{r.basicSalary.toLocaleString('en-US')}</td>
                        <td className="py-2.5 px-3 text-slate-700">{r.messages.join(' · ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 6: Smart Data Doctor */}
      {tab === 'doctor' && (
        <div className="space-y-4">
          <DataHealthWizardPanel
            db={db}
            onNavigate={onNavigate}
            onAutoFixIssue={onAutoFixWizardIssue}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200">
            <div className="p-4">
              <div className="text-xs text-slate-500">أخطاء مرجعية / تكامل 1:1</div>
              <div className="text-2xl font-bold text-red-700 tabular-nums mt-1">{errorCount}</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">تحذيرات بيانات وصلاحية</div>
              <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">{warningCount}</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">ملاحظات إدخال مرن (قرار 4)</div>
              <div className="text-2xl font-bold text-slate-700 tabular-nums mt-1">{infoCount}</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">نتائج الفحص التلقائي لسلامة البيانات</h2>
              <span className="text-xs text-slate-500 tabular-nums">{issues.length} ملاحظة</span>
            </div>

            {issues.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-900">قاعدة البيانات سليمة ومتكاملة تماماً</div>
                <p className="text-xs text-slate-500">لا توجد سجلات مفقودة أو تعارضات مرجعية حالياً.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {issues.map((issue) => (
                  <div key={issue.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {issue.severity === 'error' ? (
                        <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                      ) : issue.severity === 'warning' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{issue.title}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{issue.description}</div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {issue.category} · <span className="mono-num">{issue.table}</span> · {issue.recordRef}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {issue.autoFixable && (
                        <button
                          type="button"
                          onClick={() => onApplyDoctorFix(issue.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
                        >
                          {issue.fixLabel || 'إصلاح تلقائي'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          issue.targetEmployeeId
                            ? onOpenEmployee(issue.targetEmployeeId)
                            : onNavigate(issue.targetNav)
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
                      >
                        فتح وتعديل
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Access Database, Audit Trail & Time-Machine Recovery */}
      {tab === 'audit' && (
        <div className="space-y-6">
          {accessStatus && onRefreshAccessStatus && onForceSaveToAccess && (
            <AccessDatabasePanel
              db={db}
              status={accessStatus}
              saving={accessSaving}
              onRefreshStatus={onRefreshAccessStatus}
              onForceSave={onForceSaveToAccess}
              onNotify={onNotify}
            />
          )}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">نقاط الاستعادة التلقائية (التراجع عن الأخطاء)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  يحفظ النظام لقطة تلقائية قبل كل عملية تعديل أو حذف أو صرف لتتمكن من الرجوع إليها بضغطة زر.
                </p>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">{snapshots.length} لقطة</span>
            </div>
            {snapshots.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                سيتم حفظ نقاط استعادة تلقائية فور إجراء أي تعديل أو إضافة أو حذف جديد.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto">
                {snapshots.map((snap) => (
                  <div key={snap.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{snap.label}</div>
                      <div className="mono-num text-xs text-slate-500 mt-0.5">{snap.timestamp}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(snap.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-teal-50 hover:border-teal-300 text-slate-800 rounded-md whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      استعادة هذه الحالة
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Local Auto-Backup Rotating Archive */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  أرشيف النسخ الاحتياطية داخل قاعدة Access ({autoBackups.length} / 15)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  محفوظ ضمن بيانات Access ببصمة تحقق (<span dir="ltr" className="mono-num">Checksum</span>) — الذاكرة المستخدمة:{' '}
                  <span dir="ltr" className="mono-num font-semibold">{accessDbSizeKb.toFixed(1)} KB</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const res = saveAutoBackupSnapshot(db, 'نقطة حفظ يدوية', 'manual');
                  setAutoBackups(res.snapshots);
                  if (res.saved) onNotify('success', 'تم حفظ نقطة استعادة جديدة ضمن قاعدة Access.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                أخذ نسخة الآن
              </button>
            </div>
            {autoBackups.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                لا توجد نسخ تلقائية محفوظة بعد. سيبدأ النظام بالحفظ التلقائي عند أي تعديل مهم أو بالضغط على "أخذ نسخة الآن".
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {autoBackups.map((bk) => (
                  <div key={bk.id} className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <span>{bk.label}</span>
                        <span className={bk.trigger === 'manual' ? 'text-teal-700 font-medium' : 'text-slate-500'}>
                          ({bk.trigger === 'manual' ? 'يدوي' : 'تلقائي'})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                        <span dir="ltr" className="mono-num">{bk.createdAt.replace('T', ' ').slice(0, 19)}</span>
                        <span>· {bk.employeesCount} موظف</span>
                        <span>· {bk.attendanceCount} حضور</span>
                        <span>· {bk.sizeKb} KB</span>
                        <span dir="ltr" className="mono-num text-slate-400">#{bk.checksum}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const parsed = JSON.parse(bk.payload) as HRDatabase;
                            onImportBackup(parsed);
                          } catch {
                            onNotify('error', 'تعذر فك ضغط النسخة الاحتياطية.');
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 hover:bg-teal-50 text-slate-800 rounded"
                      >
                        استعادة
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAutoBackups(deleteAutoBackupSnapshot(bk.id));
                        }}
                        className="px-2 py-1 text-xs text-red-700 hover:bg-red-50 rounded"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">
                سجل التدقيق الكامل (<span className="mono-num text-sm font-normal text-slate-500">tblAuditLog</span>)
              </h2>
              <input
                type="text"
                placeholder="بحث في سجل التدقيق..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-56"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4">الوقت</th>
                    <th className="py-2.5 px-4">المستخدم</th>
                    <th className="py-2.5 px-4">الإجراء</th>
                    <th className="py-2.5 px-4">الجدول</th>
                    <th className="py-2.5 px-4">المرجع</th>
                    <th className="py-2.5 px-4">التفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAudit.map((entry) => (
                    <tr key={entry.AuditID} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 mono-num text-slate-500 whitespace-nowrap">{entry.Timestamp}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">{entry.UserName}</td>
                      <td className="py-2.5 px-4 font-semibold text-teal-800 whitespace-nowrap">{entry.Action}</td>
                      <td className="py-2.5 px-4 mono-num text-slate-600 whitespace-nowrap">{entry.EntityTable}</td>
                      <td className="py-2.5 px-4 mono-num text-slate-500 whitespace-nowrap">{entry.RecordRef}</td>
                      <td className="py-2.5 px-4 text-slate-700">{entry.Details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'catalogs' && masterControl && (
        <MasterCatalogsPanel
          db={db}
          canAdmin={canAdmin}
          handlers={masterControl}
          onNavigate={onNavigate}
        />
      )}

      {tab === 'deductions' && masterControl && (
        <DeductionsPanel db={db} canAdmin={canAdmin} handlers={masterControl} />
      )}

      {tab === 'leave_days' && masterControl && (
        <LeaveEntitlementsPanel db={db} canAdmin={canAdmin} handlers={masterControl} />
      )}

      {tab === 'bulk' && masterControl && (
        <BulkActionsPanel db={db} canAdmin={canAdmin} handlers={masterControl} />
      )}
    </div>
  );
}
