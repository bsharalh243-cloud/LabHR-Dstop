import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Download,
  Plus,
  Send,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { DebtRecord, HRDatabase, RemittanceRecord } from '../types/hr';
import { exportRowsToCsv } from '../utils/hrEngine';
import { matchesDateRange, matchesEmployeeDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface DebtsRemittancesViewProps {
  db: HRDatabase;
  onAddDebt: (record: Omit<DebtRecord, 'DebtID' | 'DebtCode'>) => void;
  onUpdateDebt: (record: DebtRecord) => void;
  onDeleteDebt: (id: number) => void;
  onAddRemittance: (record: Omit<RemittanceRecord, 'RemittanceID' | 'RemittanceCode'>) => void;
  onUpdateRemittance: (record: RemittanceRecord) => void;
  onDeleteRemittance: (id: number) => void;
}

function fmtAmount(amount: number, currency: string): string {
  const num = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  return currency ? `${num} ${currency}` : num;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function DebtsRemittancesView({
  db,
  onAddDebt,
  onUpdateDebt,
  onDeleteDebt,
  onAddRemittance,
  onUpdateRemittance,
  onDeleteRemittance,
}: DebtsRemittancesViewProps) {
  const debts = db.debts ?? [];
  const remittances = db.remittances ?? [];
  const currency = db.settings.Currency ?? '';

  const [tab, setTab] = useState<'debts' | 'remittances'>('debts');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [debtFormOpen, setDebtFormOpen] = useState(false);
  const [remFormOpen, setRemFormOpen] = useState(false);
  const [payModalDebt, setPayModalDebt] = useState<DebtRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');

  // Debt form state
  const [debtDir, setDebtDir] = useState<DebtRecord['Direction']>('لنا');
  const [partyType, setPartyType] = useState<DebtRecord['PartyType']>('موظف');
  const [debtEmpId, setDebtEmpId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [debtTotal, setDebtTotal] = useState('');
  const [debtPaid, setDebtPaid] = useState('');
  const [debtCreatedDate, setDebtCreatedDate] = useState(todayIso());
  const [debtDueDate, setDebtDueDate] = useState('');
  const [debtReason, setDebtReason] = useState('');
  const [debtNotes, setDebtNotes] = useState('');

  // Remittance form state
  const [remDir, setRemDir] = useState<RemittanceRecord['Direction']>('صادرة');
  const [remDate, setRemDate] = useState(todayIso());
  const [senderName, setSenderName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [remEmpId, setRemEmpId] = useState('');
  const [remAmount, setRemAmount] = useState('');
  const [remCurrency, setRemCurrency] = useState(currency);
  const [channel, setChannel] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [fees, setFees] = useState('');
  const [remStatus, setRemStatus] = useState<RemittanceRecord['Status']>('معلق');
  const [remNotes, setRemNotes] = useState('');

  const channels = useMemo(
    () => Array.from(new Set(remittances.map((r) => r.Channel.trim()).filter(Boolean))),
    [remittances]
  );

  const debtStats = useMemo(() => {
    const receivableRemaining = debts
      .filter((d) => d.Direction === 'لنا' && d.Status !== 'مسددة')
      .reduce((s, d) => s + Math.max(0, d.TotalAmount - d.PaidAmount), 0);
    const payableRemaining = debts
      .filter((d) => d.Direction === 'علينا' && d.Status !== 'مسددة')
      .reduce((s, d) => s + Math.max(0, d.TotalAmount - d.PaidAmount), 0);
    const outgoingRem = remittances
      .filter((r) => r.Direction === 'صادرة' && r.Status !== 'ملغي')
      .reduce((s, r) => s + (r.Amount || 0), 0);
    const incomingRem = remittances
      .filter((r) => r.Direction === 'واردة' && r.Status !== 'ملغي')
      .reduce((s, r) => s + (r.Amount || 0), 0);
    return { receivableRemaining, payableRemaining, outgoingRem, incomingRem };
  }, [debts, remittances]);

  const filteredDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debts.filter((d) => {
      if (deptFilter !== 'all') {
        if (!d.EmployeeID || !matchesEmployeeDept(db.employees, d.EmployeeID, deptFilter)) return false;
      }
      if (!matchesDateRange(d.CreatedDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return (
        d.DebtCode.toLowerCase().includes(q) ||
        d.PartyName.toLowerCase().includes(q) ||
        d.Reason.toLowerCase().includes(q) ||
        d.Status.toLowerCase().includes(q)
      );
    });
  }, [debts, db.employees, search, deptFilter, dateFrom, dateTo]);

  const filteredRemittances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return remittances.filter((r) => {
      if (deptFilter !== 'all') {
        if (!r.EmployeeID || !matchesEmployeeDept(db.employees, r.EmployeeID, deptFilter)) return false;
      }
      if (!matchesDateRange(r.RemittanceDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return (
        r.RemittanceCode.toLowerCase().includes(q) ||
        r.SenderName.toLowerCase().includes(q) ||
        r.RecipientName.toLowerCase().includes(q) ||
        r.Channel.toLowerCase().includes(q) ||
        r.ReferenceNo.toLowerCase().includes(q)
      );
    });
  }, [remittances, db.employees, search, deptFilter, dateFrom, dateTo]);

  const computeDebtStatus = (total: number, paid: number, dueDate: string): DebtRecord['Status'] => {
    if (paid >= total && total > 0) return 'مسددة';
    if (dueDate && dueDate < todayIso()) return 'متأخرة';
    if (paid > 0) return 'مسددة جزئياً';
    return 'قائمة';
  };

  const handleAddDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const totalNum = Number(debtTotal);
    const paidNum = Number(debtPaid || 0);
    if (!partyName.trim() || !Number.isFinite(totalNum) || totalNum <= 0) return;
    onAddDebt({
      Direction: debtDir,
      PartyType: partyType,
      EmployeeID: partyType === 'موظف' && debtEmpId ? Number(debtEmpId) : null,
      PartyName: partyName.trim(),
      TotalAmount: totalNum,
      PaidAmount: Math.max(0, Math.min(totalNum, paidNum)),
      CreatedDate: debtCreatedDate,
      DueDate: debtDueDate,
      Status: computeDebtStatus(totalNum, Math.max(0, Math.min(totalNum, paidNum)), debtDueDate),
      Reason: debtReason.trim(),
      Notes: debtNotes.trim(),
    });
    setDebtFormOpen(false);
    setPartyName('');
    setDebtTotal('');
    setDebtPaid('');
    setDebtDueDate('');
    setDebtReason('');
    setDebtNotes('');
    setDebtEmpId('');
  };

  const handleApplyPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalDebt) return;
    const add = Number(payAmount);
    if (!Number.isFinite(add) || add <= 0) return;
    const nextPaid = Math.min(payModalDebt.TotalAmount, payModalDebt.PaidAmount + add);
    onUpdateDebt({
      ...payModalDebt,
      PaidAmount: nextPaid,
      Status: computeDebtStatus(payModalDebt.TotalAmount, nextPaid, payModalDebt.DueDate),
    });
    setPayModalDebt(null);
    setPayAmount('');
  };

  const handleAddRemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(remAmount);
    if (!senderName.trim() || !recipientName.trim() || !Number.isFinite(amt) || amt <= 0) return;
    onAddRemittance({
      Direction: remDir,
      RemittanceDate: remDate,
      SenderName: senderName.trim(),
      RecipientName: recipientName.trim(),
      EmployeeID: remEmpId ? Number(remEmpId) : null,
      Amount: amt,
      Currency: remCurrency.trim() || currency,
      Channel: channel.trim(),
      ReferenceNo: referenceNo.trim(),
      Fees: Number(fees || 0),
      Status: remStatus,
      Notes: remNotes.trim(),
    });
    setRemFormOpen(false);
    setSenderName('');
    setRecipientName('');
    setRemEmpId('');
    setRemAmount('');
    setChannel('');
    setReferenceNo('');
    setFees('');
    setRemNotes('');
  };

  const handleExport = () => {
    if (tab === 'debts') {
      exportRowsToCsv(
        `debts-${todayIso()}.csv`,
        ['الرمز', 'الاتجاه', 'نوع الطرف', 'الطرف', 'الإجمالي', 'المسدد', 'المتبقي', 'تاريخ الإنشاء', 'الاستحقاق', 'الحالة', 'السبب'],
        filteredDebts.map((d) => [
          d.DebtCode,
          d.Direction,
          d.PartyType,
          d.PartyName,
          d.TotalAmount,
          d.PaidAmount,
          Math.max(0, d.TotalAmount - d.PaidAmount),
          d.CreatedDate,
          d.DueDate,
          d.Status,
          d.Reason,
        ])
      );
    } else {
      exportRowsToCsv(
        `remittances-${todayIso()}.csv`,
        ['الرمز', 'الاتجاه', 'التاريخ', 'المرسل', 'المستلم', 'المبلغ', 'العملة', 'الرسوم', 'القناة/البنك', 'المرجع', 'الحالة'],
        filteredRemittances.map((r) => [
          r.RemittanceCode,
          r.Direction,
          r.RemittanceDate,
          r.SenderName,
          r.RecipientName,
          r.Amount,
          r.Currency,
          r.Fees,
          r.Channel,
          r.ReferenceNo,
          r.Status,
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">المديونيات والحوالات</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            متابعة المبالغ المستحقة لنا وعلينا مع سداد جزئي وتتبع الأرصدة المتبقية، وسجل الحوالات الصادرة والواردة.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={tab === 'debts' ? filteredDebts.length === 0 : filteredRemittances.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            تصدير CSV
          </button>
          <button
            type="button"
            onClick={() => { setRemCurrency(currency); setRemFormOpen(true); }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-300 bg-teal-50 text-teal-800 text-sm font-medium hover:bg-teal-100"
          >
            <Send className="w-4 h-4" />
            تسجيل حوالة
          </button>
          <button
            type="button"
            onClick={() => setDebtFormOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            إضافة مديونية
          </button>
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">مديونيات لنا (متبقي)</p>
          <p className="text-lg font-bold text-emerald-700 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(debtStats.receivableRemaining, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">مديونيات علينا (متبقي)</p>
          <p className="text-lg font-bold text-rose-700 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(debtStats.payableRemaining, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">إجمالي الحوالات الصادرة</p>
          <p className="text-lg font-bold text-slate-900 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(debtStats.outgoingRem, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">إجمالي الحوالات الواردة</p>
          <p className="text-lg font-bold text-sky-700 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(debtStats.incomingRem, currency)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('debts')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
            tab === 'debts' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
          }`}
        >
          المديونيات ({filteredDebts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('remittances')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-semibold ${
            tab === 'remittances' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
          }`}
        >
          الحوالات ({filteredRemittances.length})
        </button>
      </div>

      {/* Filters */}
      <AdvancedFilterBar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder={tab === 'debts' ? 'بحث بالرمز، الطرف، السبب أو الحالة...' : 'بحث بالرمز، المرسل، المستلم، البنك أو المرجع...'}
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={tab === 'debts' ? filteredDebts.length : filteredRemittances.length}
        totalCount={tab === 'debts' ? debts.length : remittances.length}
        onClear={() => {
          setSearch('');
          setDeptFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
      />

      {/* Debts Tab */}
      {tab === 'debts' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {filteredDebts.length === 0 ? (
            <div className="p-12 text-center">
              <Wallet className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700">لا توجد مديونيات مسجلة حالياً</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">سجّل المبالغ المستحقة لك أو عليك وتابع السداد الكلي أو الجزئي.</p>
              <button
                type="button"
                onClick={() => setDebtFormOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
              >
                <Plus className="w-4 h-4" />
                إضافة أول مديونية
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                  <tr>
                    <th className="text-right py-3 px-4 font-semibold">الرمز</th>
                    <th className="text-right py-3 px-4 font-semibold">الاتجاه</th>
                    <th className="text-right py-3 px-4 font-semibold">الطرف</th>
                    <th className="text-right py-3 px-4 font-semibold">الإجمالي</th>
                    <th className="text-right py-3 px-4 font-semibold">المسدد</th>
                    <th className="text-right py-3 px-4 font-semibold">المتبقي</th>
                    <th className="text-right py-3 px-4 font-semibold">الاستحقاق</th>
                    <th className="text-right py-3 px-4 font-semibold">الحالة</th>
                    <th className="text-right py-3 px-4 font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDebts.map((d) => {
                    const remaining = Math.max(0, d.TotalAmount - d.PaidAmount);
                    return (
                      <tr key={d.DebtID} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-xs font-semibold text-slate-700" dir="ltr">{d.DebtCode}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-semibold ${
                            d.Direction === 'لنا' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}>
                            {d.Direction}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{d.PartyName}</div>
                          <div className="text-[11px] text-slate-400">{d.PartyType}{d.Reason ? ` · ${d.Reason}` : ''}</div>
                        </td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-slate-700" dir="ltr">{fmtAmount(d.TotalAmount, currency)}</td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-emerald-700" dir="ltr">{fmtAmount(d.PaidAmount, currency)}</td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap font-bold text-slate-900" dir="ltr">{fmtAmount(remaining, currency)}</td>
                        <td className="py-3 px-4 mono-num whitespace-nowrap text-xs text-slate-600" dir="ltr">{d.DueDate || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-medium ${
                            d.Status === 'مسددة'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : d.Status === 'متأخرة'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                            {d.Status}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            {remaining > 0 && (
                              <button
                                type="button"
                                onClick={() => { setPayModalDebt(d); setPayAmount(String(remaining)); }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100"
                              >
                                <Banknote className="w-3.5 h-3.5" />
                                سداد
                              </button>
                            )}
                            <button type="button" onClick={() => onDeleteDebt(d.DebtID)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Remittances Tab */}
      {tab === 'remittances' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {filteredRemittances.length === 0 ? (
            <div className="p-12 text-center">
              <Send className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700">لا توجد حوالات مسجلة حالياً</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">سجّل الحوالات الصادرة والواردة مع المرسل والمستلم ورقم المرجع.</p>
              <button
                type="button"
                onClick={() => { setRemCurrency(currency); setRemFormOpen(true); }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
              >
                <Plus className="w-4 h-4" />
                تسجيل أول حوالة
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                  <tr>
                    <th className="text-right py-3 px-4 font-semibold">الرمز</th>
                    <th className="text-right py-3 px-4 font-semibold">النوع</th>
                    <th className="text-right py-3 px-4 font-semibold">التاريخ</th>
                    <th className="text-right py-3 px-4 font-semibold">المرسل</th>
                    <th className="text-right py-3 px-4 font-semibold">المستلم</th>
                    <th className="text-right py-3 px-4 font-semibold">المبلغ</th>
                    <th className="text-right py-3 px-4 font-semibold">القناة / المرجع</th>
                    <th className="text-right py-3 px-4 font-semibold">الحالة</th>
                    <th className="text-right py-3 px-4 font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRemittances.map((r) => (
                    <tr key={r.RemittanceID} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 mono-num whitespace-nowrap text-xs font-semibold text-slate-700" dir="ltr">{r.RemittanceCode}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold ${
                          r.Direction === 'واردة' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}>
                          {r.Direction === 'واردة' ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                          {r.Direction}
                        </span>
                      </td>
                      <td className="py-3 px-4 mono-num whitespace-nowrap text-xs text-slate-600" dir="ltr">{r.RemittanceDate}</td>
                      <td className="py-3 px-4 text-slate-800">{r.SenderName}</td>
                      <td className="py-3 px-4 text-slate-800">{r.RecipientName}</td>
                      <td className="py-3 px-4 mono-num whitespace-nowrap font-bold text-slate-900" dir="ltr">
                        {fmtAmount(r.Amount, r.Currency || currency)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{r.Channel || '—'}</div>
                        {r.ReferenceNo && <div className="text-slate-400 mono-num" dir="ltr">{r.ReferenceNo}</div>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-medium ${
                          r.Status === 'مكتمل'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : r.Status === 'ملغي'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {r.Status}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          {r.Status === 'معلق' && (
                            <button
                              type="button"
                              title="تأكيد إتمام الحوالة"
                              onClick={() => onUpdateRemittance({ ...r, Status: 'مكتمل' })}
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          <button type="button" onClick={() => onDeleteRemittance(r.RemittanceID)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Debt Form Modal */}
      {debtFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">تسجيل مديونية جديدة</h3>
              <button type="button" onClick={() => setDebtFormOpen(false)} className="p-1 rounded-lg hover:bg-slate-200"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddDebtSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اتجاه المديونية</label>
                  <select value={debtDir} onChange={(e) => setDebtDir(e.target.value as DebtRecord['Direction'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="لنا">لنا (مستحق للجهة)</option>
                    <option value="علينا">علينا (التزام مستحق)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">نوع الطرف</label>
                  <select value={partyType} onChange={(e) => setPartyType(e.target.value as DebtRecord['PartyType'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="موظف">موظف</option>
                    <option value="مورد">مورد</option>
                    <option value="جهة">جهة</option>
                    <option value="شخص">شخص</option>
                  </select>
                </div>
                {partyType === 'موظف' && db.employees.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">اختيار موظف</label>
                    <select
                      value={debtEmpId}
                      onChange={(e) => {
                        setDebtEmpId(e.target.value);
                        const emp = db.employees.find((x) => x.EmployeeID === Number(e.target.value));
                        if (emp) setPartyName(emp.FullName);
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">— اختر موظفاً —</option>
                      {db.employees.map((e) => <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName}</option>)}
                    </select>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اسم الطرف</label>
                  <input type="text" required value={partyName} onChange={(e) => setPartyName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المبلغ الإجمالي</label>
                  <input type="number" step="any" min="0.01" required value={debtTotal} onChange={(e) => setDebtTotal(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المدفوع مسبقاً (اختياري)</label>
                  <input type="number" step="any" min="0" value={debtPaid} onChange={(e) => setDebtPaid(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ التسجيل</label>
                  <input type="date" required value={debtCreatedDate} onChange={(e) => setDebtCreatedDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ الاستحقاق (اختياري)</label>
                  <input type="date" value={debtDueDate} onChange={(e) => setDebtDueDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">السبب / البيان</label>
                  <input type="text" value={debtReason} onChange={(e) => setDebtReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظات</label>
                  <textarea rows={2} value={debtNotes} onChange={(e) => setDebtNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setDebtFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700">إلغاء</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800">حفظ المديونية</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remittance Form Modal */}
      {remFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">تسجيل حوالة مالية</h3>
              <button type="button" onClick={() => setRemFormOpen(false)} className="p-1 rounded-lg hover:bg-slate-200"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddRemSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">نوع الحوالة</label>
                  <select value={remDir} onChange={(e) => setRemDir(e.target.value as RemittanceRecord['Direction'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="صادرة">صادرة (تحويل من المعمل)</option>
                    <option value="واردة">واردة (استلام للمعمل)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">التاريخ</label>
                  <input type="date" required value={remDate} onChange={(e) => setRemDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المرسل</label>
                  <input type="text" required value={senderName} onChange={(e) => setSenderName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المستلم</label>
                  <input type="text" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المبلغ</label>
                  <input type="number" step="any" min="0.01" required value={remAmount} onChange={(e) => setRemAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">العملة</label>
                  <input type="text" value={remCurrency} onChange={(e) => setRemCurrency(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">القناة / البنك / الصراف</label>
                  <input type="text" list="rem-channels" value={channel} onChange={(e) => setChannel(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  <datalist id="rem-channels">
                    {channels.map((c) => <option key={c} value={c} />)}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم المرجع / الإشعار</label>
                  <input type="text" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الرسوم / العمولة</label>
                  <input type="number" step="any" min="0" value={fees} onChange={(e) => setFees(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الحالة</label>
                  <select value={remStatus} onChange={(e) => setRemStatus(e.target.value as RemittanceRecord['Status'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="معلق">معلق</option>
                    <option value="مكتمل">مكتمل</option>
                    <option value="ملغي">ملغي</option>
                  </select>
                </div>
                {db.employees.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ربط بموظف (اختياري)</label>
                    <select value={remEmpId} onChange={(e) => setRemEmpId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                      <option value="">— غير مرتبط بموظف —</option>
                      {db.employees.map((e) => <option key={e.EmployeeID} value={e.EmployeeID}>{e.FullName}</option>)}
                    </select>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظات</label>
                  <textarea rows={2} value={remNotes} onChange={(e) => setRemNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setRemFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700">إلغاء</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800">حفظ الحوالة</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Debt Payment Modal */}
      {payModalDebt && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">تسجيل دفعة سداد — {payModalDebt.DebtCode}</h3>
              <button type="button" onClick={() => setPayModalDebt(null)} className="p-1 rounded-lg hover:bg-slate-200"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleApplyPayment} className="p-5 space-y-4">
              <div className="text-sm text-slate-600">
                الطرف: <strong className="text-slate-900">{payModalDebt.PartyName}</strong><br />
                المتبقي حالياً: <strong className="mono-num text-slate-900" dir="ltr">{fmtAmount(Math.max(0, payModalDebt.TotalAmount - payModalDebt.PaidAmount), currency)}</strong>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">مبلغ الدفعة</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  max={Math.max(0.01, payModalDebt.TotalAmount - payModalDebt.PaidAmount)}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num"
                  dir="ltr"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setPayModalDebt(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700">إلغاء</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800">تأكيد السداد</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
