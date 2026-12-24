import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  FileCode2,
  FileSpreadsheet,
  LayoutTemplate,
  Play,
  Sparkles,
  Table2,
  Terminal,
} from 'lucide-react';
import {
  APPROVED_DECISIONS,
  EARLIER_EXCLUDED_FIELDS,
  SCHEMA_RELATIONS,
  SCHEMA_TABLES,
  buildDataDictionaryCsv,
  generateAccessSQL,
} from '../data/schemaBlueprint';
import type { HRDatabase } from '../types/hr';
import {
  generateArabicAccessReadme,
  generateBatchLauncher,
  generateFeBeSplitGuide,
  getAccessFormSpecs,
  getAccessReportSpecs,
} from '../utils/accessBuilderExtras';
import {
  generateAccessQueries,
  generateAccessUiBlueprints,
  generateAccessVBAModules,
  generatePowerShellAccessBuilder,
  getExportableTableRows,
} from '../utils/accessGenerator';
import { previewAccessQuery } from '../utils/accessLivePreview';
import { computeComprehensiveAnalytics } from '../utils/analyticsAndDoctor';
import { PROMPT_COVERAGE_MATRIX } from '../utils/fieldOpsAndGovernance';
import { exportRowsToCsv } from '../utils/hrEngine';
import { exportFullAccessWorkbook, exportSingleTableExcel } from '../utils/excelWorkbook';
import { exportAllAccessQueriesExcel } from '../utils/accessQueryExcel';
import { syncRelationalTablesToAccess } from '../utils/accessBridge';

