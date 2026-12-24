import { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  Download,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Save,
  AlertCircle,
} from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import {
  fetchAccessDiskBackups,
  openAccessDataFolder,
  syncRelationalTablesToAccess,
  triggerAccessDiskBackup,
  type AccessBridgeStatus,
  type AccessDiskBackupItem,
} from '../utils/accessBridge';

interface AccessDatabasePanelProps {
  db: HRDatabase;
  status: AccessBridgeStatus;
  saving: boolean;
  onRefreshStatus: () => Promise<void>;
  onForceSave: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AccessDatabasePanel({
  db,
  status,
  saving,
  onRefreshStatus,
  onForceSave,
  onNotify,
}: AccessDatabasePanelProps) {
  const [syncing, setSyncing] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [diskBackups, setDiskBackups] = useState<AccessDiskBackupItem[]>([]);

  useEffect(() => {
    if (!status.available) {
      setDiskBackups([]);
      return;
    }
    void fetchAccessDiskBackups().then(setDiskBackups);
  }, [status.available, status.backupsCount, status.lastBackupFile]);

  const handleSyncRelational = async () => {
    setSyncing(true);
    try {
      const res = await syncRelationalTablesToAccess(db);
      if (res.ok) {
        onNotify(
          'success',
          `تم بناء ومزامنة LabHR_DB.accdb بنجاح (${res.tablesCreated} جدول جديد · ${res.tablesSynced} جدول محدث · ${res.rowsInserted} صف · ${res.queriesCreated} استعلام).`
        );
        await onRefreshStatus();
      } else {
        onNotify('error', res.error || 'تعذرت مزامنة الجداول العلائقية مع Access.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleDiskBackup = async () => {
    setBackingUp(true);
    try {
      const res = await triggerAccessDiskBackup();
      if (res.ok) {
        onNotify('success', `تم إنشاء نسخة احتياطية على القرص: ${res.file} (${res.sizeKb ?? 0} KB).`);
        await onRefreshStatus();
        setDiskBackups(await fetchAccessDiskBackups());
      } else {
        onNotify('error', res.error || 'تعذر إنشاء نسخة احتياطية على القرص.');
      }
    } finally {
      setBackingUp(false);
    }
  };

  const handleOpenFolder = async () => {
    const ok = await openAccessDataFolder();
    if (!ok) {
      onNotify('info', 'فتح مجلد البيانات متاح عند التشغيل على Windows عبر Start-LabHR-Offline.bat.');
    }
  };

  const isAccess = status.mode === 'access';
  const isFileMirror = status.mode === 'file';

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              isAccess
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : isFileMirror
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
            }`}
          >
            {isAccess ? (
              <Database className="w-5 h-5" />
            ) : isFileMirror ? (
              <HardDrive className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                قاعدة بيانات Microsoft Access المحلية (<span dir="ltr" className="mono-num">LabHR_DB.accdb</span>)
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded border whitespace-nowrap ${
                  isAccess
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : isFileMirror
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {isAccess && <CheckCircle2 className="w-3.5 h-3.5" />}
                {isAccess
                  ? 'متصل — حفظ مباشر في Access'
                  : isFileMirror
                    ? 'حفظ على القرص (بانتظار محرك Access)'
                    : 'وضع معاينة المتصفح'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {isAccess
                ? 'يُنشئ النظام ملف قاعدة البيانات تلقائياً ويحفظ جميع التعديلات فوراً داخل LabHR_DB.accdb مع نسخة مطابقة على القرص ونسخ احتياطية متجددة.'
                : isFileMirror
                  ? 'تُحفظ بياناتك الآن فعلياً على القرص الصلب في ملف آمن (LabHR_DB.db.json). لتفعيل الإنشاء والكتابة المباشرة داخل LabHR_DB.accdb ثبّت حزمة Microsoft Access أو accessdatabaseengine_X64.exe أوفلاين.'
                  : 'عند نسخ النظام وتشغيله على Windows عبر أيقونة سطح المكتب أو Start-LabHR-Offline.bat، يتحول الحفظ تلقائياً إلى ملف قاعدة بيانات LabHR_DB.accdb محلياً على جهازك.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshStatus()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${saving ? 'animate-spin' : ''}`} />
          فحص الاتصال
        </button>
      </div>

      {status.available && (
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="border border-slate-200 rounded-md p-3 bg-slate-50/60">
              <div className="text-slate-500">مسار قاعدة البيانات</div>
              <div dir="ltr" className="mono-num text-[11px] font-semibold text-slate-900 mt-1 break-all">
                {isAccess ? status.dbPath : status.fileMirrorPath}
              </div>
            </div>
            <div className="border border-slate-200 rounded-md p-3 bg-slate-50/60">
              <div className="text-slate-500">المحرك النشط</div>
              <div dir="ltr" className="mono-num text-[11px] font-semibold text-slate-900 mt-1">
                {status.engine || '—'}
              </div>
            </div>
            <div className="border border-slate-200 rounded-md p-3 bg-slate-50/60">
              <div className="text-slate-500">محتوى ملف Access</div>
              <div className="font-semibold text-slate-900 mt-1 tabular-nums">
                {isAccess
                  ? `${status.tablesCount} جدول · ${status.queriesCount} استعلام · ${status.dbSizeKb} KB`
                  : 'سيتم بناؤه فور تثبيت محرك ACE'}
              </div>
            </div>
            <div className="border border-slate-200 rounded-md p-3 bg-slate-50/60">
              <div className="text-slate-500">آخر حفظ موثّق</div>
              <div dir="ltr" className="mono-num text-[11px] font-semibold text-slate-900 mt-1">
                {status.updatedAt || 'لم يُحفظ بعد'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void onForceSave()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-md whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'جارٍ الحفظ...' : isAccess ? 'حفظ فوري في Access' : 'حفظ فوري على القرص'}
            </button>

            <button
              type="button"
              disabled={syncing || !isAccess}
              onClick={() => void handleSyncRelational()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-md whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              {syncing ? 'جارٍ البناء والمزامنة...' : 'بناء ومزامنة 47 جدولاً و34 استعلاماً'}
            </button>

            <button
              type="button"
              disabled={backingUp}
              onClick={() => void handleDiskBackup()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              {backingUp ? 'جارٍ النسخ...' : 'نسخة احتياطية على القرص'}
            </button>

            <button
              type="button"
              onClick={() => void handleOpenFolder()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-md whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              فتح مجلد البيانات
            </button>

            {status.dbExists && (
              <a
                href="/api/access/download-db"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                تنزيل LabHR_DB.accdb
              </a>
            )}
          </div>

          {diskBackups.length > 0 && (
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                أحدث النسخ الاحتياطية المحفوظة على القرص الصلب (<span dir="ltr" className="mono-num">data\backups\</span>)
              </div>
              <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                {diskBackups.slice(0, 8).map((bk) => (
                  <div key={bk.name} className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
                    <span dir="ltr" className="mono-num text-slate-800 truncate">{bk.name}</span>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 shrink-0">
                      <span dir="ltr" className="mono-num">{bk.sizeKb} KB</span>
                      <span dir="ltr" className="mono-num">{bk.modifiedAt}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
