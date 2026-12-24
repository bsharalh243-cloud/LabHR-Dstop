import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Download, Edit3, FileText, Paperclip, Plus, QrCode, Trash2, Upload, Wallet, X } from 'lucide-react';
import type {
  DocumentRecord,
  EmployeeAttachment,
  Experience,
  HRDatabase,
  Qualification,
} from '../types/hr';
import {
  canDeleteEmployee,
  exportRowsToCsv,
  formatCurrency,
  getEmployeeCompliance,
  getEmployeeFinancial,
  getEmployeeLeaveSummary,
} from '../utils/hrEngine';
import { Avatar } from './Avatar';
import { AdvancedFilterBar } from './AdvancedFilterBar';
import { EmployeeBadgePrintModal } from './EmployeeBadgePrintModal';
import { matchesDateRange } from '../utils/filterHelpers';
import { TableColumnCustomizer } from './TableColumnCustomizer';
import { loadTableColumnPref, printCurrentTableHtml, type ColumnDef } from '../utils/columnPrefs';

const EMPLOYEE_COLUMNS: ColumnDef[] = [
  { key: 'employee', label: 'الموظف' },
  { key: 'dept_pos', label: 'الإدارة / الوظيفة' },
  { key: 'ids', label: 'البصمة / الهوية' },
  { key: 'salary', label: 'الراتب الأساسي' },
  { key: 'status', label: 'الحالة' },
];

