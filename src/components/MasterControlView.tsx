import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Edit3,
  Layers,
  MinusCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  CatalogItem,
  CatalogKey,
  DeductionCalcMethod,
  DeductionRecord,
  DeductionType,
  HRDatabase,
  LeaveType,
  NavSectionId,
  Shift,
} from '../types/hr';
import {
  CATALOG_META,
  computeDeductionAmount,
  getCatalogItems,
  previewBulkAction,
  type BulkActionParams,
  type BulkActionType,
} from '../utils/masterControl';
import { formatCurrency, getEmployeeFinancial, getEmployeeLeaveSummary } from '../utils/hrEngine';

export interface MasterControlHandlers {
  onAddShift: (shift: Omit<Shift, 'ShiftID'>) => void;
  onUpdateShift: (shift: Shift) => void;
  onDeleteShift: (shiftId: number) => void;
  onAddLeaveType: (lt: Omit<LeaveType, 'LeaveTypeID'>) => void;
  onUpdateLeaveType: (lt: LeaveType) => void;
  onDeleteLeaveType: (leaveTypeId: number) => void;
  onAddDeductionType: (dt: Omit<DeductionType, 'DeductionTypeID'>) => void;
  onUpdateDeductionType: (dt: DeductionType) => void;
  onDeleteDeductionType: (deductionTypeId: number) => void;
  onAddCatalogItem: (key: CatalogKey, item: Omit<CatalogItem, 'id'>) => void;
  onUpdateCatalogItem: (key: CatalogKey, item: CatalogItem) => void;
  onDeleteCatalogItem: (key: CatalogKey, itemId: number) => void;
  onAddDeduction: (ded: Omit<DeductionRecord, 'DeductionID' | 'ComputedAmount'>) => void;
  onUpdateDeduction: (ded: DeductionRecord) => void;
  onDeleteDeduction: (deductionId: number) => void;
  onUpdateEmployeeLeaveDays: (employeeId: number, days: number) => void;
  onApplyBulkAction: (params: BulkActionParams) => void;
}

interface CommonProps {
  db: HRDatabase;
  canAdmin: boolean;
  handlers: MasterControlHandlers;
  onNavigate?: (nav: NavSectionId) => void;
}

type CatalogTabKey = 'shifts' | 'leaveTypes' | 'deductionTypes' | CatalogKey;

const CATALOG_KEYS_ORDER: CatalogKey[] = [
  'allowanceTypes',
  'permissionTypes',
  'attendanceTypes',
  'bonusTypes',
  'penaltyTypes',
  'holidayTypes',
  'careTypes',
];

