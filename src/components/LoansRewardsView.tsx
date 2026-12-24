import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AssetCustody, AssistanceRecord, Bonus, CareRecord, HRDatabase, Loan, Penalty } from '../types/hr';
import { formatCurrency } from '../utils/hrEngine';
import { getActiveCatalogNames } from '../utils/masterControl';
import { matchesDateRange, matchesEmployeeDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface LoansRewardsViewProps {
  db: HRDatabase;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onAddLoan: (loan: Omit<Loan, 'LoanID'>) => void;
  onUpdateLoanStatus: (loanId: number, status: Loan['Status']) => void;
  onRescheduleLoan?: (loanId: number, remainingInstallments: number) => void;
  onSettleLoan?: (loanId: number) => void;
  onDeleteLoan: (loanId: number) => void;
  onAddBonus: (bonus: Omit<Bonus, 'BonusID'>) => void;
  onDeleteBonus: (bonusId: number) => void;
  onAddPenalty: (penalty: Omit<Penalty, 'PenaltyID'>) => void;
  onDeletePenalty: (penaltyId: number) => void;
  onAddAsset: (asset: Omit<AssetCustody, 'AssetID'>) => void;
  onReturnAsset: (assetId: number) => void;
  onAddCareRecord?: (record: Omit<CareRecord, 'CareID' | 'CareCode'>) => void;
  onUpdateCareStatus?: (careId: number, status: CareRecord['Status']) => void;
  onDeleteCareRecord?: (careId: number) => void;
  onAddAssistance?: (record: Omit<AssistanceRecord, 'AssistanceID' | 'AssistanceCode'>) => void;
  onUpdateAssistanceStatus?: (id: number, status: AssistanceRecord['Status']) => void;
  onDeleteAssistance?: (id: number) => void;
}

export function LoansRewardsView({
  db,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onAddLoan,
  onUpdateLoanStatus,
  onRescheduleLoan,
  onSettleLoan,
  onDeleteLoan,
  onAddBonus,
  onDeleteBonus,
  onAddPenalty,
  onDeletePenalty,
  onAddAsset,
  onReturnAsset,
  onAddCareRecord,
  onUpdateCareStatus,
  onDeleteCareRecord,
  onAddAssistance,
  onUpdateAssistanceStatus,
  onDeleteAssistance,
}: LoansRewardsViewProps) {
  const [tab, setTab] = useState<'loans' | 'bonuses' | 'penalties' | 'care' | 'assistance' | 'assets'>('loans');
  const [showForm, setShowForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [amount, setAmount] = useState('');
  const [installments, setInstallments] = useState('1');
  const [month, setMonth] = useState(db.settings.ActivePayrollMonth);
  const [reason, setReason] = useState('');
  const [itemType, setItemType] = useState('');
  const [assetName, setAssetName] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [assetCat, setAssetCat] = useState<AssetCustody['Category']>('أخرى');
  const [careType, setCareType] = useState<CareRecord['CareType']>('');
  const [careDate, setCareDate] = useState(new Date().toISOString().slice(0, 10));
  const [careBeneficiary, setCareBeneficiary] = useState('');
  const [careProvider, setCareProvider] = useState('');
  const [careNotes, setCareNotes] = useState('');
  const [assistRecipient, setAssistRecipient] = useState('');
  const [assistType, setAssistType] = useState('');
  const [assistDate, setAssistDate] = useState(new Date().toISOString().slice(0, 10));
  const [assistApprovedBy, setAssistApprovedBy] = useState('');
  const [assistNotes, setAssistNotes] = useState('');

  const careRecords = db.careRecords ?? [];
  const assistanceRecords = db.assistanceRecords ?? [];
  const [rescheduleId, setRescheduleId] = useState<number | null>(null);
  const [rescheduleCount, setRescheduleCount] = useState('1');

  const todayIso = new Date().toISOString().slice(0, 10);
  const filteredLoans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.loans.filter((l) => {
      if (!matchesEmployeeDept(db.employees, l.EmployeeID, deptFilter)) return false;
      if (!matchesDateRange(l.StartMonth, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === l.EmployeeID);
      return (emp?.FullName ?? '').toLowerCase().includes(q) || l.Reason.toLowerCase().includes(q) || l.Status.toLowerCase().includes(q);
    });
  }, [db.loans, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredBonuses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.bonuses.filter((b) => {
      if (!matchesEmployeeDept(db.employees, b.EmployeeID, deptFilter)) return false;
      if (!matchesDateRange(b.DateIssued || b.Month, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === b.EmployeeID);
      return (emp?.FullName ?? '').toLowerCase().includes(q) || b.BonusType.toLowerCase().includes(q) || b.Reason.toLowerCase().includes(q);
    });
  }, [db.bonuses, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredPenalties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.penalties.filter((p) => {
      if (!matchesEmployeeDept(db.employees, p.EmployeeID, deptFilter)) return false;
      if (!matchesDateRange(p.DateIssued || p.Month, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === p.EmployeeID);
      return (emp?.FullName ?? '').toLowerCase().includes(q) || p.PenaltyType.toLowerCase().includes(q) || p.Reason.toLowerCase().includes(q);
    });
  }, [db.penalties, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredCare = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return careRecords.filter((c) => {
      if (!matchesEmployeeDept(db.employees, c.EmployeeID, deptFilter)) return false;
      if (!matchesDateRange(c.CareDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID);
      return (emp?.FullName ?? '').toLowerCase().includes(q) || c.CareCode.toLowerCase().includes(q) || c.CareType.toLowerCase().includes(q) || c.Notes.toLowerCase().includes(q);
    });
  }, [careRecords, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredAssistance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assistanceRecords.filter((a) => {
      if (deptFilter !== 'all' && (!a.EmployeeID || !matchesEmployeeDept(db.employees, a.EmployeeID, deptFilter))) return false;
      if (!matchesDateRange(a.AssistanceDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return a.AssistanceCode.toLowerCase().includes(q) || a.RecipientName.toLowerCase().includes(q) || a.AssistanceType.toLowerCase().includes(q) || a.Notes.toLowerCase().includes(q);
    });
  }, [assistanceRecords, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.assets.filter((a) => {
      if (!matchesEmployeeDept(db.employees, a.EmployeeID, deptFilter)) return false;
      if (!matchesDateRange(a.HandoverDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === a.EmployeeID);
      return (emp?.FullName ?? '').toLowerCase().includes(q) || a.AssetName.toLowerCase().includes(q) || a.SerialNo.toLowerCase().includes(q) || a.Category.toLowerCase().includes(q);
    });
  }, [db.assets, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = Number(empId);
    const numAmt = Number(amount) || 0;
    if (tab === 'loans') {
      const cnt = Math.max(1, Number(installments) || 1);
      onAddLoan({
        EmployeeID: id,
        TotalAmount: numAmt,
        InstallmentsCount: cnt,
        MonthlyInstallment: Math.round((numAmt / cnt) * 100) / 100,
        PaidAmount: 0,
        StartMonth: month,
        Reason: reason.trim(),
        Status: 'نشطة',
      });
    } else if (tab === 'bonuses') {
      onAddBonus({
        EmployeeID: id,
        Month: month,
        BonusType: itemType.trim() || 'مكافأة',
        Amount: numAmt,
        Reason: reason.trim(),
        DateIssued: todayIso,
      });
    } else if (tab === 'penalties') {
      onAddPenalty({
        EmployeeID: id,
        Month: month,
        PenaltyType: itemType.trim() || 'جزاء إداري',
        Amount: numAmt,
        Reason: reason.trim(),
        DateIssued: todayIso,
      });
    } else if (tab === 'care' && onAddCareRecord) {
      onAddCareRecord({
        EmployeeID: id,
        CareDate: careDate,
        CareType: careType,
        Beneficiary: careBeneficiary.trim(),
        Provider: careProvider.trim(),
        Amount: numAmt,
        Status: 'مسودة',
        Notes: careNotes.trim(),
      });
      setCareProvider('');
      setCareNotes('');
    } else if (tab === 'assistance' && onAddAssistance) {
      const emp = empId ? db.employees.find((x) => x.EmployeeID === Number(empId)) : undefined;
      onAddAssistance({
        EmployeeID: emp ? emp.EmployeeID : null,
        RecipientName: assistRecipient.trim() || emp?.FullName || '',
        AssistanceType: assistType.trim(),
        Amount: numAmt,
        AssistanceDate: assistDate,
        ApprovedBy: assistApprovedBy.trim(),
        Status: 'مسودة',
        Notes: assistNotes.trim(),
      });
      setAssistRecipient('');
      setAssistType('');
      setAssistApprovedBy('');
      setAssistNotes('');
    } else if (tab === 'assets') {
      if (!assetName.trim()) return;
      onAddAsset({
        EmployeeID: id,
        AssetName: assetName.trim(),
        SerialNo: serialNo.trim(),
        Category: assetCat,
        HandoverDate: todayIso,
        ReturnDate: '',
        Status: 'مستلم',
      });
    }
    setReason('');
    setAssetName('');
    setSerialNo('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">السلف والمكافآت والرعاية والمساعدات والعُهد</h1>
          <p className="text-sm text-slate-500 mt-1">
            أقساط السلف والمكافآت والجزاءات مرتبطة مباشرة بمسير الرواتب الشهري، والرعاية والمساعدات والعُهد منفصلة ومنظمة.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
            {(
              [
                ['loans', `السلف (${db.loans.length})`],
                ['bonuses', `المكافآت (${db.bonuses.length})`],
                ['penalties', `الجزاءات (${db.penalties.length})`],
                ['care', `الرعاية (${careRecords.length})`],
                ['assistance', `المساعدات (${assistanceRecords.length})`],
                ['assets', `العهد (${db.assets.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setShowForm(false);
                  if (key === 'bonuses') setItemType(getActiveCatalogNames(db, 'bonusTypes')[0] ?? '');
                  if (key === 'penalties') setItemType(getActiveCatalogNames(db, 'penaltyTypes')[0] ?? '');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                  tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {canCreate && (tab !== 'care' || Boolean(onAddCareRecord)) && (tab !== 'assistance' || Boolean(onAddAssistance)) && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              إضافة جديد
            </button>
          )}
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName}
                  </option>
                ))}
              </select>
            </label>

            {tab === 'assets' ? (
              <>
                <label className="text-xs font-medium text-slate-700">
                  اسم الأصل / العهدة
                  <input type="text" value={assetName} onChange={(e) => setAssetName(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الرقم التسلسلي
                  <input type="text" value={serialNo} onChange={(e) => setSerialNo(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  التصنيف
                  <select value={assetCat} onChange={(e) => setAssetCat(e.target.value as AssetCustody['Category'])} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="حاسب محمول">حاسب محمول</option>
                    <option value="هاتف عمل">هاتف عمل</option>
                    <option value="سيارة">سيارة</option>
                    <option value="بطاقة دخول">بطاقة دخول</option>
                    <option value="معدات">معدات</option>
                  </select>
                </label>
              </>
            ) : tab === 'care' ? (
              <>
                <label className="text-xs font-medium text-slate-700">
                  نوع الرعاية (منفصل عن الرواتب)
                  <select value={careType} onChange={(e) => setCareType(e.target.value as CareRecord['CareType'])} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    {getActiveCatalogNames(db, 'careTypes').map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المبلغ ({db.settings.Currency})
                  <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  تاريخ الطلب
                  <input type="date" value={careDate} onChange={(e) => setCareDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المستفيد
                  <input type="text" value={careBeneficiary} onChange={(e) => setCareBeneficiary(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الجهة المقدمة للخدمة
                  <input type="text" value={careProvider} onChange={(e) => setCareProvider(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </>
            ) : tab === 'assistance' ? (
              <>
                <label className="text-xs font-medium text-slate-700">
                  اسم المستفيد (اختياري عند اختيار موظف)
                  <input type="text" value={assistRecipient} onChange={(e) => setAssistRecipient(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  نوع المساعدة
                  <input type="text" value={assistType} onChange={(e) => setAssistType(e.target.value)} placeholder="مالية، طبية، طارئة..." className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المبلغ {db.settings.Currency ? `(${db.settings.Currency})` : ''}
                  <input type="number" step="any" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  التاريخ
                  <input type="date" value={assistDate} onChange={(e) => setAssistDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" dir="ltr" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المعتمد
                  <input type="text" value={assistApprovedBy} onChange={(e) => setAssistApprovedBy(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </>
            ) : (
              <>
                <label className="text-xs font-medium text-slate-700">
                  المبلغ ({db.settings.Currency})
                  <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الشهر المستحق
                  <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                </label>
                {tab === 'loans' ? (
                  <label className="text-xs font-medium text-slate-700">
                    عدد الأقساط
                    <input type="number" min={1} value={installments} onChange={(e) => setInstallments(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
                  </label>
                ) : (
                  <label className="text-xs font-medium text-slate-700">
                    النوع
                    <select
                      value={itemType}
                      onChange={(e) => setItemType(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {getActiveCatalogNames(db, tab === 'bonuses' ? 'bonusTypes' : 'penaltyTypes').map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
          </div>
          {tab === 'care' && (
            <label className="block text-xs font-medium text-slate-700">
              تفاصيل وملاحظات الرعاية (تبقى منفصلة محاسبياً عن مسير الرواتب والبدلات)
              <input type="text" value={careNotes} onChange={(e) => setCareNotes(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
          )}
          {tab === 'assistance' && (
            <label className="block text-xs font-medium text-slate-700">
              ملاحظات المساعدة
              <input type="text" value={assistNotes} onChange={(e) => setAssistNotes(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
          )}
          {tab !== 'assets' && tab !== 'care' && tab !== 'assistance' && (
            <label className="block text-xs font-medium text-slate-700">
              السبب / الوصف
              <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-teal-700 text-white rounded-md">
              حفظ
            </button>
          </div>
        </form>
      )}

      <AdvancedFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث باسم الموظف، المستفيد، النوع، الرمز أو السبب..."
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={
          tab === 'loans' ? filteredLoans.length
            : tab === 'bonuses' ? filteredBonuses.length
              : tab === 'penalties' ? filteredPenalties.length
                : tab === 'care' ? filteredCare.length
                  : tab === 'assistance' ? filteredAssistance.length
                    : filteredAssets.length
        }
        onClear={() => {
          setSearchQuery('');
          setDeptFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'loans' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">إجمالي السلفة</th>
                  <th className="py-3 px-4">القسط الشهري</th>
                  <th className="py-3 px-4">المسدد / المتبقي</th>
                  <th className="py-3 px-4">تقدم السداد</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-3">إجراءات السلفة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLoans.map((l) => {
                  const emp = db.employees.find((e) => e.EmployeeID === l.EmployeeID);
                  const remaining = Math.max(0, l.TotalAmount - l.PaidAmount);
                  const pct = l.TotalAmount > 0 ? Math.min(100, Math.round((l.PaidAmount / l.TotalAmount) * 100)) : 0;
                  return (
                    <tr key={l.LoanID} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{emp?.FullName}</div>
                        <div className="text-xs text-slate-500">{l.Reason || '—'} · بدء <span className="mono-num">{l.StartMonth}</span></div>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium">{formatCurrency(l.TotalAmount, db.settings.Currency)}</td>
                      <td className="py-3 px-4 tabular-nums">{formatCurrency(l.MonthlyInstallment, db.settings.Currency)}</td>
                      <td className="py-3 px-4 text-xs tabular-nums">
                        <span className="text-emerald-700">{l.PaidAmount.toLocaleString('en-US')}</span> /{' '}
                        <span className="text-slate-800 font-semibold">{remaining.toLocaleString('en-US')}</span>
                      </td>
                      <td className="py-3 px-4 w-40">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-teal-700 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="mono-num text-xs text-slate-600">{pct}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`حالة سلفة ${emp?.FullName ?? l.LoanID}`}
                          value={l.Status}
                          disabled={!canEdit}
                          onChange={(e) => onUpdateLoanStatus(l.LoanID, e.target.value as Loan['Status'])}
                          className={`text-xs font-semibold bg-transparent border border-slate-200 rounded px-2 py-1 disabled:opacity-60 ${
                            l.Status === 'نشطة' ? 'text-amber-700' : l.Status === 'مسددة' ? 'text-emerald-700' : 'text-slate-600'
                          }`}
                        >
                          <option value="نشطة">نشطة</option>
                          <option value="موقوفة">موقوفة</option>
                          <option value="مسددة">مسددة</option>
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {canEdit && l.Status !== 'مسددة' && remaining > 0 && onRescheduleLoan && (
                            rescheduleId === l.LoanID ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  max={60}
                                  aria-label="عدد الأقساط الجديدة"
                                  value={rescheduleCount}
                                  onChange={(e) => setRescheduleCount(e.target.value)}
                                  className="w-12 px-1 py-0.5 text-xs border border-teal-400 rounded tabular-nums text-center"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRescheduleLoan(l.LoanID, Math.max(1, Number(rescheduleCount) || 1));
                                    setRescheduleId(null);
                                  }}
                                  className="px-1.5 py-0.5 text-[10px] font-semibold bg-teal-700 text-white rounded"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRescheduleId(null)}
                                  className="px-1.5 py-0.5 text-[10px] border border-slate-300 rounded"
                                >
                                  ×
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  const est = Math.max(1, Math.ceil(remaining / Math.max(1, l.MonthlyInstallment)));
                                  setRescheduleCount(String(est));
                                  setRescheduleId(l.LoanID);
                                }}
                                className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200 rounded whitespace-nowrap"
                              >
                                جدولة
                              </button>
                            )
                          )}
                          {canEdit && l.Status !== 'مسددة' && remaining > 0 && onSettleLoan && (
                            <button
                              type="button"
                              onClick={() => onSettleLoan(l.LoanID)}
                              className="px-2 py-1 text-[11px] font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded whitespace-nowrap"
                            >
                              سداد كامل
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteLoan(l.LoanID)}
                              aria-label={`حذف سلفة ${emp?.FullName ?? l.LoanID}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {tab === 'bonuses' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">الشهر</th>
                  <th className="py-3 px-4">النوع</th>
                  <th className="py-3 px-4">المبلغ</th>
                  <th className="py-3 px-4">السبب</th>
                  <th className="py-3 px-3">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBonuses.map((b) => (
                  <tr key={b.BonusID} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {db.employees.find((e) => e.EmployeeID === b.EmployeeID)?.FullName}
                    </td>
                    <td className="py-3 px-4 mono-num text-xs">{b.Month}</td>
                    <td className="py-3 px-4 text-slate-700">{b.BonusType}</td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-teal-800">
                      <span dir="ltr">+{formatCurrency(b.Amount, db.settings.Currency)}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{b.Reason || '—'}</td>
                    <td className="py-3 px-3">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteBonus(b.BonusID)}
                          aria-label={`حذف مكافأة ${b.BonusID}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'penalties' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">الشهر</th>
                  <th className="py-3 px-4">النوع</th>
                  <th className="py-3 px-4">المبلغ</th>
                  <th className="py-3 px-4">السبب</th>
                  <th className="py-3 px-3">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPenalties.map((p) => (
                  <tr key={p.PenaltyID} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {db.employees.find((e) => e.EmployeeID === p.EmployeeID)?.FullName}
                    </td>
                    <td className="py-3 px-4 mono-num text-xs">{p.Month}</td>
                    <td className="py-3 px-4 text-slate-700">{p.PenaltyType}</td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-red-700">
                      <span dir="ltr">-{formatCurrency(p.Amount, db.settings.Currency)}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{p.Reason || '—'}</td>
                    <td className="py-3 px-3">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeletePenalty(p.PenaltyID)}
                          aria-label={`حذف جزاء ${p.PenaltyID}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'care' && (
            <div>
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>سجل الرعاية الاجتماعية والطبية منفصل محاسبياً عن مسير الرواتب والبدلات (tblCareRecords).</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  إجمالي الرعاية: {formatCurrency(careRecords.reduce((s, r) => s + r.Amount, 0), db.settings.Currency)}
                </span>
              </div>
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">المرجع</th>
                    <th className="py-3 px-4">الموظف</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">نوع الرعاية</th>
                    <th className="py-3 px-4">المبلغ</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">ملاحظات</th>
                    {canDelete && onDeleteCareRecord && <th className="py-3 px-3">حذف</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCare.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-sm text-slate-500">
                        لا توجد سجلات رعاية مطابقة للفلاتر الحالية.
                      </td>
                    </tr>
                  ) : (
                    filteredCare.map((c) => {
                      const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID);
                      return (
                        <tr key={c.CareID} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 mono-num text-xs text-teal-800 font-medium">
                            <span dir="ltr">{c.CareCode}</span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{emp?.FullName}</td>
                          <td className="py-3 px-4 mono-num text-xs text-slate-600">
                            <span dir="ltr">{c.CareDate}</span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">{c.CareType}</td>
                          <td className="py-3 px-4 tabular-nums font-semibold text-slate-900">
                            {formatCurrency(c.Amount, db.settings.Currency)}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`حالة سجل رعاية ${c.CareCode}`}
                              value={c.Status}
                              disabled={!canEdit || !onUpdateCareStatus}
                              onChange={(e) => onUpdateCareStatus?.(c.CareID, e.target.value as CareRecord['Status'])}
                              className={`text-xs font-semibold bg-transparent border border-slate-200 rounded px-2 py-1 disabled:opacity-60 ${
                                c.Status === 'مصروف'
                                  ? 'text-emerald-700'
                                  : c.Status === 'معتمد'
                                    ? 'text-teal-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              <option value="مسودة">مسودة</option>
                              <option value="معتمد">معتمد</option>
                              <option value="مصروف">مصروف</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{c.Notes || '—'}</td>
                          {canDelete && onDeleteCareRecord && (
                            <td className="py-3 px-3">
                              <button
                                type="button"
                                onClick={() => onDeleteCareRecord(c.CareID)}
                                aria-label={`حذف سجل رعاية ${c.CareCode}`}
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'assistance' && (
            <div>
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>سجل المساعدات المالية والعينية والطارئة للموظفين والمستفيدين.</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  إجمالي المساعدات: {formatCurrency(assistanceRecords.reduce((s, r) => s + r.Amount, 0), db.settings.Currency)}
                </span>
              </div>
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">الرمز</th>
                    <th className="py-3 px-4">المستفيد</th>
                    <th className="py-3 px-4">النوع</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">المبلغ</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">ملاحظات</th>
                    {canDelete && onDeleteAssistance && <th className="py-3 px-3">حذف</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssistance.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-sm text-slate-500">
                        لا توجد مساعدات مطابقة للفلاتر الحالية.
                      </td>
                    </tr>
                  ) : (
                    filteredAssistance.map((a) => (
                      <tr key={a.AssistanceID} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 mono-num text-xs text-teal-800 font-medium" dir="ltr">{a.AssistanceCode}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{a.RecipientName || '—'}</td>
                        <td className="py-3 px-4 text-xs text-slate-700">{a.AssistanceType || '—'}</td>
                        <td className="py-3 px-4 mono-num text-xs text-slate-600" dir="ltr">{a.AssistanceDate}</td>
                        <td className="py-3 px-4 tabular-nums font-semibold text-slate-900">{formatCurrency(a.Amount, db.settings.Currency)}</td>
                        <td className="py-3 px-4">
                          <select
                            value={a.Status}
                            disabled={!canEdit || !onUpdateAssistanceStatus}
                            onChange={(e) => onUpdateAssistanceStatus?.(a.AssistanceID, e.target.value as AssistanceRecord['Status'])}
                            className="text-xs font-semibold bg-transparent border border-slate-200 rounded px-2 py-1 disabled:opacity-60"
                          >
                            <option value="مسودة">مسودة</option>
                            <option value="معتمد">معتمد</option>
                            <option value="مصروف">مصروف</option>
                            <option value="مرفوض">مرفوض</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{a.Notes || '—'}</td>
                        {canDelete && onDeleteAssistance && (
                          <td className="py-3 px-3">
                            <button
                              type="button"
                              onClick={() => onDeleteAssistance(a.AssistanceID)}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'assets' && (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الأصل / العهدة</th>
                  <th className="py-3 px-4">الموظف المستلم</th>
                  <th className="py-3 px-4">التصنيف</th>
                  <th className="py-3 px-4">الرقم التسلسلي</th>
                  <th className="py-3 px-4">تاريخ التسليم</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssets.map((a) => (
                  <tr key={a.AssetID} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-900">{a.AssetName}</td>
                    <td className="py-3 px-4">{db.employees.find((e) => e.EmployeeID === a.EmployeeID)?.FullName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{a.Category}</td>
                    <td className="py-3 px-4 mono-num text-xs">{a.SerialNo || '—'}</td>
                    <td className="py-3 px-4 mono-num text-xs">{a.HandoverDate}</td>
                    <td className={`py-3 px-4 text-xs font-semibold ${a.Status === 'مستلم' ? 'text-teal-700' : 'text-slate-500'}`}>
                      {a.Status}
                    </td>
                    <td className="py-3 px-4">
                      {a.Status === 'مستلم' ? (
                        canEdit ? (
                          <button
                            type="button"
                            onClick={() => onReturnAsset(a.AssetID)}
                            className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                          >
                            إخلاء طرف
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">قيد العهدة</span>
                        )
                      ) : (
                        <span className="text-xs text-slate-400 mono-num">{a.ReturnDate}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