interface EmployeesViewProps {
  db: HRDatabase;
  selectedEmployeeId: number | null;
  onSelectEmployee: (id: number | null) => void;
  onOpenCreate: () => void;
  onOpenEdit: (id: number) => void;
  onDeleteEmployee: (id: number) => void;
  onAddQualification: (q: Omit<Qualification, 'QualificationID'>) => void;
  onDeleteQualification: (id: number) => void;
  onAddExperience: (e: Omit<Experience, 'ExperienceID'>) => void;
  onAddDocument: (d: Omit<DocumentRecord, 'DocumentID'>) => void;
  onAddAttachment?: (a: Omit<EmployeeAttachment, 'AttachmentID'>) => void;
  onDeleteAttachment?: (id: number) => void;
  onOpenLetterGenerator?: (employeeId?: number) => void;
  onOpenFinancialLedger?: (employeeId?: number) => void;
  onOpenEOSCalculator?: (employeeId?: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function EmployeesView({
  db,
  selectedEmployeeId,
  onSelectEmployee,
  onOpenCreate,
  onOpenEdit,
  onDeleteEmployee,
  onAddQualification,
  onDeleteQualification,
  onAddExperience,
  onAddDocument,
  onAddAttachment,
  onDeleteAttachment,
  onOpenLetterGenerator,
  onOpenFinancialLedger,
  onOpenEOSCalculator,
  onNotify,
}: EmployeesViewProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [hireFrom, setHireFrom] = useState('');
  const [hireTo, setHireTo] = useState('');
  const [profileTab, setProfileTab] = useState<'core' | 'financial' | 'compliance' | 'subtables' | 'attachments'>('core');
  const [badgeEmployees, setBadgeEmployees] = useState<typeof db.employees | null>(null);
  const [colPref, setColPref] = useState(() => loadTableColumnPref('employees_table', EMPLOYEE_COLUMNS));
  useEffect(() => {
    const refresh = () => setColPref(loadTableColumnPref('employees_table', EMPLOYEE_COLUMNS));
    window.addEventListener('labhr:system-metadata-changed', refresh);
    return () => window.removeEventListener('labhr:system-metadata-changed', refresh);
  }, []);

  const [newDeg, setNewDeg] = useState('');
  const [newMajor, setNewMajor] = useState('');
  const [newInst, setNewInst] = useState('');
  const [newYear, setNewYear] = useState('');

  const [newComp, setNewComp] = useState('');
  const [newTitle, setNewTitle] = useState('');

  const [newDocType, setNewDocType] = useState('');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocExpiry, setNewDocExpiry] = useState('');

  const [attTitle, setAttTitle] = useState('');
  const [attCategory, setAttCategory] = useState('');
  const [attNotes, setAttNotes] = useState('');
  const attachFileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.employees.filter((emp) => {
      if (deptFilter !== 'all' && String(emp.DepartmentID) !== deptFilter) return false;
      if (statusFilter !== 'all' && emp.Status !== statusFilter) return false;
      if (!matchesDateRange(emp.HireDate, hireFrom, hireTo)) return false;
      if (!q) return true;
      return (
        emp.FullName.toLowerCase().includes(q) ||
        emp.EmployeeCode.toLowerCase().includes(q) ||
        emp.NationalID.toLowerCase().includes(q) ||
        emp.FingerprintID.toLowerCase().includes(q) ||
        emp.Mobile.toLowerCase().includes(q)
      );
    });
  }, [db.employees, search, deptFilter, statusFilter, hireFrom, hireTo]);

  const selectedEmp = selectedEmployeeId
    ? db.employees.find((e) => e.EmployeeID === selectedEmployeeId) ?? null
    : null;
  const selectedFin = selectedEmp ? getEmployeeFinancial(db, selectedEmp.EmployeeID) : null;
  const selectedComp = selectedEmp ? getEmployeeCompliance(db, selectedEmp.EmployeeID) : null;
  const selectedLeave = selectedEmp ? getEmployeeLeaveSummary(db, selectedEmp.EmployeeID, new Date().getFullYear()) : null;

  const handleExport = () => {
    const headers = [
      'الرقم الوظيفي',
      'رقم البصمة',
      'الاسم الكامل',
      'رقم الهوية',
      'انتهاء الهوية',
      'الإدارة',
      'الوظيفة',
      'الجوال',
      'البريد الوظيفي',
      'الحالة',
      'الراتب الأساسي',
      'البنك',
      'IBAN',
      'رقم التأمين الصحي',
      'انتهاء التأمين الصحي',
    ];
    const rows = filtered.map((emp) => {
      const dept = db.departments.find((d) => d.DepartmentID === emp.DepartmentID)?.DepartmentName ?? '';
      const pos = db.positions.find((p) => p.PositionID === emp.PositionID)?.PositionName ?? '';
      const fin = getEmployeeFinancial(db, emp.EmployeeID);
      const comp = getEmployeeCompliance(db, emp.EmployeeID);
      return [
        emp.EmployeeCode,
        emp.FingerprintID,
        emp.FullName,
        emp.NationalID,
        emp.IDExpiryDate,
        dept,
        pos,
        emp.Mobile,
        emp.WorkEmail,
        emp.Status,
        fin.BasicSalary,
        fin.BankName,
        fin.IBAN,
        fin.HealthInsuranceNo,
        comp.HealthInsuranceExpiry,
      ];
    });
    exportRowsToCsv('employees_directory.csv', headers, rows);
    onNotify('success', 'تم تصدير دليل الموظفين إلى ملف CSV متوافق مع Excel.');
  };

  const handleDelete = (id: number) => {
    const check = canDeleteEmployee(db, id);
    if (!check.allowed) {
      onNotify('error', check.reason ?? 'لا يمكن حذف الموظف.');
      return;
    }
    onDeleteEmployee(id);
    if (selectedEmployeeId === id) onSelectEmployee(null);
  };

  const statusTone = (st: string) => {
    if (st === 'نشط') return 'text-emerald-700';
    if (st === 'تحت التجربة') return 'text-amber-700';
    if (st === 'موقوف' || st === 'منتهي') return 'text-red-700';
    return 'text-slate-600';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">دليل الموظفين</h1>
          <p className="text-sm text-slate-500 mt-1">
            مقسم معيارياً إلى <span className="mono-num">tblEmployees</span> +{' '}
            <span className="mono-num">tblEmployeeFinancial</span> +{' '}
            <span className="mono-num">tblEmployeeCompliance</span> (علاقة 1:1).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenLetterGenerator && (
            <button
              type="button"
              onClick={() => onOpenLetterGenerator(selectedEmployeeId ?? undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-teal-700" />
              الخطابات
            </button>
          )}
          {onOpenFinancialLedger && (
            <button
              type="button"
              onClick={() => onOpenFinancialLedger(selectedEmployeeId ?? undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 text-teal-700" />
              كشف حساب
            </button>
          )}
          {onOpenEOSCalculator && (
            <button
              type="button"
              onClick={() => onOpenEOSCalculator(selectedEmployeeId ?? undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5 text-teal-700" />
              نهاية الخدمة
            </button>
          )}
          <TableColumnCustomizer
            tableId="employees_table"
            columns={EMPLOYEE_COLUMNS}
            pref={colPref}
            onChange={setColPref}
            onPrintCurrentView={() => {
              const hiddenSet = new Set(colPref.hidden);
              const cols = colPref.order
                .filter((k) => !hiddenSet.has(k))
                .map((k) => EMPLOYEE_COLUMNS.find((c) => c.key === k)!)
                .filter(Boolean);
              printCurrentTableHtml({
                title: 'دليل الموظفين (نتيجة التصفية الحالية)',
                subtitle: `عدد السجلات: ${filtered.length} من أصل ${db.employees.length}`,
                settings: db.settings,
                headers: cols.map((c) => c.label),
                rows: filtered.map((emp) => {
                  const dept = db.departments.find((d) => d.DepartmentID === emp.DepartmentID);
                  const pos = db.positions.find((p) => p.PositionID === emp.PositionID);
                  const fin = getEmployeeFinancial(db, emp.EmployeeID);
                  return cols.map((c) => {
                    switch (c.key) {
                      case 'employee': return `${emp.FullName} (${emp.EmployeeCode || emp.EmployeeID})`;
                      case 'dept_pos': return `${dept?.DepartmentName || '—'} / ${pos?.PositionName || '—'}`;
                      case 'ids': return `${emp.FingerprintID || '—'} | ${emp.NationalID || '—'}`;
                      case 'salary': return formatCurrency(fin.BasicSalary, db.settings.Currency);
                      case 'status': return emp.Status;
                      default: return '';
                    }
                  });
                }),
              });
            }}
          />
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => setBadgeEmployees(filtered)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <QrCode className="w-3.5 h-3.5 text-teal-700" />
            بطاقات QR ({filtered.length})
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            تصدير CSV
          </button>
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            إضافة موظف جديد
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <AdvancedFilterBar
        storageKey="employees"
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="بحث بالاسم، الرقم الوظيفي، البصمة، الهوية، أو الجوال..."
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={hireFrom}
        onDateFromChange={setHireFrom}
        dateTo={hireTo}
        onDateToChange={setHireTo}
        resultCount={filtered.length}
        totalCount={db.employees.length}
        onClear={() => {
          setSearch('');
          setDeptFilter('all');
          setStatusFilter('all');
          setHireFrom('');
          setHireTo('');
        }}
        extraControls={
          <select
            aria-label="تصفية حسب الحالة"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
          >
            <option value="all">كل الحالات</option>
            <option value="نشط">نشط</option>
            <option value="تحت التجربة">تحت التجربة</option>
            <option value="موقوف">موقوف</option>
            <option value="إجازة بدون راتب">إجازة بدون راتب</option>
            <option value="منتهي">منتهي</option>
          </select>
        }
      />

      {/* Main Split: Table + Side Profile Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div
          className={`bg-white border border-slate-200 rounded-lg overflow-hidden ${
            selectedEmp ? 'xl:col-span-7' : 'xl:col-span-12'
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  {!colPref.hidden.includes('employee') && <th className="py-3 px-4">الموظف</th>}
                  {!colPref.hidden.includes('dept_pos') && <th className="py-3 px-4">الإدارة / الوظيفة</th>}
                  {!colPref.hidden.includes('ids') && <th className="py-3 px-4">البصمة / الهوية</th>}
                  {!colPref.hidden.includes('salary') && <th className="py-3 px-4">الراتب الأساسي</th>}
                  {!colPref.hidden.includes('status') && <th className="py-3 px-4">الحالة</th>}
                  <th className="py-3 px-4 w-24">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                      لا يوجد موظفون مطابقون لمعايير البحث الحالية.
                    </td>
                  </tr>
                ) : (
                  filtered.map((emp) => {
                    const dept = db.departments.find((d) => d.DepartmentID === emp.DepartmentID);
                    const pos = db.positions.find((p) => p.PositionID === emp.PositionID);
                    const fin = getEmployeeFinancial(db, emp.EmployeeID);
                    const isSelected = emp.EmployeeID === selectedEmployeeId;
                    return (
                      <tr
                        key={emp.EmployeeID}
                        onClick={() => {
                          onSelectEmployee(emp.EmployeeID);
                          setProfileTab('core');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50/90'
                        }`}
                      >
                        {!colPref.hidden.includes('employee') && (
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <Avatar src={emp.Photo} name={emp.FullName} size="sm" />
                              <div>
                                <div className="font-semibold text-slate-900">{emp.FullName}</div>
                                <div className="text-xs text-slate-500 mono-num">{emp.EmployeeCode}</div>
                              </div>
                            </div>
                          </td>
                        )}
                        {!colPref.hidden.includes('dept_pos') && (
                          <td className="py-3 px-4">
                            <div className="text-slate-800">{dept?.DepartmentName ?? '—'}</div>
                            <div className="text-xs text-slate-500">{pos?.PositionName ?? '—'}</div>
                          </td>
                        )}
                        {!colPref.hidden.includes('ids') && (
                          <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                            <div className="mono-num">{emp.FingerprintID || '—'}</div>
                            <div className="mono-num text-slate-400">{emp.NationalID || '—'}</div>
                          </td>
                        )}
                        {!colPref.hidden.includes('salary') && (
                          <td className="py-3 px-4 font-medium tabular-nums text-slate-900 whitespace-nowrap">
                            {formatCurrency(fin.BasicSalary, db.settings.Currency)}
                          </td>
                        )}
                        {!colPref.hidden.includes('status') && (
                          <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${statusTone(emp.Status)}`}>
                            {emp.Status}
                          </td>
                        )}
                        <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setBadgeEmployees([emp])}
                              aria-label={`بطاقة QR ${emp.FullName}`}
                              title="طباعة بطاقة الهوية QR"
                              className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded transition-colors"
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenEdit(emp.EmployeeID)}
                              aria-label={`تعديل ${emp.FullName}`}
                              className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded transition-colors"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(emp.EmployeeID)}
                              aria-label={`حذف ${emp.FullName}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Employee Normalized 1:1 Profile Inspector */}
        {selectedEmp && selectedFin && selectedComp && selectedLeave && (
          <aside className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <Avatar src={selectedEmp.Photo} name={selectedEmp.FullName} size="lg" />
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900 truncate">{selectedEmp.FullName}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    <span className="mono-num">{selectedEmp.EmployeeCode}</span> ·{' '}
                    {db.positions.find((p) => p.PositionID === selectedEmp.PositionID)?.PositionName} ·{' '}
                    <span className={statusTone(selectedEmp.Status) + ' font-semibold'}>{selectedEmp.Status}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenEdit(selectedEmp.EmployeeID)}
                  className="px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800"
                >
                  تعديل
                </button>
                <button
                  type="button"
                  onClick={() => onSelectEmployee(null)}
                  aria-label="إغلاق ملف الموظف"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-5 pt-2.5 border-b border-slate-200 flex items-center gap-4 overflow-x-auto text-xs font-medium">
              <button
                type="button"
                onClick={() => setProfileTab('core')}
                className={`pb-2.5 border-b-2 whitespace-nowrap ${
                  profileTab === 'core' ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-500'
                }`}
              >
                الأساسي
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('financial')}
                className={`pb-2.5 border-b-2 whitespace-nowrap ${
                  profileTab === 'financial' ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-500'
                }`}
              >
                المالي (1:1)
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('compliance')}
                className={`pb-2.5 border-b-2 whitespace-nowrap ${
                  profileTab === 'compliance' ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-500'
                }`}
              >
                الامتثال (1:1)
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('subtables')}
                className={`pb-2.5 border-b-2 whitespace-nowrap ${
                  profileTab === 'subtables' ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-500'
                }`}
              >
                المؤهلات والمستندات
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('attachments')}
                className={`pb-2.5 border-b-2 whitespace-nowrap inline-flex items-center gap-1 ${
                  profileTab === 'attachments' ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-500'
                }`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                المرفقات ({(db.attachments ?? []).filter((a) => a.EmployeeID === selectedEmp.EmployeeID).length})
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              {profileTab === 'core' && (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <InfoRow label="رقم البصمة" value={selectedEmp.FingerprintID || '—'} mono />
                  <InfoRow label="رقم الهوية" value={selectedEmp.NationalID || '—'} mono />
                  <InfoRow label="انتهاء الهوية" value={selectedEmp.IDExpiryDate || '—'} mono />
                  <InfoRow label="الجنسية" value={selectedEmp.Nationality || '—'} />
                  <InfoRow label="تاريخ الميلاد" value={selectedEmp.BirthDate || '—'} mono />
                  <InfoRow label="الجنس / الحالة" value={`${selectedEmp.Gender} · ${selectedEmp.MaritalStatus}`} />
                  <InfoRow label="عدد المعالين" value={String(selectedEmp.DependentsCount)} mono />
                  <InfoRow label="الجوال" value={selectedEmp.Mobile || '—'} mono />
                  <InfoRow label="البريد الوظيفي" value={selectedEmp.WorkEmail || '—'} mono span2 />
                  <InfoRow label="تاريخ التعيين" value={selectedEmp.HireDate || '—'} mono />
                  <InfoRow label="نوع التوظيف / الفئة" value={`${selectedEmp.EmploymentType} · ${selectedEmp.EmployeeCategory}`} />
                  <InfoRow label="الفرع / الموقع" value={`${selectedEmp.Branch} · ${selectedEmp.WorkLocation}`} span2 />
                  <InfoRow
                    label="المدير المباشر"
                    value={
                      db.employees.find((m) => m.EmployeeID === selectedEmp.DirectManagerID)?.FullName ?? '—'
                    }
                    span2
                  />
                  <InfoRow
                    label="جهة الطوارئ"
                    value={
                      selectedEmp.EmergencyContactName
                        ? `${selectedEmp.EmergencyContactName} (${selectedEmp.EmergencyContactRelation}) · ${selectedEmp.EmergencyContactPhone}`
                        : '—'
                    }
                    span2
                  />
                  <InfoRow label="أعلى مؤهل" value={selectedEmp.HighestQualification || '—'} />
                  <InfoRow label="التخصص" value={selectedEmp.Specialization || '—'} />
                  <InfoRow label="العنوان" value={selectedEmp.Address || '—'} span2 />
                </dl>
              )}

              {profileTab === 'financial' && (
                <div className="space-y-4">
                  <div className="text-xs text-slate-500">
                    بيانات الجدول الفرعي <span className="mono-num">tblEmployeeFinancial</span> المرتبط بعلاقة 1:1.
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                    <InfoRow label="الراتب الأساسي" value={formatCurrency(selectedFin.BasicSalary, db.settings.Currency)} mono />
                    <InfoRow label="استحقاق الإجازة" value={`${selectedFin.AnnualLeaveEntitlement} يوم / سنة`} />
                    <InfoRow label="المتبقي من رصيد 2026" value={`${selectedLeave.remainingPaidDays} يوم`} />
                    <InfoRow label="طريقة الدفع" value={selectedFin.PaymentMethod} />
                    <InfoRow label="اسم البنك" value={selectedFin.BankName || '—'} />
                    <InfoRow label="مركز التكلفة" value={selectedFin.CostCenter || '—'} mono />
                    <InfoRow label="رقم الآيبان (IBAN)" value={selectedFin.IBAN || '—'} mono span2 />
                    <InfoRow label="رقم التأمين الصحي (الطبي)" value={selectedFin.HealthInsuranceNo || '—'} mono span2 />
                  </dl>
                </div>
              )}

              {profileTab === 'compliance' && (
                <div className="space-y-4">
                  <div className="text-xs text-slate-500">
                    بيانات الجدول الفرعي <span className="mono-num">tblEmployeeCompliance</span> المرتبط بعلاقة 1:1.
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                    <InfoRow label="انتهاء التأمين الصحي" value={selectedComp.HealthInsuranceExpiry || '—'} mono span2 />
                    <InfoRow label="رقم الرخصة المهنية" value={selectedComp.ProfessionalLicenseNo || '—'} mono />
                    <InfoRow label="انتهاء الرخصة المهنية" value={selectedComp.ProfessionalLicenseExpiry || '—'} mono />
                    <InfoRow label="رقم رخصة القيادة" value={selectedComp.DrivingLicenseNo || '—'} mono />
                    <InfoRow label="انتهاء رخصة القيادة" value={selectedComp.DrivingLicenseExpiry || '—'} mono />
                  </dl>
                </div>
              )}

              {profileTab === 'subtables' && (
                <div className="space-y-5 text-xs">
                  {/* Qualifications */}
                  <div>
                    <h3 className="font-semibold text-slate-900 mb-2">
                      المؤهلات العلمية (<span className="mono-num font-normal text-slate-500">tblQualifications</span>)
                    </h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                      {db.qualifications.filter((q) => q.EmployeeID === selectedEmp.EmployeeID).length === 0 ? (
                        <div className="p-3 text-slate-400">لا توجد مؤهلات مسجلة.</div>
                      ) : (
                        db.qualifications
                          .filter((q) => q.EmployeeID === selectedEmp.EmployeeID)
                          .map((q) => (
                            <div key={q.QualificationID} className="p-2.5 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-medium text-slate-800">{q.Degree} — {q.Major}</div>
                                <div className="text-slate-500">{q.Institution} · <span className="mono-num">{q.GraduationYear}</span></div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteQualification(q.QualificationID)}
                                aria-label={`حذف مؤهل ${q.Degree}`}
                                className="text-slate-400 hover:text-red-700"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <input
                        type="text"
                        placeholder="الدرجة (بكالوريوس)"
                        value={newDeg}
                        onChange={(e) => setNewDeg(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="text"
                        placeholder="التخصص"
                        value={newMajor}
                        onChange={(e) => setNewMajor(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="text"
                        placeholder="الجامعة"
                        value={newInst}
                        onChange={(e) => setNewInst(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newDeg.trim()) return;
                          onAddQualification({
                            EmployeeID: selectedEmp.EmployeeID,
                            Degree: newDeg.trim(),
                            Major: newMajor.trim(),
                            Institution: newInst.trim(),
                            GraduationYear: Number(newYear) || 2024,
                            Grade: 'جيد جداً',
                          });
                          setNewDeg('');
                          setNewMajor('');
                          setNewInst('');
                          setNewYear('2024');
                        }}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded text-xs hover:bg-slate-800"
                      >
                        + إضافة مؤهل
                      </button>
                    </div>
                  </div>

                  {/* Experience */}
                  <div className="border-t border-slate-100 pt-4">
                    <h3 className="font-semibold text-slate-900 mb-2">
                      الخبرات السابقة (<span className="mono-num font-normal text-slate-500">tblExperience</span>)
                    </h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                      {db.experience.filter((x) => x.EmployeeID === selectedEmp.EmployeeID).length === 0 ? (
                        <div className="p-3 text-slate-400">لا توجد خبرات مسجلة.</div>
                      ) : (
                        db.experience
                          .filter((x) => x.EmployeeID === selectedEmp.EmployeeID)
                          .map((x) => (
                            <div key={x.ExperienceID} className="p-2.5">
                              <div className="font-medium text-slate-800">{x.JobTitle} — {x.CompanyName}</div>
                              <div className="text-slate-500 mono-num">{x.StartDate} → {x.EndDate || 'الآن'}</div>
                            </div>
                          ))
                      )}
                    </div>
                    <div className="flex gap-2 mt-2">
                      <input
                        type="text"
                        placeholder="الشركة"
                        value={newComp}
                        onChange={(e) => setNewComp(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="text"
                        placeholder="المسمى"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newComp.trim() || !newTitle.trim()) return;
                          onAddExperience({
                            EmployeeID: selectedEmp.EmployeeID,
                            CompanyName: newComp.trim(),
                            JobTitle: newTitle.trim(),
                            StartDate: '2020-01-01',
                            EndDate: '2022-01-01',
                            Notes: '',
                          });
                          setNewComp('');
                          setNewTitle('');
                        }}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded text-xs hover:bg-slate-800 whitespace-nowrap"
                      >
                        + إضافة
                      </button>
                    </div>
                  </div>

                  {/* Documents */}
                  <div className="border-t border-slate-100 pt-4">
                    <h3 className="font-semibold text-slate-900 mb-2">
                      المستندات الثبوتية (<span className="mono-num font-normal text-slate-500">tblDocuments</span>)
                    </h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                      {db.documents.filter((d) => d.EmployeeID === selectedEmp.EmployeeID).length === 0 ? (
                        <div className="p-3 text-slate-400">لا توجد مستندات مؤرشفة.</div>
                      ) : (
                        db.documents
                          .filter((d) => d.EmployeeID === selectedEmp.EmployeeID)
                          .map((d) => (
                            <div key={d.DocumentID} className="p-2.5 flex justify-between gap-2">
                              <div>
                                <div className="font-medium text-slate-800">{d.DocTitle}</div>
                                <div className="text-slate-500">{d.DocType} · <span className="mono-num">{d.FileRef}</span></div>
                              </div>
                              {d.ExpiryDate && <span className="mono-num text-slate-500">{d.ExpiryDate}</span>}
                            </div>
                          ))
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <input
                        type="text"
                        placeholder="عنوان المستند"
                        value={newDocTitle}
                        onChange={(e) => setNewDocTitle(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="text"
                        placeholder="نوع المستند"
                        value={newDocType}
                        onChange={(e) => setNewDocType(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="date"
                        value={newDocExpiry}
                        onChange={(e) => setNewDocExpiry(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newDocTitle.trim()) return;
                          onAddDocument({
                            EmployeeID: selectedEmp.EmployeeID,
                            DocType: newDocType.trim(),
                            DocTitle: newDocTitle.trim(),
                            IssueDate: new Date().toISOString().slice(0, 10),
                            ExpiryDate: newDocExpiry,
                            FileRef: `${selectedEmp.EmployeeCode}_DOC`,
                            Notes: '',
                          });
                          setNewDocTitle('');
                          setNewDocExpiry('');
                        }}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded text-xs hover:bg-slate-800"
                      >
                        + أرشفة مستند
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {profileTab === 'attachments' && (
                <div className="space-y-4 text-xs">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                    <div className="font-semibold text-slate-800">إرفاق ملف جديد من الجهاز</div>
                    <p className="text-[11px] text-slate-500">
                      تُحفظ المرفقات محلياً داخل قاعدة البيانات (صور، PDF، مستندات — حتى 4 ميجابايت للملف).
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="عنوان المرفق (اختياري)"
                        value={attTitle}
                        onChange={(e) => setAttTitle(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                      />
                      <input
                        type="text"
                        placeholder="التصنيف (مثال: عقد، هوية، شهادة)"
                        value={attCategory}
                        onChange={(e) => setAttCategory(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                      />
                      <input
                        type="text"
                        placeholder="ملاحظات (اختياري)"
                        value={attNotes}
                        onChange={(e) => setAttNotes(e.target.value)}
                        className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                      />
                    </div>
                    <input
                      ref={attachFileRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file || !onAddAttachment) return;
                        if (file.size > 4 * 1024 * 1024) {
                          onNotify('error', 'حجم الملف يتجاوز 4 ميجابايت؛ يرجى اختيار ملف أصغر.');
                          e.target.value = '';
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          onAddAttachment({
                            EmployeeID: selectedEmp.EmployeeID,
                            Title: attTitle.trim() || file.name,
                            Category: attCategory.trim(),
                            FileName: file.name,
                            MimeType: file.type || 'application/octet-stream',
                            SizeBytes: file.size,
                            DataUrl: String(reader.result ?? ''),
                            UploadedAt: new Date().toISOString().slice(0, 10),
                            Notes: attNotes.trim(),
                          });
                          setAttTitle('');
                          setAttCategory('');
                          setAttNotes('');
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={!onAddAttachment}
                      onClick={() => attachFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded text-xs font-medium disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      اختيار ورفع ملف
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {(db.attachments ?? []).filter((a) => a.EmployeeID === selectedEmp.EmployeeID).length === 0 ? (
                      <div className="p-4 text-center text-slate-400">لا توجد مرفقات محفوظة لهذا الموظف بعد.</div>
                    ) : (
                      (db.attachments ?? [])
                        .filter((a) => a.EmployeeID === selectedEmp.EmployeeID)
                        .map((att) => (
                          <div key={att.AttachmentID} className="p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 truncate">{att.Title}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {att.FileName} · {Math.max(1, Math.round(att.SizeBytes / 1024))} KB
                                {att.Category ? ` · ${att.Category}` : ''}
                                {att.UploadedAt ? ` · ${att.UploadedAt}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={att.DataUrl}
                                download={att.FileName}
                                className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px]"
                              >
                                تنزيل
                              </a>
                              {onDeleteAttachment && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteAttachment(att.AttachmentID)}
                                  className="p-1 text-slate-400 hover:text-red-700 rounded"
                                  title="حذف المرفق"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {badgeEmployees && (
        <EmployeeBadgePrintModal
          employees={badgeEmployees}
          departments={db.departments}
          positions={db.positions}
          settings={db.settings}
          onClose={() => setBadgeEmployees(null)}
        />
      )}
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono,
  span2,
}: {
  label: string;
  value: string;
  mono?: boolean;
  span2?: boolean;
}) {
  return (
    <div className={span2 ? 'col-span-2' : ''}>
      <dt className="text-slate-400 font-medium">{label}</dt>
      <dd className={`text-slate-900 mt-0.5 break-words ${mono ? 'mono-num text-right' : ''}`}>{value}</dd>
    </div>
  );
}
