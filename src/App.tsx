import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  BellRing,
  Building2,
  CalendarClock,
  CalendarDays,
  Clock,
  Database,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  HardHat,
  Keyboard,
  Landmark,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Receipt,
  Scale,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  Trash2,
  UserCircle2,
  Users,
  Wallet,
  Banknote,
  X,
} from 'lucide-react';
import type {
  Allowance,
  Appraisal,
  AssetCustody,
  AssistanceRecord,
  AttendanceRecord,
  AuditLogEntry,
  Bonus,
  CareRecord,
  CatalogItem,
  CatalogKey,
  Contract,
  DebtRecord,
  DeductionRecord,
  DeductionType,
  Department,
  DocumentRecord,
  EmployeeAttachment,
  EmployeeCompliance,
  EmployeeCore,
  EmployeeFinancial,
  ExpenseRecord,
  Experience,
  Holiday,
  HRDatabase,
  LabEntryExitRecord,
  LabMove,
  LeaveRequest,
  LeaveType,
  Loan,
  NavSectionId,
  NumberSeriesItem,
  OvertimeRequest,
  Penalty,
  PermissionRequest,
  Position,
  Project,
  Qualification,
  RecoverySnapshot,
  RemittanceRecord,
  ScheduledVisitRecord,
  Shift,
  Site,
  SystemSettings,
  SystemUser,
  TerminationRecord,
  TrainingCourse,
  WorkCycle,
} from './types/hr';
import type {
  Account,
  InventoryItem,
  JournalEntry,
  PurchaseOrder,
  StockMovement,
  Supplier,
  Voucher,
  Warehouse,
} from './types/erp';
import {
  createJournalFromVoucher,
  createPayrollJournalEntry,
  createReverseJournalEntry,
  validateSupplyVoucherNumber,
  validateJournalForPosting,
  validateStockMovement,
} from './utils/erpEngine';
import { createEmptyCatalogs, createEmptyDatabase } from './data/emptyDatabase';
import { configureSystemMetadataStore, readSystemMetadata, writeSystemMetadata } from './utils/systemMetadataStore';
import { generateMonthlyPayroll } from './utils/hrEngine';
import { applyDataDoctorFix } from './utils/analyticsAndDoctor';
import {
  applyBulkAction,
  computeDeductionAmount,
  type BulkActionParams,
} from './utils/masterControl';
import {
  generateNextDocNumber,
  generateNextUniqueDocNumber,
  getActiveUser,
  hasPermission,
  type ImportStagingRow,
} from './utils/fieldOpsAndGovernance';
import { downloadJsonBackup, saveAutoBackupSnapshot } from './utils/autoBackup';
import { DashboardView } from './components/DashboardView';
import { OrganizationView } from './components/OrganizationView';
import { FieldOperationsView } from './components/FieldOperationsView';
import { EmployeesView } from './components/EmployeesView';
import { EmployeeFormModal } from './components/EmployeeFormModal';
import { ContractsView } from './components/ContractsView';
import { AttendanceView } from './components/AttendanceView';
import {
  applyBulkDecisionToDb,
  type DecisionStatus,
  type DecisionTarget,
} from './utils/decisionReview';
import { LeavesView, type LeavesTabId } from './components/LeavesView';
import { PayrollView } from './components/PayrollView';
import { LoansRewardsView } from './components/LoansRewardsView';
import { PerformanceView } from './components/PerformanceView';
import { EndOfServiceView } from './components/EndOfServiceView';
import { SchemaExplorerView } from './components/SchemaExplorerView';
import { SettingsAuditView } from './components/SettingsAuditView';
import { ReportsCenterView } from './components/ReportsCenterView';
import { AccountingVouchersView } from './components/AccountingVouchersView';
import { ProcurementInventoryView } from './components/ProcurementInventoryView';
import { ExpensesView } from './components/ExpensesView';
import { LabGateLogView } from './components/LabGateLogView';
import { VisitsLeavesScheduleView } from './components/VisitsLeavesScheduleView';
import { DebtsRemittancesView } from './components/DebtsRemittancesView';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import { RecycleBinModal } from './components/RecycleBinModal';
import { UndoToastBar } from './components/UndoToastBar';
import { RemindersDrawer } from './components/RemindersDrawer';
import { EndOfServiceModal } from './components/EndOfServiceModal';
import { LetterGeneratorModal } from './components/LetterGeneratorModal';
import { EmployeeLedgerModal } from './components/EmployeeLedgerModal';
import {
  createRecycleEntry,
  loadRecycleBin,
  purgeAllRecycleEntries,
  pushRecycleEntry,
  removeRecycleEntry,
  type RecycleBinEntry,
} from './utils/recycleBin';
import {
  getDueReminders,
  loadReminders,
  saveReminders,
  type DataHealthIssue,
  type PersonalReminder,
} from './utils/operationsSuite';
import {
  applyUiPreferences,
  getBackupReminderStatus,
  getLastManualBackupAt,
  loadColorMode,
  loadFontScale,
  recordManualBackupNow,
  saveColorMode,
  saveFontScale,
  snoozeBackupReminder,
  type ColorMode,
  type FontScale,
} from './utils/uiPreferences';
import { formatMonthAr, isMonthLocked } from './utils/monthLock';
import {
  fetchAccessBridgeStatus,
  loadStateFromAccessBridge,
  saveStateToAccessBridge,
  syncRelationalTablesToAccess,
  type AccessBridgeStatus,
} from './utils/accessBridge';

const STORAGE_KEY = 'lab_hr_db_v1';
const LEGACY_STORAGE_KEY = 'almadar_hrms_db_v1';
const SNAPSHOTS_KEY = 'lab_hr_snapshots_v1';
const LEGACY_SNAPSHOTS_KEY = 'almadar_hrms_snapshots_v1';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'لوحة المعلومات والإحصائيات', icon: LayoutDashboard },
  { id: 'reports', label: 'مركز التقارير الشامل', icon: FileBarChart2 },
  { id: 'organization', label: 'الهيكل التنظيمي', icon: Building2 },
  { id: 'fieldops', label: 'المواقع والعمل الميداني', icon: HardHat },
  { id: 'employees', label: 'الموظفون', icon: Users },
  { id: 'contracts', label: 'العقود والبدلات', icon: FileSpreadsheet },
  { id: 'attendance', label: 'الحضور والورديات', icon: Clock },
  { id: 'leaves', label: 'الإجازات والمأذونيات والعطلات', icon: CalendarClock },
  { id: 'payroll', label: 'مسير الرواتب', icon: Wallet },
  { id: 'loans', label: 'السلف والمكافآت والرعاية والمساعدات والعُهد', icon: Banknote },
  { id: 'performance', label: 'التقييم والتدريب', icon: Award },
  { id: 'accounting', label: 'المحاسبة والسندات المالية', icon: Scale },
  { id: 'expenses', label: 'مصروفات ونفقات', icon: Receipt },
  { id: 'supply', label: 'المشتريات والمخازن', icon: ShoppingCart },
  { id: 'schema', label: 'أستوديو Microsoft Access', icon: Database },
  { id: 'settings', label: 'مركز التحكم والإعدادات', icon: Settings },
  { id: 'gate_log', label: 'الدخول والخروج من وإلى المعمل', icon: ArrowLeftRight },
  { id: 'schedule', label: 'جدولة الزيارات والإجازات', icon: CalendarDays },
  { id: 'debts', label: 'المديونيات والحوالات', icon: Landmark },
];

function hydrateEnterpriseFields(parsed: HRDatabase): HRDatabase {
  const emptyCatalogs = createEmptyCatalogs();
  const mergedCatalogs = {
    ...emptyCatalogs,
    ...(parsed.catalogs ?? {}),
  };
  const nextSettings = {
    ...createEmptyDatabase().settings,
    ...(parsed.settings ?? {}),
    CompanyName:
      parsed.settings?.CompanyName === 'مجموعة المدار التجارية' ||
      parsed.settings?.CompanyName === 'مدار الموارد'
        ? ''
        : (parsed.settings?.CompanyName ?? ''),
  };
  return {
    ...parsed,
    settings: nextSettings,
    systemMetadata:
      parsed.systemMetadata && typeof parsed.systemMetadata === 'object' && !Array.isArray(parsed.systemMetadata)
        ? parsed.systemMetadata
        : {},
    attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
    assistanceRecords: Array.isArray(parsed.assistanceRecords) ? parsed.assistanceRecords : [],
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    labEntryExitLogs: Array.isArray(parsed.labEntryExitLogs) ? parsed.labEntryExitLogs : [],
    scheduledVisits: Array.isArray(parsed.scheduledVisits) ? parsed.scheduledVisits : [],
    debts: Array.isArray(parsed.debts) ? parsed.debts : [],
    remittances: Array.isArray(parsed.remittances) ? parsed.remittances : [],
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    sites: Array.isArray(parsed.sites) ? parsed.sites : [],
    workCycles: Array.isArray(parsed.workCycles) ? parsed.workCycles : [],
    labMoves: Array.isArray(parsed.labMoves) ? parsed.labMoves : [],
    holidays: Array.isArray(parsed.holidays) ? parsed.holidays : [],
    careRecords: Array.isArray(parsed.careRecords) ? parsed.careRecords : [],
    numberSeries: Array.isArray(parsed.numberSeries) ? parsed.numberSeries : [],
    users: Array.isArray(parsed.users) ? parsed.users : [],
    activeUserId: typeof parsed.activeUserId === 'number' ? parsed.activeUserId : undefined,
    deductionTypes: Array.isArray(parsed.deductionTypes) ? parsed.deductionTypes : [],
    deductions: Array.isArray(parsed.deductions) ? parsed.deductions : [],
    overtimeRequests: Array.isArray(parsed.overtimeRequests) ? parsed.overtimeRequests : [],
    catalogs: mergedCatalogs,
    accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    journalEntries: Array.isArray(parsed.journalEntries) ? parsed.journalEntries : [],
    vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
    suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
    purchaseOrders: Array.isArray(parsed.purchaseOrders) ? parsed.purchaseOrders : [],
    warehouses: Array.isArray(parsed.warehouses) ? parsed.warehouses : [],
    inventoryItems: Array.isArray(parsed.inventoryItems) ? parsed.inventoryItems : [],
    stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [],
  };
}

function loadInitialDb(): HRDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HRDatabase;
      if (parsed && Array.isArray(parsed.employees) && Array.isArray(parsed.employeeFinancial)) {
        return hydrateEnterpriseFields(parsed);
      }
    }
  } catch {
    // fallback to clean empty database
  }
  return createEmptyDatabase();
}

function nowTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function loadInitialSnapshots(): RecoverySnapshot[] {
  try {
    const raw = readSystemMetadata(SNAPSHOTS_KEY) || readSystemMetadata(LEGACY_SNAPSHOTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RecoverySnapshot[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export default function App() {
  const [db, setDb] = useState<HRDatabase>(loadInitialDb);
  const [snapshots, setSnapshots] = useState<RecoverySnapshot[]>(loadInitialSnapshots);
  const [activeNav, setActiveNav] = useState<NavSectionId>('dashboard');
  const [leavesInitialTab, setLeavesInitialTab] = useState<LeavesTabId>('bulk_review');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [recycleEntries, setRecycleEntries] = useState<RecycleBinEntry[]>(() => loadRecycleBin());
  const [recycleOpen, setRecycleOpen] = useState(false);
  const [undoEntry, setUndoEntry] = useState<RecycleBinEntry | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [reminders, setReminders] = useState<PersonalReminder[]>(() => loadReminders());
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [eosModalState, setEosModalState] = useState<{ open: boolean; employeeId?: number }>({ open: false });
  const [letterModalState, setLetterModalState] = useState<{ open: boolean; employeeId?: number }>({ open: false });
  const [ledgerModalState, setLedgerModalState] = useState<{ open: boolean; employeeId?: number }>({ open: false });
  const [colorMode, setColorMode] = useState<ColorMode>(loadColorMode);
  const [fontScale, setFontScale] = useState<FontScale>(loadFontScale);
  const [backupBannerTick, setBackupBannerTick] = useState(0);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [editingEmployeeId, setEditingEmployeeId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [accessStatus, setAccessStatus] = useState<AccessBridgeStatus>({
    available: false,
    mode: 'browser',
    engine: '',
    dbPath: '',
    dbExists: false,
    dbSizeKb: 0,
    fileMirrorPath: '',
    updatedAt: null,
    version: 0,
    tablesCount: 0,
    queriesCount: 0,
    schemaVersion: 0,
    schemaSyncedAt: null,
    lastBackupFile: null,
    backupsCount: 0,
  });
  configureSystemMetadataStore(db.systemMetadata ?? {}, (nextMetadata) => {
    setDb((prev) => ({ ...prev, systemMetadata: nextMetadata }));
  }, accessStatus.available && accessStatus.mode === 'access');
  const [accessSaving, setAccessSaving] = useState(false);
  const [accessStateLoaded, setAccessStateLoaded] = useState(false);
  const snapshotsHydratedRef = useRef(false);
  const bridgeReadyRef = useRef(false);
  const bridgeVersionRef = useRef(1);
  const skipNextBridgeSaveRef = useRef(false);
  const latestDbRef = useRef<HRDatabase>(db);

  useEffect(() => {
    latestDbRef.current = db;
  }, [db]);

  const refreshAccessStatus = useCallback(async () => {
    const status = await fetchAccessBridgeStatus();
    setAccessStatus(status);
    if (status.version > 0) {
      bridgeVersionRef.current = Math.max(bridgeVersionRef.current, status.version);
    }
    return status;
  }, []);

  // Boot probe: load authoritative state directly from LabHR_DB.accdb when running offline on Windows
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await fetchAccessBridgeStatus();
      if (cancelled) return;
      setAccessStatus(status);
      if (!status.available) {
        return;
      }

      const loaded = await loadStateFromAccessBridge();
      if (cancelled) return;
      if (!loaded.ok) {
        setToast({
          id: Date.now(),
          type: 'error',
          text: loaded.error || 'تعذر قراءة قاعدة Microsoft Access؛ تم إيقاف التهيئة منعاً للكتابة فوق أي بيانات موجودة.',
        });
        return;
      }

      if (loaded.found && loaded.db && Array.isArray(loaded.db.employees)) {
        skipNextBridgeSaveRef.current = true;
        bridgeVersionRef.current = Math.max(1, loaded.version || 1);
        const hydrated = hydrateEnterpriseFields(loaded.db);
        setDb(hydrated);
        bridgeReadyRef.current = true;
        setAccessStateLoaded(true);

        // Repair an incomplete relational Access schema on startup without
        // rebuilding a schema that already reports the complete catalog.
        if (status.mode === 'access' && (status.tablesCount < 47 || status.schemaVersion < 1 || (status.queriesCount > 0 && status.queriesCount < 34))) {
          void syncRelationalTablesToAccess(hydrated).then(async (syncResult) => {
            if (cancelled) return;
            if (!syncResult.ok) {
              setToast({
                id: Date.now(),
                type: 'error',
                text: syncResult.error || 'تعذرت مزامنة جداول واستعلامات Access؛ راجع حالة قاعدة البيانات.',
              });
            }
            await refreshAccessStatus();
          });
        }
        return;
      }

      // First run on Windows: immediately persist initial DB into LabHR_DB.accdb + build relational schema
      const initial = latestDbRef.current;
      const saved = await saveStateToAccessBridge(initial, {
        version: bridgeVersionRef.current,
        reason: 'initial-seed',
        createBackup: true,
      });
      if (cancelled) return;
      if (saved.ok && status.mode === 'access') {
        void syncRelationalTablesToAccess(initial).then(async (syncResult) => {
          if (cancelled) return;
          if (!syncResult.ok) {
            setToast({
              id: Date.now(),
              type: 'error',
              text: syncResult.error || 'تم حفظ الحالة الأساسية، لكن تعذرت مزامنة جداول Access التفصيلية.',
            });
          }
          await refreshAccessStatus();
        });
      } else if (!saved.ok) {
        setToast({
          id: Date.now(),
          type: 'error',
          text: saved.error || 'تعذر إنشاء الحالة الأولى داخل Microsoft Access؛ لم يتم اعتماد تخزين بديل.',
        });
      }
      bridgeReadyRef.current = true;
      setAccessStateLoaded(saved.ok);
      await refreshAccessStatus();
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshAccessStatus]);

  const forceSaveToAccess = useCallback(async () => {
    if (!accessStatus.available) return;
    setAccessSaving(true);
    try {
      const nextVersion = bridgeVersionRef.current + 1;
      const res = await saveStateToAccessBridge(latestDbRef.current, {
        version: nextVersion,
        reason: 'manual-save',
        createBackup: true,
      });
      if (res.ok) {
        bridgeVersionRef.current = nextVersion;
        await refreshAccessStatus();
        setToast({
          id: Date.now(),
          type: 'success',
          text:
            res.mode === 'access'
              ? 'تم حفظ كافة البيانات داخل LabHR_DB.accdb مع إنشاء نسخة احتياطية على القرص.'
              : 'تم حفظ كافة البيانات على القرص الصلب في LabHR_DB.db.json بنجاح.',
        });
      } else {
        setToast({
          id: Date.now(),
          type: 'error',
          text: res.error || 'تعذر الحفظ في قاعدة البيانات المحلية.',
        });
      }
    } finally {
      setAccessSaving(false);
    }
  }, [accessStatus.available, refreshAccessStatus]);

  useEffect(() => {
    // When the Windows Access bridge is active, Microsoft Access is the sole
    // authoritative store. Do not keep a parallel browser copy of live data.
    if (accessStatus.available && accessStatus.mode === 'access') {
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
        // Access persistence remains authoritative even if browser cleanup is blocked.
      }
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota failures in browser preview mode only.
    }
  }, [db, accessStatus.available, accessStatus.mode]);

  // Debounced auto-save directly to Microsoft Access (.accdb) & atomic disk mirror
  useEffect(() => {
    if (!accessStatus.available || !bridgeReadyRef.current) return;
    if (skipNextBridgeSaveRef.current) {
      skipNextBridgeSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(async () => {
      setAccessSaving(true);
      try {
        const nextVersion = bridgeVersionRef.current + 1;
        const res = await saveStateToAccessBridge(db, {
          version: nextVersion,
          reason: 'auto-save',
        });
        if (res.ok) {
          bridgeVersionRef.current = nextVersion;
          setAccessStatus((prev) => ({
            ...prev,
            mode: res.mode,
            dbPath: res.mode === 'access' ? res.dbPath || prev.dbPath : prev.dbPath,
            updatedAt: res.updatedAt || prev.updatedAt,
            version: nextVersion,
            lastBackupFile: res.backupFile ?? prev.lastBackupFile,
          }));
        }
      } finally {
        setAccessSaving(false);
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [db, accessStatus.available]);

  useEffect(() => {
    if (accessStatus.available && accessStatus.mode === 'access' && !snapshotsHydratedRef.current) return;
    writeSystemMetadata(SNAPSHOTS_KEY, JSON.stringify(snapshots));
  }, [snapshots, accessStatus.available, accessStatus.mode]);

  // Rehydrate auxiliary records and preferences after the authoritative
  // Access state has loaded; these values are stored inside that same state.
  useEffect(() => {
    if (!accessStatus.available || accessStatus.mode !== 'access' || !accessStateLoaded) return;
    setRecycleEntries(loadRecycleBin());
    setReminders(loadReminders());
    setColorMode(loadColorMode());
    setFontScale(loadFontScale());
    window.dispatchEvent(new CustomEvent('labhr:system-metadata-changed'));
    if (!snapshotsHydratedRef.current) {
      try {
        const rawSnapshots = readSystemMetadata(SNAPSHOTS_KEY);
        const parsedSnapshots = rawSnapshots ? JSON.parse(rawSnapshots) : [];
        setSnapshots(Array.isArray(parsedSnapshots) ? parsedSnapshots : []);
      } catch {
        setSnapshots([]);
      }
      snapshotsHydratedRef.current = true;
    }
  }, [db.systemMetadata, accessStatus.available, accessStatus.mode, accessStateLoaded]);

  useEffect(() => {
    document.documentElement.dataset.density = db.settings.TableDensity ?? 'comfortable';
  }, [db.settings.TableDensity]);

  // Local-only periodic auto-backup snapshot (skips exact duplicates by checksum)
  useEffect(() => {
    if (db.settings.AutoBackupEnabled === false) return;
    const minutes = Math.max(1, db.settings.AutoBackupMinutes ?? 5);
    const timer = window.setInterval(() => {
      saveAutoBackupSnapshot(db, 'لقطة حفظ تلقائية مجدولة', 'auto');
    }, minutes * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [db, db.settings.AutoBackupEnabled, db.settings.AutoBackupMinutes]);

  useEffect(() => {
    document.documentElement.dataset.theme = db.settings.AccentTheme ?? 'teal';
  }, [db.settings.AccentTheme]);

  useEffect(() => {
    applyUiPreferences(colorMode, fontScale);
  }, [colorMode, fontScale]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setColorMode((prev) => {
          const next: ColorMode = prev === 'dark' ? 'light' : 'dark';
          saveColorMode(next);
          return next;
        });
      } else if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRemindersOpen((prev) => !prev);
      } else if (e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setRecycleOpen((prev) => !prev);
      } else if (e.key === '?' && !inEditable && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (commandOpen) setCommandOpen(false);
        if (shortcutsOpen) setShortcutsOpen(false);
        if (recycleOpen) setRecycleOpen(false);
        if (remindersOpen) setRemindersOpen(false);
        if (eosModalState.open) setEosModalState({ open: false });
        if (letterModalState.open) setLetterModalState({ open: false });
        if (ledgerModalState.open) setLedgerModalState({ open: false });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, shortcutsOpen, recycleOpen, remindersOpen, eosModalState.open, letterModalState.open, ledgerModalState.open]);

  const queueRecycleBin = (params: {
    entityKind: RecycleBinEntry['entityKind'];
    entityLabelAr: string;
    recordRef: string;
    summary: string;
    payload: unknown;
  }) => {
    const entry = createRecycleEntry(params);
    setRecycleEntries((prev) => pushRecycleEntry(entry, prev));
    setUndoEntry(entry);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoEntry(null), 8000);
  };

  const handleSaveReminders = (next: PersonalReminder[]) => {
    setReminders(next);
    saveReminders(next);
  };

  const handleRestoreRecycleEntry = (entry: RecycleBinEntry) => {
    setDb((prev) => {
      switch (entry.entityKind) {
        case 'employee': {
          const p = entry.payload as {
            core?: EmployeeCore;
            financial?: EmployeeFinancial;
            compliance?: EmployeeCompliance;
          };
          if (!p?.core) return prev;
          const exists = prev.employees.some((e) => e.EmployeeID === p.core!.EmployeeID);
          if (exists) return prev;
          const nextDb: HRDatabase = {
            ...prev,
            employees: [...prev.employees, p.core],
            employeeFinancial: p.financial ? [...prev.employeeFinancial, p.financial] : prev.employeeFinancial,
            employeeCompliance: p.compliance ? [...prev.employeeCompliance, p.compliance] : prev.employeeCompliance,
            auditLog: withAudit(prev, 'إضافة', 'tblEmployees', entry.recordRef, `استرجاع من سلة المحذوفات: ${entry.summary}.`),
          };
          nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
          return nextDb;
        }
        case 'attendance': {
          const rec = entry.payload as AttendanceRecord;
          if (!rec) return prev;
          const nextDb: HRDatabase = {
            ...prev,
            attendance: [rec, ...prev.attendance.filter((a) => a.AttendanceID !== rec.AttendanceID)],
            auditLog: withAudit(prev, 'إضافة', 'tblAttendance', entry.recordRef, `استرجاع سجل حضور من سلة المحذوفات.`),
          };
          nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
          return nextDb;
        }
        case 'leave': {
          const rec = entry.payload as LeaveRequest;
          if (!rec) return prev;
          const nextDb: HRDatabase = {
            ...prev,
            leaveRequests: [rec, ...prev.leaveRequests.filter((l) => l.LeaveID !== rec.LeaveID)],
            auditLog: withAudit(prev, 'إضافة', 'tblLeaves', entry.recordRef, `استرجاع طلب إجازة من سلة المحذوفات.`),
          };
          nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
          return nextDb;
        }
        case 'expense': {
          const rec = entry.payload as ExpenseRecord;
          if (!rec) return prev;
          return {
            ...prev,
            expenses: [rec, ...(prev.expenses ?? []).filter((x) => x.ExpenseID !== rec.ExpenseID)],
            auditLog: withAudit(prev, 'إضافة', 'tblExpenses', entry.recordRef, `استرجاع مصروف من سلة المحذوفات.`),
          };
        }
        case 'gate_log': {
          const rec = entry.payload as LabEntryExitRecord;
          if (!rec) return prev;
          return {
            ...prev,
            labEntryExitLogs: [rec, ...(prev.labEntryExitLogs ?? []).filter((x) => x.EntryExitID !== rec.EntryExitID)],
            auditLog: withAudit(prev, 'إضافة', 'tblLabEntryExit', entry.recordRef, `استرجاع حركة بوابة من سلة المحذوفات.`),
          };
        }
        case 'debt': {
          const rec = entry.payload as DebtRecord;
          if (!rec) return prev;
          return {
            ...prev,
            debts: [rec, ...(prev.debts ?? []).filter((x) => x.DebtID !== rec.DebtID)],
            auditLog: withAudit(prev, 'إضافة', 'tblDebts', entry.recordRef, `استرجاع مديونية من سلة المحذوفات.`),
          };
        }
        case 'remittance': {
          const rec = entry.payload as RemittanceRecord;
          if (!rec) return prev;
          return {
            ...prev,
            remittances: [rec, ...(prev.remittances ?? []).filter((x) => x.RemittanceID !== rec.RemittanceID)],
            auditLog: withAudit(prev, 'إضافة', 'tblRemittances', entry.recordRef, `استرجاع حوالة من سلة المحذوفات.`),
          };
        }
        default:
          return prev;
      }
    });
    setRecycleEntries((prev) => removeRecycleEntry(entry.id, prev));
    if (undoEntry?.id === entry.id) setUndoEntry(null);
    notify('success', `تم استرجاع «${entry.summary}» بنجاح.`);
  };

  const handleAutoFixWizardIssue = (issue: DataHealthIssue) => {
    if (issue.autoFixType === 'normalize_loan_status' && issue.loanId) {
      setDb((prev) => ({
        ...prev,
        loans: prev.loans.map((l) => (l.LoanID === issue.loanId ? { ...l, Status: 'مسددة' } : l)),
        auditLog: withAudit(prev, 'تعديل', 'tblLoans', `LN-${issue.loanId}`, `إصلاح تلقائي: تحديث حالة السلفة المسددة بالكامل إلى "مسددة".`),
      }));
      notify('success', 'تم تحديث حالة السلفة تلقائياً إلى "مسددة".');
    } else if (issue.autoFixType === 'mark_overdue_debts' && issue.debtId) {
      setDb((prev) => ({
        ...prev,
        debts: (prev.debts ?? []).map((d) => (d.DebtID === issue.debtId ? { ...d, Status: 'متأخرة' } : d)),
        auditLog: withAudit(prev, 'تعديل', 'tblDebts', `DBT-${issue.debtId}`, `إصلاح تلقائي: تحديث حالة المديونية المتأخرة إلى "متأخرة".`),
      }));
      notify('success', 'تم تحديث حالة المديونية إلى "متأخرة".');
    }
  };

  const saveSnapshot = (label: string, snapshotDb: HRDatabase) => {
    // Keep the snapshot archive outside each snapshot payload to avoid
    // recursively embedding previous snapshots in every new recovery point.
    const { systemMetadata: _systemMetadata, ...businessSnapshot } = snapshotDb;
    const entry: RecoverySnapshot = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowTimestamp(),
      label,
      data: businessSnapshot as HRDatabase,
    };
    setSnapshots((prev) => [entry, ...prev].slice(0, 12));
  };

  const notify = (type: ToastMessage['type'], text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  };

  const withAudit = (
    prev: HRDatabase,
    action: AuditLogEntry['Action'],
    entityTable: string,
    recordRef: string,
    details: string
  ): AuditLogEntry[] => {
    const nextId = Math.max(0, ...prev.auditLog.map((a) => a.AuditID)) + 1;
    const actor = getActiveUser(prev);
    const entry: AuditLogEntry = {
      AuditID: nextId,
      Timestamp: nowTimestamp(),
      UserName: actor?.FullName || prev.settings.DefaultAdminName || '',
      Action: action,
      EntityTable: entityTable,
      RecordRef: recordRef,
      Details: details,
    };
    return [entry, ...prev.auditLog].slice(0, 150);
  };

  const activeUser = getActiveUser(db);
  const canCreate = hasPermission(activeUser, 'create');
  const canEdit = hasPermission(activeUser, 'edit');
  const canDelete = hasPermission(activeUser, 'delete');
  const canApprove = hasPermission(activeUser, 'approve');
  const canAdmin = hasPermission(activeUser, 'admin');

  const denyIfNo = (allowed: boolean, actionLabel: string): boolean => {
    if (!allowed) {
      notify('error', `لا يملك الدور الحالي (${activeUser?.Role ?? 'غير محدد'}) صلاحية ${actionLabel}.`);
      return true;
    }
    return false;
  };

  const handleSaveEmployee = (payload: {
    core: Omit<EmployeeCore, 'EmployeeID'> & { EmployeeID?: number };
    financial: Omit<EmployeeFinancial, 'EmployeeID'>;
    compliance: Omit<EmployeeCompliance, 'EmployeeID'>;
  }) => {
    setDb((prev) => {
      const isEdit = payload.core.EmployeeID !== undefined;
      const empId = isEdit
        ? payload.core.EmployeeID!
        : Math.max(0, ...prev.employees.map((e) => e.EmployeeID)) + 1;

      const coreRecord: EmployeeCore = { ...payload.core, EmployeeID: empId };
      const finRecord: EmployeeFinancial = { ...payload.financial, EmployeeID: empId };
      const compRecord: EmployeeCompliance = { ...payload.compliance, EmployeeID: empId };

      const employees = isEdit
        ? prev.employees.map((e) => (e.EmployeeID === empId ? coreRecord : e))
        : [coreRecord, ...prev.employees];

      const employeeFinancial = prev.employeeFinancial.some((f) => f.EmployeeID === empId)
        ? prev.employeeFinancial.map((f) => (f.EmployeeID === empId ? finRecord : f))
        : [finRecord, ...prev.employeeFinancial];

      const employeeCompliance = prev.employeeCompliance.some((c) => c.EmployeeID === empId)
        ? prev.employeeCompliance.map((c) => (c.EmployeeID === empId ? compRecord : c))
        : [compRecord, ...prev.employeeCompliance];

      const nextDb: HRDatabase = {
        ...prev,
        employees,
        employeeFinancial,
        employeeCompliance,
        auditLog: withAudit(
          prev,
          isEdit ? 'تعديل' : 'إضافة',
          'tblEmployees (+1:1)',
          coreRecord.EmployeeCode,
          `${isEdit ? 'تحديث' : 'إضافة'} ملف الموظف ${coreRecord.FullName} عبر الجداول الثلاثة المقسمة.`
        ),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });

    setEmployeeModalOpen(false);
    setEditingEmployeeId(null);
    notify('success', payload.core.EmployeeID ? 'تم تحديث ملف الموظف عبر الجداول الثلاثة.' : 'تمت إضافة الموظف بنجاح وربط جداوله المالية والامتثال.');
  };

  const handleDeleteEmployee = (id: number) => {
    if (denyIfNo(canDelete, 'حذف الموظفين')) return;
    const emp = db.employees.find((e) => e.EmployeeID === id);
    const fin = db.employeeFinancial.find((f) => f.EmployeeID === id);
    const comp = db.employeeCompliance.find((c) => c.EmployeeID === id);
    saveSnapshot(`قبل حذف الموظف: ${emp?.FullName ?? id}`, db);
    if (emp) {
      queueRecycleBin({
        entityKind: 'employee',
        entityLabelAr: 'موظف',
        recordRef: emp.EmployeeCode || String(id),
        summary: emp.FullName,
        payload: { core: emp, financial: fin, compliance: comp },
      });
    }
    setDb((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.EmployeeID !== id),
      employeeFinancial: prev.employeeFinancial.filter((f) => f.EmployeeID !== id),
      employeeCompliance: prev.employeeCompliance.filter((c) => c.EmployeeID !== id),
      payroll: prev.payroll.filter((p) => p.EmployeeID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblEmployees', emp?.EmployeeCode ?? String(id), `نقل الموظف ${emp?.FullName ?? ''} إلى سلة المحذوفات (1:1).`),
    }));
  };

  const handleAddDepartment = (dept: Omit<Department, 'DepartmentID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.departments.map((d) => d.DepartmentID)) + 1;
      return {
        ...prev,
        departments: [...prev.departments, { ...dept, DepartmentID: nextId }],
        auditLog: withAudit(prev, 'إضافة', 'tblDepartments', dept.DepartmentCode, `إضافة إدارة ${dept.DepartmentName}.`),
      };
    });
    notify('success', `تمت إضافة إدارة "${dept.DepartmentName}".`);
  };

  const handleUpdateDepartment = (dept: Department) => {
    setDb((prev) => ({
      ...prev,
      departments: prev.departments.map((d) => (d.DepartmentID === dept.DepartmentID ? dept : d)),
      auditLog: withAudit(prev, 'تعديل', 'tblDepartments', dept.DepartmentCode, `تحديث بيانات إدارة ${dept.DepartmentName}.`),
    }));
    notify('success', `تم تحديث إدارة "${dept.DepartmentName}".`);
  };

  const handleDeleteDepartment = (departmentId: number) => {
    const dept = db.departments.find((d) => d.DepartmentID === departmentId);
    setDb((prev) => ({
      ...prev,
      departments: prev.departments.filter((d) => d.DepartmentID !== departmentId),
      auditLog: withAudit(prev, 'حذف', 'tblDepartments', dept?.DepartmentCode ?? '', `حذف إدارة ${dept?.DepartmentName ?? ''}.`),
    }));
    notify('info', 'تم حذف الإدارة.');
  };

  const handleAddPosition = (pos: Omit<Position, 'PositionID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.positions.map((p) => p.PositionID)) + 1;
      return {
        ...prev,
        positions: [...prev.positions, { ...pos, PositionID: nextId }],
        auditLog: withAudit(prev, 'إضافة', 'tblPositions', `POS-${nextId}`, `إضافة وظيفة ${pos.PositionName}.`),
      };
    });
    notify('success', `تمت إضافة وظيفة "${pos.PositionName}".`);
  };

  const handleDeletePosition = (positionId: number) => {
    const pos = db.positions.find((p) => p.PositionID === positionId);
    setDb((prev) => ({
      ...prev,
      positions: prev.positions.filter((p) => p.PositionID !== positionId),
      auditLog: withAudit(prev, 'حذف', 'tblPositions', `POS-${positionId}`, `حذف وظيفة ${pos?.PositionName ?? ''}.`),
    }));
    notify('info', 'تم حذف الوظيفة.');
  };

  const handleAddQualification = (q: Omit<Qualification, 'QualificationID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.qualifications.map((x) => x.QualificationID)) + 1;
      return { ...prev, qualifications: [...prev.qualifications, { ...q, QualificationID: nextId }] };
    });
    notify('success', 'تمت إضافة المؤهل العلمي.');
  };

  const handleDeleteQualification = (id: number) => {
    setDb((prev) => ({ ...prev, qualifications: prev.qualifications.filter((q) => q.QualificationID !== id) }));
    notify('info', 'تم حذف المؤهل.');
  };

  const handleAddExperience = (exp: Omit<Experience, 'ExperienceID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.experience.map((x) => x.ExperienceID)) + 1;
      return { ...prev, experience: [...prev.experience, { ...exp, ExperienceID: nextId }] };
    });
    notify('success', 'تمت إضافة الخبرة السابقة.');
  };

  const handleAddDocument = (doc: Omit<DocumentRecord, 'DocumentID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.documents.map((x) => x.DocumentID)) + 1;
      return { ...prev, documents: [...prev.documents, { ...doc, DocumentID: nextId }] };
    });
    notify('success', 'تمت أرشفة المستند بنجاح.');
  };

  const handleAddContract = (c: Omit<Contract, 'ContractID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.contracts.map((x) => x.ContractID)) + 1;
      return {
        ...prev,
        contracts: [{ ...c, ContractID: nextId }, ...prev.contracts],
        auditLog: withAudit(prev, 'إضافة', 'tblContracts', c.ContractNo, `إنشاء عقد ${c.ContractNo}.`),
      };
    });
    notify('success', 'تم حفظ العقد الجديد.');
  };

  const handleUpdateContractStatus = (id: number, status: Contract['Status']) => {
    setDb((prev) => {
      const target = prev.contracts.find((c) => c.ContractID === id);
      return {
        ...prev,
        contracts: prev.contracts.map((c) => (c.ContractID === id ? { ...c, Status: status } : c)),
        auditLog: withAudit(prev, 'تعديل', 'tblContracts', target?.ContractNo ?? `CNT-${id}`, `تحديث حالة العقد إلى (${status}).`),
      };
    });
    notify('success', `تم تحديث حالة العقد إلى "${status}".`);
  };

  const handleDeleteContract = (id: number) => {
    saveSnapshot(`قبل حذف عقد #${id}`, db);
    setDb((prev) => ({
      ...prev,
      contracts: prev.contracts.filter((c) => c.ContractID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblContracts', `CNT-${id}`, `حذف العقد رقم ${id}.`),
    }));
    notify('info', 'تم حذف العقد.');
  };

  const handleAddAllowance = (a: Omit<Allowance, 'AllowanceID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.allowances.map((x) => x.AllowanceID)) + 1;
      const nextDb: HRDatabase = {
        ...prev,
        allowances: [{ ...a, AllowanceID: nextId }, ...prev.allowances],
        auditLog: withAudit(prev, 'إضافة', 'tblAllowances', `ALW-${nextId}`, `إضافة بدل ${a.AllowanceType} بمبلغ ${a.Amount}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تمت إضافة البدل وتحديث مسير الرواتب.');
  };

  const handleDeleteAllowance = (id: number) => {
    setDb((prev) => {
      const nextDb = { ...prev, allowances: prev.allowances.filter((a) => a.AllowanceID !== id) };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('info', 'تم حذف البدل.');
  };

  const handleAddAttendance = (record: Omit<AttendanceRecord, 'AttendanceID'>) => {
    if (isMonthLocked(db.settings, record.AttendanceDate)) {
      notify('error', `لا يمكن تسجيل الحضور: شهر ${formatMonthAr(record.AttendanceDate.slice(0, 7))} مُقفل.`);
      return;
    }
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.attendance.map((x) => x.AttendanceID)) + 1;
      const nextDb: HRDatabase = {
        ...prev,
        attendance: [{ ...record, AttendanceID: nextId }, ...prev.attendance],
        auditLog: withAudit(prev, 'إضافة', 'tblAttendance', `ATT-${nextId}`, `تسجيل حالة حضور (${record.Status}) بتاريخ ${record.AttendanceDate}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تم تسجيل الحضور وتحديث أثره في مسير الرواتب.');
  };

  const handleUpdateAttendance = (record: AttendanceRecord) => {
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        attendance: prev.attendance.map((a) => (a.AttendanceID === record.AttendanceID ? record : a)),
        auditLog: withAudit(prev, 'تعديل', 'tblAttendance', `ATT-${record.AttendanceID}`, `تحديث حالة الحضور إلى (${record.Status}).`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تم تعديل سجل الحضور وتحديث مسير الرواتب.');
  };

  const handleImportAttendanceBatch = (
    records: Array<Omit<AttendanceRecord, 'AttendanceID'>>,
    overwriteDuplicates: boolean
  ) => {
    saveSnapshot(`قبل استيراد ${records.length} سجل حضور/بصمة`, db);
    setDb((prev) => {
      let nextList = [...prev.attendance];
      let nextId = Math.max(0, ...nextList.map((a) => a.AttendanceID)) + 1;
      let added = 0;
      let updated = 0;

      for (const rec of records) {
        const dupIdx = nextList.findIndex(
          (a) => a.EmployeeID === rec.EmployeeID && a.AttendanceDate === rec.AttendanceDate
        );
        if (dupIdx >= 0) {
          if (overwriteDuplicates) {
            nextList[dupIdx] = { ...rec, AttendanceID: nextList[dupIdx].AttendanceID };
            updated++;
          }
        } else {
          nextList = [{ ...rec, AttendanceID: nextId++ }, ...nextList];
          added++;
        }
      }

      const nextDb: HRDatabase = {
        ...prev,
        attendance: nextList,
        auditLog: withAudit(
          prev,
          'إضافة',
          'tblAttendance',
          'EXCEL-IMP',
          `استيراد ملف بصمة/Excel: إضافة ${added} وتحديث ${updated} سجل حضور.`
        ),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', `تم استيراد ${records.length} سجل حضور من الملف وإعادة احتساب الرواتب.`);
  };

  const handleInlineUpdateSalary = (employeeId: number, newBasicSalary: number, month: string) => {
    saveSnapshot(`قبل تعديل راتب موظف #${employeeId} جدولياً`, db);
    setDb((prev) => {
      const emp = prev.employees.find((e) => e.EmployeeID === employeeId);
      const nextFinancial = prev.employeeFinancial.map((f) =>
        f.EmployeeID === employeeId ? { ...f, BasicSalary: newBasicSalary } : f
      );
      const nextDb: HRDatabase = {
        ...prev,
        employeeFinancial: nextFinancial,
        auditLog: withAudit(
          prev,
          'تعديل',
          'tblEmployeeFinancial',
          emp?.EmployeeCode ?? `EMP-${employeeId}`,
          `تعديل جدولي مباشر للراتب الأساسي إلى ${newBasicSalary}.`
        ),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, month);
      return nextDb;
    });
    notify('success', 'تم تحديث الراتب الأساسي وإعادة احتساب المسير.');
  };

  const handleInlineSetMonthlyBonus = (employeeId: number, month: string, targetAmount: number) => {
    setDb((prev) => {
      const otherBonuses = prev.bonuses.filter(
        (b) => !(b.EmployeeID === employeeId && b.Month === month)
      );
      let nextBonuses = otherBonuses;
      if (targetAmount > 0) {
        const nextId = Math.max(0, ...prev.bonuses.map((b) => b.BonusID)) + 1;
        nextBonuses = [
          {
            BonusID: nextId,
            EmployeeID: employeeId,
            Month: month,
            BonusType: 'تعديل جدولي مباشر',
            Amount: targetAmount,
            Reason: `تعديل مباشر في مسير ${month}`,
            DateIssued: '2026-12-20',
          },
          ...otherBonuses,
        ];
      }
      const nextDb: HRDatabase = {
        ...prev,
        bonuses: nextBonuses,
        auditLog: withAudit(
          prev,
          'تعديل',
          'tblBonuses',
          `BON-${employeeId}-${month}`,
          `تعديل إجمالي مكافآت الشهر ${month} جدولياً إلى ${targetAmount}.`
        ),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, month);
      return nextDb;
    });
    notify('success', 'تم تحديث المكافأة وإعادة احتساب صافي الراتب.');
  };

  const handleInlineSetMonthlyDeduction = (employeeId: number, month: string, targetAmount: number) => {
    setDb((prev) => {
      const currentDeds = prev.deductions ?? [];
      const kept = currentDeds.filter(
        (d) => !(d.EmployeeID === employeeId && !d.IsRecurring && d.Month === month)
      );
      let nextDeds = kept;
      if (targetAmount > 0) {
        const nextId = Math.max(0, ...currentDeds.map((d) => d.DeductionID)) + 1;
        nextDeds = [
          {
            DeductionID: nextId,
            EmployeeID: employeeId,
            Month: month,
            DeductionTypeID: null,
            DeductionTypeName: 'خصم جدولي مباشر',
            CalcMethod: 'fixed',
            Value: targetAmount,
            ComputedAmount: targetAmount,
            IsRecurring: false,
            Reason: `تعديل مباشر في مسير ${month}`,
            DateIssued: '2026-12-20',
          },
          ...kept,
        ];
      }
      const nextDb: HRDatabase = {
        ...prev,
        deductions: nextDeds,
        auditLog: withAudit(
          prev,
          'تعديل',
          'tblDeductions',
          `DED-${employeeId}-${month}`,
          `تعديل الخصم المخصص لشهر ${month} جدولياً إلى ${targetAmount}.`
        ),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, month);
      return nextDb;
    });
    notify('success', 'تم تحديث الخصم المخصص وإعادة احتساب صافي الراتب.');
  };

  const handleRenewContract = (
    contractId: number,
    newEndDate: string,
    newBasicSalary: number,
    syncEmployeeSalary: boolean
  ) => {
    saveSnapshot(`قبل تجديد عقد #${contractId}`, db);
    setDb((prev) => {
      const target = prev.contracts.find((c) => c.ContractID === contractId);
      if (!target) return prev;
      const nextContracts = prev.contracts.map((c) =>
        c.ContractID === contractId
          ? { ...c, EndDate: newEndDate, BasicSalary: newBasicSalary, Status: 'ساري' as const }
          : c
      );
      const nextFinancial = syncEmployeeSalary
        ? prev.employeeFinancial.map((f) =>
            f.EmployeeID === target.EmployeeID ? { ...f, BasicSalary: newBasicSalary } : f
          )
        : prev.employeeFinancial;
      const nextDb: HRDatabase = {
        ...prev,
        contracts: nextContracts,
        employeeFinancial: nextFinancial,
        auditLog: withAudit(
          prev,
          'تعديل',
          'tblContracts',
          target.ContractNo,
          `تجديد العقد حتى ${newEndDate} براتب أساسي ${newBasicSalary}.`
        ),
      };
      if (syncEmployeeSalary) {
        nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      }
      return nextDb;
    });
    notify('success', 'تم تجديد العقد الوظيفي وتحديث البيانات بنجاح.');
  };

  const handleConfirmProbation = (employeeId: number) => {
    setDb((prev) => {
      const emp = prev.employees.find((e) => e.EmployeeID === employeeId);
      if (!emp) return prev;
      return {
        ...prev,
        employees: prev.employees.map((e) =>
          e.EmployeeID === employeeId
            ? {
                ...e,
                Status: 'نشط' as const,
                EmploymentType: 'دائم' as const,
                ConfirmationDate: '2026-12-20',
              }
            : e
        ),
        auditLog: withAudit(
          prev,
          'اعتماد',
          'tblEmployees',
          emp.EmployeeCode,
          `تأكيد اجتياز فترة التجربة وتثبيت الموظف ${emp.FullName}.`
        ),
      };
    });
    notify('success', 'تم تثبيت الموظف وتأكيد اجتياز فترة التجربة.');
  };

  const handleExtendProbation = (employeeId: number, extraDays: number) => {
    setDb((prev) => {
      const emp = prev.employees.find((e) => e.EmployeeID === employeeId);
      if (!emp) return prev;
      const baseStr = emp.ProbationEndDate && /^\d{4}-\d{2}-\d{2}$/.test(emp.ProbationEndDate)
        ? emp.ProbationEndDate
        : '2026-12-20';
      const d = new Date(`${baseStr}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + extraDays);
      const nextEnd = d.toISOString().slice(0, 10);
      return {
        ...prev,
        employees: prev.employees.map((e) =>
          e.EmployeeID === employeeId ? { ...e, ProbationEndDate: nextEnd } : e
        ),
        auditLog: withAudit(
          prev,
          'تعديل',
          'tblEmployees',
          emp.EmployeeCode,
          `تمديد فترة التجربة للموظف ${emp.FullName} حتى ${nextEnd} (+${extraDays} يوم).`
        ),
      };
    });
    notify('success', `تم تمديد فترة التجربة بمقدار ${extraDays} يوماً.`);
  };

  const handleRescheduleLoan = (loanId: number, remainingInstallments: number) => {
    setDb((prev) => {
      const loan = prev.loans.find((l) => l.LoanID === loanId);
      if (!loan) return prev;
      const remaining = Math.max(0, loan.TotalAmount - loan.PaidAmount);
      const cnt = Math.max(1, remainingInstallments);
      const nextInstallment = Math.round((remaining / cnt) * 100) / 100;
      const nextDb: HRDatabase = {
        ...prev,
        loans: prev.loans.map((l) =>
          l.LoanID === loanId
            ? { ...l, InstallmentsCount: cnt, MonthlyInstallment: nextInstallment, Status: 'نشطة' as const }
            : l
        ),
        auditLog: withAudit(
          prev,
          'تعديل',
          'tblLoans',
          `LON-${loanId}`,
          `إعادة جدولة السلفة على ${cnt} قسطاً بقيمة ${nextInstallment} للقسط.`
        ),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تمت إعادة جدولة أقساط السلفة وتحديث مسير الرواتب.');
  };

  const handleSettleLoan = (loanId: number) => {
    saveSnapshot(`قبل سداد كامل السلفة #${loanId}`, db);
    setDb((prev) => {
      const loan = prev.loans.find((l) => l.LoanID === loanId);
      if (!loan) return prev;
      const nextDb: HRDatabase = {
        ...prev,
        loans: prev.loans.map((l) =>
          l.LoanID === loanId ? { ...l, PaidAmount: l.TotalAmount, Status: 'مسددة' as const } : l
        ),
        auditLog: withAudit(prev, 'اعتماد', 'tblLoans', `LON-${loanId}`, `سداد كامل ومبكر للسلفة بقيمة ${loan.TotalAmount}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تم تسجيل السداد الكامل للسلفة وإغلاقها.');
  };

  const handleDeleteAttendance = (attendanceId: number) => {
    const rec = db.attendance.find((a) => a.AttendanceID === attendanceId);
    saveSnapshot(`قبل حذف سجل حضور #${attendanceId}`, db);
    if (rec) {
      queueRecycleBin({
        entityKind: 'attendance',
        entityLabelAr: 'حضور',
        recordRef: `ATT-${attendanceId}`,
        summary: `حضور بتاريخ ${rec.AttendanceDate} (${rec.Status})`,
        payload: rec,
      });
    }
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        attendance: prev.attendance.filter((a) => a.AttendanceID !== attendanceId),
        auditLog: withAudit(prev, 'حذف', 'tblAttendance', `ATT-${attendanceId}`, `نقل سجل حضور رقم ${attendanceId} إلى سلة المحذوفات.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
  };

  const handleAddLeave = (req: Omit<LeaveRequest, 'LeaveID'>) => {
    if (isMonthLocked(db.settings, req.StartDate)) {
      notify('error', `لا يمكن إضافة الإجازة: شهر ${formatMonthAr(req.StartDate.slice(0, 7))} مُقفل.`);
      return;
    }
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.leaveRequests.map((x) => x.LeaveID)) + 1;
      return {
        ...prev,
        leaveRequests: [{ ...req, LeaveID: nextId }, ...prev.leaveRequests],
        auditLog: withAudit(prev, 'إضافة', 'tblLeaves', `LV-${nextId}`, `تقديم طلب إجازة لمدة ${req.DaysCount} أيام.`),
      };
    });
    notify('success', 'تم تسجيل طلب الإجازة بنجاح.');
  };

  const handleLeaveAction = (leaveId: number, status: LeaveRequest['Status'], notes?: string) => {
    const existingLeave = db.leaveRequests.find((r) => r.LeaveID === leaveId);
    if (existingLeave && isMonthLocked(db.settings, existingLeave.StartDate)) {
      notify('error', `لا يمكن تعديل قرار الإجازة: شهر ${formatMonthAr(existingLeave.StartDate.slice(0, 7))} مُقفل.`);
      return;
    }
    const reviewer = getActiveUser(db)?.FullName || db.settings.DefaultAdminName || '';
    const reviewedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    setDb((prev) => {
      const auditAction: AuditLogEntry['Action'] =
        status === 'معتمد' ? 'اعتماد' : status === 'مرفوض' ? 'رفض' : 'تعديل';
      const nextDb: HRDatabase = {
        ...prev,
        leaveRequests: prev.leaveRequests.map((r) =>
          r.LeaveID === leaveId
            ? {
                ...r,
                Status: status,
                ApprovedBy: status === 'قيد الانتظار' ? '' : reviewer,
                DecisionNotes: status === 'قيد الانتظار' ? '' : (notes?.trim() || r.DecisionNotes || ''),
                ReviewedAt: status === 'قيد الانتظار' ? '' : reviewedAt,
              }
            : r
        ),
        auditLog: withAudit(
          prev,
          auditAction,
          'tblLeaves',
          `LV-${leaveId}`,
          status === 'قيد الانتظار'
            ? `إعادة طلب الإجازة رقم ${leaveId} إلى قيد الانتظار للتعديل.`
            : `${status === 'معتمد' ? 'اعتماد' : 'رفض'} طلب الإجازة رقم ${leaveId}.${notes?.trim() ? ` (${notes.trim()})` : ''}`
        ),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify(
      'success',
      status === 'معتمد'
        ? 'تم اعتماد طلب الإجازة.'
        : status === 'مرفوض'
          ? 'تم رفض طلب الإجازة.'
          : 'تمت إعادة طلب الإجازة إلى قيد الانتظار.'
    );
  };

  const handleDeleteLeave = (leaveId: number) => {
    const rec = db.leaveRequests.find((r) => r.LeaveID === leaveId);
    saveSnapshot(`قبل حذف طلب إجازة #${leaveId}`, db);
    if (rec) {
      queueRecycleBin({
        entityKind: 'leave',
        entityLabelAr: 'إجازة',
        recordRef: `LV-${leaveId}`,
        summary: `إجازة من ${rec.StartDate} إلى ${rec.EndDate}`,
        payload: rec,
      });
    }
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        leaveRequests: prev.leaveRequests.filter((r) => r.LeaveID !== leaveId),
        auditLog: withAudit(prev, 'حذف', 'tblLeaves', `LV-${leaveId}`, `نقل طلب الإجازة رقم ${leaveId} إلى سلة المحذوفات.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
  };

  const handleAddPermission = (perm: Omit<PermissionRequest, 'PermissionID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.permissions.map((x) => x.PermissionID)) + 1;
      return {
        ...prev,
        permissions: [{ ...perm, PermissionID: nextId }, ...prev.permissions],
        auditLog: withAudit(prev, 'إضافة', 'tblPermissions', `PM-${nextId}`, `طلب مأذونية ${perm.HoursCount} ساعات.`),
      };
    });
    notify('success', 'تم تسجيل طلب المأذونية.');
  };

  const handlePermissionAction = (permissionId: number, status: PermissionRequest['Status'], notes?: string) => {
    const reviewer = getActiveUser(db)?.FullName || db.settings.DefaultAdminName || '';
    const reviewedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const auditAction: AuditLogEntry['Action'] =
      status === 'معتمد' ? 'اعتماد' : status === 'مرفوض' ? 'رفض' : 'تعديل';
    setDb((prev) => ({
      ...prev,
      permissions: prev.permissions.map((p) =>
        p.PermissionID === permissionId
          ? {
              ...p,
              Status: status,
              ApprovedBy: status === 'قيد الانتظار' ? '' : reviewer,
              DecisionNotes: status === 'قيد الانتظار' ? '' : (notes?.trim() || p.DecisionNotes || ''),
              ReviewedAt: status === 'قيد الانتظار' ? '' : reviewedAt,
            }
          : p
      ),
      auditLog: withAudit(
        prev,
        auditAction,
        'tblPermissions',
        `PM-${permissionId}`,
        status === 'قيد الانتظار'
          ? `إعادة المأذونية رقم ${permissionId} إلى قيد الانتظار.`
          : `${status === 'معتمد' ? 'اعتماد' : 'رفض'} المأذونية رقم ${permissionId}.${notes?.trim() ? ` (${notes.trim()})` : ''}`
      ),
    }));
    notify(
      'success',
      status === 'معتمد'
        ? 'تم اعتماد المأذونية.'
        : status === 'مرفوض'
          ? 'تم رفض المأذونية.'
          : 'تمت إعادة المأذونية إلى قيد الانتظار.'
    );
  };

  const handleDeletePermission = (permissionId: number) => {
    saveSnapshot(`قبل حذف طلب مأذونية #${permissionId}`, db);
    setDb((prev) => ({
      ...prev,
      permissions: prev.permissions.filter((p) => p.PermissionID !== permissionId),
      auditLog: withAudit(prev, 'حذف', 'tblPermissions', `PM-${permissionId}`, `حذف طلب المأذونية رقم ${permissionId}.`),
    }));
    notify('info', 'تم حذف طلب المأذونية.');
  };

  const handleAddOvertimeRequest = (req: Omit<OvertimeRequest, 'OvertimeID'>) => {
    setDb((prev) => {
      const current = prev.overtimeRequests ?? [];
      const nextId = Math.max(0, ...current.map((x) => x.OvertimeID)) + 1;
      return {
        ...prev,
        overtimeRequests: [{ ...req, OvertimeID: nextId }, ...current],
        auditLog: withAudit(
          prev,
          'إضافة',
          'tblOvertimeRequests',
          `OT-${nextId}`,
          `تسجيل إذن عمل إضافي (${req.HoursCount} ساعة × ${req.Multiplier}).`
        ),
      };
    });
    notify('success', 'تم تسجيل إذن العمل الإضافي بنجاح.');
  };

  const handleOvertimeAction = (overtimeId: number, status: OvertimeRequest['Status'], notes?: string) => {
    const reviewer = getActiveUser(db)?.FullName || db.settings.DefaultAdminName || '';
    const reviewedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const auditAction: AuditLogEntry['Action'] =
      status === 'معتمد' ? 'اعتماد' : status === 'مرفوض' ? 'رفض' : 'تعديل';
    setDb((prev) => ({
      ...prev,
      overtimeRequests: (prev.overtimeRequests ?? []).map((o) =>
        o.OvertimeID === overtimeId
          ? {
              ...o,
              Status: status,
              ApprovedBy: status === 'قيد الانتظار' ? '' : reviewer,
              DecisionNotes: status === 'قيد الانتظار' ? '' : (notes?.trim() || o.DecisionNotes || ''),
              ReviewedAt: status === 'قيد الانتظار' ? '' : reviewedAt,
            }
          : o
      ),
      auditLog: withAudit(
        prev,
        auditAction,
        'tblOvertimeRequests',
        `OT-${overtimeId}`,
        status === 'قيد الانتظار'
          ? `إعادة إذن العمل الإضافي رقم ${overtimeId} إلى قيد الانتظار.`
          : `${status === 'معتمد' ? 'اعتماد' : 'رفض'} إذن العمل الإضافي رقم ${overtimeId}.${notes?.trim() ? ` (${notes.trim()})` : ''}`
      ),
    }));
    notify(
      'success',
      status === 'معتمد'
        ? 'تم اعتماد إذن العمل الإضافي.'
        : status === 'مرفوض'
          ? 'تم رفض إذن العمل الإضافي.'
          : 'تمت إعادة إذن العمل الإضافي إلى قيد الانتظار.'
    );
  };

  const handleDeleteOvertimeRequest = (overtimeId: number) => {
    saveSnapshot(`قبل حذف إذن عمل إضافي #${overtimeId}`, db);
    setDb((prev) => ({
      ...prev,
      overtimeRequests: (prev.overtimeRequests ?? []).filter((o) => o.OvertimeID !== overtimeId),
      auditLog: withAudit(prev, 'حذف', 'tblOvertimeRequests', `OT-${overtimeId}`, `حذف إذن العمل الإضافي رقم ${overtimeId}.`),
    }));
    notify('info', 'تم حذف إذن العمل الإضافي.');
  };

  const handleBulkDecisionAction = (
    targets: DecisionTarget[],
    status: DecisionStatus,
    bulkNotes: string
  ) => {
    if (targets.length === 0) return;
    if (targets.length > 1) {
      saveSnapshot(`قبل مراجعة جماعية (${targets.length} قرارات)`, db);
    }
    const reviewer = getActiveUser(db)?.FullName || db.settings.DefaultAdminName || '';
    const reviewedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    let changed = 0;
    setDb((prev) => {
      const res = applyBulkDecisionToDb(prev, targets, status, bulkNotes, reviewer, reviewedAt);
      changed = res.changedCount;
      return res.nextDb;
    });
    notify(
      'success',
      status === 'معتمد'
        ? `تم قبول ${changed || targets.length} قرار/قرارات بنجاح مع حفظ ملاحظات المراجعة في سجل التدقيق.`
        : status === 'مرفوض'
          ? `تم رفض ${changed || targets.length} قرار/قرارات بنجاح مع توثيق الملاحظات في سجل التدقيق.`
          : `تمت إعادة ${changed || targets.length} قرار/قرارات إلى حالة معلق.`
    );
  };

  const handleDeleteDecision = (target: DecisionTarget) => {
    if (target.kind === 'leave') handleDeleteLeave(target.id);
    else if (target.kind === 'overtime') handleDeleteOvertimeRequest(target.id);
    else handleDeletePermission(target.id);
  };

  const handleToggleMonthLock = (month: string, lock: boolean, reason: string) => {
    if (!canAdmin) {
      notify('error', 'فقط مدير النظام يمكنه قفل أو فك قفل الشهر.');
      return;
    }
    setDb((prev) => {
      const current = Array.isArray(prev.settings.LockedMonths) ? prev.settings.LockedMonths : [];
      const nextLocked = lock
        ? [...new Set([...current, month])].sort()
        : current.filter((m) => m !== month);
      return {
        ...prev,
        settings: { ...prev.settings, LockedMonths: nextLocked },
        auditLog: withAudit(
          prev,
          lock ? 'اعتماد' : 'تعديل',
          'tblSettings',
          `LOCK-${month}`,
          `${lock ? 'إقفال' : 'فك قفل'} شهر ${month}. السبب: ${reason || 'بدون سبب محدد'}`
        ),
      };
    });
    notify(
      lock ? 'success' : 'info',
      lock
        ? `تم قفل شهر ${formatMonthAr(month)} لحماية البيانات من التعديل العرضي.`
        : `تم فك قفل شهر ${formatMonthAr(month)} وتوثيق السبب في سجل التدقيق.`
    );
  };

  const handleRecalculatePayroll = (month: string) => {
    if (isMonthLocked(db.settings, month)) {
      notify('error', `شهر ${formatMonthAr(month)} مُقفل. فك القفل بصلاحية المدير أولاً.`);
      return;
    }
    setDb((prev) => ({
      ...prev,
      payroll: generateMonthlyPayroll(prev, month),
      auditLog: withAudit(prev, 'تعديل', 'tblPayrollDetails', month, `إعادة احتساب مسير رواتب شهر ${month}.`),
    }));
    notify('success', `تم إعادة احتساب مسير شهر ${month} بناءً على أحدث بيانات الحضور والبدلات والسلف.`);
  };

  const handleApprovePayroll = (month: string) => {
    if (isMonthLocked(db.settings, month)) {
      notify('error', `شهر ${formatMonthAr(month)} مُقفل.`);
      return;
    }
    setDb((prev) => ({
      ...prev,
      payroll: prev.payroll.map((p) =>
        p.PayrollMonth === month && p.Status === 'مسودة' ? { ...p, Status: 'معتمد' } : p
      ),
      auditLog: withAudit(prev, 'اعتماد', 'tblPayrollDetails', month, `اعتماد مسير رواتب شهر ${month}.`),
    }));
    notify('success', `تم اعتماد مسير شهر ${month}.`);
  };

  const handleMarkPaidPayroll = (month: string) => {
    if (isMonthLocked(db.settings, month)) {
      notify('error', `شهر ${formatMonthAr(month)} مُقفل.`);
      return;
    }
    saveSnapshot(`قبل صرف مسير رواتب ${month}`, db);
    const today = new Date().toISOString().slice(0, 10);
    setDb((prev) => {
      const monthItems = prev.payroll.filter((p) => p.PayrollMonth === month && p.Status !== 'مدفوع');
      const deductedByEmp = new Map<number, number>();
      for (const item of monthItems) {
        if (item.LoanInstallment > 0) {
          deductedByEmp.set(item.EmployeeID, (deductedByEmp.get(item.EmployeeID) ?? 0) + item.LoanInstallment);
        }
      }
      const nextLoans = prev.loans.map((loan) => {
        if (loan.Status !== 'نشطة' || loan.StartMonth > month) return loan;
        const avail = deductedByEmp.get(loan.EmployeeID) ?? 0;
        if (avail <= 0) return loan;
        const rem = Math.max(0, loan.TotalAmount - loan.PaidAmount);
        const applied = Math.min(avail, loan.MonthlyInstallment, rem);
        deductedByEmp.set(loan.EmployeeID, avail - applied);
        const newPaid = loan.PaidAmount + applied;
        return {
          ...loan,
          PaidAmount: Math.round(newPaid * 100) / 100,
          Status: newPaid >= loan.TotalAmount ? ('مسددة' as const) : ('نشطة' as const),
        };
      });

      return {
        ...prev,
        loans: nextLoans,
        payroll: prev.payroll.map((p) =>
          p.PayrollMonth === month ? { ...p, Status: 'مدفوع', PaidDate: today } : p
        ),
        auditLog: withAudit(prev, 'دفع', 'tblPayrollDetails', month, `صرف مسير رواتب ${month} وترحيل خصومات أقساط السلف تلقائياً.`),
      };
    });
    notify('success', `تم صرف مسير ${month} وحفظ نقطة استعادة تلقائية.`);
  };

  const handleRevertPayrollToDraft = (month: string) => {
    if (isMonthLocked(db.settings, month)) {
      notify('error', `شهر ${formatMonthAr(month)} مُقفل.`);
      return;
    }
    saveSnapshot(`قبل إعادة مسير ${month} إلى مسودة`, db);
    setDb((prev) => ({
      ...prev,
      payroll: prev.payroll.map((p) =>
        p.PayrollMonth === month ? { ...p, Status: 'مسودة', PaidDate: '' } : p
      ),
      auditLog: withAudit(prev, 'تعديل', 'tblPayrollDetails', month, `إعادة فتح مسير ${month} كمسودة للتصحيح والتعديل.`),
    }));
    notify('info', `تم فتح مسير ${month} كمسودة لتصحيح أي بيانات وإعادة الاحتساب.`);
  };

  const handleAddLoan = (loan: Omit<Loan, 'LoanID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.loans.map((x) => x.LoanID)) + 1;
      const nextDb: HRDatabase = {
        ...prev,
        loans: [{ ...loan, LoanID: nextId }, ...prev.loans],
        auditLog: withAudit(prev, 'إضافة', 'tblLoans', `LN-${nextId}`, `تسجيل سلفة بمبلغ ${loan.TotalAmount}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تم تسجيل السلفة وربط قسطها الشهري بالرواتب.');
  };

  const handleUpdateLoanStatus = (loanId: number, status: Loan['Status']) => {
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        loans: prev.loans.map((l) => (l.LoanID === loanId ? { ...l, Status: status } : l)),
        auditLog: withAudit(prev, 'تعديل', 'tblLoans', `LN-${loanId}`, `تغيير حالة السلفة إلى ${status}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تم تحديث حالة السلفة وإعادة احتساب مسير الرواتب.');
  };

  const handleDeleteLoan = (loanId: number) => {
    saveSnapshot(`قبل حذف سلفة #${loanId}`, db);
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        loans: prev.loans.filter((l) => l.LoanID !== loanId),
        auditLog: withAudit(prev, 'حذف', 'tblLoans', `LN-${loanId}`, `حذف السلفة رقم ${loanId}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('info', 'تم حذف السلفة.');
  };

  const handleAddBonus = (bonus: Omit<Bonus, 'BonusID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.bonuses.map((x) => x.BonusID)) + 1;
      const nextDb: HRDatabase = {
        ...prev,
        bonuses: [{ ...bonus, BonusID: nextId }, ...prev.bonuses],
        auditLog: withAudit(prev, 'إضافة', 'tblBonuses', `BNS-${nextId}`, `إضافة مكافأة بمبلغ ${bonus.Amount}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تمت إضافة المكافأة.');
  };

  const handleDeleteBonus = (bonusId: number) => {
    saveSnapshot(`قبل حذف مكافأة #${bonusId}`, db);
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        bonuses: prev.bonuses.filter((b) => b.BonusID !== bonusId),
        auditLog: withAudit(prev, 'حذف', 'tblBonuses', `BNS-${bonusId}`, `حذف المكافأة رقم ${bonusId}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('info', 'تم حذف المكافأة وتحديث المسير.');
  };

  const handleAddPenalty = (penalty: Omit<Penalty, 'PenaltyID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.penalties.map((x) => x.PenaltyID)) + 1;
      const nextDb: HRDatabase = {
        ...prev,
        penalties: [{ ...penalty, PenaltyID: nextId }, ...prev.penalties],
        auditLog: withAudit(prev, 'إضافة', 'tblPenalties', `PNL-${nextId}`, `تسجيل جزاء بمبلغ ${penalty.Amount}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تم تسجيل الجزاء وخصمه من المسير.');
  };

  const handleDeletePenalty = (penaltyId: number) => {
    saveSnapshot(`قبل حذف جزاء #${penaltyId}`, db);
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        penalties: prev.penalties.filter((p) => p.PenaltyID !== penaltyId),
        auditLog: withAudit(prev, 'حذف', 'tblPenalties', `PNL-${penaltyId}`, `حذف الجزاء رقم ${penaltyId}.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('info', 'تم حذف الجزاء وتحديث المسير.');
  };

  const handleAddAsset = (asset: Omit<AssetCustody, 'AssetID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.assets.map((x) => x.AssetID)) + 1;
      return {
        ...prev,
        assets: [{ ...asset, AssetID: nextId }, ...prev.assets],
        auditLog: withAudit(prev, 'إضافة', 'tblAssets', `AST-${nextId}`, `تسليم عهدة: ${asset.AssetName}.`),
      };
    });
    notify('success', 'تم تسجيل العهدة.');
  };

  const handleReturnAsset = (assetId: number) => {
    setDb((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        a.AssetID === assetId ? { ...a, Status: 'مرتجع', ReturnDate: '2026-12-19' } : a
      ),
      auditLog: withAudit(prev, 'تعديل', 'tblAssets', `AST-${assetId}`, `إخلاء طرف واستلام عهدة رقم ${assetId}.`),
    }));
    notify('success', 'تم إخلاء طرف العهدة بنجاح.');
  };

  const handleAddAppraisal = (a: Omit<Appraisal, 'AppraisalID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.appraisals.map((x) => x.AppraisalID)) + 1;
      return {
        ...prev,
        appraisals: [{ ...a, AppraisalID: nextId }, ...prev.appraisals],
        auditLog: withAudit(prev, 'إضافة', 'tblAppraisals', `APR-${nextId}`, `تسجيل تقييم أداء بدرجة ${a.Score}.`),
      };
    });
    notify('success', 'تم حفظ تقييم الأداء.');
  };

  const handleDeleteAppraisal = (id: number) => {
    saveSnapshot(`قبل حذف تقييم أداء #${id}`, db);
    setDb((prev) => ({
      ...prev,
      appraisals: prev.appraisals.filter((a) => a.AppraisalID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblAppraisals', `APR-${id}`, `حذف تقييم الأداء رقم ${id}.`),
    }));
    notify('info', 'تم حذف تقييم الأداء.');
  };

  const handleAddTraining = (t: Omit<TrainingCourse, 'TrainingID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.training.map((x) => x.TrainingID)) + 1;
      return {
        ...prev,
        training: [{ ...t, TrainingID: nextId }, ...prev.training],
        auditLog: withAudit(prev, 'إضافة', 'tblTraining', `TRN-${nextId}`, `تسجيل دورة تدريبية: ${t.CourseTitle}.`),
      };
    });
    notify('success', 'تم تسجيل الدورة التدريبية.');
  };

  const handleUpdateTrainingStatus = (id: number, status: TrainingCourse['Status']) => {
    setDb((prev) => {
      const target = prev.training.find((t) => t.TrainingID === id);
      return {
        ...prev,
        training: prev.training.map((t) => (t.TrainingID === id ? { ...t, Status: status } : t)),
        auditLog: withAudit(prev, 'تعديل', 'tblTraining', `TRN-${id}`, `تحديث حالة دورة "${target?.CourseTitle ?? id}" إلى (${status}).`),
      };
    });
    notify('success', `تم تحديث حالة الدورة إلى "${status}".`);
  };

  const handleDeleteTraining = (id: number) => {
    saveSnapshot(`قبل حذف دورة تدريبية #${id}`, db);
    setDb((prev) => ({
      ...prev,
      training: prev.training.filter((t) => t.TrainingID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblTraining', `TRN-${id}`, `حذف الدورة التدريبية رقم ${id}.`),
    }));
    notify('info', 'تم حذف الدورة التدريبية.');
  };

  const handleSaveTermination = (record: Omit<TerminationRecord, 'TerminationID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.terminations.map((x) => x.TerminationID)) + 1;
      return {
        ...prev,
        terminations: [{ ...record, TerminationID: nextId }, ...prev.terminations],
        auditLog: withAudit(prev, 'إضافة', 'tblEndOfService', `EOS-${nextId}`, `حفظ تسوية نهاية خدمة بمبلغ ${record.FinalSettlement}.`),
      };
    });
    notify('success', 'تم حفظ تسوية نهاية الخدمة بنجاح.');
  };

  const handleToggleClearance = (id: number) => {
    setDb((prev) => {
      const target = prev.terminations.find((t) => t.TerminationID === id);
      const nextState = !target?.ClearanceDone;
      return {
        ...prev,
        terminations: prev.terminations.map((t) =>
          t.TerminationID === id ? { ...t, ClearanceDone: nextState } : t
        ),
        auditLog: withAudit(
          prev,
          'تعديل',
          'tblEndOfService',
          `EOS-${id}`,
          nextState ? `تأكيد إخلاء الطرف لتسوية رقم ${id}.` : `إعادة فتح حالة إخلاء الطرف لتسوية رقم ${id}.`
        ),
      };
    });
    notify('success', 'تم تحديث حالة إخلاء الطرف.');
  };

  const handleDeleteTermination = (id: number) => {
    saveSnapshot(`قبل حذف تسوية نهاية خدمة #${id}`, db);
    setDb((prev) => ({
      ...prev,
      terminations: prev.terminations.filter((t) => t.TerminationID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblEndOfService', `EOS-${id}`, `حذف تسوية نهاية خدمة رقم ${id}.`),
    }));
    notify('info', 'تم حذف سجل التسوية وحفظ نقطة استعادة تلقائية.');
  };

  const handleUpdateSettings = (next: SystemSettings) => {
    saveSnapshot('قبل تحديث إعدادات النظام', db);
    setDb((prev) => {
      const nextDb: HRDatabase = {
        ...prev,
        settings: next,
        auditLog: withAudit(prev, 'تعديل', 'tblSettings', 'SYS', 'تحديث إعدادات الشركة ومعاملات الرواتب ونهاية الخدمة.'),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, next.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', 'تم حفظ إعدادات النظام وتطبيقها فوراً على كافة الحسابات.');
  };

  const handleApplyDoctorFix = (issueId: string) => {
    const res = applyDataDoctorFix(db, issueId);
    if (!res) {
      notify('error', 'لا يتوفر إصلاح تلقائي لهذا البند — يرجى فتحه للتعديل اليدوي.');
      return;
    }
    saveSnapshot(`قبل الإصلاح التلقائي (${issueId})`, db);
    setDb({
      ...res.db,
      auditLog: withAudit(res.db, 'تعديل', 'DATA_DOCTOR', issueId, res.message),
    });
    notify('success', res.message);
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    const snap = snapshots.find((s) => s.id === snapshotId);
    if (!snap) return;
    setDb({
      ...snap.data,
      systemMetadata: db.systemMetadata ?? {},
      auditLog: withAudit(snap.data, 'نسخ احتياطي', 'RECOVERY', snap.id, `استعادة حالة سابقة: ${snap.label}`),
    });
    notify('success', `تمت استعادة البيانات إلى: ${snap.label}`);
  };

  const handleExportBackup = () => {
    const { filename, checksum } = downloadJsonBackup(db);
    recordManualBackupNow();
    setBackupBannerTick((t) => t + 1);
    setDb((prev) => ({
      ...prev,
      auditLog: withAudit(
        prev,
        'نسخ احتياطي',
        'DATABASE',
        `BK-${checksum.slice(0, 6)}`,
        `تصدير نسخة احتياطية كاملة (${filename}).`
      ),
    }));
    notify('success', `تم تحميل النسخة الاحتياطية المؤرخة (${filename}).`);
  };

  const handleAddProject = (p: Omit<Project, 'ProjectID' | 'ProjectCode'>) => {
    if (denyIfNo(canCreate, 'إضافة المشاريع')) return;
    setDb((prev) => {
      const list = prev.projects ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.ProjectID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'PRJ');
      return {
        ...prev,
        projects: [{ ...p, ProjectID: nextId, ProjectCode: code }, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'إضافة', 'tblProjects', code, `إضافة مشروع جديد: ${p.ProjectName}.`),
      };
    });
    notify('success', `تم إنشاء مشروع "${p.ProjectName}" برقم تسلسلي موحد.`);
  };

  const handleUpdateProject = (project: Project) => {
    if (denyIfNo(canEdit, 'تعديل المشاريع')) return;
    setDb((prev) => ({
      ...prev,
      projects: (prev.projects ?? []).map((p) => (p.ProjectID === project.ProjectID ? project : p)),
      auditLog: withAudit(prev, 'تعديل', 'tblProjects', project.ProjectCode, `تحديث المشروع "${project.ProjectName}" (${project.Status}).`),
    }));
    notify('success', `تم تحديث حالة المشروع "${project.ProjectName}".`);
  };

  const handleDeleteProject = (id: number) => {
    if (denyIfNo(canDelete, 'حذف المشاريع')) return;
    const proj = (db.projects ?? []).find((p) => p.ProjectID === id);
    saveSnapshot(`قبل حذف مشروع: ${proj?.ProjectName ?? id}`, db);
    setDb((prev) => ({
      ...prev,
      projects: (prev.projects ?? []).filter((p) => p.ProjectID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblProjects', proj?.ProjectCode ?? String(id), `حذف المشروع ${proj?.ProjectName ?? ''}.`),
    }));
    notify('info', 'تم حذف المشروع وحفظ نقطة استعادة تلقائية.');
  };

  const handleAddSite = (s: Omit<Site, 'SiteID'>) => {
    if (denyIfNo(canCreate, 'إضافة المواقع')) return;
    setDb((prev) => {
      const list = prev.sites ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.SiteID)) + 1;
      return {
        ...prev,
        sites: [{ ...s, SiteID: nextId }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblSites', s.SiteCode, `إضافة موقع عمل: ${s.SiteName}.`),
      };
    });
    notify('success', `تمت إضافة موقع "${s.SiteName}".`);
  };

  const handleUpdateSiteStatus = (id: number, status: Site['Status']) => {
    if (denyIfNo(canEdit, 'تعديل المواقع')) return;
    setDb((prev) => ({
      ...prev,
      sites: (prev.sites ?? []).map((s) => (s.SiteID === id ? { ...s, Status: status } : s)),
      auditLog: withAudit(prev, 'تعديل', 'tblSites', `SITE-${id}`, `تغيير حالة الموقع إلى (${status}).`),
    }));
    notify('success', 'تم تحديث حالة الموقع.');
  };

  const handleDeleteSite = (id: number) => {
    if (denyIfNo(canDelete, 'حذف المواقع')) return;
    saveSnapshot(`قبل حذف موقع #${id}`, db);
    setDb((prev) => ({
      ...prev,
      sites: (prev.sites ?? []).filter((s) => s.SiteID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblSites', `SITE-${id}`, `حذف موقع العمل رقم ${id}.`),
    }));
    notify('info', 'تم حذف الموقع.');
  };

  const handleAddWorkCycle = (c: Omit<WorkCycle, 'CycleID' | 'CycleCode'>) => {
    if (denyIfNo(canCreate, 'إضافة دورات العمل')) return;
    setDb((prev) => {
      const list = prev.workCycles ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.CycleID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'CYC');
      return {
        ...prev,
        workCycles: [{ ...c, CycleID: nextId, CycleCode: code }, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'إضافة', 'tblWorkCycles', code, `تسجيل دورة عمل ميدانية للموظف #${c.EmployeeID}.`),
      };
    });
    notify('success', 'تم تسجيل دورة العمل الميدانية برقم تسلسلي فريد.');
  };

  const handleUpdateWorkCycleStatus = (id: number, status: WorkCycle['Status']) => {
    if (denyIfNo(canEdit, 'تعديل دورات العمل')) return;
    setDb((prev) => ({
      ...prev,
      workCycles: (prev.workCycles ?? []).map((c) => (c.CycleID === id ? { ...c, Status: status } : c)),
      auditLog: withAudit(prev, 'تعديل', 'tblWorkCycles', `CYC-${id}`, `تحديث حالة دورة العمل إلى (${status}).`),
    }));
    notify('success', 'تم تحديث حالة دورة العمل.');
  };

  const handleDeleteWorkCycle = (id: number) => {
    if (denyIfNo(canDelete, 'حذف دورات العمل')) return;
    saveSnapshot(`قبل حذف دورة عمل #${id}`, db);
    setDb((prev) => ({
      ...prev,
      workCycles: (prev.workCycles ?? []).filter((c) => c.CycleID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblWorkCycles', `CYC-${id}`, `حذف دورة العمل رقم ${id}.`),
    }));
    notify('info', 'تم حذف دورة العمل.');
  };

  const handleAddLabMove = (m: Omit<LabMove, 'LabMoveID' | 'MoveCode'>) => {
    if (denyIfNo(canCreate, 'تسجيل حركة المعمل')) return;
    setDb((prev) => {
      const list = prev.labMoves ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.LabMoveID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'LAB');
      return {
        ...prev,
        labMoves: [{ ...m, LabMoveID: nextId, MoveCode: code }, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'إضافة', 'tblLabMoves', code, `تسجيل دخول معمل/مخيم للموظف #${m.EmployeeID}.`),
      };
    });
    notify('success', 'تم تسجيل حركة الدخول إلى المعمل/المخيم.');
  };

  const handleCloseLabMove = (id: number, exitDate: string) => {
    if (denyIfNo(canEdit, 'إغلاق حركة المعمل')) return;
    setDb((prev) => ({
      ...prev,
      labMoves: (prev.labMoves ?? []).map((m) =>
        m.LabMoveID === id ? { ...m, ExitDate: exitDate, Status: 'مغلق' } : m
      ),
      auditLog: withAudit(prev, 'تعديل', 'tblLabMoves', `LAB-${id}`, `تسجيل خروج وإغلاق حركة المعمل بتاريخ ${exitDate}.`),
    }));
    notify('success', 'تم تسجيل الخروج من المعمل وإغلاق الحركة.');
  };

  const handleDeleteLabMove = (id: number) => {
    if (denyIfNo(canDelete, 'حذف حركة المعمل')) return;
    saveSnapshot(`قبل حذف حركة معمل #${id}`, db);
    setDb((prev) => ({
      ...prev,
      labMoves: (prev.labMoves ?? []).filter((m) => m.LabMoveID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblLabMoves', `LAB-${id}`, `حذف حركة المعمل رقم ${id}.`),
    }));
    notify('info', 'تم حذف حركة المعمل.');
  };

  const handleAddHoliday = (h: Omit<Holiday, 'HolidayID'>) => {
    if (denyIfNo(canCreate, 'إضافة العطلات الرسمية')) return;
    setDb((prev) => {
      const list = prev.holidays ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.HolidayID)) + 1;
      return {
        ...prev,
        holidays: [...list, { ...h, HolidayID: nextId }],
        auditLog: withAudit(prev, 'إضافة', 'tblHolidays', `HOL-${nextId}`, `إضافة عطلة رسمية: ${h.HolidayName}.`),
      };
    });
    notify('success', `تمت إضافة العطلة الرسمية "${h.HolidayName}".`);
  };

  const handleDeleteHoliday = (id: number) => {
    if (denyIfNo(canDelete, 'حذف العطلات الرسمية')) return;
    saveSnapshot(`قبل حذف عطلة #${id}`, db);
    setDb((prev) => ({
      ...prev,
      holidays: (prev.holidays ?? []).filter((h) => h.HolidayID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblHolidays', `HOL-${id}`, `حذف العطلة الرسمية رقم ${id}.`),
    }));
    notify('info', 'تم حذف العطلة الرسمية.');
  };

  // ==========================================================
  // الأقسام 15–18: المحاسبة العامة، السندات المالية، المشتريات والموردون، المخازن
  // ==========================================================
  const handleAddAccount = (acc: Omit<Account, 'AccountID'>) => {
    if (denyIfNo(canCreate, 'إضافة حساب في دليل الحسابات')) return;
    const exists = (db.accounts ?? []).some((a) => a.AccountCode.trim() === acc.AccountCode.trim());
    if (exists) {
      notify('error', `رمز الحساب "${acc.AccountCode}" مسجل مسبقاً.`);
      return;
    }
    setDb((prev) => {
      const list = prev.accounts ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.AccountID)) + 1;
      return {
        ...prev,
        accounts: [...list, { ...acc, AccountID: nextId }],
        auditLog: withAudit(prev, 'إضافة', 'tblAccounts', acc.AccountCode, `إضافة حساب: ${acc.AccountName} (${acc.AccountType}).`),
      };
    });
    notify('success', `تمت إضافة الحساب "${acc.AccountName}" إلى دليل الحسابات.`);
  };

  const handleToggleAccountStatus = (accountId: number) => {
    if (denyIfNo(canEdit, 'تعديل حالة الحساب المحاسبي')) return;
    setDb((prev) => {
      const list = prev.accounts ?? [];
      const target = list.find((a) => a.AccountID === accountId);
      if (!target) return prev;
      const nextStatus: Account['Status'] = target.Status === 'نشط' ? 'موقوف' : 'نشط';
      return {
        ...prev,
        accounts: list.map((a) => (a.AccountID === accountId ? { ...a, Status: nextStatus } : a)),
        auditLog: withAudit(prev, 'تعديل', 'tblAccounts', target.AccountCode, `تغيير حالة الحساب "${target.AccountName}" إلى ${nextStatus}.`),
      };
    });
    notify('info', 'تم تحديث حالة الحساب.');
  };

  const handleAddJournalEntry = (
    entry: Omit<JournalEntry, 'JournalID' | 'JournalNo'>,
    postImmediately: boolean
  ) => {
    if (denyIfNo(canCreate, 'إنشاء قيد يومي')) return;
    if (postImmediately && denyIfNo(canApprove, 'ترحيل قيد يومي')) return;
    const accounts = db.accounts ?? [];
    const tempEntry: JournalEntry = { ...entry, JournalID: 0, JournalNo: 'TEMP', Status: 'مسودة' };
    if (postImmediately) {
      const check = validateJournalForPosting(tempEntry, accounts);
      if (!check.ok) {
        notify('error', check.errors[0]);
        return;
      }
    }
    const stamp = nowTimestamp();
    setDb((prev) => {
      const list = prev.journalEntries ?? [];
      const nextId = Math.max(0, ...list.map((j) => j.JournalID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'JV');
      const normalizedLines = entry.lines.map((l, idx) => ({
        ...l,
        JournalDetailID: nextId * 100 + idx + 1,
        JournalID: nextId,
      }));
      const newEntry: JournalEntry = {
        ...entry,
        JournalID: nextId,
        JournalNo: code,
        Status: postImmediately ? 'مرحّل' : 'مسودة',
        CreatedBy: entry.CreatedBy || (activeUser?.FullName || 'مدير النظام'),
        ApprovedBy: postImmediately ? (activeUser?.FullName || 'مدير النظام') : '',
        PostedAt: postImmediately ? stamp : '',
        lines: normalizedLines,
      };
      return {
        ...prev,
        journalEntries: [newEntry, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(
          prev,
          postImmediately ? 'اعتماد' : 'إضافة',
          'tblJournalEntries',
          code,
          `${postImmediately ? 'إنشاء وترحيل' : 'إنشاء مسودة'} قيد يومي: ${newEntry.Description}.`
        ),
      };
    });
    notify('success', postImmediately ? 'تم إنشاء القيد اليومي وترحيله بنجاح.' : 'تم حفظ القيد اليومي كمسودة.');
  };

  const handlePostJournalEntry = (journalId: number) => {
    if (denyIfNo(canApprove, 'ترحيل القيود اليومية')) return;
    const target = (db.journalEntries ?? []).find((j) => j.JournalID === journalId);
    if (!target) return;
    const check = validateJournalForPosting(target, db.accounts ?? []);
    if (!check.ok) {
      notify('error', check.errors[0]);
      return;
    }
    const stamp = nowTimestamp();
    saveSnapshot(`قبل ترحيل القيد ${target.JournalNo}`, db);
    setDb((prev) => ({
      ...prev,
      journalEntries: (prev.journalEntries ?? []).map((j) =>
        j.JournalID === journalId
          ? { ...j, Status: 'مرحّل', ApprovedBy: (activeUser?.FullName || 'مدير النظام'), PostedAt: stamp }
          : j
      ),
      auditLog: withAudit(prev, 'اعتماد', 'tblJournalEntries', target.JournalNo, `ترحيل القيد اليومي المزدوج ${target.JournalNo}.`),
    }));
    notify('success', `تم ترحيل القيد ${target.JournalNo} وتحديث الأرصدة وميزان المراجعة.`);
  };

  const handleReverseJournalEntry = (journalId: number) => {
    if (denyIfNo(canApprove, 'عكس القيود المرحلة')) return;
    const target = (db.journalEntries ?? []).find((j) => j.JournalID === journalId);
    if (!target || target.Status !== 'مرحّل') {
      notify('error', 'يمكن عكس القيود المرحّلة فقط.');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    saveSnapshot(`قبل عكس القيد ${target.JournalNo}`, db);
    setDb((prev) => {
      const list = prev.journalEntries ?? [];
      const nextId = Math.max(0, ...list.map((j) => j.JournalID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'JV');
      const reverseEntry = createReverseJournalEntry(target, nextId, code, today, (activeUser?.FullName || 'مدير النظام'));
      return {
        ...prev,
        journalEntries: [
          reverseEntry,
          ...list.map((j) => (j.JournalID === journalId ? { ...j, Status: 'معكوس' as const } : j)),
        ],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'تعديل', 'tblJournalEntries', code, `عكس القيد ${target.JournalNo} بالقيد العكسي ${code}.`),
      };
    });
    notify('success', `تم عكس القيد ${target.JournalNo} وإنشاء قيد عكسي مرحّل.`);
  };

  const handleDeleteDraftJournal = (journalId: number) => {
    if (denyIfNo(canDelete, 'حذف مسودة قيد')) return;
    const target = (db.journalEntries ?? []).find((j) => j.JournalID === journalId);
    if (!target) return;
    if (target.Status !== 'مسودة') {
      notify('error', 'لا يمكن حذف قيد مرحّل أو معكوس؛ استخدم خيار القيد العكسي.');
      return;
    }
    saveSnapshot(`قبل حذف مسودة القيد ${target.JournalNo}`, db);
    setDb((prev) => ({
      ...prev,
      journalEntries: (prev.journalEntries ?? []).filter((j) => j.JournalID !== journalId),
      auditLog: withAudit(prev, 'حذف', 'tblJournalEntries', target.JournalNo, `حذف مسودة القيد ${target.JournalNo}.`),
    }));
    notify('info', `تم حذف مسودة القيد ${target.JournalNo}.`);
  };

  const handlePostPayrollToJournal = () => {
    if (denyIfNo(canApprove, 'ترحيل مسير الرواتب إلى القيود اليومية')) return;
    const month = db.settings.ActivePayrollMonth;
    const alreadyPosted = (db.journalEntries ?? []).some(
      (j) => j.ReferenceNo === `PAY-${month}` && j.Status !== 'معكوس'
    );
    if (alreadyPosted) {
      notify('error', `تم ترحيل قيد رواتب شهر ${month} مسبقاً.`);
      return;
    }
    const list = db.journalEntries ?? [];
    const nextId = Math.max(0, ...list.map((j) => j.JournalID)) + 1;
    const { code, nextSeries } = generateNextDocNumber(db.numberSeries ?? [], 'JV');
    const result = createPayrollJournalEntry(db, month, nextId, code, (activeUser?.FullName || 'مدير النظام'));
    if (!result.entry) {
      notify('error', result.error || 'تعذر توليد قيد الرواتب.');
      return;
    }
    saveSnapshot(`قبل ترحيل رواتب ${month} للمحاسبة`, db);
    setDb((prev) => ({
      ...prev,
      journalEntries: [result.entry!, ...(prev.journalEntries ?? [])],
      numberSeries: nextSeries,
      auditLog: withAudit(prev, 'اعتماد', 'tblJournalEntries', code, `ترحيل مسير رواتب شهر ${month} بالقيد ${code}.`),
    }));
    notify('success', `تم ترحيل مسير رواتب ${month} إلى قيد يومي متوازن (${code}).`);
  };

  const handleAddVoucher = (v: Omit<Voucher, 'VoucherID' | 'VoucherNo'>) => {
    if (denyIfNo(canCreate, 'إصدار سند مالي')) return;
    if ((Number(v.Amount) || 0) <= 0) {
      notify('error', 'يجب أن يكون مبلغ السند أكبر من صفر.');
      return;
    }
    const seriesKey = v.VoucherKind === 'قبض' ? 'RV' : v.VoucherKind === 'صرف' ? 'PV' : 'AV';
    setDb((prev) => {
      const list = prev.vouchers ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.VoucherID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], seriesKey);
      const newVoucher: Voucher = {
        ...v,
        VoucherID: nextId,
        VoucherNo: code,
        Status: 'مسودة',
        CreatedBy: v.CreatedBy || (activeUser?.FullName || 'مدير النظام'),
        ApprovedBy: '',
        PostedJournalID: null,
      };
      return {
        ...prev,
        vouchers: [newVoucher, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'إضافة', 'tblVouchers', code, `إنشاء سند ${v.VoucherKind} بمبلغ ${v.Amount} لصالح/من ${v.Counterparty}.`),
      };
    });
    notify('success', `تم حفظ مسودة سند ${v.VoucherKind} بنجاح.`);
  };

  const handlePostVoucher = (voucherId: number) => {
    if (denyIfNo(canApprove, 'اعتماد وترحيل السندات المالية')) return;
    const target = (db.vouchers ?? []).find((v) => v.VoucherID === voucherId);
    if (!target || target.Status !== 'مسودة') {
      notify('error', 'يمكن ترحيل السندات التي بحالة مسودة فقط.');
      return;
    }
    const stamp = nowTimestamp();
    saveSnapshot(`قبل ترحيل السند ${target.VoucherNo}`, db);
    setDb((prev) => {
      const jList = prev.journalEntries ?? [];
      const nextJournalId = Math.max(0, ...jList.map((j) => j.JournalID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'JV');
      const je = createJournalFromVoucher(target, nextJournalId, code, (activeUser?.FullName || 'مدير النظام'), stamp);
      return {
        ...prev,
        journalEntries: [je, ...jList],
        numberSeries: nextSeries,
        vouchers: (prev.vouchers ?? []).map((v) =>
          v.VoucherID === voucherId
            ? { ...v, Status: 'مرحّل', ApprovedBy: (activeUser?.FullName || 'مدير النظام'), PostedJournalID: nextJournalId }
            : v
        ),
        auditLog: withAudit(prev, 'اعتماد', 'tblVouchers', target.VoucherNo, `ترحيل السند ${target.VoucherNo} وتوليد القيد ${code}.`),
      };
    });
    notify('success', `تم ترحيل السند ${target.VoucherNo} وتوليد قيد يومي مزدوج تلقائياً.`);
  };

  const handleCancelVoucher = (voucherId: number) => {
    if (denyIfNo(canDelete, 'إلغاء السند المالي')) return;
    const target = (db.vouchers ?? []).find((v) => v.VoucherID === voucherId);
    if (!target) return;
    if (target.Status === 'مرحّل') {
      notify('error', 'لا يمكن إلغاء سند مرحّل؛ قم بعكس القيد اليومي المرتبط به.');
      return;
    }
    saveSnapshot(`قبل إلغاء السند ${target.VoucherNo}`, db);
    setDb((prev) => ({
      ...prev,
      vouchers: (prev.vouchers ?? []).map((v) =>
        v.VoucherID === voucherId ? { ...v, Status: 'ملغي' } : v
      ),
      auditLog: withAudit(prev, 'تعديل', 'tblVouchers', target.VoucherNo, `إلغاء السند ${target.VoucherNo} قبل الترحيل.`),
    }));
    notify('info', `تم إلغاء السند ${target.VoucherNo}.`);
  };

  const handleAddSupplier = (s: Omit<Supplier, 'SupplierID' | 'SupplierCode'>) => {
    if (denyIfNo(canCreate, 'إضافة مورد')) return;
    setDb((prev) => {
      const list = prev.suppliers ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.SupplierID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'SUP');
      return {
        ...prev,
        suppliers: [{ ...s, SupplierID: nextId, SupplierCode: code }, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'إضافة', 'tblSuppliers', code, `إضافة المورد: ${s.SupplierName}.`),
      };
    });
    notify('success', `تمت إضافة المورد "${s.SupplierName}".`);
  };

  const handleDeleteSupplier = (supplierId: number) => {
    if (denyIfNo(canDelete, 'حذف مورد')) return;
    const hasOrders = (db.purchaseOrders ?? []).some((po) => po.SupplierID === supplierId);
    if (hasOrders) {
      notify('error', 'لا يمكن حذف مورد مرتبط بأوامر شراء قائمة؛ يمكنك إيقاف حالته بدلاً من ذلك.');
      return;
    }
    const target = (db.suppliers ?? []).find((s) => s.SupplierID === supplierId);
    saveSnapshot(`قبل حذف مورد #${supplierId}`, db);
    setDb((prev) => ({
      ...prev,
      suppliers: (prev.suppliers ?? []).filter((s) => s.SupplierID !== supplierId),
      auditLog: withAudit(prev, 'حذف', 'tblSuppliers', target?.SupplierCode || `SUP-${supplierId}`, `حذف المورد رقم ${supplierId}.`),
    }));
    notify('info', 'تم حذف المورد.');
  };

  const handleAddPurchaseOrder = (po: Omit<PurchaseOrder, 'PurchaseID' | 'PurchaseNo'>) => {
    if (denyIfNo(canCreate, 'إنشاء أمر شراء')) return;
    if (!po.lines || po.lines.length === 0) {
      notify('error', 'يجب إضافة بند واحد على الأقل لأمر الشراء.');
      return;
    }
    setDb((prev) => {
      const list = prev.purchaseOrders ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.PurchaseID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'PO');
      const normalizedLines = po.lines.map((l, idx) => ({
        ...l,
        PurchaseDetailID: nextId * 100 + idx + 1,
        PurchaseID: nextId,
        ReceivedQty: 0,
      }));
      const newPo: PurchaseOrder = {
        ...po,
        PurchaseID: nextId,
        PurchaseNo: code,
        Status: 'مسودة',
        InvoiceRef: '',
        PostedJournalID: null,
        lines: normalizedLines,
      };
      return {
        ...prev,
        purchaseOrders: [newPo, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'إضافة', 'tblPurchaseOrders', code, `إنشاء مسودة أمر شراء بمبلغ صافي ${po.NetTotal}.`),
      };
    });
    notify('success', 'تم إنشاء أمر الشراء كمسودة بانتظار الاعتماد.');
  };

  const handleApprovePO = (purchaseId: number) => {
    if (denyIfNo(canApprove, 'اعتماد أمر شراء')) return;
    const target = (db.purchaseOrders ?? []).find((p) => p.PurchaseID === purchaseId);
    if (!target || target.Status !== 'مسودة') return;
    setDb((prev) => ({
      ...prev,
      purchaseOrders: (prev.purchaseOrders ?? []).map((p) =>
        p.PurchaseID === purchaseId ? { ...p, Status: 'معتمد' } : p
      ),
      auditLog: withAudit(prev, 'اعتماد', 'tblPurchaseOrders', target.PurchaseNo, `اعتماد أمر الشراء ${target.PurchaseNo}.`),
    }));
    notify('success', `تم اعتماد أمر الشراء ${target.PurchaseNo}.`);
  };

  const handleReceivePO = (purchaseId: number, warehouseId: number, supplyVoucherNo: string): boolean => {
    if (denyIfNo(canApprove, 'استلام أصناف أمر شراء')) return false;
    const target = (db.purchaseOrders ?? []).find((p) => p.PurchaseID === purchaseId);
    if (!target || (target.Status !== 'معتمد' && target.Status !== 'مستلم جزئياً')) {
      notify('error', 'يجب اعتماد أمر الشراء أولاً قبل تنفيذ الاستلام المخزني.');
      return false;
    }
    const wh = (db.warehouses ?? []).find((w) => w.WarehouseID === warehouseId);
    if (!wh) {
      notify('error', 'يرجى اختيار مستودع صحيح للاستلام.');
      return false;
    }
    const numberCheck = validateSupplyVoucherNumber(supplyVoucherNo, db.stockMovements ?? []);
    if (!numberCheck.ok) {
      notify('error', numberCheck.errors[0]);
      return false;
    }
    const today = new Date().toISOString().slice(0, 10);
    const stamp = nowTimestamp();
    saveSnapshot(`قبل استلام أمر الشراء ${target.PurchaseNo}`, db);
    setDb((prev) => {
      let nextMovId = Math.max(0, ...(prev.stockMovements ?? []).map((m) => m.MovementID)) + 1;
      const newMovs: StockMovement[] = [];
      const updatedLines = target.lines.map((line) => {
        const remaining = Math.max(0, line.Quantity - (line.ReceivedQty || 0));
        if (remaining > 0) {
          newMovs.push({
            MovementID: nextMovId++,
            DocNo: supplyVoucherNo.trim(),
            DocDate: today,
            DocType: 'استلام مخزني',
            ItemID: line.ItemID,
            Quantity: remaining,
            Unit: line.Unit,
            UnitCost: line.UnitPrice,
            SourceWarehouseID: null,
            TargetWarehouseID: warehouseId,
            Location: wh.WarehouseName,
            ProjectID: target.ProjectID,
            CostCenter: target.CostCenter,
            ReferenceNo: target.PurchaseNo,
            Description: `استلام فعلي لأمر الشراء ${target.PurchaseNo} في ${wh.WarehouseName}`,
            Status: 'مرحّل',
            CreatedBy: (activeUser?.FullName || 'مدير النظام'),
            PostedAt: stamp,
          });
        }
        return { ...line, ReceivedQty: line.Quantity };
      });
      return {
        ...prev,
        stockMovements: [...newMovs, ...(prev.stockMovements ?? [])],
        purchaseOrders: (prev.purchaseOrders ?? []).map((p) =>
          p.PurchaseID === purchaseId ? { ...p, Status: 'مستلم بالكامل', lines: updatedLines } : p
        ),
        auditLog: withAudit(prev, 'اعتماد', 'tblPurchaseOrders', supplyVoucherNo.trim(), `استلام مخزني فعلي لأمر الشراء ${target.PurchaseNo} بسند التوريد ${supplyVoucherNo.trim()} (${newMovs.length} حركات) إلى ${wh.WarehouseName}.`),
      };
    });
    notify('success', `تم تنفيذ الاستلام المخزني لأمر الشراء ${target.PurchaseNo} وتحديث أرصدة المستودع.`);
    return true;
  };

  const handleInvoicePO = (purchaseId: number, invoiceRef: string) => {
    if (denyIfNo(canApprove, 'إصدار فاتورة وترحيل قيد أمر شراء')) return;
    const target = (db.purchaseOrders ?? []).find((p) => p.PurchaseID === purchaseId);
    if (!target || target.Status !== 'مستلم بالكامل') {
      notify('error', 'يجب إتمام الاستلام المخزني الفعلي قبل إصدار الفاتورة وترحيل القيد.');
      return;
    }
    const cleanRef = invoiceRef.trim() || `INV-${target.PurchaseNo}`;
    const accounts = db.accounts ?? [];
    const invAcc = accounts.find((a) => a.AccountCode === '1150' && a.IsPostable) ?? accounts.find((a) => a.AccountType === 'أصول' && a.IsPostable);
    const supAcc = accounts.find((a) => a.AccountCode === '2110' && a.IsPostable) ?? accounts.find((a) => a.AccountType === 'خصوم' && a.IsPostable);
    if (!invAcc || !supAcc) {
      notify('error', 'يرجى التحقق من وجود حساب المخزون (1150) وحساب الموردين (2110) في دليل الحسابات.');
      return;
    }
    const supplier = (db.suppliers ?? []).find((s) => s.SupplierID === target.SupplierID);
    const today = new Date().toISOString().slice(0, 10);
    const stamp = nowTimestamp();
    saveSnapshot(`قبل فوترة أمر الشراء ${target.PurchaseNo}`, db);
    setDb((prev) => {
      const jList = prev.journalEntries ?? [];
      const nextJournalId = Math.max(0, ...jList.map((j) => j.JournalID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'JV');
      const je: JournalEntry = {
        JournalID: nextJournalId,
        JournalNo: code,
        JournalDate: today,
        EntryType: 'مشتريات',
        SourceModule: 'المشتريات والموردون',
        ReferenceNo: target.PurchaseNo,
        Description: `استحقاق فاتورة مشتريات ${cleanRef} — ${supplier?.SupplierName || 'مورد'}`,
        Status: 'مرحّل',
        CreatedBy: (activeUser?.FullName || 'مدير النظام'),
        ApprovedBy: (activeUser?.FullName || 'مدير النظام'),
        PostedAt: stamp,
        lines: [
          {
            JournalDetailID: nextJournalId * 100 + 1,
            JournalID: nextJournalId,
            AccountID: invAcc.AccountID,
            CostCenter: target.CostCenter,
            ProjectID: target.ProjectID,
            Debit: target.NetTotal,
            Credit: 0,
            Memo: `توريد مواد لأمر الشراء ${target.PurchaseNo}`,
          },
          {
            JournalDetailID: nextJournalId * 100 + 2,
            JournalID: nextJournalId,
            AccountID: supAcc.AccountID,
            CostCenter: target.CostCenter,
            ProjectID: target.ProjectID,
            Debit: 0,
            Credit: target.NetTotal,
            Memo: `استحقاق مورد فاتورة ${cleanRef}`,
          },
        ],
      };
      return {
        ...prev,
        journalEntries: [je, ...jList],
        numberSeries: nextSeries,
        purchaseOrders: (prev.purchaseOrders ?? []).map((p) =>
          p.PurchaseID === purchaseId
            ? { ...p, Status: 'مفوتر', InvoiceRef: cleanRef, PostedJournalID: nextJournalId }
            : p
        ),
        auditLog: withAudit(prev, 'اعتماد', 'tblPurchaseOrders', target.PurchaseNo, `فوترة أمر الشراء ${target.PurchaseNo} برقم ${cleanRef} وترحيل القيد ${code}.`),
      };
    });
    notify('success', `تم إصدار الفاتورة ${cleanRef} وترحيل قيد الاستحقاق المحاسبي.`);
  };

  const handleCancelPO = (purchaseId: number) => {
    if (denyIfNo(canDelete, 'إلغاء أمر شراء')) return;
    const target = (db.purchaseOrders ?? []).find((p) => p.PurchaseID === purchaseId);
    if (!target) return;
    if (target.Status === 'مفوتر' || target.Status === 'مستلم بالكامل' || target.Status === 'مستلم جزئياً') {
      notify('error', 'لا يمكن إلغاء أمر شراء تم استلامه أو فوترته.');
      return;
    }
    setDb((prev) => ({
      ...prev,
      purchaseOrders: (prev.purchaseOrders ?? []).map((p) =>
        p.PurchaseID === purchaseId ? { ...p, Status: 'ملغي' } : p
      ),
      auditLog: withAudit(prev, 'تعديل', 'tblPurchaseOrders', target.PurchaseNo, `إلغاء أمر الشراء ${target.PurchaseNo}.`),
    }));
    notify('info', `تم إلغاء أمر الشراء ${target.PurchaseNo}.`);
  };

  const handleAddWarehouse = (w: Omit<Warehouse, 'WarehouseID'>) => {
    if (denyIfNo(canCreate, 'إضافة مستودع')) return;
    setDb((prev) => {
      const list = prev.warehouses ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.WarehouseID)) + 1;
      return {
        ...prev,
        warehouses: [...list, { ...w, WarehouseID: nextId }],
        auditLog: withAudit(prev, 'إضافة', 'tblWarehouses', w.WarehouseCode, `إضافة المستودع: ${w.WarehouseName}.`),
      };
    });
    notify('success', `تمت إضافة المستودع "${w.WarehouseName}".`);
  };

  const handleAddItem = (it: Omit<InventoryItem, 'ItemID'>) => {
    if (denyIfNo(canCreate, 'إضافة صنف مخزني')) return;
    const exists = (db.inventoryItems ?? []).some((i) => i.ItemCode.trim() === it.ItemCode.trim());
    if (exists) {
      notify('error', `رمز الصنف "${it.ItemCode}" مسجل مسبقاً.`);
      return;
    }
    setDb((prev) => {
      const list = prev.inventoryItems ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.ItemID)) + 1;
      return {
        ...prev,
        inventoryItems: [...list, { ...it, ItemID: nextId }],
        auditLog: withAudit(prev, 'إضافة', 'tblInventoryItems', it.ItemCode, `إضافة صنف مخزني: ${it.ItemName}.`),
      };
    });
    notify('success', `تمت إضافة الصنف "${it.ItemName}" إلى الدليل المخزني.`);
  };

  const handleAddStockMovement = (
    m: Omit<StockMovement, 'MovementID'>,
    postImmediately: boolean
  ): boolean => {
    if (denyIfNo(canCreate, 'تسجيل حركة مخزنية')) return false;
    if (postImmediately && denyIfNo(canApprove, 'ترحيل حركة مخزنية')) return false;
    const check = validateStockMovement(m, db.stockMovements ?? []);
    if (!check.ok) {
      notify('error', check.errors[0]);
      return false;
    }
    if (m.DocType === 'استلام مخزني') {
      const numberCheck = validateSupplyVoucherNumber(m.DocNo, db.stockMovements ?? []);
      if (!numberCheck.ok) {
        notify('error', numberCheck.errors[0]);
        return false;
      }
    }
    const stamp = nowTimestamp();
    setDb((prev) => {
      const list = prev.stockMovements ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.MovementID)) + 1;
      const isManualSupply = m.DocType === 'استلام مخزني';
      const generated = isManualSupply
        ? null
        : generateNextUniqueDocNumber(prev.numberSeries ?? [], 'STK', list.map((movement) => movement.DocNo));
      const newMov: StockMovement = {
        ...m,
        MovementID: nextId,
        DocNo: generated ? generated.code : m.DocNo.trim(),
        Status: postImmediately ? 'مرحّل' : 'مسودة',
        CreatedBy: m.CreatedBy || (activeUser?.FullName || 'مدير النظام'),
        PostedAt: postImmediately ? stamp : '',
      };
      return {
        ...prev,
        stockMovements: [newMov, ...list],
        numberSeries: generated?.nextSeries ?? prev.numberSeries,
        auditLog: withAudit(
          prev,
          postImmediately ? 'اعتماد' : 'إضافة',
          'tblStockMovements',
          newMov.DocNo,
          `${postImmediately ? 'تسجيل وترحيل' : 'حفظ مسودة'} حركة (${m.DocType}) كمية ${m.Quantity}.`
        ),
      };
    });
    notify('success', postImmediately ? 'تم تسجيل وترحيل الحركة المخزنية وتحديث الأرصدة.' : 'تم حفظ الحركة المخزنية كمسودة.');
    return true;
  };

  const handlePostStockMovement = (movementId: number) => {
    if (denyIfNo(canApprove, 'ترحيل حركة مخزنية')) return;
    const target = (db.stockMovements ?? []).find((m) => m.MovementID === movementId);
    if (!target || target.Status !== 'مسودة') return;
    const check = validateStockMovement(target, db.stockMovements ?? []);
    if (!check.ok) {
      notify('error', check.errors[0]);
      return;
    }
    const stamp = nowTimestamp();
    saveSnapshot(`قبل ترحيل الحركة المخزنية ${target.DocNo}`, db);
    setDb((prev) => ({
      ...prev,
      stockMovements: (prev.stockMovements ?? []).map((m) =>
        m.MovementID === movementId ? { ...m, Status: 'مرحّل', PostedAt: stamp } : m
      ),
      auditLog: withAudit(prev, 'اعتماد', 'tblStockMovements', target.DocNo, `ترحيل الحركة المخزنية ${target.DocNo} (${target.DocType}).`),
    }));
    notify('success', `تم ترحيل الحركة ${target.DocNo} وتحديث أرصدة المخازن.`);
  };

  const handleAddCareRecord = (record: Omit<CareRecord, 'CareID' | 'CareCode'>) => {
    if (denyIfNo(canCreate, 'إضافة سجلات الرعاية')) return;
    setDb((prev) => {
      const list = prev.careRecords ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.CareID)) + 1;
      const { code, nextSeries } = generateNextDocNumber(prev.numberSeries ?? [], 'CRE');
      return {
        ...prev,
        careRecords: [{ ...record, CareID: nextId, CareCode: code }, ...list],
        numberSeries: nextSeries,
        auditLog: withAudit(prev, 'إضافة', 'tblCareRecords', code, `تسجيل رعاية (${record.CareType}) بمبلغ ${record.Amount}.`),
      };
    });
    notify('success', 'تم تسجيل طلب الرعاية منفصلاً عن مسير الرواتب.');
  };

  const handleUpdateCareStatus = (careId: number, status: CareRecord['Status']) => {
    if (denyIfNo(canEdit, 'تعديل حالة الرعاية')) return;
    setDb((prev) => {
      return {
        ...prev,
        careRecords: (prev.careRecords ?? []).map((c) =>
          c.CareID === careId ? { ...c, Status: status } : c
        ),
        auditLog: withAudit(prev, 'تعديل', 'tblCareRecords', `CRE-${careId}`, `تغيير حالة سجل الرعاية إلى (${status}).`),
      };
    });
    notify('success', `تم تحديث حالة الرعاية إلى "${status}".`);
  };

  const handleDeleteCareRecord = (careId: number) => {
    if (denyIfNo(canDelete, 'حذف سجلات الرعاية')) return;
    saveSnapshot(`قبل حذف سجل رعاية #${careId}`, db);
    setDb((prev) => ({
      ...prev,
      careRecords: (prev.careRecords ?? []).filter((c) => c.CareID !== careId),
      auditLog: withAudit(prev, 'حذف', 'tblCareRecords', `CRE-${careId}`, `حذف سجل الرعاية رقم ${careId}.`),
    }));
    notify('info', 'تم حذف سجل الرعاية.');
  };

  // ===== Handlers: Attachments, Assistance, Expenses, Gate Log, Visits Schedule, Debts & Remittances =====
  const handleAddAttachment = (att: Omit<EmployeeAttachment, 'AttachmentID'>) => {
    setDb((prev) => {
      const list = prev.attachments ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.AttachmentID)) + 1;
      return {
        ...prev,
        attachments: [{ ...att, AttachmentID: nextId }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblAttachments', `ATT-${nextId}`, `رفع مرفق (${att.Title}) للموظف #${att.EmployeeID}.`),
      };
    });
    notify('success', 'تم رفع المرفق وحفظه في ملف الموظف.');
  };

  const handleDeleteAttachment = (attachmentId: number) => {
    setDb((prev) => ({
      ...prev,
      attachments: (prev.attachments ?? []).filter((a) => a.AttachmentID !== attachmentId),
      auditLog: withAudit(prev, 'حذف', 'tblAttachments', `ATT-${attachmentId}`, `حذف مرفق رقم ${attachmentId}.`),
    }));
    notify('info', 'تم حذف المرفق.');
  };

  const handleAddAssistance = (record: Omit<AssistanceRecord, 'AssistanceID' | 'AssistanceCode'>) => {
    if (denyIfNo(canCreate, 'إضافة المساعدات')) return;
    setDb((prev) => {
      const list = prev.assistanceRecords ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.AssistanceID)) + 1;
      const code = `AST-${String(nextId).padStart(4, '0')}`;
      return {
        ...prev,
        assistanceRecords: [{ ...record, AssistanceID: nextId, AssistanceCode: code }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblAssistance', code, `تسجيل مساعدة (${record.RecipientName}) بمبلغ ${record.Amount}.`),
      };
    });
    notify('success', 'تم تسجيل المساعدة بنجاح.');
  };

  const handleUpdateAssistanceStatus = (id: number, status: AssistanceRecord['Status']) => {
    if (denyIfNo(canEdit, 'تعديل حالة المساعدة')) return;
    setDb((prev) => ({
      ...prev,
      assistanceRecords: (prev.assistanceRecords ?? []).map((a) => (a.AssistanceID === id ? { ...a, Status: status } : a)),
      auditLog: withAudit(prev, 'تعديل', 'tblAssistance', `AST-${id}`, `تحديث حالة المساعدة إلى (${status}).`),
    }));
    notify('success', `تم تحديث حالة المساعدة إلى "${status}".`);
  };

  const handleDeleteAssistance = (id: number) => {
    if (denyIfNo(canDelete, 'حذف المساعدات')) return;
    setDb((prev) => ({
      ...prev,
      assistanceRecords: (prev.assistanceRecords ?? []).filter((a) => a.AssistanceID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblAssistance', `AST-${id}`, `حذف مساعدة رقم ${id}.`),
    }));
    notify('info', 'تم حذف سجل المساعدة.');
  };

  const handleAddExpense = (record: Omit<ExpenseRecord, 'ExpenseID' | 'ExpenseCode'>) => {
    if (denyIfNo(canCreate, 'إضافة المصروفات')) return;
    setDb((prev) => {
      const list = prev.expenses ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.ExpenseID)) + 1;
      const code = `EXP-${String(nextId).padStart(4, '0')}`;
      return {
        ...prev,
        expenses: [{ ...record, ExpenseID: nextId, ExpenseCode: code }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblExpenses', code, `تسجيل مصروف (${record.Description}) بمبلغ ${record.Amount}.`),
      };
    });
    notify('success', 'تم تسجيل المصروف بنجاح.');
  };

  const handleUpdateExpense = (record: ExpenseRecord) => {
    if (denyIfNo(canEdit, 'تعديل المصروفات')) return;
    setDb((prev) => ({
      ...prev,
      expenses: (prev.expenses ?? []).map((x) => (x.ExpenseID === record.ExpenseID ? record : x)),
      auditLog: withAudit(prev, 'تعديل', 'tblExpenses', record.ExpenseCode, `تعديل مصروف (${record.Description}).`),
    }));
    notify('success', 'تم تحديث سجل المصروف.');
  };

  const handleDeleteExpense = (id: number) => {
    if (denyIfNo(canDelete, 'حذف المصروفات')) return;
    const rec = (db.expenses ?? []).find((x) => x.ExpenseID === id);
    if (rec) {
      queueRecycleBin({
        entityKind: 'expense',
        entityLabelAr: 'مصروف',
        recordRef: rec.ExpenseCode || `EXP-${id}`,
        summary: `${rec.Description || rec.Category} (${rec.Amount})`,
        payload: rec,
      });
    }
    setDb((prev) => ({
      ...prev,
      expenses: (prev.expenses ?? []).filter((x) => x.ExpenseID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblExpenses', `EXP-${id}`, `نقل مصروف رقم ${id} إلى سلة المحذوفات.`),
    }));
  };

  const handleAddGateLog = (record: Omit<LabEntryExitRecord, 'EntryExitID' | 'LogCode'>) => {
    if (denyIfNo(canCreate, 'تسجيل دخول/خروج المعمل')) return;
    setDb((prev) => {
      const list = prev.labEntryExitLogs ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.EntryExitID)) + 1;
      const code = `GAT-${String(nextId).padStart(4, '0')}`;
      return {
        ...prev,
        labEntryExitLogs: [{ ...record, EntryExitID: nextId, LogCode: code }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblLabEntryExit', code, `تسجيل ${record.Direction}: ${record.PersonName}.`),
      };
    });
    notify('success', `تم تسجيل ${record.Direction} بنجاح.`);
  };

  const handleDeleteGateLog = (id: number) => {
    if (denyIfNo(canDelete, 'حذف سجل الدخول والخروج')) return;
    const rec = (db.labEntryExitLogs ?? []).find((x) => x.EntryExitID === id);
    if (rec) {
      queueRecycleBin({
        entityKind: 'gate_log',
        entityLabelAr: 'حركة بوابة',
        recordRef: rec.LogCode || `GAT-${id}`,
        summary: `${rec.Direction}: ${rec.PersonName}`,
        payload: rec,
      });
    }
    setDb((prev) => ({
      ...prev,
      labEntryExitLogs: (prev.labEntryExitLogs ?? []).filter((x) => x.EntryExitID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblLabEntryExit', `GAT-${id}`, `نقل سجل بوابة رقم ${id} إلى سلة المحذوفات.`),
    }));
  };

  const handleAddVisit = (record: Omit<ScheduledVisitRecord, 'VisitID' | 'VisitCode'>) => {
    if (denyIfNo(canCreate, 'جدولة زيارة')) return;
    setDb((prev) => {
      const list = prev.scheduledVisits ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.VisitID)) + 1;
      const code = `VST-${String(nextId).padStart(4, '0')}`;
      return {
        ...prev,
        scheduledVisits: [{ ...record, VisitID: nextId, VisitCode: code }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblScheduledVisits', code, `جدولة زيارة: ${record.VisitorName} (${record.VisitDate}).`),
      };
    });
    notify('success', 'تمت جدولة الزيارة بنجاح.');
  };

  const handleUpdateVisit = (record: ScheduledVisitRecord) => {
    if (denyIfNo(canEdit, 'تعديل زيارة')) return;
    setDb((prev) => ({
      ...prev,
      scheduledVisits: (prev.scheduledVisits ?? []).map((x) => (x.VisitID === record.VisitID ? record : x)),
      auditLog: withAudit(prev, 'تعديل', 'tblScheduledVisits', record.VisitCode, `تحديث زيارة: ${record.VisitorName}.`),
    }));
    notify('success', 'تم تحديث الزيارة.');
  };

  const handleDeleteVisit = (id: number) => {
    if (denyIfNo(canDelete, 'حذف زيارة')) return;
    setDb((prev) => ({
      ...prev,
      scheduledVisits: (prev.scheduledVisits ?? []).filter((x) => x.VisitID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblScheduledVisits', `VST-${id}`, `حذف زيارة رقم ${id}.`),
    }));
    notify('info', 'تم حذف الزيارة.');
  };

  const handleAddDebt = (record: Omit<DebtRecord, 'DebtID' | 'DebtCode'>) => {
    if (denyIfNo(canCreate, 'إضافة مديونية')) return;
    setDb((prev) => {
      const list = prev.debts ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.DebtID)) + 1;
      const code = `DBT-${String(nextId).padStart(4, '0')}`;
      return {
        ...prev,
        debts: [{ ...record, DebtID: nextId, DebtCode: code }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblDebts', code, `تسجيل مديونية (${record.Direction}): ${record.PartyName} بمبلغ ${record.TotalAmount}.`),
      };
    });
    notify('success', 'تم تسجيل المديونية بنجاح.');
  };

  const handleUpdateDebt = (record: DebtRecord) => {
    if (denyIfNo(canEdit, 'تعديل مديونية')) return;
    setDb((prev) => ({
      ...prev,
      debts: (prev.debts ?? []).map((x) => (x.DebtID === record.DebtID ? record : x)),
      auditLog: withAudit(prev, 'تعديل', 'tblDebts', record.DebtCode, `تحديث مديونية: ${record.PartyName} (مسدد: ${record.PaidAmount}).`),
    }));
    notify('success', 'تم تحديث المديونية.');
  };

  const handleDeleteDebt = (id: number) => {
    if (denyIfNo(canDelete, 'حذف مديونية')) return;
    const rec = (db.debts ?? []).find((x) => x.DebtID === id);
    if (rec) {
      queueRecycleBin({
        entityKind: 'debt',
        entityLabelAr: 'مديونية',
        recordRef: rec.DebtCode || `DBT-${id}`,
        summary: `${rec.Direction} — ${rec.PartyName} (${rec.TotalAmount})`,
        payload: rec,
      });
    }
    setDb((prev) => ({
      ...prev,
      debts: (prev.debts ?? []).filter((x) => x.DebtID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblDebts', `DBT-${id}`, `نقل مديونية رقم ${id} إلى سلة المحذوفات.`),
    }));
  };

  const handleAddRemittance = (record: Omit<RemittanceRecord, 'RemittanceID' | 'RemittanceCode'>) => {
    if (denyIfNo(canCreate, 'إضافة حوالة')) return;
    setDb((prev) => {
      const list = prev.remittances ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.RemittanceID)) + 1;
      const code = `RMT-${String(nextId).padStart(4, '0')}`;
      return {
        ...prev,
        remittances: [{ ...record, RemittanceID: nextId, RemittanceCode: code }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblRemittances', code, `تسجيل حوالة (${record.Direction}) بمبلغ ${record.Amount}.`),
      };
    });
    notify('success', 'تم تسجيل الحوالة بنجاح.');
  };

  const handleUpdateRemittance = (record: RemittanceRecord) => {
    if (denyIfNo(canEdit, 'تعديل حوالة')) return;
    setDb((prev) => ({
      ...prev,
      remittances: (prev.remittances ?? []).map((x) => (x.RemittanceID === record.RemittanceID ? record : x)),
      auditLog: withAudit(prev, 'تعديل', 'tblRemittances', record.RemittanceCode, `تحديث حالة الحوالة إلى (${record.Status}).`),
    }));
    notify('success', 'تم تحديث الحوالة.');
  };

  const handleDeleteRemittance = (id: number) => {
    if (denyIfNo(canDelete, 'حذف حوالة')) return;
    const rec = (db.remittances ?? []).find((x) => x.RemittanceID === id);
    if (rec) {
      queueRecycleBin({
        entityKind: 'remittance',
        entityLabelAr: 'حوالة',
        recordRef: rec.RemittanceCode || `RMT-${id}`,
        summary: `حوالة ${rec.Direction} (${rec.Amount})`,
        payload: rec,
      });
    }
    setDb((prev) => ({
      ...prev,
      remittances: (prev.remittances ?? []).filter((x) => x.RemittanceID !== id),
      auditLog: withAudit(prev, 'حذف', 'tblRemittances', `RMT-${id}`, `نقل حوالة رقم ${id} إلى سلة المحذوفات.`),
    }));
  };

  const handleUpdateNumberSeries = (series: NumberSeriesItem) => {
    if (denyIfNo(canAdmin, 'تعديل الترقيم التلقائي')) return;
    setDb((prev) => ({
      ...prev,
      numberSeries: (prev.numberSeries ?? []).map((s) => (s.SeriesKey === series.SeriesKey ? series : s)),
      auditLog: withAudit(prev, 'تعديل', 'tblNumberSeries', series.SeriesKey, `تحديث سلسلة الترقيم ${series.SeriesKey} (التالي: ${series.NextNumber}).`),
    }));
  };

  const handleAddUser = (u: Omit<SystemUser, 'UserID' | 'LastLogin'>) => {
    if (denyIfNo(canAdmin, 'إضافة المستخدمين')) return;
    setDb((prev) => {
      const list = prev.users ?? [];
      const nextId = Math.max(0, ...list.map((x) => x.UserID)) + 1;
      return {
        ...prev,
        users: [...list, { ...u, UserID: nextId, LastLogin: '' }],
        auditLog: withAudit(prev, 'إضافة', 'tblUsers', u.Username, `إضافة مستخدم جديد بدور (${u.Role}).`),
      };
    });
    notify('success', `تمت إضافة المستخدم "${u.FullName}".`);
  };

  const handleUpdateUser = (user: SystemUser) => {
    if (denyIfNo(canAdmin, 'تعديل المستخدمين والصلاحيات')) return;
    setDb((prev) => ({
      ...prev,
      users: (prev.users ?? []).map((u) => (u.UserID === user.UserID ? user : u)),
      auditLog: withAudit(prev, 'تعديل', 'tblUsers', user.Username, `تحديث دور/حالة المستخدم (${user.Role} · ${user.Status}).`),
    }));
    notify('success', `تم تحديث صلاحيات "${user.FullName}".`);
  };

  const handleSwitchActiveUser = (userId: number) => {
    const target = (db.users ?? []).find((u) => u.UserID === userId);
    if (!target || target.Status !== 'نشط') return;
    setDb((prev) => ({
      ...prev,
      activeUserId: userId,
      users: (prev.users ?? []).map((u) => (u.UserID === userId ? { ...u, LastLogin: nowTimestamp() } : u)),
      auditLog: withAudit(prev, 'تعديل', 'tblUsers', target.Username, `تبديل الجلسة النشطة إلى ${target.FullName} (${target.Role}).`),
    }));
    notify('info', `تم تفعيل جلسة "${target.FullName}" — الدور: ${target.Role}.`);
  };

  const handleImportEmployeesBatch = (rows: ImportStagingRow[]) => {
    if (denyIfNo(canAdmin, 'استيراد الموظفين بالجملة')) return;
    if (rows.length === 0) return;
    saveSnapshot(`قبل استيراد ${rows.length} موظف من CSV`, db);
    setDb((prev) => {
      let nextEmpId = Math.max(0, ...prev.employees.map((e) => e.EmployeeID)) + 1;
      const newCores: EmployeeCore[] = [];
      const newFins: EmployeeFinancial[] = [];
      const newComps: EmployeeCompliance[] = [];
      const todayIso = '2026-12-19';

      for (const r of rows) {
        const empId = nextEmpId++;
        const matchedDept = prev.departments.find((d) => d.DepartmentCode.toUpperCase() === r.departmentCode.toUpperCase()) ?? prev.departments[0];
        const matchedPos = prev.positions.find((p) => p.PositionName === r.positionName) ?? prev.positions.find((p) => p.DepartmentID === matchedDept?.DepartmentID) ?? prev.positions[0];

        newCores.push({
          EmployeeID: empId,
          EmployeeCode: r.employeeCode,
          FingerprintID: String(1000 + empId),
          FullName: r.fullName,
          Status: 'نشط',
          NationalID: r.nationalId,
          IDExpiryDate: '',
          Nationality: r.nationality,
          Gender: r.gender,
          BirthDate: '',
          MaritalStatus: 'أعزب',
          DependentsCount: 0,
          Photo: '',
          Mobile: r.mobile,
          WorkEmail: '',
          Address: '',
          EmergencyContactName: '',
          EmergencyContactPhone: '',
          EmergencyContactRelation: '',
          HireDate: r.hireDate || todayIso,
          ProbationEndDate: '',
          ConfirmationDate: '',
          ApplicationDate: r.hireDate || todayIso,
          RecruitmentSource: 'استيراد CSV',
          EmploymentType: 'دائم',
          EmployeeCategory: r.nationality.includes('سعود') ? 'مواطن' : 'وافد',
          DepartmentID: matchedDept?.DepartmentID ?? 1,
          PositionID: matchedPos?.PositionID ?? 1,
          DirectManagerID: null,
          Branch: 'المركز الرئيسي',
          WorkLocation: '',
          HighestQualification: '',
          Specialization: '',
          Skills: '',
          TerminationDate: '',
          TerminationReason: '',
          IsActive: true,
          CreatedDate: todayIso,
          ModifiedDate: todayIso,
          Notes: 'مستورد عبر أداة الفحص المرحلي CSV',
        });

        newFins.push({
          EmployeeID: empId,
          BasicSalary: r.basicSalary,
          AnnualLeaveEntitlement: prev.settings.DefaultAnnualLeaveDays || 30,
          BankName: '',
          IBAN: '',
          PaymentMethod: 'تحويل بنكي',
          CostCenter: matchedDept?.DepartmentCode ?? 'GEN',
          HealthInsuranceNo: '',
        });

        newComps.push({
          EmployeeID: empId,
          HealthInsuranceExpiry: '',
          ProfessionalLicenseNo: '',
          ProfessionalLicenseExpiry: '',
          DrivingLicenseNo: '',
          DrivingLicenseExpiry: '',
        });
      }

      const nextDb: HRDatabase = {
        ...prev,
        employees: [...newCores, ...prev.employees],
        employeeFinancial: [...newFins, ...prev.employeeFinancial],
        employeeCompliance: [...newComps, ...prev.employeeCompliance],
        auditLog: withAudit(prev, 'إضافة', 'CSV_IMPORT', `${rows.length} ROW`, `استيراد ${rows.length} موظف عبر الفحص المرحلي وربط الجداول 1:1 تلقائياً.`),
      };
      nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
      return nextDb;
    });
    notify('success', `تم استيراد ${rows.length} موظف بنجاح وتوليد سجلاتهم المالية والامتثال (1:1).`);
  };

  const handleImportBackup = (data: HRDatabase) => {
    saveSnapshot('قبل استعادة نسخة JSON', db);
    const restored = hydrateEnterpriseFields(data);
    setDb({ ...restored, systemMetadata: restored.systemMetadata ?? db.systemMetadata ?? {} });
    notify('success', 'تمت استعادة قاعدة البيانات من النسخة الاحتياطية.');
  };

  const handleResetSeed = () => {
    saveSnapshot('قبل تفريغ كافة البيانات', db);
    setDb(createEmptyDatabase());
    setSelectedEmployeeId(null);
    notify('info', 'تم تفريغ كافة البيانات والبدء من جديد (مع حفظ نقطة استعادة سابقة).');
  };

  // ===== Master Control Handlers (Shifts, Leave Types, Deduction Types, Dynamic Catalogs, Deductions, Leave Entitlements, Bulk Actions) =====
  const recalcIfActive = (next: HRDatabase): HRDatabase => ({
    ...next,
    payroll: generateMonthlyPayroll(next, next.settings.ActivePayrollMonth),
  });

  const handleAddShift = (shift: Omit<Shift, 'ShiftID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.shifts.map((s) => s.ShiftID)) + 1;
      return {
        ...prev,
        shifts: [...prev.shifts, { ShiftID: nextId, ...shift }],
        auditLog: withAudit(prev, 'إضافة', 'tblShifts', `SH-${nextId}`, `إضافة وردية: ${shift.ShiftName}.`),
      };
    });
    notify('success', `تمت إضافة الوردية: ${shift.ShiftName}`);
  };

  const handleUpdateShift = (shift: Shift) => {
    setDb((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) => (s.ShiftID === shift.ShiftID ? shift : s)),
      auditLog: withAudit(prev, 'تعديل', 'tblShifts', `SH-${shift.ShiftID}`, `تعديل وردية: ${shift.ShiftName}.`),
    }));
    notify('success', `تم تحديث الوردية: ${shift.ShiftName}`);
  };

  const handleDeleteShift = (shiftId: number) => {
    const used = db.attendance.filter((a) => a.ShiftID === shiftId).length;
    if (used > 0) {
      notify('error', `لا يمكن حذف هذه الوردية لارتباطها بـ ${used} سجل حضور.`);
      return;
    }
    setDb((prev) => ({
      ...prev,
      shifts: prev.shifts.filter((s) => s.ShiftID !== shiftId),
      auditLog: withAudit(prev, 'حذف', 'tblShifts', `SH-${shiftId}`, 'حذف وردية غير مرتبطة بسجلات.'),
    }));
    notify('info', 'تم حذف الوردية.');
  };

  const handleAddLeaveType = (lt: Omit<LeaveType, 'LeaveTypeID'>) => {
    setDb((prev) => {
      const nextId = Math.max(0, ...prev.leaveTypes.map((l) => l.LeaveTypeID)) + 1;
      return {
        ...prev,
        leaveTypes: [...prev.leaveTypes, { LeaveTypeID: nextId, ...lt }],
        auditLog: withAudit(prev, 'إضافة', 'tblLeaveTypes', `LT-${nextId}`, `إضافة نوع إجازة: ${lt.TypeName}.`),
      };
    });
    notify('success', `تمت إضافة نوع الإجازة: ${lt.TypeName}`);
  };

  const handleUpdateLeaveType = (lt: LeaveType) => {
    setDb((prev) =>
      recalcIfActive({
        ...prev,
        leaveTypes: prev.leaveTypes.map((x) => (x.LeaveTypeID === lt.LeaveTypeID ? lt : x)),
        auditLog: withAudit(prev, 'تعديل', 'tblLeaveTypes', `LT-${lt.LeaveTypeID}`, `تعديل نوع إجازة: ${lt.TypeName}.`),
      })
    );
    notify('success', `تم تحديث نوع الإجازة: ${lt.TypeName}`);
  };

  const handleDeleteLeaveType = (leaveTypeId: number) => {
    const used = db.leaveRequests.filter((r) => r.LeaveTypeID === leaveTypeId).length;
    if (used > 0) {
      notify('error', `لا يمكن حذف هذا النوع لوجود ${used} طلب إجازة مرتبط به.`);
      return;
    }
    setDb((prev) => ({
      ...prev,
      leaveTypes: prev.leaveTypes.filter((x) => x.LeaveTypeID !== leaveTypeId),
      auditLog: withAudit(prev, 'حذف', 'tblLeaveTypes', `LT-${leaveTypeId}`, 'حذف نوع إجازة.'),
    }));
    notify('info', 'تم حذف نوع الإجازة.');
  };

  const handleAddDeductionType = (dt: Omit<DeductionType, 'DeductionTypeID'>) => {
    setDb((prev) => {
      const list = prev.deductionTypes ?? [];
      const nextId = Math.max(0, ...list.map((d) => d.DeductionTypeID)) + 1;
      return {
        ...prev,
        deductionTypes: [...list, { DeductionTypeID: nextId, ...dt }],
        auditLog: withAudit(prev, 'إضافة', 'tblDeductionTypes', `DT-${nextId}`, `إضافة نوع خصم: ${dt.TypeName}.`),
      };
    });
    notify('success', `تمت إضافة نوع الخصم: ${dt.TypeName}`);
  };

  const handleUpdateDeductionType = (dt: DeductionType) => {
    setDb((prev) => ({
      ...prev,
      deductionTypes: (prev.deductionTypes ?? []).map((x) => (x.DeductionTypeID === dt.DeductionTypeID ? dt : x)),
      auditLog: withAudit(prev, 'تعديل', 'tblDeductionTypes', `DT-${dt.DeductionTypeID}`, `تعديل نوع خصم: ${dt.TypeName}.`),
    }));
    notify('success', `تم تحديث نوع الخصم: ${dt.TypeName}`);
  };

  const handleDeleteDeductionType = (deductionTypeId: number) => {
    setDb((prev) => ({
      ...prev,
      deductionTypes: (prev.deductionTypes ?? []).filter((x) => x.DeductionTypeID !== deductionTypeId),
      auditLog: withAudit(prev, 'حذف', 'tblDeductionTypes', `DT-${deductionTypeId}`, 'حذف نوع خصم.'),
    }));
    notify('info', 'تم حذف نوع الخصم.');
  };

  const handleAddCatalogItem = (key: CatalogKey, item: Omit<CatalogItem, 'id'>) => {
    setDb((prev) => {
      const existingList = prev.catalogs?.[key] ?? [];
      const nextId = Math.max(0, ...existingList.map((i) => i.id)) + 1;
      const nextCatalogs = {
        ...createEmptyCatalogs(),
        ...(prev.catalogs ?? {}),
        [key]: [...existingList, { id: nextId, ...item }],
      };
      return {
        ...prev,
        catalogs: nextCatalogs,
        auditLog: withAudit(prev, 'إضافة', `cat:${key}`, `CAT-${nextId}`, `إضافة عنصر قائمة: ${item.name}.`),
      };
    });
    notify('success', `تمت إضافة "${item.name}" إلى القائمة.`);
  };

  const handleUpdateCatalogItem = (key: CatalogKey, item: CatalogItem) => {
    setDb((prev) => {
      const existingList = prev.catalogs?.[key] ?? [];
      const nextCatalogs = {
        ...createEmptyCatalogs(),
        ...(prev.catalogs ?? {}),
        [key]: existingList.map((i) => (i.id === item.id ? item : i)),
      };
      return recalcIfActive({
        ...prev,
        catalogs: nextCatalogs,
        auditLog: withAudit(prev, 'تعديل', `cat:${key}`, `CAT-${item.id}`, `تعديل عنصر قائمة: ${item.name}.`),
      });
    });
    notify('success', `تم تحديث "${item.name}".`);
  };

  const handleDeleteCatalogItem = (key: CatalogKey, itemId: number) => {
    setDb((prev) => {
      const existingList = prev.catalogs?.[key] ?? [];
      const nextCatalogs = {
        ...createEmptyCatalogs(),
        ...(prev.catalogs ?? {}),
        [key]: existingList.filter((i) => i.id !== itemId),
      };
      return {
        ...prev,
        catalogs: nextCatalogs,
        auditLog: withAudit(prev, 'حذف', `cat:${key}`, `CAT-${itemId}`, 'حذف عنصر من القائمة المرجعية.'),
      };
    });
    notify('info', 'تم حذف العنصر من القائمة.');
  };

  const handleAddDeduction = (ded: Omit<DeductionRecord, 'DeductionID' | 'ComputedAmount'>) => {
    setDb((prev) => {
      const list = prev.deductions ?? [];
      const nextId = Math.max(0, ...list.map((d) => d.DeductionID)) + 1;
      const basic = prev.employeeFinancial.find((f) => f.EmployeeID === ded.EmployeeID)?.BasicSalary ?? 0;
      const computed = computeDeductionAmount(ded.CalcMethod, ded.Value, basic);
      const next: HRDatabase = {
        ...prev,
        deductions: [{ DeductionID: nextId, ...ded, ComputedAmount: computed }, ...list],
        auditLog: withAudit(prev, 'إضافة', 'tblDeductions', `DED-${nextId}`, `تسجيل خصم (${ded.DeductionTypeName}) بقيمة ${computed}.`),
      };
      return recalcIfActive(next);
    });
    notify('success', `تم تسجيل الخصم (${ded.DeductionTypeName}) وتحديث مسير الرواتب.`);
  };

  const handleUpdateDeduction = (ded: DeductionRecord) => {
    setDb((prev) => {
      const basic = prev.employeeFinancial.find((f) => f.EmployeeID === ded.EmployeeID)?.BasicSalary ?? 0;
      const computed = computeDeductionAmount(ded.CalcMethod, ded.Value, basic);
      const next: HRDatabase = {
        ...prev,
        deductions: (prev.deductions ?? []).map((x) =>
          x.DeductionID === ded.DeductionID ? { ...ded, ComputedAmount: computed } : x
        ),
        auditLog: withAudit(prev, 'تعديل', 'tblDeductions', `DED-${ded.DeductionID}`, `تعديل خصم (${ded.DeductionTypeName}) إلى ${computed}.`),
      };
      return recalcIfActive(next);
    });
    notify('success', 'تم تحديث الخصم وإعادة احتساب مسير الرواتب.');
  };

  const handleDeleteDeduction = (deductionId: number) => {
    setDb((prev) => {
      const next: HRDatabase = {
        ...prev,
        deductions: (prev.deductions ?? []).filter((x) => x.DeductionID !== deductionId),
        auditLog: withAudit(prev, 'حذف', 'tblDeductions', `DED-${deductionId}`, 'حذف خصم مباشر.'),
      };
      return recalcIfActive(next);
    });
    notify('info', 'تم حذف الخصم وتحديث مسير الرواتب.');
  };

  const handleUpdateEmployeeLeaveDays = (employeeId: number, days: number) => {
    setDb((prev) => {
      const exists = prev.employeeFinancial.some((f) => f.EmployeeID === employeeId);
      const nextFinancial = exists
        ? prev.employeeFinancial.map((f) =>
            f.EmployeeID === employeeId ? { ...f, AnnualLeaveEntitlement: days } : f
          )
        : [
            ...prev.employeeFinancial,
            {
              EmployeeID: employeeId,
              BasicSalary: 0,
              AnnualLeaveEntitlement: days,
              BankName: '',
              IBAN: '',
              PaymentMethod: 'تحويل بنكي' as const,
              CostCenter: '',
              HealthInsuranceNo: '',
            },
          ];
      return {
        ...prev,
        employeeFinancial: nextFinancial,
        auditLog: withAudit(prev, 'تعديل', 'tblEmployeeFinancial', `EMP-${employeeId}`, `تعديل مدة الإجازة السنوية إلى ${days} يوم.`),
      };
    });
    notify('success', `تم تحديث مدة الإجازة السنوية إلى ${days} يوم.`);
  };

  const handleApplyBulkAction = (params: BulkActionParams) => {
    saveSnapshot(`قبل عملية جماعية (${params.actionType})`, db);
    const result = applyBulkAction(db, params);
    const nextDb: HRDatabase = {
      ...result.nextDb,
      auditLog: withAudit(
        result.nextDb,
        'تعديل',
        'BULK_ACTION',
        params.actionType,
        `${result.summary} — الأثر الكلي: ${result.totalFinancialDelta}.`
      ),
    };
    setDb(recalcIfActive(nextDb));
    notify('success', `تم تنفيذ العملية بنجاح على ${result.affectedCount} موظف مع حفظ نقطة استعادة.`);
  };

  const masterControlHandlers = {
    onAddShift: handleAddShift,
    onUpdateShift: handleUpdateShift,
    onDeleteShift: handleDeleteShift,
    onAddLeaveType: handleAddLeaveType,
    onUpdateLeaveType: handleUpdateLeaveType,
    onDeleteLeaveType: handleDeleteLeaveType,
    onAddDeductionType: handleAddDeductionType,
    onUpdateDeductionType: handleUpdateDeductionType,
    onDeleteDeductionType: handleDeleteDeductionType,
    onAddCatalogItem: handleAddCatalogItem,
    onUpdateCatalogItem: handleUpdateCatalogItem,
    onDeleteCatalogItem: handleDeleteCatalogItem,
    onAddDeduction: handleAddDeduction,
    onUpdateDeduction: handleUpdateDeduction,
    onDeleteDeduction: handleDeleteDeduction,
    onUpdateEmployeeLeaveDays: handleUpdateEmployeeLeaveDays,
    onApplyBulkAction: handleApplyBulkAction,
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeNav) ?? NAV_ITEMS[0];

  const handleOpenEmployeeFromDashboard = (employeeId: number) => {
    setSelectedEmployeeId(employeeId);
    setActiveNav('employees');
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Right RTL Navigation Sidebar */}
      <aside
        aria-label="التنقل الرئيسي"
        className={`fixed lg:sticky top-0 right-0 z-40 h-screen w-[280px] bg-[#0F172A] text-slate-200 flex flex-col shrink-0 transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-4 h-16 flex items-center justify-between border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {db.settings.CompanyLogo ? (
              <img
                src={db.settings.CompanyLogo}
                alt={db.settings.CompanyName || 'شعار المنشأة'}
                className="w-8 h-8 rounded-md object-contain bg-white border border-white/20 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-md bg-teal-700 border border-white/15 flex items-center justify-center shrink-0" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z" />
                  <circle cx="12" cy="12" r="2.5" />
                </svg>
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[14px] font-bold tracking-tight text-white leading-tight truncate">
                {db.settings.CompanyName || 'نظام شؤون أفراد المعمل'}
              </div>
              {db.settings.CompanySubtitle && (
                <div className="text-[10px] text-slate-400 leading-tight truncate mt-0.5">
                  {db.settings.CompanySubtitle}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="إغلاق القائمة"
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-2 px-2.5 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeNav;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-[7px] rounded-md text-[13px] font-medium transition-colors text-right ${
                  isActive
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400 shrink-0">
          <div className="font-medium text-slate-200 truncate">{db.settings.CompanyName}</div>
          <div className="mt-0.5">
            تقسيم 1:1 معتمد · {db.employees.length}{' '}
            {db.employees.length === 1
              ? 'موظف'
              : db.employees.length === 2
                ? 'موظفان'
                : db.employees.length <= 10
                  ? 'موظفين'
                  : 'موظفاً'}
          </div>
          {accessStatus.available && (
            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className={`mt-2 w-full flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium transition-colors text-right ${
                accessStatus.mode === 'access'
                  ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/60'
                  : 'bg-amber-950/70 text-amber-300 border border-amber-800/60'
              }`}
            >
              <Database className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {accessStatus.mode === 'access' ? 'Access .accdb متصل' : 'حفظ قرصي (بدون ACE)'}
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح القائمة الجانبية"
              className="lg:hidden p-2 -mr-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">نظام شؤون الأفراد</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeNavMeta.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(db.users ?? []).length > 0 && (
              <label className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700">
                <UserCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <select
                  aria-label="تبديل المستخدم النشط والدور"
                  value={activeUser?.UserID ?? 1}
                  onChange={(e) => handleSwitchActiveUser(Number(e.target.value))}
                  className="bg-transparent text-xs font-medium text-slate-800 outline-none cursor-pointer"
                >
                  {(db.users ?? []).map((u) => (
                    <option key={u.UserID} value={u.UserID} disabled={u.Status !== 'نشط'}>
                      {u.FullName} ({u.Role})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="hidden md:inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-slate-50">
              {([
                ['sm', 'ص'],
                ['md', 'م'],
                ['lg', 'ك'],
              ] as const).map(([scale, label]) => (
                <button
                  key={scale}
                  type="button"
                  title={`حجم الخط: ${scale === 'sm' ? 'صغير' : scale === 'lg' ? 'كبير' : 'متوسط'}`}
                  aria-label={`حجم الخط ${label}`}
                  onClick={() => {
                    setFontScale(scale);
                    saveFontScale(scale);
                  }}
                  className={`px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    fontScale === scale
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const next: ColorMode = colorMode === 'dark' ? 'light' : 'dark';
                setColorMode(next);
                saveColorMode(next);
              }}
              aria-label={colorMode === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي للوردية المسائية'}
              title={colorMode === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي للوردية المسائية (Ctrl+Shift+D)'}
              className="p-2 text-slate-600 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-md transition-colors"
            >
              {colorMode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setRemindersOpen(true)}
              aria-label="المهام والتذكيرات الشخصية"
              title="المهام والتذكيرات الشخصية (Alt+R)"
              className="relative p-2 text-slate-600 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-md transition-colors"
            >
              <BellRing className="w-4 h-4" />
              {getDueReminders(reminders).length > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-teal-700 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {getDueReminders(reminders).length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setRecycleOpen(true)}
              aria-label="سلة المحذوفات المؤقتة"
              title="سلة المحذوفات والاسترجاع الفوري (Alt+B)"
              className="relative p-2 text-slate-600 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-md transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              {recycleEntries.length > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {recycleEntries.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label="اختصارات لوحة المفاتيح"
              title="اختصارات لوحة المفاتيح (?)"
              className="hidden sm:inline-flex p-2 text-slate-600 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-md transition-colors"
            >
              <Keyboard className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="بحث سريع في النظام"
              className="inline-flex items-center gap-2 px-3 py-2 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-md transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">بحث سريع...</span>
              <span className="hidden md:inline mono-num text-[10px] text-slate-400">Ctrl+K</span>
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingEmployeeId(null);
                  setEmployeeModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                موظف جديد
              </button>
            )}
          </div>
        </header>

        {(() => {
          void backupBannerTick;
          const hasData =
            db.employees.length > 0 ||
            db.departments.length > 0 ||
            db.leaveRequests.length > 0 ||
            (db.expenses ?? []).length > 0;
          const status = getBackupReminderStatus({
            reminderDays: db.settings.BackupReminderDays ?? 7,
            lastBackupIso: getLastManualBackupAt(),
            hasData,
          });
          if (!status.overdue) return null;
          return (
            <div className="no-print bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <span>
                {status.daysSinceBackup === null
                  ? 'تذكير هادئ: لم يتم تنزيل نسخة احتياطية يدوية لبياناتك بعد.'
                  : `تذكير بالنسخ الاحتياطي: مرّ ${status.daysSinceBackup} يوماً منذ آخر نسخة احتياطية يدوية.`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-1 px-2.5 py-1 font-medium bg-amber-700 hover:bg-amber-800 text-white rounded"
                >
                  <Download className="w-3.5 h-3.5" />
                  نسخ احتياطي الآن
                </button>
                <button
                  type="button"
                  onClick={() => {
                    snoozeBackupReminder(24);
                    setBackupBannerTick((t) => t + 1);
                  }}
                  className="px-2 py-1 text-amber-800 hover:bg-amber-100 rounded border border-amber-300"
                >
                  تذكير غداً
                </button>
              </div>
            </div>
          );
        })()}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeNav === 'dashboard' && (
            <DashboardView
              db={db}
              reminders={reminders}
              onOpenReminders={() => setRemindersOpen(true)}
              onNavigate={setActiveNav}
              onOpenEmployee={handleOpenEmployeeFromDashboard}
              onLeaveAction={handleLeaveAction}
              onPermissionAction={handlePermissionAction}
              onOpenBulkReview={() => {
                setLeavesInitialTab('bulk_review');
                setActiveNav('leaves');
              }}
            />
          )}

          {activeNav === 'reports' && (
            <ReportsCenterView
              db={db}
              onOpenEmployee={handleOpenEmployeeFromDashboard}
              onOpenLetterGenerator={(employeeId) => setLetterModalState({ open: true, employeeId })}
              onNotify={notify}
            />
          )}

          {activeNav === 'organization' && (
            <OrganizationView
              db={db}
              onAddDepartment={handleAddDepartment}
              onUpdateDepartment={handleUpdateDepartment}
              onDeleteDepartment={handleDeleteDepartment}
              onAddPosition={handleAddPosition}
              onDeletePosition={handleDeletePosition}
              onNotify={notify}
            />
          )}

          {activeNav === 'fieldops' && (
            <FieldOperationsView
              db={db}
              canCreate={canCreate}
              canEdit={canEdit}
              canDelete={canDelete}
              onAddProject={handleAddProject}
              onUpdateProject={handleUpdateProject}
              onDeleteProject={handleDeleteProject}
              onAddSite={handleAddSite}
              onUpdateSiteStatus={handleUpdateSiteStatus}
              onDeleteSite={handleDeleteSite}
              onAddWorkCycle={handleAddWorkCycle}
              onUpdateWorkCycleStatus={handleUpdateWorkCycleStatus}
              onDeleteWorkCycle={handleDeleteWorkCycle}
              onAddLabMove={handleAddLabMove}
              onCloseLabMove={handleCloseLabMove}
              onDeleteLabMove={handleDeleteLabMove}
              onNotify={notify}
            />
          )}

          {activeNav === 'employees' && (
            <EmployeesView
              db={db}
              selectedEmployeeId={selectedEmployeeId}
              onSelectEmployee={setSelectedEmployeeId}
              onOpenCreate={() => {
                setEditingEmployeeId(null);
                setEmployeeModalOpen(true);
              }}
              onOpenEdit={(id) => {
                setEditingEmployeeId(id);
                setEmployeeModalOpen(true);
              }}
              onDeleteEmployee={handleDeleteEmployee}
              onAddQualification={handleAddQualification}
              onDeleteQualification={handleDeleteQualification}
              onAddExperience={handleAddExperience}
              onAddDocument={handleAddDocument}
              onAddAttachment={handleAddAttachment}
              onDeleteAttachment={handleDeleteAttachment}
              onOpenLetterGenerator={(employeeId) => setLetterModalState({ open: true, employeeId })}
              onOpenFinancialLedger={(employeeId) => setLedgerModalState({ open: true, employeeId })}
              onOpenEOSCalculator={(employeeId) => setEosModalState({ open: true, employeeId })}
              onNotify={notify}
            />
          )}

          {activeNav === 'contracts' && (
            <ContractsView
              db={db}
              onAddContract={handleAddContract}
              onUpdateContractStatus={handleUpdateContractStatus}
              onRenewContract={handleRenewContract}
              onConfirmProbation={handleConfirmProbation}
              onExtendProbation={handleExtendProbation}
              onDeleteContract={handleDeleteContract}
              onAddAllowance={handleAddAllowance}
              onDeleteAllowance={handleDeleteAllowance}
            />
          )}

          {activeNav === 'attendance' && (
            <AttendanceView
              db={db}
              onAddAttendance={handleAddAttendance}
              onUpdateAttendance={handleUpdateAttendance}
              onDeleteAttendance={handleDeleteAttendance}
              onImportAttendanceBatch={handleImportAttendanceBatch}
              onNotify={notify}
            />
          )}

          {activeNav === 'leaves' && (
            <LeavesView
              db={db}
              initialTab={leavesInitialTab}
              canCreate={canCreate}
              canApprove={canApprove}
              canDelete={canDelete}
              onAddLeave={handleAddLeave}
              onLeaveAction={handleLeaveAction}
              onDeleteLeave={handleDeleteLeave}
              onAddPermission={handleAddPermission}
              onPermissionAction={handlePermissionAction}
              onDeletePermission={handleDeletePermission}
              onAddOvertime={handleAddOvertimeRequest}
              onOvertimeAction={handleOvertimeAction}
              onDeleteOvertime={handleDeleteOvertimeRequest}
              onBulkDecisionAction={handleBulkDecisionAction}
              onDeleteDecision={handleDeleteDecision}
              onAddHoliday={handleAddHoliday}
              onDeleteHoliday={handleDeleteHoliday}
              onNotify={notify}
            />
          )}

          {activeNav === 'payroll' && (
            <PayrollView
              db={db}
              onRecalculate={handleRecalculatePayroll}
              onApproveMonth={handleApprovePayroll}
              onMarkPaidMonth={handleMarkPaidPayroll}
              onRevertToDraft={handleRevertPayrollToDraft}
              onInlineUpdateSalary={handleInlineUpdateSalary}
              onInlineSetMonthlyBonus={handleInlineSetMonthlyBonus}
              onInlineSetMonthlyDeduction={handleInlineSetMonthlyDeduction}
              canLockMonth={canAdmin}
              onToggleMonthLock={handleToggleMonthLock}
              onNavigate={setActiveNav}
              onNotify={notify}
            />
          )}

          {activeNav === 'loans' && (
            <LoansRewardsView
              db={db}
              canCreate={canCreate}
              canEdit={canEdit}
              canDelete={canDelete}
              onAddLoan={handleAddLoan}
              onUpdateLoanStatus={handleUpdateLoanStatus}
              onRescheduleLoan={handleRescheduleLoan}
              onSettleLoan={handleSettleLoan}
              onDeleteLoan={handleDeleteLoan}
              onAddBonus={handleAddBonus}
              onDeleteBonus={handleDeleteBonus}
              onAddPenalty={handleAddPenalty}
              onDeletePenalty={handleDeletePenalty}
              onAddAsset={handleAddAsset}
              onReturnAsset={handleReturnAsset}
              onAddCareRecord={handleAddCareRecord}
              onUpdateCareStatus={handleUpdateCareStatus}
              onDeleteCareRecord={handleDeleteCareRecord}
              onAddAssistance={handleAddAssistance}
              onUpdateAssistanceStatus={handleUpdateAssistanceStatus}
              onDeleteAssistance={handleDeleteAssistance}
            />
          )}

          {activeNav === 'performance' && (
            <PerformanceView
              db={db}
              onAddAppraisal={handleAddAppraisal}
              onDeleteAppraisal={handleDeleteAppraisal}
              onAddTraining={handleAddTraining}
              onUpdateTrainingStatus={handleUpdateTrainingStatus}
              onDeleteTraining={handleDeleteTraining}
            />
          )}

          {activeNav === 'eos' && (
            <EndOfServiceView
              db={db}
              onSaveTermination={handleSaveTermination}
              onToggleClearance={handleToggleClearance}
              onDeleteTermination={handleDeleteTermination}
            />
          )}

          {activeNav === 'accounting' && (
            <AccountingVouchersView
              db={db}
              canCreate={canCreate}
              canApprove={canApprove}
              canDelete={canDelete}
              onAddAccount={handleAddAccount}
              onToggleAccountStatus={handleToggleAccountStatus}
              onAddJournalEntry={handleAddJournalEntry}
              onPostJournalEntry={handlePostJournalEntry}
              onReverseJournalEntry={handleReverseJournalEntry}
              onDeleteDraftJournal={handleDeleteDraftJournal}
              onPostPayrollToJournal={handlePostPayrollToJournal}
              onAddVoucher={handleAddVoucher}
              onPostVoucher={handlePostVoucher}
              onCancelVoucher={handleCancelVoucher}
              onNotify={notify}
            />
          )}

          {activeNav === 'supply' && (
            <ProcurementInventoryView
              db={db}
              canCreate={canCreate}
              canApprove={canApprove}
              canDelete={canDelete}
              onAddSupplier={handleAddSupplier}
              onDeleteSupplier={handleDeleteSupplier}
              onAddPurchaseOrder={handleAddPurchaseOrder}
              onApprovePO={handleApprovePO}
              onReceivePO={handleReceivePO}
              onInvoicePO={handleInvoicePO}
              onCancelPO={handleCancelPO}
              onAddWarehouse={handleAddWarehouse}
              onAddItem={handleAddItem}
              onAddStockMovement={handleAddStockMovement}
              onPostStockMovement={handlePostStockMovement}
              onNotify={notify}
            />
          )}

          {activeNav === 'schema' && <SchemaExplorerView db={db} onNotify={notify} />}

          {activeNav === 'expenses' && (
            <ExpensesView
              db={db}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )}

          {activeNav === 'gate_log' && (
            <LabGateLogView
              db={db}
              onAddLog={handleAddGateLog}
              onDeleteLog={handleDeleteGateLog}
            />
          )}

          {activeNav === 'schedule' && (
            <VisitsLeavesScheduleView
              db={db}
              onAddVisit={handleAddVisit}
              onUpdateVisit={handleUpdateVisit}
              onDeleteVisit={handleDeleteVisit}
              onNavigateLeaves={() => setActiveNav('leaves')}
            />
          )}

          {activeNav === 'debts' && (
            <DebtsRemittancesView
              db={db}
              onAddDebt={handleAddDebt}
              onUpdateDebt={handleUpdateDebt}
              onDeleteDebt={handleDeleteDebt}
              onAddRemittance={handleAddRemittance}
              onUpdateRemittance={handleUpdateRemittance}
              onDeleteRemittance={handleDeleteRemittance}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsAuditView
              db={db}
              snapshots={snapshots}
              canAdmin={canAdmin}
              onUpdateSettings={handleUpdateSettings}
              onApplyDoctorFix={handleApplyDoctorFix}
              onAutoFixWizardIssue={handleAutoFixWizardIssue}
              onRestoreSnapshot={handleRestoreSnapshot}
              onOpenEmployee={handleOpenEmployeeFromDashboard}
              onNavigate={setActiveNav}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetSeed={handleResetSeed}
              onUpdateNumberSeries={handleUpdateNumberSeries}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onSwitchActiveUser={handleSwitchActiveUser}
              onImportEmployeesBatch={handleImportEmployeesBatch}
              masterControl={masterControlHandlers}
              accessStatus={accessStatus}
              accessSaving={accessSaving}
              onRefreshAccessStatus={async () => {
                await refreshAccessStatus();
              }}
              onForceSaveToAccess={forceSaveToAccess}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <EmployeeFormModal
        open={employeeModalOpen}
        db={db}
        editingEmployeeId={editingEmployeeId}
        onClose={() => {
          setEmployeeModalOpen(false);
          setEditingEmployeeId(null);
        }}
        onSave={handleSaveEmployee}
        onNotify={notify}
      />

      <CommandPaletteModal
        open={commandOpen}
        db={db}
        onClose={() => setCommandOpen(false)}
        onNavigate={(section) => setActiveNav(section)}
        onOpenEmployee={handleOpenEmployeeFromDashboard}
        onNewEmployee={() => {
          setEditingEmployeeId(null);
          setEmployeeModalOpen(true);
        }}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      <UndoToastBar
        entry={undoEntry}
        onUndo={handleRestoreRecycleEntry}
        onDismiss={() => setUndoEntry(null)}
      />
      {shortcutsOpen && <KeyboardShortcutsModal onClose={() => setShortcutsOpen(false)} />}
      {recycleOpen && (
        <RecycleBinModal
          entries={recycleEntries}
          onClose={() => setRecycleOpen(false)}
          onRestore={handleRestoreRecycleEntry}
          onDeleteForever={(id) => setRecycleEntries((prev) => removeRecycleEntry(id, prev))}
          onPurgeAll={() => setRecycleEntries(purgeAllRecycleEntries())}
        />
      )}
      {remindersOpen && (
        <RemindersDrawer
          db={db}
          reminders={reminders}
          onSaveReminders={handleSaveReminders}
          onClose={() => setRemindersOpen(false)}
        />
      )}
      {eosModalState.open && (
        <EndOfServiceModal
          db={db}
          initialEmployeeId={eosModalState.employeeId}
          onClose={() => setEosModalState({ open: false })}
          onSaveTermination={handleSaveTermination}
        />
      )}
      {letterModalState.open && (
        <LetterGeneratorModal
          db={db}
          initialEmployeeId={letterModalState.employeeId}
          onClose={() => setLetterModalState({ open: false })}
        />
      )}
      {ledgerModalState.open && (
        <EmployeeLedgerModal
          db={db}
          initialEmployeeId={ledgerModalState.employeeId}
          onClose={() => setLedgerModalState({ open: false })}
        />
      )}
    </div>
  );
}