interface SchemaExplorerViewProps {
  db: HRDatabase;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type StudioTab = 'builder' | 'blueprints' | 'queries' | 'vba' | 'inspector' | 'erd' | 'sql' | 'coverage';

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8;') {
  const blob = new Blob(['\uFEFF' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SchemaExplorerView({ db, onNotify }: SchemaExplorerViewProps) {
  const [selectedTableName, setSelectedTableName] = useState('tblEmployees');
  const [viewMode, setViewMode] = useState<StudioTab>('builder');
  const [selectedQueryName, setSelectedQueryName] = useState('qryExecutiveKPISnapshot');
  const [queryCategory, setQueryCategory] = useState<string>('الكل');
  const [queryPanelMode, setQueryPanelMode] = useState<'preview' | 'sql'>('preview');
  const [selectedVbaName, setSelectedVbaName] = useState('modHRCalculations');
  const [bpFilter, setBpFilter] = useState<'all' | 'Form' | 'Report'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selectedTable =
    SCHEMA_TABLES.find((t) => t.tableName === selectedTableName) ?? SCHEMA_TABLES[0];

  const accessSql = useMemo(() => generateAccessSQL(), []);
  const queries = useMemo(() => generateAccessQueries(), []);
  const vbaModules = useMemo(() => generateAccessVBAModules(), []);
  const formSpecs = useMemo(() => getAccessFormSpecs(), []);
  const reportSpecs = useMemo(() => getAccessReportSpecs(), []);
  const uiBlueprints = useMemo(() => generateAccessUiBlueprints(), []);
  const psBuilder = useMemo(() => generatePowerShellAccessBuilder(db), [db]);
  const analytics = useMemo(() => computeComprehensiveAnalytics(db), [db]);

  const queryCategories = useMemo(
    () => ['الكل', ...Array.from(new Set(queries.map((q) => q.category)))],
    [queries]
  );

  const filteredQueries = useMemo(
    () => (queryCategory === 'الكل' ? queries : queries.filter((q) => q.category === queryCategory)),
    [queries, queryCategory]
  );

  const selectedQuery =
    queries.find((q) => q.name === selectedQueryName) ?? filteredQueries[0] ?? queries[0];
  const livePreview = useMemo(
    () => previewAccessQuery(db, selectedQuery.name),
    [db, selectedQuery.name]
  );

  const selectedVba = vbaModules.find((m) => m.moduleName === selectedVbaName) ?? vbaModules[0];
  const filteredBlueprints = useMemo(
    () => (bpFilter === 'all' ? uiBlueprints : uiBlueprints.filter((b) => b.type === bpFilter)),
    [uiBlueprints, bpFilter]
  );

  const totalFields = SCHEMA_TABLES.reduce((sum, t) => sum + t.fields.length, 0);
  const totalLiveRows =
    db.departments.length +
    db.positions.length +
    db.employees.length +
    db.employeeFinancial.length +
    db.employeeCompliance.length +
    db.qualifications.length +
    db.experience.length +
    db.documents.length +
    db.shifts.length +
    db.leaveTypes.length +
    db.contracts.length +
    db.allowances.length +
    db.attendance.length +
    db.leaveRequests.length +
    db.permissions.length +
    db.payroll.length +
    db.loans.length +
    db.bonuses.length +
    db.penalties.length +
    db.assets.length +
    db.appraisals.length +
    db.training.length +
    db.terminations.length +
    (db.projects?.length ?? 0) +
    (db.sites?.length ?? 0) +
    (db.workCycles?.length ?? 0) +
    (db.labMoves?.length ?? 0) +
    (db.holidays?.length ?? 0) +
    (db.careRecords?.length ?? 0) +
    (db.numberSeries?.length ?? 0) +
    (db.users?.length ?? 0) +
    (db.deductionTypes?.length ?? 0) +
    (db.deductions?.length ?? 0) +
    Object.values(db.catalogs ?? {}).reduce((s, arr) => s + (arr?.length ?? 0), 0) +
    Math.min(db.auditLog.length, 60);

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify('success', `تم نسخ ${label} إلى الحافظة.`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('error', 'تعذر النسخ التلقائي — يمكنك استخدام زر التنزيل مباشرة.');
    }
  };

  const handleDownloadBuilder = () => {
    downloadTextFile('Build_LabHR_DB.ps1', psBuilder, 'text/plain;charset=utf-8;');
    onNotify('success', 'تم تنزيل Build_LabHR_DB.ps1 شاملاً الجداول والاستعلامات ووحدات VBA والنماذج والتقارير.');
  };

  const handleDownloadBatch = () => {
    downloadTextFile('Run_Build_Access.bat', generateBatchLauncher(), 'text/plain;charset=utf-8;');
    onNotify('success', 'تم تنزيل المشغّل السريع Run_Build_Access.bat (ضغطة مزدوجة على Windows).');
  };

  const handleDownloadReadme = () => {
    const content = generateArabicAccessReadme({
      tables: SCHEMA_TABLES.length + 1,
      queries: queries.length,
      vbaModules: vbaModules.length,
      forms: formSpecs.length,
      reports: reportSpecs.length,
      rows: totalLiveRows,
    });
    downloadTextFile('README_ACCESS_AR.txt', content, 'text/plain;charset=utf-8;');
    onNotify('success', 'تم تنزيل دليل التشغيل العربي README_ACCESS_AR.txt.');
  };

  const handleDownloadFeBeGuide = () => {
    downloadTextFile('Split_FE_BE_Instructions.txt', generateFeBeSplitGuide(), 'text/plain;charset=utf-8;');
    onNotify('success', 'تم تنزيل دليل تقسيم قاعدة البيانات (FE/BE) للشبكات.');
  };

  const handleExportDataDictionary = () => {
    const dict = buildDataDictionaryCsv();
    exportRowsToCsv('LabHR_Data_Dictionary.csv', dict.headers, dict.rows);
    onNotify('success', `تم تصدير قاموس البيانات الكامل (${dict.rows.length} حقل عبر ${SCHEMA_TABLES.length} جدولاً).`);
  };

  const handleDownloadSql = () => {
    downloadTextFile('HR_System_Access_DDL.sql', accessSql, 'text/sql;charset=utf-8;');
    onNotify('success', 'تم تنزيل ملف HR_System_Access_DDL.sql بنجاح.');
  };

  const handleDownloadQueriesSql = () => {
    const content = queries
      .map((q) => `-- [${q.name}] ${q.arabicTitle}\n-- ${q.description}\n${q.sql}\n`)
      .join('\n--------------------------------------------------\n\n');
    downloadTextFile('LabHR_Access_Queries.sql', content, 'text/sql;charset=utf-8;');
    onNotify('success', `تم تنزيل جميع استعلامات Access (${queries.length} استعلاماً).`);
  };

  const handleDownloadVba = (moduleName: string, code: string) => {
    downloadTextFile(`${moduleName}.bas`, code, 'text/plain;charset=utf-8;');
    onNotify('success', `تم تنزيل وحدة VBA: ${moduleName}.bas`);
  };

  const handleDownloadAllVba = () => {
    const combined = vbaModules
      .map((m) => `' ==================== ${m.moduleName} (${m.arabicTitle}) ====================\r\n${m.code}\r\n`)
      .join('\r\n\r\n');
    downloadTextFile('LabHR_All_VBA_Modules.txt', combined, 'text/plain;charset=utf-8;');
    onNotify('success', `تم تنزيل جميع وحدات VBA (${vbaModules.length} وحدات).`);
  };

  const handleExportSingleCsv = (tableName: string) => {
    const data = getExportableTableRows(db, tableName);
    if (!data || data.rows.length === 0) {
      onNotify('info', `لا توجد سجلات حالياً في جدول ${tableName} لتصديرها.`);
      return;
    }
    exportRowsToCsv(`${tableName}.csv`, data.headers, data.rows);
    onNotify('success', `تم تصدير جدول ${tableName} (${data.rows.length} سجل) بصيغة CSV متوافقة مع Access.`);
  };

  const handleExportFullExcel = () => {
    const res = exportFullAccessWorkbook(db);
    onNotify('success', `تم تنزيل مصنّف Excel متكامل (${res.sheetsCount} ورقة مطابقة لجداول Access · ${res.totalRows} سجل).`);
  };

  const handleExportSingleExcel = (tableName: string) => {
    const count = exportSingleTableExcel(db, tableName);
    if (count === 0) {
      onNotify('info', `لا توجد سجلات حالياً في جدول ${tableName}.`);
      return;
    }
    onNotify('success', `تم تصدير جدول ${tableName} (${count} سجل) بصيغة Excel.`);
  };

  const tabs: Array<{ id: StudioTab; label: React.ReactNode; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'builder', label: <>بناء <span dir="ltr" className="inline-block">Access</span></>, icon: Terminal },
    { id: 'blueprints', label: `الواجهات والتقارير (${formSpecs.length + reportSpecs.length})`, icon: LayoutTemplate },
    { id: 'queries', label: `الاستعلامات (${queries.length})`, icon: Code2 },
    { id: 'vba', label: <>وحدات <span dir="ltr" className="inline-block">VBA</span> ({vbaModules.length})</>, icon: FileCode2 },
    { id: 'inspector', label: `الجداول (${SCHEMA_TABLES.length})`, icon: Database },
    { id: 'erd', label: 'العلاقات', icon: Sparkles },
    { id: 'sql', label: <><span dir="ltr" className="inline-block">SQL</span> و <span dir="ltr" className="inline-block">CSV</span></>, icon: FileSpreadsheet },
    { id: 'coverage', label: 'مصفوفة المطابقة والترقية', icon: CheckCircle2 },
  ];

  const mainDashboardSpec = formSpecs[0];

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              أستوديو Microsoft Access المتكامل
            </h1>
            <p className="text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{SCHEMA_TABLES.length} جدولاً <span className="text-slate-400">(+ جدول الإعدادات)</span></span>
              <span>·</span>
              <span>{totalFields} حقلاً</span>
              <span>·</span>
              <span>{formSpecs.length} نموذجاً</span>
              <span>·</span>
              <span>{reportSpecs.length} تقارير</span>
              <span>·</span>
              <span>{queries.length} استعلاماً</span>
              <span>·</span>
              <span>{vbaModules.length} وحدات <span dir="ltr" className="inline-block">VBA</span></span>
              <span>·</span>
              <span><span className="tabular-nums font-medium text-slate-700">{totalLiveRows}</span> سجلاً حياً</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBuilder}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تنزيل منشئ <span dir="ltr" className="mono-num inline-block">.accdb</span></span>
            </button>
            <button
              type="button"
              onClick={handleDownloadBatch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>المشغّل (<span dir="ltr" className="mono-num inline-block">.bat</span>)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadReadme}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              دليل التشغيل
            </button>
            <button
              type="button"
              onClick={handleDownloadFeBeGuide}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              دليل تقسيم FE/BE
            </button>
            <button
              type="button"
              onClick={handleExportFullExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>مصنّف Excel (<span dir="ltr" className="mono-num inline-block">.xlsx</span>)</span>
            </button>
            <button
              type="button"
              onClick={handleExportDataDictionary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              قاموس البيانات CSV
            </button>
          </div>
        </div>

        {/* Studio Navigation Tabs */}
        <div className="bg-white border border-slate-200 rounded-lg p-1.5 flex flex-wrap items-center gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Approved Decisions Audit Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-200">
        {APPROVED_DECISIONS.map((dec) => (
          <div key={dec.id} className="p-4 space-y-1.5">
            <div className="text-xs font-medium text-slate-500">{dec.title}</div>
            <div className="text-sm font-bold text-teal-800">{dec.choice}</div>
            <p className="text-xs text-slate-600 leading-relaxed">{dec.impact}</p>
            {dec.excludedItems && (
              <div className="pt-1 text-[11px] text-slate-500 leading-relaxed">
                <span className="font-semibold text-slate-600">المستبعد: </span>
                <span className="text-slate-600">{dec.excludedItems.join(' · ')}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Tab 1: Complete One-Click PowerShell .accdb Auto-Builder */}
      {viewMode === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              توليد قاعدة <span dir="ltr" className="mono-num text-teal-800">LabHR_DB.accdb</span> الكاملة
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              يبني هذا السكربت قاعدة Microsoft Access حقيقية متكاملة على جهازك بنظام Windows: ينشئ الجداول والعلاقات ويستورد السجلات الحية ويبني <strong>{formSpecs.length} نموذجاً عربياً</strong> و<strong>{reportSpecs.length} تقارير جاهزة للطباعة</strong> و<strong>{queries.length} استعلاماً</strong> و<strong>{vbaModules.length} وحدات VBA</strong> ويضبط الشاشة الرئيسية لتُفتح تلقائياً عند التشغيل.
            </p>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-800">خطوات التشغيل (Windows + Microsoft Access):</div>
              <ol className="space-y-2 text-xs text-slate-600 leading-relaxed list-decimal list-inside">
                <li>نزّل <span dir="ltr" className="mono-num">Build_LabHR_DB.ps1</span> و<span dir="ltr" className="mono-num">Run_Build_Access.bat</span> في مجلد واحد.</li>
                <li>(اختياري لحقن VBA تلقائياً): فعّل <span dir="ltr" className="mono-num text-[11px]">Trust access to the VBA project object model</span> من إعدادات Access.</li>
                <li>انقر نقرتين على <span dir="ltr" className="mono-num">Run_Build_Access.bat</span> وسيُنشأ ويُفتح الملف مباشرة على <span dir="ltr" className="mono-num">frmMainDashboard</span>.</li>
              </ol>
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2.5 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500 text-[11px]">الجداول</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{SCHEMA_TABLES.length + 1}</div>
                <div className="text-[10px] text-slate-500">شاملاً الإعدادات</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500 text-[11px]">النماذج</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{formSpecs.length}</div>
                <div className="text-[10px] text-slate-500">واجهات RTL حية</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500 text-[11px]">التقارير</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{reportSpecs.length}</div>
                <div className="text-[10px] text-slate-500">مع إجماليات DSum</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500 text-[11px]">الاستعلامات</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{queries.length}</div>
                <div className="text-[10px] text-slate-500">إحصاء وتدقيق</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500 text-[11px]">وحدات VBA</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{vbaModules.length}</div>
                <div className="text-[10px] text-slate-500">رواتب وفاحص</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500 text-[11px]">السجلات الحية</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{totalLiveRows}</div>
                <div className="text-[10px] text-slate-500">بياناتك الحالية</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={handleDownloadBuilder}
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                <Download className="w-4 h-4" />
                تنزيل Build_LabHR_DB.ps1
              </button>
              <button
                type="button"
                onClick={handleDownloadBatch}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md"
              >
                <Play className="w-3.5 h-3.5" />
                Run_Build_Access.bat
              </button>
              <button
                type="button"
                onClick={handleDownloadReadme}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md"
              >
                <BookOpen className="w-3.5 h-3.5" />
                دليل التشغيل العربي
              </button>
              <button
                type="button"
                onClick={() => copyText('ps', psBuilder, 'سكربت PowerShell')}
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md"
              >
                {copiedKey === 'ps' ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'ps' ? 'تم النسخ' : 'نسخ السكربت الكامل للحافظة'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-slate-950 text-slate-100 rounded-lg border border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span dir="ltr" className="mono-num text-xs text-slate-200">Build_LabHR_DB.ps1</span>
                <span className="text-[11px] text-slate-400">· معاينة حية</span>
              </div>
              <span dir="ltr" className="text-[11px] text-slate-400 mono-num">UTF-8 · COM / DAO</span>
            </div>
            <pre dir="ltr" className="p-4 text-[11px] font-mono leading-relaxed overflow-auto max-h-[540px] text-slate-200 text-left">
              {psBuilder.slice(0, 9500)}
              {psBuilder.length > 9500 ? '\n\n# ... (full script with all 24+1 tables, live rows, 22 queries, 6 VBA modules, 12 Forms & 9 Reports is included on download) ...' : ''}
            </pre>
          </div>
        </div>
      )}

      {/* Tab 2: Native Access Forms & Reports Blueprints + Live Simulated Desktop Preview */}
      {viewMode === 'blueprints' && (
        <div className="space-y-6">
          {/* Simulated Access Desktop Dashboard Preview */}
          <div className="border border-slate-300 rounded-lg overflow-hidden bg-[#F4F6F9]">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-slate-300">
                  معاينة حية للواجهة الرئيسية داخل Microsoft Access ·{' '}
                  <span dir="ltr" className="mono-num text-teal-300">frmMainDashboard</span>
                </div>
                <h2 className="text-base font-bold mt-0.5">{mainDashboardSpec.arabicTitle}</h2>
              </div>
              <span className="text-[11px] text-slate-300 bg-slate-800 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                <span dir="ltr" className="mono-num">StartupForm · RTL</span>
                <span>·</span>
                <span>{db.settings.CompanyName}</span>
              </span>
            </div>
            <div className="p-5 space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { t: 'الموظفون النشطون', v: analytics.activeEmployees.toString(), s: 'GetActiveEmployeesCount()' },
                  { t: 'إجمالي صافي الرواتب', v: Math.round(analytics.totalNetPayroll).toLocaleString('en-US'), s: 'GetMonthlyNetPayroll()' },
                  { t: 'متوسط الراتب الأساسي', v: Math.round(db.employeeFinancial.reduce((sum, f) => sum + f.BasicSalary, 0) / Math.max(1, db.employeeFinancial.length)).toLocaleString('en-US'), s: 'GetAverageBasicSalary()' },
                  { t: 'نسبة الالتزام بالدوام', v: `${analytics.punctualityRate}%`, s: 'GetPunctualityRate()' },
                  { t: 'الطلبات المعلقة', v: String(analytics.pendingLeavesCount + analytics.pendingPermissionsCount), s: 'GetPendingApprovalsCount()' },
                  { t: 'رصيد السلف المتبقي', v: Math.round(analytics.loansRemaining).toLocaleString('en-US'), s: 'GetTotalLoanBalance()' },
                  { t: 'تنبيهات الوثائق', v: String(analytics.complianceAlertsTotal), s: 'GetExpiringAlertsCount()' },
                  { t: 'متوسط تقييم الأداء', v: `${analytics.avgAppraisalScore}/100`, s: 'GetAverageAppraisalScore()' },
                ].map((k) => (
                  <div key={k.t} className="bg-white border border-slate-200 border-r-4 border-r-teal-700 rounded p-3">
                    <div className="text-[11px] text-slate-500">{k.t}</div>
                    <div dir="ltr" className="text-xl font-bold text-slate-900 tabular-nums text-right mt-1">
                      {k.v}
                    </div>
                    <div dir="ltr" className="text-[10px] mono-num text-teal-800 text-right mt-1 truncate">
                      {k.s}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  أزرار التنقل والعمليات المربوطة بأحداث <span dir="ltr" className="mono-num">OnClick</span> داخل Access:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {mainDashboardSpec.actions.map((a) => (
                    <div
                      key={a.label}
                      className="bg-white border border-slate-300 rounded px-3 py-2 text-center shadow-2xs"
                    >
                      <div className="text-xs font-semibold text-slate-900">{a.label}</div>
                      <div dir="ltr" className="text-[10px] mono-num text-slate-500 truncate mt-0.5">
                        {a.onClickExpr}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md p-1">
              {[
                { id: 'all' as const, label: `الكل (${uiBlueprints.length})` },
                { id: 'Form' as const, label: `النماذج (${formSpecs.length})` },
                { id: 'Report' as const, label: `التقارير (${reportSpecs.length})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBpFilter(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded ${
                    bpFilter === opt.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              تُبنى جميع هذه النماذج والتقارير تلقائياً داخل ملف <span dir="ltr" className="mono-num">.accdb</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredBlueprints.map((bp) => (
              <div key={bp.objectName} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span>{bp.type === 'Form' ? 'نموذج Access' : 'تقرير Access'}</span>
                      <span>·</span>
                      <span dir="ltr" className="mono-num text-teal-800 font-medium">{bp.objectName}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mt-1">{bp.arabicTitle}</h3>
                  </div>
                </div>
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-800">المصدر: </strong>
                  <span dir="ltr" className="mono-num">{bp.recordSource}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{bp.layoutNotes}</p>
                <div className="pt-2 border-t border-slate-100 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-700">العناصر والأزرار:</div>
                  <div className="text-[11px] text-slate-600 leading-relaxed">
                    {bp.controls.slice(0, 6).join(' · ')}
                    {bp.controls.length > 6 ? ` · (+${bp.controls.length - 6} عناصر أخرى)` : ''}
                  </div>
                </div>
                <div className="pt-1.5 border-t border-slate-100 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-700">الأحداث المبرمجة:</div>
                  <div dir="ltr" className="text-[11px] text-slate-600 mono-num bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-left overflow-x-auto">
                    {bp.events.slice(0, 3).join('\n')}
                    {bp.events.length > 3 ? `\n... (+${bp.events.length - 3} events)` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Saved Access Queries + Live Preview */}
      {viewMode === 'queries' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {queryCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setQueryCategory(cat);
                    const first = cat === 'الكل' ? queries[0] : queries.find((q) => q.category === cat);
                    if (first) setSelectedQueryName(first.name);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                    queryCategory === cat
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = exportAllAccessQueriesExcel(db);
                  onNotify(
                    'success',
                    `تم تصدير مصنف الاستعلامات المتوافق مع Access (${res.queriesCount} استعلاماً · ${res.sheetsCount} ورقة · ${res.totalRows} صف).`
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                تصدير الاستعلامات (Excel)
              </button>
              <button
                type="button"
                onClick={() => {
                  void syncRelationalTablesToAccess(db).then((res) => {
                    if (res.ok) {
                      onNotify(
                        'success',
                        `تم تحديث LabHR_DB.accdb (${res.tablesCreated} جدول جديد · ${res.tablesSynced} محدث · ${res.rowsInserted} صف · ${res.queriesCreated} استعلام).`
                      );
                    } else {
                      onNotify('info', res.error || 'المزامنة المباشرة تعمل عند التشغيل عبر أيقونة النظام أو Start-LabHR-Offline.bat على Windows.');
                    }
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                مزامنة إلى .accdb
              </button>
              <button
                type="button"
                onClick={handleDownloadQueriesSql}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                تنزيل SQL ({queries.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
                الاستعلامات المحفوظة ({filteredQueries.length})
              </div>
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {filteredQueries.map((q) => (
                  <button
                    key={q.name}
                    type="button"
                    onClick={() => setSelectedQueryName(q.name)}
                    className={`w-full px-4 py-2.5 text-right transition-colors ${
                      selectedQuery.name === q.name ? 'bg-teal-50 text-teal-900' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold">{q.arabicTitle}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between gap-2">
                      <span dir="ltr" className="mono-num truncate">{q.name}</span>
                      <span className="shrink-0">{q.category}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-sm font-bold text-slate-900">{selectedQuery.arabicTitle}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{selectedQuery.description}</div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-md">
                    <button
                      type="button"
                      onClick={() => setQueryPanelMode('preview')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${
                        queryPanelMode === 'preview' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      <Table2 className="w-3 h-3" />
                      معاينة النتائج
                    </button>
                    <button
                      type="button"
                      onClick={() => setQueryPanelMode('sql')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${
                        queryPanelMode === 'sql' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      SQL
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(selectedQuery.name, selectedQuery.sql, selectedQuery.name)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded"
                  >
                    {copiedKey === selectedQuery.name ? <Check className="w-3.5 h-3.5 text-teal-300" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === selectedQuery.name ? 'نُسخ' : 'نسخ'}
                  </button>
                </div>
              </div>

              {queryPanelMode === 'preview' && livePreview ? (
                <div className="p-4 space-y-3">
                  <div className="text-xs text-slate-500">{livePreview.note}</div>
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-xs text-right">
                      <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
                        <tr>
                          {livePreview.headers.map((h) => (
                            <th key={h} className="py-2 px-2.5 whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {livePreview.rows.length === 0 ? (
                          <tr>
                            <td colSpan={livePreview.headers.length} className="py-6 text-center text-slate-500">
                              لا توجد صفوف حالياً لهذا الاستعلام.
                            </td>
                          </tr>
                        ) : (
                          livePreview.rows.slice(0, 40).map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/70">
                              {row.map((cell, ci) => (
                                <td key={ci} className="py-2 px-2.5 text-slate-800 tabular-nums whitespace-nowrap">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <pre dir="ltr" className="p-5 bg-slate-950 text-xs font-mono leading-relaxed overflow-auto max-h-[480px] text-slate-200 text-left">
                  {selectedQuery.sql}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: VBA Modules */}
      {viewMode === 'vba' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">وحدات VBA ({vbaModules.length})</span>
              <button
                type="button"
                onClick={handleDownloadAllVba}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                تحميل الكل
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {vbaModules.map((mod) => (
                <button
                  key={mod.moduleName}
                  type="button"
                  onClick={() => setSelectedVbaName(mod.moduleName)}
                  className={`w-full px-4 py-3 text-right transition-colors ${
                    selectedVba.moduleName === mod.moduleName
                      ? 'bg-teal-50 text-teal-900'
                      : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold">{mod.arabicTitle}</div>
                  <div dir="ltr" className="mono-num text-[11px] text-slate-500 mt-0.5 text-right">{mod.moduleName}.bas</div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{mod.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 bg-slate-950 text-slate-100 rounded-lg border border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div dir="ltr" className="mono-num text-xs text-teal-300 text-right">{selectedVba.moduleName}.bas</div>
                <div className="text-xs text-slate-400 mt-0.5">{selectedVba.arabicTitle}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(selectedVba.moduleName, selectedVba.code, selectedVba.moduleName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded"
                >
                  {copiedKey === selectedVba.moduleName ? <Check className="w-3.5 h-3.5 text-teal-300" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === selectedVba.moduleName ? 'تم النسخ' : 'نسخ الكود'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadVba(selectedVba.moduleName, selectedVba.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded"
                >
                  <Download className="w-3.5 h-3.5" />
                  تنزيل .bas
                </button>
              </div>
            </div>
            <pre dir="ltr" className="p-5 text-xs font-mono leading-relaxed overflow-auto max-h-[520px] text-slate-200 text-left">
              {selectedVba.code}
            </pre>
          </div>
        </div>
      )}

      {/* Tab 5: Table Inspector */}
      {viewMode === 'inspector' && (
        <>
          <div className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-4 py-3">
            <strong className="text-slate-700">حقول مستبعدة مسبقاً:</strong> {EARLIER_EXCLUDED_FIELDS.join(' · ')}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-600 flex items-center gap-2">
                <Database className="w-3.5 h-3.5" />
                قائمة الجداول المعتمدة ({SCHEMA_TABLES.length})
              </div>
              <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                {SCHEMA_TABLES.map((tbl) => {
                  const isActive = tbl.tableName === selectedTableName;
                  return (
                    <button
                      key={tbl.tableName}
                      type="button"
                      onClick={() => setSelectedTableName(tbl.tableName)}
                      className={`w-full px-4 py-2.5 text-right transition-colors flex items-center justify-between gap-2 ${
                        isActive ? 'bg-teal-50 text-teal-900' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{tbl.arabicTitle}</div>
                        <div dir="ltr" className="mono-num text-xs text-slate-500 truncate text-right">{tbl.tableName}</div>
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums shrink-0">
                        {tbl.fields.length} حقل
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <h2 className="text-base font-bold text-slate-900">
                    {selectedTable.arabicTitle} (<span dir="ltr" className="mono-num text-teal-800">{selectedTable.tableName}</span>)
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportSingleExcel(selectedTable.tableName)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md"
                    >
                      <Download className="w-3.5 h-3.5" />
                      تصدير Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportSingleCsv(selectedTable.tableName)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md"
                    >
                      <Download className="w-3.5 h-3.5" />
                      تصدير CSV
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{selectedTable.relationshipSummary}</p>
                <p className="text-xs text-slate-500">{selectedTable.validationNote}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3">اسم الحقل (EN)</th>
                      <th className="py-2.5 px-3">التسمية العربية (Caption)</th>
                      <th className="py-2.5 px-3">النوع</th>
                      <th className="py-2.5 px-3">الحجم</th>
                      <th className="py-2.5 px-3">مطلوب</th>
                      <th className="py-2.5 px-3">الفهرس / الربط</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedTable.fields.map((f) => (
                      <tr key={f.name} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 mono-num font-medium text-slate-900 whitespace-nowrap">
                          {f.name}
                          {f.isPK && <span className="mr-1.5 text-[10px] font-sans font-bold text-teal-700">PK</span>}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800">{f.caption}</td>
                        <td className="py-2.5 px-3 mono-num text-slate-600 whitespace-nowrap">{f.dataType}</td>
                        <td className="py-2.5 px-3 mono-num text-slate-500">{f.size}</td>
                        <td className="py-2.5 px-3 text-slate-700">{f.required ? 'نعم' : 'لا'}</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {f.fkTo ? <span dir="ltr" className="mono-num text-teal-700">FK → {f.fkTo}</span> : f.indexed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Tab 6: ERD */}
      {viewMode === 'erd' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">مخطط العلاقات المرجعية والتقسيم المعياري (1:1 &amp; 1:∞)</h2>
            <p className="text-xs text-slate-500 mt-1">
              يوضح ارتباط <span dir="ltr" className="mono-num">tblEmployees</span> بكل من{' '}
              <span dir="ltr" className="mono-num">tblEmployeeFinancial</span> و
              <span dir="ltr" className="mono-num">tblEmployeeCompliance</span> بعلاقة واحد-لواحد (القرار 1 = الخيار 2).
            </p>
          </div>
          <div className="overflow-x-auto" dir="ltr">
            <svg viewBox="0 0 920 420" className="w-full min-w-[760px] h-auto" direction="ltr" role="img" aria-label="مخطط علاقات قاعدة البيانات">
              <g stroke="#0f766e" strokeWidth="1.8" fill="none">
                <path d="M 215 84 L 285 84" />
                <path d="M 118 140 L 118 240 L 285 240" />
                <path d="M 385 140 L 385 182" />
                <path d="M 490 212 L 600 212 L 600 88 L 645 88" stroke="#0f172a" strokeDasharray="5 3" />
                <path d="M 490 245 L 645 245" stroke="#0f172a" strokeDasharray="5 3" />
                <path d="M 385 312 L 385 362 L 645 362" />
                <path d="M 285 275 L 230 275 L 230 322 L 320 322 L 320 312" stroke="#64748b" />
              </g>
              <g fill="#0f172a" fontSize="11" fontFamily="IBM Plex Mono, monospace" textAnchor="middle" direction="ltr">
                <text x="250" y="74">1 : ∞</text>
                <text x="195" y="232">1 : ∞</text>
                <text x="410" y="164">1 : ∞</text>
                <text x="556" y="78" fill="#0f766e" fontWeight="600">1 : 1</text>
                <text x="568" y="237" fill="#0f766e" fontWeight="600">1 : 1</text>
                <text x="515" y="354">1 : ∞</text>
                <text x="206" y="302" fill="#475569" fontFamily="IBM Plex Sans Arabic, sans-serif">ذاتية</text>
              </g>
              <ErdBox x={20} y={30} w={195} h={110} title="tblDepartments" sub="الإدارات والأقسام" fields={['PK DepartmentID', 'DepartmentName', 'DepartmentCode (U)']} />
              <ErdBox x={285} y={30} w={205} h={110} title="tblPositions" sub="الوظائف" fields={['PK PositionID', 'FK DepartmentID', 'PositionName']} />
              <ErdBox x={285} y={182} w={205} h={130} title="tblEmployees" sub="الأساسي والوظيفي (40 حقلاً)" fields={['PK EmployeeID', 'FK DepartmentID / PositionID', 'FK DirectManagerID (Self)', 'EmployeeCode (U) · FingerprintID']} accent />
              <ErdBox x={645} y={30} w={255} h={116} title="tblEmployeeFinancial" sub="المالية والتأمين الصحي (1:1)" fields={['PK/FK EmployeeID', 'BasicSalary · IBAN · BankName', 'HealthInsuranceNo · CostCenter']} accent />
              <ErdBox x={645} y={182} w={255} h={116} title="tblEmployeeCompliance" sub="الامتثال والرخص (1:1)" fields={['PK/FK EmployeeID', 'HealthInsuranceExpiry', 'Professional / Driving License']} accent />
              <ErdBox x={645} y={322} w={255} h={80} title="باقي الوحدات التشغيلية" sub="العقود · الحضور · الإجازات · الرواتب · السلف" fields={['FK EmployeeID في 14 جدولاً فرعياً']} />
            </svg>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-2.5 px-3">من جدول</th>
                  <th className="py-2.5 px-3">إلى جدول</th>
                  <th className="py-2.5 px-3">النوع</th>
                  <th className="py-2.5 px-3">فرض التكامل</th>
                  <th className="py-2.5 px-3">تتالي التحديث / الحذف</th>
                  <th className="py-2.5 px-3">الوصف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SCHEMA_RELATIONS.map((rel, i) => (
                  <tr key={i}>
                    <td dir="ltr" className="py-2.5 px-3 mono-num text-right">{rel.fromTable}.{rel.fromField}</td>
                    <td dir="ltr" className="py-2.5 px-3 mono-num text-right">{rel.toTable}.{rel.toField}</td>
                    <td dir="ltr" className="py-2.5 px-3 mono-num font-bold text-teal-800 text-right">{rel.cardinality}</td>
                    <td className="py-2.5 px-3">{rel.enforceIntegrity ? 'نعم' : 'لا'}</td>
                    <td className="py-2.5 px-3">
                      {rel.cascadeUpdate ? 'تحديث ✓' : 'تحديث ×'} · {rel.cascadeDelete ? 'حذف ✓' : 'حذف ×'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{rel.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 7: SQL DDL + CSV Table Pack */}
      {viewMode === 'sql' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">تصدير بيانات كل جدول بصيغة Excel أو CSV للاستيراد المباشر داخل Access</h2>
            <p className="text-xs text-slate-500">
              ملفات Excel (.xlsx) و CSV بترميز UTF-8 BOM وأسماء أعمدة إنجليزية مطابقة تماماً للجداول في Access.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {SCHEMA_TABLES.map((t) => {
                const count = getExportableTableRows(db, t.tableName)?.rows.length ?? 0;
                return (
                  <div
                    key={t.tableName}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-right bg-slate-50 border border-slate-200 rounded-md"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{t.arabicTitle}</div>
                      <div dir="ltr" className="mono-num text-[11px] text-slate-500 truncate text-right">{t.tableName}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] font-bold text-slate-600 tabular-nums ml-1">{count}</span>
                      <button
                        type="button"
                        onClick={() => handleExportSingleExcel(t.tableName)}
                        title={`تصدير ${t.tableName} بصيغة Excel`}
                        className="px-1.5 py-1 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded"
                      >
                        XLSX
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportSingleCsv(t.tableName)}
                        title={`تصدير ${t.tableName} بصيغة CSV`}
                        className="px-1.5 py-1 text-[10px] font-semibold bg-white hover:bg-teal-50 text-teal-800 border border-slate-200 hover:border-teal-300 rounded"
                      >
                        CSV
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-950 text-slate-100 rounded-lg border border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-4">
              <span dir="ltr" className="mono-num text-xs text-slate-300">HR_System_Access_DDL.sql</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('ddl', accessSql, 'سكربت SQL DDL')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded"
                >
                  {copiedKey === 'ddl' ? <Check className="w-3.5 h-3.5 text-teal-300" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'ddl' ? 'تم النسخ' : 'نسخ السكربت'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSql}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded"
                >
                  <Download className="w-3.5 h-3.5" />
                  تحميل
                </button>
              </div>
            </div>
            <pre dir="ltr" className="p-5 text-xs font-mono leading-relaxed overflow-auto max-h-[500px] text-slate-200 text-left">
              {accessSql}
            </pre>
          </div>
        </div>
      )}
      {/* Tab 8: Prompt Coverage Matrix & Roadmap */}
      {viewMode === 'coverage' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">مصفوفة المطابقة والشفافية مع المواصفات التنفيذية</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  مقارنة واضحة بين متطلبات نظام المشاريع والموارد البشرية وما هو مبني فعلياً مقابل وحدات الـ ERP المالية/المخزنية المستقبلية.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportDataDictionary}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  تصدير قاموس البيانات
                </button>
                <button
                  type="button"
                  onClick={handleDownloadFeBeGuide}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  دليل فصل FE/BE
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">المجال الوظيفي</th>
                    <th className="py-3 px-4">البنود المشمولة</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">ملاحظات هندسية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PROMPT_COVERAGE_MATRIX.map((row) => (
                    <tr key={row.domain} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-900">{row.domain}</td>
                      <td className="py-3 px-4 text-xs text-slate-700 leading-relaxed">{row.itemsCovered}</td>
                      <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${
                        row.status === 'مكتمل' ? 'text-emerald-700' : row.status === 'مدعوم جزئياً' ? 'text-amber-700' : 'text-slate-500'
                      }`}>
                        {row.status}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 leading-relaxed">{row.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ErdBox({
  x,
  y,
  w,
  h,
  title,
  sub,
  fields,
  accent,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub: string;
  fields: string[];
  accent?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect width={w} height={h} rx="6" fill="#ffffff" stroke={accent ? '#0f766e' : '#cbd5e1'} strokeWidth={accent ? 1.8 : 1.2} />
      <rect width={w} height="28" rx="6" fill={accent ? '#0f172a' : '#f1f5f9'} />
      <rect y="20" width={w} height="8" fill={accent ? '#0f172a' : '#f1f5f9'} />
      <text x={w / 2} y="18" fill={accent ? '#ffffff' : '#0f172a'} fontSize="11.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600" textAnchor="middle">
        {title}
      </text>
      <text x={w / 2} y="44" fill="#64748b" fontSize="10.5" fontFamily="IBM Plex Sans Arabic, sans-serif" textAnchor="middle">
        {sub}
      </text>
      {fields.map((f, i) => (
        <text key={f} x={w / 2} y={66 + i * 16} fill="#334155" fontSize="9.8" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
          {f}
        </text>
      ))}
    </g>
  );
}