export function MasterCatalogsPanel({ db, canAdmin, handlers, onNavigate }: CommonProps) {
  const [selected, setSelected] = useState<CatalogTabKey>('shifts');

  // Shift form state
  const [editingShiftId, setEditingShiftId] = useState<number | null>(null);
  const [shiftName, setShiftName] = useState('');
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('16:00');
  const [shiftGrace, setShiftGrace] = useState('15');
  const [shiftHours, setShiftHours] = useState('8');

  // Leave type form state
  const [editingLtId, setEditingLtId] = useState<number | null>(null);
  const [ltName, setLtName] = useState('');
  const [ltDays, setLtDays] = useState('15');
  const [ltPaid, setLtPaid] = useState(true);
  const [ltApproval, setLtApproval] = useState(true);

  // Deduction type form state
  const [editingDtId, setEditingDtId] = useState<number | null>(null);
  const [dtName, setDtName] = useState('');
  const [dtMethod, setDtMethod] = useState<DeductionCalcMethod>('fixed');
  const [dtDefault, setDtDefault] = useState('200');
  const [dtRecurring, setDtRecurring] = useState(false);
  const [dtNotes, setDtNotes] = useState('');

  // Generic catalog item state
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [catName, setCatName] = useState('');
  const [catCode, setCatCode] = useState('');
  const [catEffect, setCatEffect] = useState<NonNullable<CatalogItem['salaryEffect']>>('none');
  const [catNotes, setCatNotes] = useState('');

  const deductionTypes = db.deductionTypes ?? [];

  const resetShiftForm = () => {
    setEditingShiftId(null);
    setShiftName('');
    setShiftStart('08:00');
    setShiftEnd('16:00');
    setShiftGrace('15');
    setShiftHours('8');
  };

  const resetLtForm = () => {
    setEditingLtId(null);
    setLtName('');
    setLtDays('15');
    setLtPaid(true);
    setLtApproval(true);
  };

  const resetDtForm = () => {
    setEditingDtId(null);
    setDtName('');
    setDtMethod('fixed');
    setDtDefault('200');
    setDtRecurring(false);
    setDtNotes('');
  };

  const resetCatForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatCode('');
    setCatEffect('none');
    setCatNotes('');
  };

  const handleSaveShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftName.trim()) return;
    const payload = {
      ShiftName: shiftName.trim(),
      StartTime: shiftStart,
      EndTime: shiftEnd,
      GraceMinutes: Math.max(0, Number(shiftGrace) || 0),
      WorkHoursPerDay: Math.max(1, Number(shiftHours) || 8),
    };
    if (editingShiftId !== null) {
      handlers.onUpdateShift({ ShiftID: editingShiftId, ...payload });
    } else {
      handlers.onAddShift(payload);
    }
    resetShiftForm();
  };

  const handleSaveLeaveType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ltName.trim()) return;
    const payload = {
      TypeName: ltName.trim(),
      DefaultDaysPerYear: Math.max(0, Number(ltDays) || 0),
      IsPaid: ltPaid,
      RequiresApproval: ltApproval,
    };
    if (editingLtId !== null) {
      handlers.onUpdateLeaveType({ LeaveTypeID: editingLtId, ...payload });
    } else {
      handlers.onAddLeaveType(payload);
    }
    resetLtForm();
  };

  const handleSaveDeductionType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dtName.trim()) return;
    const payload = {
      TypeName: dtName.trim(),
      CalcMethod: dtMethod,
      DefaultValue: Math.max(0, Number(dtDefault) || 0),
      IsRecurring: dtRecurring,
      IsActive: true,
      Notes: dtNotes.trim(),
    };
    if (editingDtId !== null) {
      const existing = deductionTypes.find((x) => x.DeductionTypeID === editingDtId);
      handlers.onUpdateDeductionType({
        DeductionTypeID: editingDtId,
        ...payload,
        IsActive: existing?.IsActive ?? true,
      });
    } else {
      handlers.onAddDeductionType(payload);
    }
    resetDtForm();
  };

  const handleSaveCatalogItem = (e: React.FormEvent, key: CatalogKey) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const meta = CATALOG_META[key];
    const items = getCatalogItems(db, key);
    if (editingCatId !== null) {
      const existing = items.find((i) => i.id === editingCatId);
      handlers.onUpdateCatalogItem(key, {
        id: editingCatId,
        name: catName.trim(),
        code: catCode.trim() || existing?.code || '',
        isActive: existing?.isActive ?? true,
        salaryEffect: meta.hasSalaryEffect ? catEffect : undefined,
        notes: catNotes.trim(),
      });
    } else {
      handlers.onAddCatalogItem(key, {
        name: catName.trim(),
        code: catCode.trim(),
        isActive: true,
        salaryEffect: meta.hasSalaryEffect ? catEffect : undefined,
        notes: catNotes.trim(),
      });
    }
    resetCatForm();
  };

  const navItems: Array<{ key: CatalogTabKey; label: string; count: number }> = [
    { key: 'shifts', label: 'الورديات', count: db.shifts.length },
    { key: 'leaveTypes', label: 'أنواع الإجازات', count: db.leaveTypes.length },
    { key: 'deductionTypes', label: 'أنواع الخصوم', count: deductionTypes.length },
    ...CATALOG_KEYS_ORDER.map((k) => ({
      key: k,
      label: CATALOG_META[k].label,
      count: getCatalogItems(db, k).length,
    })),
  ];

  const isGenericCatalog = CATALOG_KEYS_ORDER.includes(selected as CatalogKey);
  const currentCatalogKey = isGenericCatalog ? (selected as CatalogKey) : null;

  return (
    <div className="space-y-5">
      {/* Quick Shortcuts to Related Master Modules */}
      {onNavigate && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Layers className="w-4 h-4 text-teal-700" />
            <span>إدارة جميع القوائم والأنواع المرجعية في مكان واحد — كل تعديل يظهر فوراً في النماذج والرواتب.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('organization')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-100 text-slate-800"
            >
              الإدارات والوظائف ({db.departments.length}/{db.positions.length})
              <ArrowLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('leaves')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-100 text-slate-800"
            >
              تقويم العطلات ({(db.holidays ?? []).length})
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Catalog Selector Sidebar */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-2 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setSelected(item.key);
                resetShiftForm();
                resetLtForm();
                resetDtForm();
                resetCatForm();
              }}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md transition-colors ${
                selected === item.key
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{item.label}</span>
              <span
                className={`mono-num text-[11px] px-1.5 py-0.5 rounded ${
                  selected === item.key ? 'bg-teal-800 text-teal-50' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {item.count}
              </span>
            </button>
          ))}
        </div>

        {/* Active Catalog Editor */}
        <div className="lg:col-span-9 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {selected === 'shifts' && (
            <div className="p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  إدارة الورديات (<span className="mono-num text-sm font-normal text-slate-500">tblShifts</span>)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">إضافة وتعديل وحذف ورديات الدوام ومواعيد البداية والنهاية ودقائق السماح.</p>
              </div>

              {canAdmin && (
                <form onSubmit={handleSaveShift} className="bg-slate-50 border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                  <label className="sm:col-span-2 text-xs font-medium text-slate-700">
                    اسم الوردية
                    <input
                      type="text"
                      required
                      value={shiftName}
                      onChange={(e) => setShiftName(e.target.value)}
                      placeholder="مثال: الوردية الليلية"
                      className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    بداية
                    <input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} className="mt-1 w-full px-2 py-1.5 text-sm border border-slate-300 rounded bg-white mono-num" />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    نهاية
                    <input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} className="mt-1 w-full px-2 py-1.5 text-sm border border-slate-300 rounded bg-white mono-num" />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    سماح (د)
                    <input type="number" min={0} value={shiftGrace} onChange={(e) => setShiftGrace(e.target.value)} className="mt-1 w-full px-2 py-1.5 text-sm border border-slate-300 rounded bg-white tabular-nums" />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    ساعات/يوم
                    <input type="number" min={1} max={24} step="0.5" value={shiftHours} onChange={(e) => setShiftHours(e.target.value)} className="mt-1 w-full px-2 py-1.5 text-sm border border-slate-300 rounded bg-white tabular-nums" />
                  </label>
                  <div className="sm:col-span-6 flex justify-end gap-2">
                    {editingShiftId !== null && (
                      <button type="button" onClick={resetShiftForm} className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white">
                        إلغاء التعديل
                      </button>
                    )}
                    <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded">
                      {editingShiftId !== null ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      {editingShiftId !== null ? 'حفظ التعديل' : 'إضافة وردية'}
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4">الاسم</th>
                      <th className="py-2.5 px-3">من</th>
                      <th className="py-2.5 px-3">إلى</th>
                      <th className="py-2.5 px-3">السماح</th>
                      <th className="py-2.5 px-3">الساعات</th>
                      <th className="py-2.5 px-3">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {db.shifts.map((s) => (
                      <tr key={s.ShiftID} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="text"
                              aria-label={`اسم وردية ${s.ShiftID}`}
                              defaultValue={s.ShiftName}
                              key={`sn-${s.ShiftID}-${s.ShiftName}`}
                              onBlur={(e) => {
                                const v = e.target.value.trim();
                                if (v && v !== s.ShiftName) handlers.onUpdateShift({ ...s, ShiftName: v });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="w-full px-2 py-1 text-sm font-semibold text-slate-900 border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <span className="px-2 font-semibold text-slate-900">{s.ShiftName}</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="time"
                              aria-label={`بداية وردية ${s.ShiftName}`}
                              value={s.StartTime}
                              onChange={(e) => handlers.onUpdateShift({ ...s, StartTime: e.target.value })}
                              className="px-1.5 py-1 text-xs mono-num border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <span className="mono-num">{s.StartTime}</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="time"
                              aria-label={`نهاية وردية ${s.ShiftName}`}
                              value={s.EndTime}
                              onChange={(e) => handlers.onUpdateShift({ ...s, EndTime: e.target.value })}
                              className="px-1.5 py-1 text-xs mono-num border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <span className="mono-num">{s.EndTime}</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="number"
                              min={0}
                              aria-label={`سماح وردية ${s.ShiftName}`}
                              defaultValue={s.GraceMinutes}
                              key={`sg-${s.ShiftID}-${s.GraceMinutes}`}
                              onBlur={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                if (v !== s.GraceMinutes) handlers.onUpdateShift({ ...s, GraceMinutes: v });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="w-16 px-1.5 py-1 text-xs tabular-nums text-center border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <span className="tabular-nums">{s.GraceMinutes} د</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="number"
                              min={1}
                              max={24}
                              step="0.5"
                              aria-label={`ساعات وردية ${s.ShiftName}`}
                              defaultValue={s.WorkHoursPerDay}
                              key={`sh-${s.ShiftID}-${s.WorkHoursPerDay}`}
                              onBlur={(e) => {
                                const v = Math.max(1, Number(e.target.value) || 8);
                                if (v !== s.WorkHoursPerDay) handlers.onUpdateShift({ ...s, WorkHoursPerDay: v });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="w-16 px-1.5 py-1 text-xs tabular-nums text-center border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <span className="tabular-nums">{s.WorkHoursPerDay} س</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {canAdmin && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingShiftId(s.ShiftID);
                                  setShiftName(s.ShiftName);
                                  setShiftStart(s.StartTime);
                                  setShiftEnd(s.EndTime);
                                  setShiftGrace(String(s.GraceMinutes));
                                  setShiftHours(String(s.WorkHoursPerDay));
                                }}
                                aria-label={`تعديل وردية ${s.ShiftName}`}
                                className="text-teal-700 hover:text-teal-900"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handlers.onDeleteShift(s.ShiftID)}
                                aria-label={`حذف وردية ${s.ShiftName}`}
                                className="text-red-600 hover:text-red-800"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {selected === 'leaveTypes' && (
            <div className="p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  أنواع الإجازات (<span className="mono-num text-sm font-normal text-slate-500">tblLeaveTypes</span>)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">التحكم بالأنواع المدفوعة وغير المدفوعة وعدد الأيام الافتراضي لكل نوع.</p>
              </div>

              {canAdmin && (
                <form onSubmit={handleSaveLeaveType} className="bg-slate-50 border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <label className="sm:col-span-2 text-xs font-medium text-slate-700">
                    اسم نوع الإجازة
                    <input
                      type="text"
                      required
                      value={ltName}
                      onChange={(e) => setLtName(e.target.value)}
                      placeholder="مثال: إجازة زواج"
                      className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    الأيام الافتراضية / سنة
                    <input type="number" min={0} value={ltDays} onChange={(e) => setLtDays(e.target.value)} className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white tabular-nums" />
                  </label>
                  <div className="flex flex-col gap-1.5 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-1.5">
                      <input type="checkbox" checked={ltPaid} onChange={(e) => setLtPaid(e.target.checked)} />
                      مدفوعة الأجر
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input type="checkbox" checked={ltApproval} onChange={(e) => setLtApproval(e.target.checked)} />
                      تتطلب اعتماد
                    </label>
                  </div>
                  <div className="sm:col-span-4 flex justify-end gap-2">
                    {editingLtId !== null && (
                      <button type="button" onClick={resetLtForm} className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white">
                        إلغاء التعديل
                      </button>
                    )}
                    <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded">
                      {editingLtId !== null ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      {editingLtId !== null ? 'حفظ التعديل' : 'إضافة نوع إجازة'}
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4">النوع</th>
                      <th className="py-2.5 px-3">الأيام الافتراضية</th>
                      <th className="py-2.5 px-3">الأجر</th>
                      <th className="py-2.5 px-3">الاعتماد</th>
                      <th className="py-2.5 px-3">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {db.leaveTypes.map((lt) => (
                      <tr key={lt.LeaveTypeID} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="text"
                              aria-label={`اسم نوع إجازة ${lt.LeaveTypeID}`}
                              defaultValue={lt.TypeName}
                              key={`lt-n-${lt.LeaveTypeID}-${lt.TypeName}`}
                              onBlur={(e) => {
                                const v = e.target.value.trim();
                                if (v && v !== lt.TypeName) handlers.onUpdateLeaveType({ ...lt, TypeName: v });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="w-full px-2 py-1 text-sm font-semibold text-slate-900 border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <span className="px-2 font-semibold text-slate-900">{lt.TypeName}</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="number"
                              min={0}
                              aria-label={`أيام نوع إجازة ${lt.TypeName}`}
                              defaultValue={lt.DefaultDaysPerYear}
                              key={`lt-d-${lt.LeaveTypeID}-${lt.DefaultDaysPerYear}`}
                              onBlur={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                if (v !== lt.DefaultDaysPerYear) {
                                  handlers.onUpdateLeaveType({ ...lt, DefaultDaysPerYear: v });
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="w-20 px-2 py-1 text-xs tabular-nums text-center border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <span className="tabular-nums">{lt.DefaultDaysPerYear} يوم</span>
                          )}
                        </td>
                        <td className="py-1.5 px-3">
                          <button
                            type="button"
                            disabled={!canAdmin}
                            onClick={() => handlers.onUpdateLeaveType({ ...lt, IsPaid: !lt.IsPaid })}
                            className={`text-xs font-semibold ${lt.IsPaid ? 'text-emerald-700' : 'text-red-700'}`}
                          >
                            {lt.IsPaid ? 'مدفوعة' : 'غير مدفوعة (تُخصم)'}
                          </button>
                        </td>
                        <td className="py-1.5 px-3">
                          <button
                            type="button"
                            disabled={!canAdmin}
                            onClick={() => handlers.onUpdateLeaveType({ ...lt, RequiresApproval: !lt.RequiresApproval })}
                            className="text-xs text-slate-700 hover:text-teal-800"
                          >
                            {lt.RequiresApproval ? 'مطلوب' : 'تلقائي'}
                          </button>
                        </td>
                        <td className="py-2.5 px-3">
                          {canAdmin && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLtId(lt.LeaveTypeID);
                                  setLtName(lt.TypeName);
                                  setLtDays(String(lt.DefaultDaysPerYear));
                                  setLtPaid(lt.IsPaid);
                                  setLtApproval(lt.RequiresApproval);
                                }}
                                aria-label={`تعديل نوع إجازة ${lt.TypeName}`}
                                className="text-teal-700 hover:text-teal-900"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handlers.onDeleteLeaveType(lt.LeaveTypeID)}
                                aria-label={`حذف نوع إجازة ${lt.TypeName}`}
                                className="text-red-600 hover:text-red-800"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {selected === 'deductionTypes' && (
            <div className="p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  أنواع الخصوم والاستقطاعات (<span className="mono-num text-sm font-normal text-slate-500">tblDeductionTypes</span>)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">عرّف أنواع الخصوم (مبلغ ثابت أو نسبة % من الأساسي، لشهر واحد أو متكرر شهرياً).</p>
              </div>

              {canAdmin && (
                <form onSubmit={handleSaveDeductionType} className="bg-slate-50 border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                  <label className="sm:col-span-2 text-xs font-medium text-slate-700">
                    اسم نوع الخصم
                    <input
                      type="text"
                      required
                      value={dtName}
                      onChange={(e) => setDtName(e.target.value)}
                      placeholder="مثال: اشتراك نادي / خصم تأمين"
                      className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    طريقة الحساب
                    <select value={dtMethod} onChange={(e) => setDtMethod(e.target.value as DeductionCalcMethod)} className="mt-1 w-full px-2 py-1.5 text-sm border border-slate-300 rounded bg-white">
                      <option value="fixed">مبلغ ثابت</option>
                      <option value="percent">نسبة % من الأساسي</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    القيمة الافتراضية
                    <input type="number" min={0} step="0.01" value={dtDefault} onChange={(e) => setDtDefault(e.target.value)} className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white tabular-nums" />
                  </label>
                  <label className="sm:col-span-2 text-xs font-medium text-slate-700">
                    ملاحظات
                    <input type="text" value={dtNotes} onChange={(e) => setDtNotes(e.target.value)} className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white" />
                  </label>
                  <div className="sm:col-span-6 flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <input type="checkbox" checked={dtRecurring} onChange={(e) => setDtRecurring(e.target.checked)} />
                      خصم متكرر تلقائياً كل شهر
                    </label>
                    <div className="flex items-center gap-2">
                      {editingDtId !== null && (
                        <button type="button" onClick={resetDtForm} className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white">
                          إلغاء التعديل
                        </button>
                      )}
                      <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded">
                        {editingDtId !== null ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        {editingDtId !== null ? 'حفظ التعديل' : 'إضافة نوع خصم'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4">نوع الخصم</th>
                      <th className="py-2.5 px-3">الطريقة</th>
                      <th className="py-2.5 px-3">القيمة الافتراضية</th>
                      <th className="py-2.5 px-3">التكرار</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {deductionTypes.map((dt) => (
                      <tr key={dt.DeductionTypeID} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <input
                              type="text"
                              aria-label={`اسم نوع خصم ${dt.DeductionTypeID}`}
                              defaultValue={dt.TypeName}
                              key={`dt-n-${dt.DeductionTypeID}-${dt.TypeName}`}
                              onBlur={(e) => {
                                const v = e.target.value.trim();
                                if (v && v !== dt.TypeName) handlers.onUpdateDeductionType({ ...dt, TypeName: v });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="w-full px-2 py-1 text-sm font-semibold text-slate-900 border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            />
                          ) : (
                            <div className="px-2 font-semibold text-slate-900">{dt.TypeName}</div>
                          )}
                          {dt.Notes && <div className="px-2 text-[11px] text-slate-500">{dt.Notes}</div>}
                        </td>
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <select
                              aria-label={`طريقة خصم ${dt.TypeName}`}
                              value={dt.CalcMethod}
                              onChange={(e) =>
                                handlers.onUpdateDeductionType({
                                  ...dt,
                                  CalcMethod: e.target.value as DeductionCalcMethod,
                                })
                              }
                              className="px-1.5 py-1 text-xs border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                            >
                              <option value="fixed">مبلغ ثابت</option>
                              <option value="percent">نسبة %</option>
                            </select>
                          ) : (
                            <span className="text-xs text-slate-700">
                              {dt.CalcMethod === 'percent' ? 'نسبة من الأساسي' : 'مبلغ ثابت'}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          {canAdmin ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                aria-label={`قيمة خصم ${dt.TypeName}`}
                                defaultValue={dt.DefaultValue}
                                key={`dt-v-${dt.DeductionTypeID}-${dt.DefaultValue}`}
                                onBlur={(e) => {
                                  const v = Math.max(0, Number(e.target.value) || 0);
                                  if (v !== dt.DefaultValue) {
                                    handlers.onUpdateDeductionType({ ...dt, DefaultValue: v });
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                }}
                                className="w-20 px-2 py-1 text-xs tabular-nums font-medium border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent text-left"
                                dir="ltr"
                              />
                              <span className="text-[11px] text-slate-400">
                                {dt.CalcMethod === 'percent' ? '%' : db.settings.Currency}
                              </span>
                            </div>
                          ) : (
                            <span className="tabular-nums font-medium">
                              {dt.CalcMethod === 'percent'
                                ? `${dt.DefaultValue}%`
                                : formatCurrency(dt.DefaultValue, db.settings.Currency)}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-3">
                          <button
                            type="button"
                            disabled={!canAdmin}
                            onClick={() => handlers.onUpdateDeductionType({ ...dt, IsRecurring: !dt.IsRecurring })}
                            className="text-xs text-slate-700 hover:text-teal-800"
                          >
                            {dt.IsRecurring ? 'شهري متكرر' : 'مرة واحدة'}
                          </button>
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            disabled={!canAdmin}
                            onClick={() => handlers.onUpdateDeductionType({ ...dt, IsActive: !dt.IsActive })}
                            className={`text-xs font-semibold ${dt.IsActive ? 'text-emerald-700' : 'text-slate-400'}`}
                          >
                            {dt.IsActive ? 'مفعّل' : 'معطّل'}
                          </button>
                        </td>
                        <td className="py-2.5 px-3">
                          {canAdmin && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDtId(dt.DeductionTypeID);
                                  setDtName(dt.TypeName);
                                  setDtMethod(dt.CalcMethod);
                                  setDtDefault(String(dt.DefaultValue));
                                  setDtRecurring(dt.IsRecurring);
                                  setDtNotes(dt.Notes);
                                }}
                                aria-label={`تعديل نوع خصم ${dt.TypeName}`}
                                className="text-teal-700 hover:text-teal-900"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handlers.onDeleteDeductionType(dt.DeductionTypeID)}
                                aria-label={`حذف نوع خصم ${dt.TypeName}`}
                                className="text-red-600 hover:text-red-800"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {currentCatalogKey && (
            <div className="p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">{CATALOG_META[currentCatalogKey].label}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{CATALOG_META[currentCatalogKey].description}</p>
              </div>

              {canAdmin && (
                <form
                  onSubmit={(e) => handleSaveCatalogItem(e, currentCatalogKey)}
                  className="bg-slate-50 border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
                >
                  <label className="sm:col-span-2 text-xs font-medium text-slate-700">
                    الاسم العربي
                    <input
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="أدخل اسم النوع الجديد"
                      className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    الرمز (اختياري)
                    <input
                      type="text"
                      value={catCode}
                      onChange={(e) => setCatCode(e.target.value)}
                      dir="ltr"
                      placeholder="CODE"
                      className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white mono-num text-left"
                    />
                  </label>
                  {CATALOG_META[currentCatalogKey].hasSalaryEffect && (
                    <label className="sm:col-span-2 text-xs font-medium text-slate-700">
                      الأثر على الراتب
                      <select
                        value={catEffect}
                        onChange={(e) => setCatEffect(e.target.value as NonNullable<CatalogItem['salaryEffect']>)}
                        className="mt-1 w-full px-2 py-1.5 text-sm border border-slate-300 rounded bg-white"
                      >
                        <option value="none">بدون خصم</option>
                        <option value="deduct_day">خصم يوم غياب</option>
                      </select>
                    </label>
                  )}
                  <label className={`${CATALOG_META[currentCatalogKey].hasSalaryEffect ? 'sm:col-span-1' : 'sm:col-span-3'} text-xs font-medium text-slate-700`}>
                    ملاحظات
                    <input
                      type="text"
                      value={catNotes}
                      onChange={(e) => setCatNotes(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
                    />
                  </label>
                  <div className="sm:col-span-6 flex justify-end gap-2">
                    {editingCatId !== null && (
                      <button type="button" onClick={resetCatForm} className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white">
                        إلغاء التعديل
                      </button>
                    )}
                    <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded">
                      {editingCatId !== null ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      {editingCatId !== null ? 'حفظ التعديل' : 'إضافة عنصر'}
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4">الاسم</th>
                      <th className="py-2.5 px-3">الرمز</th>
                      {CATALOG_META[currentCatalogKey].hasSalaryEffect && (
                        <th className="py-2.5 px-3">الأثر المالي</th>
                      )}
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {getCatalogItems(db, currentCatalogKey).map((item) => {
                      const effectLabel =
                        item.salaryEffect === 'deduct_day'
                          ? 'خصم يوم'
                          : 'بدون خصم';
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-1.5 px-2">
                            {canAdmin ? (
                              <input
                                type="text"
                                aria-label={`اسم ${item.name}`}
                                defaultValue={item.name}
                                key={`ci-n-${currentCatalogKey}-${item.id}-${item.name}`}
                                onBlur={(e) => {
                                  const v = e.target.value.trim();
                                  if (v && v !== item.name) {
                                    handlers.onUpdateCatalogItem(currentCatalogKey, { ...item, name: v });
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                }}
                                className="w-full px-2 py-1 text-sm font-semibold text-slate-900 border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                              />
                            ) : (
                              <div className="px-2 font-semibold text-slate-900">{item.name}</div>
                            )}
                            {item.notes && <div className="px-2 text-[11px] text-slate-500">{item.notes}</div>}
                          </td>
                          <td className="py-1.5 px-2">
                            {canAdmin ? (
                              <input
                                type="text"
                                dir="ltr"
                                aria-label={`رمز ${item.name}`}
                                defaultValue={item.code ?? ''}
                                key={`ci-c-${currentCatalogKey}-${item.id}-${item.code ?? ''}`}
                                placeholder="—"
                                onBlur={(e) => {
                                  const v = e.target.value.trim();
                                  if (v !== (item.code ?? '')) {
                                    handlers.onUpdateCatalogItem(currentCatalogKey, { ...item, code: v });
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                }}
                                className="w-24 px-1.5 py-1 text-xs mono-num text-left text-slate-600 border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                              />
                            ) : (
                              <span className="mono-num text-xs text-slate-500">{item.code || '—'}</span>
                            )}
                          </td>
                          {CATALOG_META[currentCatalogKey].hasSalaryEffect && (
                            <td className="py-1.5 px-2">
                              {canAdmin ? (
                                <select
                                  aria-label={`أثر مالي ${item.name}`}
                                  value={item.salaryEffect ?? 'none'}
                                  onChange={(e) =>
                                    handlers.onUpdateCatalogItem(currentCatalogKey, {
                                      ...item,
                                      salaryEffect: e.target.value as NonNullable<CatalogItem['salaryEffect']>,
                                    })
                                  }
                                  className="px-1.5 py-1 text-xs border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded bg-transparent"
                                >
                                  <option value="none">بدون خصم</option>
                                  <option value="deduct_day">خصم يوم</option>
                                </select>
                              ) : (
                                <span className="text-xs text-slate-700">{effectLabel}</span>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              disabled={!canAdmin}
                              onClick={() => handlers.onUpdateCatalogItem(currentCatalogKey, { ...item, isActive: !item.isActive })}
                              className={`text-xs font-semibold ${item.isActive ? 'text-emerald-700' : 'text-slate-400'}`}
                            >
                              {item.isActive ? 'مفعّل' : 'معطّل'}
                            </button>
                          </td>
                          <td className="py-2.5 px-3">
                            {canAdmin && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatId(item.id);
                                    setCatName(item.name);
                                    setCatCode(item.code ?? '');
                                    setCatEffect(item.salaryEffect ?? 'none');
                                    setCatNotes(item.notes ?? '');
                                  }}
                                  aria-label={`تعديل ${item.name}`}
                                  className="text-teal-700 hover:text-teal-900"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlers.onDeleteCatalogItem(currentCatalogKey, item.id)}
                                  aria-label={`حذف ${item.name}`}
                                  className="text-red-600 hover:text-red-800"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
        </div>
      </div>
    </div>
  );
}

export function DeductionsPanel({ db, canAdmin, handlers }: CommonProps) {
  const deductionTypes = db.deductionTypes ?? [];
  const deductions = db.deductions ?? [];

  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? 1));
  const [typeId, setTypeId] = useState(String(deductionTypes[0]?.DeductionTypeID ?? ''));
  const [customTypeName, setCustomTypeName] = useState(deductionTypes[0]?.TypeName ?? 'خصم إداري عام');
  const [calcMethod, setCalcMethod] = useState<DeductionCalcMethod>(deductionTypes[0]?.CalcMethod ?? 'fixed');
  const [value, setValue] = useState(String(deductionTypes[0]?.DefaultValue ?? 200));
  const [month, setMonth] = useState(db.settings.ActivePayrollMonth);
  const [isRecurring, setIsRecurring] = useState(deductionTypes[0]?.IsRecurring ?? false);
  const [reason, setReason] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);

  const selectedEmpBasic = getEmployeeFinancial(db, Number(empId)).BasicSalary || 0;
  const liveComputed = computeDeductionAmount(calcMethod, Number(value) || 0, selectedEmpBasic);

  const handleSelectType = (newTypeId: string) => {
    setTypeId(newTypeId);
    const dt = deductionTypes.find((x) => String(x.DeductionTypeID) === newTypeId);
    if (dt) {
      setCustomTypeName(dt.TypeName);
      setCalcMethod(dt.CalcMethod);
      setValue(String(dt.DefaultValue));
      setIsRecurring(dt.IsRecurring);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setReason('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericEmp = Number(empId);
    const numericVal = Math.max(0, Number(value) || 0);
    if (editingId !== null) {
      const existing = deductions.find((d) => d.DeductionID === editingId);
      handlers.onUpdateDeduction({
        DeductionID: editingId,
        EmployeeID: numericEmp,
        Month: month,
        DeductionTypeID: typeId ? Number(typeId) : null,
        DeductionTypeName: customTypeName.trim() || 'خصم مخصص',
        CalcMethod: calcMethod,
        Value: numericVal,
        ComputedAmount: liveComputed,
        IsRecurring: isRecurring,
        Reason: reason.trim(),
        DateIssued: existing?.DateIssued ?? '2026-12-20',
      });
    } else {
      handlers.onAddDeduction({
        EmployeeID: numericEmp,
        Month: month,
        DeductionTypeID: typeId ? Number(typeId) : null,
        DeductionTypeName: customTypeName.trim() || 'خصم مخصص',
        CalcMethod: calcMethod,
        Value: numericVal,
        IsRecurring: isRecurring,
        Reason: reason.trim(),
        DateIssued: '2026-12-20',
      });
    }
    resetForm();
  };

  const totalCurrentMonth = deductions.reduce((sum, d) => {
    if (!d.IsRecurring && d.Month !== db.settings.ActivePayrollMonth) return sum;
    const basic = getEmployeeFinancial(db, d.EmployeeID).BasicSalary || 0;
    return sum + computeDeductionAmount(d.CalcMethod, d.Value, basic);
  }, 0);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <MinusCircle className="w-4 h-4 text-red-700" />
            سجل الخصومات المباشرة ({deductions.length})
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            تُرحّل تلقائياً إلى مسير الرواتب الشهري (مبلغ ثابت أو نسبة مئوية من الراتب الأساسي).
          </p>
        </div>
        <div className="text-left">
          <div className="text-[11px] text-slate-500">إجمالي الخصومات السارية ({db.settings.ActivePayrollMonth})</div>
          <div className="text-lg font-bold text-red-700 tabular-nums">
            {formatCurrency(totalCurrentMonth, db.settings.Currency)}
          </div>
        </div>
      </div>

      {canAdmin && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName} ({e.EmployeeCode})</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              نوع الخصم
              <select value={typeId} onChange={(e) => handleSelectType(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="">— خصم مخصص —</option>
                {deductionTypes.filter((x) => x.IsActive).map((dt) => (
                  <option key={dt.DeductionTypeID} value={dt.DeductionTypeID}>
                    {dt.TypeName} ({dt.CalcMethod === 'percent' ? `${dt.DefaultValue}%` : dt.DefaultValue})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              مسمى الخصم في القسيمة
              <input type="text" value={customTypeName} onChange={(e) => setCustomTypeName(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              الشهر المستحق
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} disabled={isRecurring} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num disabled:bg-slate-100" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              طريقة الحساب
              <select value={calcMethod} onChange={(e) => setCalcMethod(e.target.value as DeductionCalcMethod)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                <option value="fixed">مبلغ ثابت ({db.settings.Currency})</option>
                <option value="percent">نسبة % من الأساسي</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              القيمة
              <input type="number" min={0} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
            </label>
            <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 flex items-center justify-between">
              <div className="text-xs text-slate-600">
                المبلغ المحتسب فعلياً من راتب <span className="font-semibold tabular-nums">{formatCurrency(selectedEmpBasic, db.settings.Currency)}</span>
              </div>
              <div className="text-sm font-bold text-red-700 tabular-nums">
                {formatCurrency(liveComputed, db.settings.Currency)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <label className="text-xs font-medium text-slate-700">
              السبب / التوضيح
              <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="اختياري — يظهر في سجل التدقيق" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
                متكرر شهرياً تلقائياً
              </label>
              <div className="flex items-center gap-2">
                {editingId !== null && (
                  <button type="button" onClick={resetForm} className="px-3 py-2 text-xs border border-slate-300 rounded-md">
                    إلغاء
                  </button>
                )}
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-700 hover:bg-red-800 text-white rounded-md">
                  {editingId !== null ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  {editingId !== null ? 'تحديث الخصم' : 'تسجيل الخصم وتحديث المسير'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-4">الموظف</th>
                <th className="py-3 px-3">نوع الخصم</th>
                <th className="py-3 px-3">الطريقة</th>
                <th className="py-3 px-3">المبلغ المحتسب</th>
                <th className="py-3 px-3">النطاق</th>
                <th className="py-3 px-3">السبب</th>
                <th className="py-3 px-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deductions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    لا توجد خصومات مباشرة مسجلة حالياً.
                  </td>
                </tr>
              ) : (
                deductions.map((d) => {
                  const emp = db.employees.find((e) => e.EmployeeID === d.EmployeeID);
                  const basic = getEmployeeFinancial(db, d.EmployeeID).BasicSalary || 0;
                  const amt = computeDeductionAmount(d.CalcMethod, d.Value, basic);
                  return (
                    <tr key={d.DeductionID} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{emp?.FullName ?? `EMP-${d.EmployeeID}`}</div>
                        <div className="mono-num text-[11px] text-slate-400">{emp?.EmployeeCode}</div>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-800">{d.DeductionTypeName}</td>
                      <td className="py-3 px-3 text-xs text-slate-600 tabular-nums">
                        {d.CalcMethod === 'percent' ? `${d.Value}% من الأساسي` : 'مبلغ ثابت'}
                      </td>
                      <td className="py-3 px-3 tabular-nums font-bold text-red-700">
                        <span className="inline-flex items-baseline gap-1">
                          <span dir="ltr" className="inline-block">-{amt.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                          <span className="text-xs font-medium text-red-600">{db.settings.Currency}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700">
                        {d.IsRecurring ? 'شهري متكرر' : <span className="mono-num">{d.Month}</span>}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 max-w-xs truncate">{d.Reason || '—'}</td>
                      <td className="py-3 px-3">
                        {canAdmin && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(d.DeductionID);
                                setEmpId(String(d.EmployeeID));
                                setTypeId(d.DeductionTypeID ? String(d.DeductionTypeID) : '');
                                setCustomTypeName(d.DeductionTypeName);
                                setCalcMethod(d.CalcMethod);
                                setValue(String(d.Value));
                                setMonth(d.Month);
                                setIsRecurring(d.IsRecurring);
                                setReason(d.Reason);
                              }}
                              aria-label={`تعديل خصم ${d.DeductionTypeName}`}
                              className="text-teal-700 hover:text-teal-900"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlers.onDeleteDeduction(d.DeductionID)}
                              aria-label={`حذف خصم ${d.DeductionTypeName}`}
                              className="text-red-600 hover:text-red-800"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function LeaveEntitlementsPanel({ db, canAdmin, handlers }: CommonProps) {
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [savedId, setSavedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.employees.filter((e) => {
      if (!q) return true;
      return e.FullName.toLowerCase().includes(q) || e.EmployeeCode.toLowerCase().includes(q);
    });
  }, [db.employees, search]);

  const handleSaveRow = (employeeId: number, current: number) => {
    const val = Math.max(0, Number(drafts[employeeId] ?? current) || 0);
    handlers.onUpdateEmployeeLeaveDays(employeeId, val);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[employeeId];
      return next;
    });
    setSavedId(employeeId);
    setTimeout(() => setSavedId((cur) => (cur === employeeId ? null : cur)), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-teal-700" />
            مدة الإجازة السنوية لكل موظف (<span className="mono-num text-sm font-normal text-slate-500">tblEmployeeFinancial</span>)
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            تعديل الاستحقاق السنوي بشكل فردي لكل موظف مع تحديث الرصيد المتبقي فوراً (محفوظ ضمن جدول البيانات المالية 1:1).
          </p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث بالاسم أو الرقم الوظيفي..."
          className="px-3 py-2 text-xs border border-slate-300 rounded-md w-60"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-4">الموظف</th>
                <th className="py-3 px-3">الإدارة</th>
                <th className="py-3 px-3">المستحق سنوياً (يوم)</th>
                <th className="py-3 px-3">المستخدم (مدفوع)</th>
                <th className="py-3 px-3">قيد الانتظار</th>
                <th className="py-3 px-3">المتبقي</th>
                <th className="py-3 px-3">حفظ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((emp) => {
                const summary = getEmployeeLeaveSummary(db, emp.EmployeeID);
                const deptName = db.departments.find((d) => d.DepartmentID === emp.DepartmentID)?.DepartmentName ?? '—';
                const draftVal = drafts[emp.EmployeeID] ?? String(summary.entitlement);
                const isDirty = drafts[emp.EmployeeID] !== undefined && Number(draftVal) !== summary.entitlement;
                return (
                  <tr key={emp.EmployeeID} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{emp.FullName}</div>
                      <div className="mono-num text-[11px] text-slate-400">{emp.EmployeeCode}</div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{deptName}</td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        max={365}
                        disabled={!canAdmin}
                        aria-label={`مدة إجازة ${emp.FullName}`}
                        value={draftVal}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [emp.EmployeeID]: e.target.value }))}
                        className="w-24 px-2 py-1 text-sm border border-slate-300 rounded tabular-nums disabled:bg-slate-100"
                      />
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-slate-700">{summary.usedPaidDays}</td>
                    <td className="py-2.5 px-3 tabular-nums text-amber-700">{summary.pendingDays}</td>
                    <td className={`py-2.5 px-3 tabular-nums font-bold ${summary.remainingPaidDays < 0 ? 'text-red-700' : 'text-teal-800'}`}>
                      {summary.remainingPaidDays} يوم
                    </td>
                    <td className="py-2.5 px-3">
                      {canAdmin && (
                        <button
                          type="button"
                          onClick={() => handleSaveRow(emp.EmployeeID, summary.entitlement)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded ${
                            savedId === emp.EmployeeID
                              ? 'bg-emerald-600 text-white'
                              : isDirty
                                ? 'bg-teal-700 hover:bg-teal-800 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {savedId === emp.EmployeeID ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                          {savedId === emp.EmployeeID ? 'تم' : 'حفظ'}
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
    </div>
  );
}

export function BulkActionsPanel({ db, canAdmin, handlers }: CommonProps) {
  const [actionType, setActionType] = useState<BulkActionType>('salary_raise');
  const [target, setTarget] = useState<'all' | number>('all');
  const [calcMethod, setCalcMethod] = useState<BulkActionParams['calcMethod']>('percent');
  const [value, setValue] = useState('5');
  const [month, setMonth] = useState(db.settings.ActivePayrollMonth);
  const [labelName, setLabelName] = useState('مكافأة جماعية');
  const [reason, setReason] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [isFixed, setIsFixed] = useState(true);
  const [confirmedOpen, setConfirmedOpen] = useState(false);

  const handleActionTypeChange = (next: BulkActionType) => {
    setActionType(next);
    setConfirmedOpen(false);
    if (next === 'mass_leave_days') {
      setCalcMethod('set');
      setValue('30');
    } else if (next === 'salary_raise') {
      setCalcMethod('percent');
      setValue('5');
    } else if (next === 'mass_deduction') {
      setCalcMethod('fixed');
      setValue('200');
      setLabelName('خصم جماعي عام');
    } else if (next === 'mass_bonus') {
      setCalcMethod('fixed');
      setValue('500');
      setLabelName('مكافأة جماعية');
    } else if (next === 'mass_allowance') {
      setCalcMethod('fixed');
      setValue('300');
      setLabelName('بدل إعاشة');
    }
  };

  const params: BulkActionParams = {
    actionType,
    target,
    calcMethod,
    value: Number(value) || 0,
    month,
    labelName,
    reason,
    isRecurring,
    isFixed,
    dateIssued: '2026-12-20',
  };

  const preview = useMemo(() => previewBulkAction(db, params), [db, actionType, target, calcMethod, value, month, labelName, reason, isRecurring, isFixed]);

  const handleExecute = () => {
    handlers.onApplyBulkAction(params);
    setConfirmedOpen(false);
    setReason('');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-600" />
              استوديو العمليات الجماعية (زيادة / خصم / مكافأة / بدل / إجازة للجميع)
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              معاينة حية قبل التنفيذ على جميع الموظفين النشطين أو إدارة محددة — يتم حفظ نقطة استعادة تلقائياً قبل كل عملية لتسهيل التراجع.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="text-xs font-medium text-slate-700">
            نوع العملية الجماعية
            <select
              value={actionType}
              onChange={(e) => handleActionTypeChange(e.target.value as BulkActionType)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="salary_raise">زيادة / تعديل الراتب الأساسي</option>
              <option value="mass_deduction">خصم جماعي مباشر</option>
              <option value="mass_bonus">مكافأة جماعية</option>
              <option value="mass_allowance">إضافة بدل جماعي</option>
              <option value="mass_leave_days">تعديل مدة الإجازة السنوية</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            نطاق التطبيق
            <select
              value={target === 'all' ? 'all' : String(target)}
              onChange={(e) => setTarget(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="all">جميع الموظفين النشطين</option>
              {db.departments.map((d) => (
                <option key={d.DepartmentID} value={d.DepartmentID}>
                  إدارة {d.DepartmentName}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            طريقة الحساب
            <select
              value={calcMethod}
              onChange={(e) => setCalcMethod(e.target.value as BulkActionParams['calcMethod'])}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {actionType === 'mass_leave_days' ? (
                <>
                  <option value="set">تعيين قيمة موحّدة (يوم)</option>
                  <option value="add">إضافة / خصم أيام (±)</option>
                </>
              ) : (
                <>
                  <option value="fixed">مبلغ ثابت ({db.settings.Currency})</option>
                  <option value="percent">نسبة مئوية (%) من الأساسي</option>
                </>
              )}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            القيمة ({actionType === 'mass_leave_days' ? 'يوم' : calcMethod === 'percent' ? '%' : db.settings.Currency})
            <input
              type="number"
              step="0.5"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
            />
          </label>

          {(actionType === 'mass_deduction' || actionType === 'mass_bonus' || actionType === 'mass_allowance') && (
            <label className="text-xs font-medium text-slate-700">
              المسمى في القسيمة / الكشف
              <input
                type="text"
                value={labelName}
                onChange={(e) => setLabelName(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </label>
          )}

          {(actionType === 'mass_deduction' || actionType === 'mass_bonus') && (
            <label className="text-xs font-medium text-slate-700">
              الشهر المستحق
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num"
              />
            </label>
          )}

          <label
            className={`${
              actionType === 'salary_raise' || actionType === 'mass_leave_days'
                ? 'sm:col-span-2 lg:col-span-4'
                : actionType === 'mass_allowance'
                  ? 'sm:col-span-2 lg:col-span-3'
                  : 'sm:col-span-2'
            } text-xs font-medium text-slate-700`}
          >
            السبب / البيان (يُحفظ في سجل التدقيق)
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: زيادة سنوية عامة 2027"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-4 text-xs text-slate-700">
            {actionType === 'mass_deduction' && (
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
                خصم متكرر شهرياً
              </label>
            )}
            {actionType === 'mass_allowance' && (
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={isFixed} onChange={(e) => setIsFixed(e.target.checked)} />
                بدل ثابت شهري (يدخل في المسير)
              </label>
            )}
          </div>

          {canAdmin && preview.affectedCount > 0 && (
            <div className="flex items-center gap-2">
              {confirmedOpen ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmedOpen(false)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs border border-slate-300 rounded-md"
                  >
                    <X className="w-3.5 h-3.5" />
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleExecute}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-md"
                  >
                    <Check className="w-3.5 h-3.5" />
                    تأكيد التنفيذ على {preview.affectedCount} موظف
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmedOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md"
                >
                  <Zap className="w-3.5 h-3.5" />
                  تنفيذ العملية الجماعية الآن
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Live Preview Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-slate-900">
            معاينة الأثر الفوري — {preview.summary}
          </div>
          <div
            className={`text-sm font-bold tabular-nums ${
              preview.totalFinancialDelta >= 0 ? 'text-teal-800' : 'text-red-700'
            }`}
          >
            إجمالي الأثر:{' '}
            <span dir="ltr" className="inline-block">
              {preview.totalFinancialDelta >= 0 ? '+' : ''}
              {preview.totalFinancialDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </span>{' '}
            {preview.unit}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-4">الموظف</th>
                <th className="py-2.5 px-3">الإدارة</th>
                <th className="py-2.5 px-3">القيمة الحالية</th>
                <th className="py-2.5 px-3">التغيير</th>
                <th className="py-2.5 px-3">بعد التطبيق</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {preview.rows.map((r) => (
                <tr key={r.employeeId} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-900">{r.employeeName}</div>
                    <div className="mono-num text-[11px] text-slate-400">{r.employeeCode}</div>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">{r.departmentName}</td>
                  <td className="py-2.5 px-3 tabular-nums">
                    {r.currentValue.toLocaleString('en-US')} {preview.unit}
                  </td>
                  <td className={`py-2.5 px-3 tabular-nums font-semibold ${r.delta >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    <span dir="ltr" className="inline-block">
                      {r.delta >= 0 ? '+' : ''}
                      {r.delta.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums font-bold text-slate-900">
                    {r.newValue.toLocaleString('en-US', { maximumFractionDigits: 2 })} {preview.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
