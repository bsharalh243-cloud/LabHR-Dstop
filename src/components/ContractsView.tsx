import { useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, Plus, RefreshCw, Trash2, UserCheck, X } from 'lucide-react';
import type { Allowance, Contract, HRDatabase } from '../types/hr';
import { formatCurrency } from '../utils/hrEngine';
import { getActiveCatalogNames } from '../utils/masterControl';
import { matchesDateOverlap, matchesDateRange, matchesEmployeeDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface ContractsViewProps {
  db: HRDatabase;
  onAddContract: (c: Omit<Contract, 'ContractID'>) => void;
  onUpdateContractStatus: (id: number, status: Contract['Status']) => void;
  onRenewContract?: (
    contractId: number,
    newEndDate: string,
    newBasicSalary: number,
    syncEmployeeSalary: boolean
  ) => void;
  onConfirmProbation?: (employeeId: number) => void;
  onExtendProbation?: (employeeId: number, extraDays: number) => void;
  onDeleteContract: (id: number) => void;
  onAddAllowance: (a: Omit<Allowance, 'AllowanceID'>) => void;
  onDeleteAllowance: (id: number) => void;
}

function addMonthsIso(iso: string, months: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00Z`) : new Date();
  base.setUTCMonth(base.getUTCMonth() + months);
  return base.toISOString().slice(0, 10);
}

export function ContractsView({
  db,
  onAddContract,
  onUpdateContractStatus,
  onRenewContract,
  onConfirmProbation,
  onExtendProbation,
  onDeleteContract,
  onAddAllowance,
  onDeleteAllowance,
}: ContractsViewProps) {
  const [tab, setTab] = useState<'contracts' | 'allowances'>('contracts');
  const [showForm, setShowForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [contractNo, setContractNo] = useState('');
  const [contractType, setContractType] = useState<Contract['ContractType']>('محدد المدة');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState('');
  const [basicSalary, setBasicSalary] = useState('');

  const [allowanceType, setAllowanceType] = useState<Allowance['AllowanceType']>('');
  const [amount, setAmount] = useState('');
  const [isFixed, setIsFixed] = useState(true);
  const [notes, setNotes] = useState('');

  // Renewal workflow modal state
  const [renewTarget, setRenewTarget] = useState<Contract | null>(null);
  const [renewEndDate, setRenewEndDate] = useState('');
  const [renewSalary, setRenewSalary] = useState('');
  const [syncSalary, setSyncSalary] = useState(true);

  const probationEmployees = db.employees.filter((e) => e.Status === 'تحت التجربة');

  const openRenewModal = (c: Contract) => {
    setRenewTarget(c);
    setRenewEndDate(addMonthsIso(c.EndDate || today, 12));
    setRenewSalary(String(c.BasicSalary));
    setSyncSalary(true);
  };

  const handleConfirmRenew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTarget || !onRenewContract) return;
    onRenewContract(
      renewTarget.ContractID,
      renewEndDate,
      Math.max(0, Number(renewSalary) || renewTarget.BasicSalary),
      syncSalary
    );
    setRenewTarget(null);
  };

  const handleSaveContract = (e: React.FormEvent) => {
    e.preventDefault();
    onAddContract({
      EmployeeID: Number(empId),
      ContractNo: contractNo.trim(),
      ContractType: contractType,
      StartDate: startDate,
      EndDate: contractType === 'غير محدد المدة' ? '' : endDate,
      BasicSalary: Number(basicSalary) || 0,
      ProbationDays: db.settings.ProbationDefaultDays ?? 0,
      Status: 'ساري',
      Notes: '',
    });
    setShowForm(false);
  };

  const handleSaveAllowance = (e: React.FormEvent) => {
    e.preventDefault();
    onAddAllowance({
      EmployeeID: Number(empId),
      AllowanceType: allowanceType,
      Amount: Number(amount) || 0,
      IsFixed: isFixed,
      EffectiveDate: today,
      Notes: notes.trim(),
    });
    setNotes('');
    setShowForm(false);
  };

  const filteredContracts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.contracts.filter((c) => {
      if (!matchesEmployeeDept(db.employees, c.EmployeeID, deptFilter)) return false;
      if (!matchesDateOverlap(c.StartDate, c.EndDate || c.StartDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID);
      return (
        c.ContractNo.toLowerCase().includes(q) ||
        c.ContractType.toLowerCase().includes(q) ||
        c.Status.toLowerCase().includes(q) ||
        (emp?.FullName ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.contracts, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredAllowances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.allowances.filter((a) => {
      if (!matchesEmployeeDept(db.employees, a.EmployeeID, deptFilter)) return false;
      if (!matchesDateRange(a.EffectiveDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === a.EmployeeID);
      return (
        a.AllowanceType.toLowerCase().includes(q) ||
        (emp?.FullName ?? '').toLowerCase().includes(q) ||
        (a.Notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.allowances, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const totalFixedAllowances = db.allowances
    .filter((a) => a.IsFixed)
    .reduce((sum, a) => sum + a.Amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">العقود والبدلات</h1>
          <p className="text-sm text-slate-500 mt-1">
            إجمالي البدلات الثابتة الشهرية المغذية لمسير الرواتب:{' '}
            <strong className="text-slate-900 tabular-nums">
              {formatCurrency(totalFixedAllowances, db.settings.Currency)}
            </strong>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => {
                setTab('contracts');
                setShowForm(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                tab === 'contracts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              العقود ({db.contracts.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('allowances');
                setShowForm(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                tab === 'allowances' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              البدلات ({db.allowances.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {tab === 'contracts' ? 'عقد جديد' : 'بدل جديد'}
          </button>
        </div>
      </div>

      {/* Interactive Probation Confirmation Workflow Strip */}
      {tab === 'contracts' && probationEmployees.length > 0 && (onConfirmProbation || onExtendProbation) && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-bold text-amber-950 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-amber-700" />
              موظفون تحت فترة التجربة ({probationEmployees.length}) — إجراءات التثبيت والتمديد السريع
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {probationEmployees.map((emp) => (
              <div
                key={emp.EmployeeID}
                className="bg-white border border-amber-200 rounded-md p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">{emp.FullName}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    تعيين <span dir="ltr" className="mono-num">{emp.HireDate}</span>
                    {emp.ProbationEndDate && (
                      <>
                        {' · '}انتهاء التجربة <span dir="ltr" className="mono-num">{emp.ProbationEndDate}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {onExtendProbation && (
                    <button
                      type="button"
                      onClick={() => onExtendProbation(emp.EmployeeID, 30)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 rounded"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      تمديد +30 يوم
                    </button>
                  )}
                  {onConfirmProbation && (
                    <button
                      type="button"
                      onClick={() => onConfirmProbation(emp.EmployeeID)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      تثبيت الموظف
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showForm && tab === 'contracts' && (
        <form onSubmit={handleSaveContract} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select
                value={empId}
                onChange={(e) => setEmpId(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              رقم العقد
              <input
                type="text"
                value={contractNo}
                onChange={(e) => setContractNo(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              نوع العقد
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value as Contract['ContractType'])}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="محدد المدة">محدد المدة</option>
                <option value="غير محدد المدة">غير محدد المدة</option>
                <option value="تجريبي">تجريبي</option>
                <option value="دوام جزئي">دوام جزئي</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              بداية العقد
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              الراتب الأساسي
              <input
                type="number"
                value={basicSalary}
                onChange={(e) => setBasicSalary(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
              />
            </label>
          </div>
          {contractType !== 'غير محدد المدة' && (
            <label className="block max-w-xs text-xs font-medium text-slate-700">
              نهاية العقد
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-teal-700 text-white rounded-md">
              حفظ العقد
            </button>
          </div>
        </form>
      )}

      {showForm && tab === 'allowances' && (
        <form onSubmit={handleSaveAllowance} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select
                value={empId}
                onChange={(e) => setEmpId(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              نوع البدل
              <select
                value={allowanceType}
                onChange={(e) => setAllowanceType(e.target.value as Allowance['AllowanceType'])}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {getActiveCatalogNames(db, 'allowanceTypes').map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              المبلغ ({db.settings.Currency})
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-6">
              <input type="checkbox" checked={isFixed} onChange={(e) => setIsFixed(e.target.checked)} />
              بدل ثابت شهري (يدخل في الراتب آلياً)
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-teal-700 text-white rounded-md">
              حفظ البدل
            </button>
          </div>
        </form>
      )}

      <AdvancedFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={tab === 'contracts' ? 'بحث برقم العقد، الموظف، النوع أو الحالة...' : 'بحث باسم الموظف أو نوع البدل...'}
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={tab === 'contracts' ? filteredContracts.length : filteredAllowances.length}
        totalCount={tab === 'contracts' ? db.contracts.length : db.allowances.length}
        onClear={() => {
          setSearchQuery('');
          setDeptFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'contracts' ? (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">رقم العقد</th>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">النوع</th>
                  <th className="py-3 px-4">الفترة</th>
                  <th className="py-3 px-4">الراتب الأساسي</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContracts.map((c) => {
                  const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID);
                  return (
                    <tr key={c.ContractID} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 mono-num text-xs font-medium">{c.ContractNo}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{emp?.FullName}</td>
                      <td className="py-3 px-4 text-slate-600">{c.ContractType}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span dir="ltr" className="mono-num">{c.StartDate}</span>
                        <span className="mx-1.5 text-slate-400">←</span>
                        {c.EndDate ? <span dir="ltr" className="mono-num">{c.EndDate}</span> : 'غير محدد'}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium">
                        {formatCurrency(c.BasicSalary, db.settings.Currency)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`تغيير حالة عقد ${c.ContractNo}`}
                          value={c.Status}
                          onChange={(e) => onUpdateContractStatus(c.ContractID, e.target.value as Contract['Status'])}
                          className={`text-xs font-semibold border border-slate-200 rounded px-2 py-1 bg-white ${
                            c.Status === 'ساري' ? 'text-emerald-700' : c.Status === 'منتهي' ? 'text-amber-700' : 'text-red-700'
                          }`}
                        >
                          <option value="ساري">ساري</option>
                          <option value="منتهي">منتهي</option>
                          <option value="ملغي">ملغي</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {onRenewContract && (
                            <button
                              type="button"
                              onClick={() => openRenewModal(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded whitespace-nowrap"
                            >
                              <RefreshCw className="w-3 h-3" />
                              تجديد العقد
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteContract(c.ContractID)}
                            aria-label={`حذف عقد ${c.ContractNo}`}
                            className="p-1.5 text-slate-400 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">نوع البدل</th>
                  <th className="py-3 px-4">المبلغ</th>
                  <th className="py-3 px-4">طبيعة الصرف</th>
                  <th className="py-3 px-4">تاريخ السريان</th>
                  <th className="py-3 px-4 w-16">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAllowances.map((a) => {
                  const emp = db.employees.find((e) => e.EmployeeID === a.EmployeeID);
                  return (
                    <tr key={a.AllowanceID} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-900">{emp?.FullName}</td>
                      <td className="py-3 px-4 text-slate-700">{a.AllowanceType}</td>
                      <td className="py-3 px-4 tabular-nums font-medium">
                        {formatCurrency(a.Amount, db.settings.Currency)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{a.IsFixed ? 'ثابت شهري' : 'لمرة واحدة'}</td>
                      <td className="py-3 px-4 mono-num text-xs text-slate-500">{a.EffectiveDate}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onDeleteAllowance(a.AllowanceID)}
                          aria-label={`حذف بدل ${a.AllowanceType}`}
                          className="p-1.5 text-slate-400 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Contract Renewal Modal */}
      {renewTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تجديد العقد الوظيفي"
        >
          <form
            onSubmit={handleConfirmRenew}
            className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                تجديد العقد <span dir="ltr" className="mono-num text-teal-800">{renewTarget.ContractNo}</span>
              </h2>
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                aria-label="إغلاق"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-xs text-slate-600">
                الموظف: <strong className="text-slate-900">{db.employees.find((e) => e.EmployeeID === renewTarget.EmployeeID)?.FullName}</strong>
              </div>
              <label className="block text-xs font-medium text-slate-700">
                تاريخ الانتهاء الجديد
                <input
                  type="date"
                  required
                  value={renewEndDate}
                  onChange={(e) => setRenewEndDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                الراتب الأساسي المعتمد ({db.settings.Currency})
                <input
                  type="number"
                  min={0}
                  required
                  value={renewSalary}
                  onChange={(e) => setRenewSalary(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={syncSalary}
                  onChange={(e) => setSyncSalary(e.target.checked)}
                />
                مزامنة الراتب الجديد مع الملف المالي (<span dir="ltr" className="mono-num">tblEmployeeFinancial</span>) وإعادة احتساب الرواتب
              </label>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="px-4 py-1.5 text-xs border border-slate-300 bg-white rounded-md"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                اعتماد التجديد
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
