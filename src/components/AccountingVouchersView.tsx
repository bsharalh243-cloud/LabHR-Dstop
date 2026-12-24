import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Scale,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Account,
  AccountNature,
  AccountType,
  JournalEntry,
  JournalLine,
  PaymentMethod,
  Voucher,
  VoucherKind,
} from '../types/erp';
import type { HRDatabase } from '../types/hr';
import {
  computeAccountBalance,
  computeAccountLedger,
  computeFinancialStatements,
  computeJournalTotals,
  computeTrialBalance,
} from '../utils/erpEngine';
import { matchesDateRange } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

type AccountingTab = 'coa' | 'journals' | 'vouchers' | 'trial' | 'statements';

interface AccountingVouchersViewProps {
  db: HRDatabase;
  canCreate?: boolean;
  canApprove?: boolean;
  canDelete?: boolean;
  onAddAccount: (acc: Omit<Account, 'AccountID'>) => void;
  onToggleAccountStatus: (accountId: number) => void;
  onAddJournalEntry: (entry: Omit<JournalEntry, 'JournalID' | 'JournalNo'>, postImmediately: boolean) => void;
  onPostJournalEntry: (journalId: number) => void;
  onReverseJournalEntry: (journalId: number) => void;
  onDeleteDraftJournal: (journalId: number) => void;
  onPostPayrollToJournal: () => void;
  onAddVoucher: (v: Omit<Voucher, 'VoucherID' | 'VoucherNo'>) => void;
  onPostVoucher: (voucherId: number) => void;
  onCancelVoucher: (voucherId: number) => void;
  onNotify?: (type: 'success' | 'info' | 'error', text: string) => void;
}

const fmt = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function AccountingVouchersView({
  db,
  canCreate = true,
  canApprove = true,
  canDelete = true,
  onAddAccount,
  onToggleAccountStatus,
  onAddJournalEntry,
  onPostJournalEntry,
  onReverseJournalEntry,
  onDeleteDraftJournal,
  onPostPayrollToJournal,
  onAddVoucher,
  onPostVoucher,
  onCancelVoucher,
  onNotify,
}: AccountingVouchersViewProps) {
  const [tab, setTab] = useState<AccountingTab>('coa');
  const [showAccForm, setShowAccForm] = useState(false);
  const [showJeForm, setShowJeForm] = useState(false);
  const [showVoucherForm, setShowVoucherForm] = useState(false);
  const [printVoucher, setPrintVoucher] = useState<Voucher | null>(null);
  const [voucherFilter, setVoucherFilter] = useState<'all' | VoucherKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const accounts = useMemo(() => db.accounts ?? [], [db.accounts]);
  const journals = useMemo(() => db.journalEntries ?? [], [db.journalEntries]);
  const vouchers = useMemo(() => db.vouchers ?? [], [db.vouchers]);
  const projects = db.projects ?? [];
  const postableAccounts = useMemo(
    () => accounts.filter((a) => a.IsPostable && a.Status === 'نشط').sort((a, b) => a.AccountCode.localeCompare(b.AccountCode)),
    [accounts]
  );

  const [ledgerAccountId, setLedgerAccountId] = useState<number>(
    () => postableAccounts.find((a) => a.AccountCode === '1120')?.AccountID ?? postableAccounts[0]?.AccountID ?? 1
  );

  const trialBalance = useMemo(() => computeTrialBalance(accounts, journals), [accounts, journals]);
  const statements = useMemo(() => computeFinancialStatements(accounts, journals), [accounts, journals]);
  const selectedLedgerAccount = accounts.find((a) => a.AccountID === ledgerAccountId) ?? postableAccounts[0];
  const ledgerData = useMemo(
    () => (selectedLedgerAccount ? computeAccountLedger(selectedLedgerAccount, journals) : null),
    [selectedLedgerAccount, journals]
  );

  // Add account state
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accParentId, setAccParentId] = useState('');
  const [accType, setAccType] = useState<AccountType>('مصروفات');
  const [accNature, setAccNature] = useState<AccountNature>('مدين');
  const [accPostable, setAccPostable] = useState(true);
  const [accOpening, setAccOpening] = useState('0');
  const [accNotes, setAccNotes] = useState('');

  // Journal entry builder state
  const todayIso = new Date().toISOString().slice(0, 10);
  const [jeDate, setJeDate] = useState(todayIso);
  const [jeDesc, setJeDesc] = useState('');
  const [jeRef, setJeRef] = useState('');
  const [jeLines, setJeLines] = useState<Array<{ accountId: string; debit: string; credit: string; costCenter: string; projectId: string; memo: string }>>([
    { accountId: String(postableAccounts[0]?.AccountID ?? 3), debit: '', credit: '', costCenter: 'الإدارة العامة', projectId: '', memo: '' },
    { accountId: String(postableAccounts[1]?.AccountID ?? 4), debit: '', credit: '', costCenter: 'الإدارة العامة', projectId: '', memo: '' },
  ]);

  // Voucher state
  const [vKind, setVKind] = useState<VoucherKind>('صرف');
  const [vDate, setVDate] = useState(todayIso);
  const [vParty, setVParty] = useState('');
  const [vAmount, setVAmount] = useState('');
  const [vMethod, setVMethod] = useState<PaymentMethod>('تحويل بنكي');
  const [vCashAccId, setVCashAccId] = useState(
    String(postableAccounts.find((a) => a.AccountCode === '1120')?.AccountID ?? postableAccounts[0]?.AccountID ?? 4)
  );
  const [vOffsetAccId, setVOffsetAccId] = useState(
    String(postableAccounts.find((a) => a.AccountCode === '5310')?.AccountID ?? postableAccounts[1]?.AccountID ?? 24)
  );
  const [vProjectId, setVProjectId] = useState('');
  const [vRef, setVRef] = useState('');
  const [vDesc, setVDesc] = useState('');

  const jeDraftTotals = useMemo(
    () =>
      computeJournalTotals(
        jeLines.map((l) => ({ Debit: Number(l.debit) || 0, Credit: Number(l.credit) || 0 }))
      ),
    [jeLines]
  );

  const visibleJournals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journals.filter((je) => {
      if (!matchesDateRange(je.JournalDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return je.JournalNo.toLowerCase().includes(q) || je.Description.toLowerCase().includes(q) || je.EntryType.toLowerCase().includes(q) || je.Status.toLowerCase().includes(q);
    });
  }, [journals, searchQuery, dateFrom, dateTo]);

  const visibleVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (voucherFilter !== 'all' && v.VoucherKind !== voucherFilter) return false;
      if (!matchesDateRange(v.VoucherDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return v.VoucherNo.toLowerCase().includes(q) || v.Counterparty.toLowerCase().includes(q) || v.Description.toLowerCase().includes(q) || v.Status.toLowerCase().includes(q);
    });
  }, [vouchers, voucherFilter, searchQuery, dateFrom, dateTo]);

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accCode.trim() || !accName.trim()) return;
    const parent = accParentId ? accounts.find((a) => a.AccountID === Number(accParentId)) : null;
    onAddAccount({
      AccountCode: accCode.trim(),
      AccountName: accName.trim(),
      ParentAccountID: parent ? parent.AccountID : null,
      AccountType: accType,
      AccountNature: accNature,
      Level: parent ? parent.Level + 1 : 1,
      IsPostable: accPostable,
      OpeningBalance: Number(accOpening) || 0,
      Status: 'نشط',
      Notes: accNotes.trim(),
    });
    setAccCode('');
    setAccName('');
    setAccOpening('0');
    setAccNotes('');
    setShowAccForm(false);
  };

  const handleSaveJournal = (postNow: boolean) => {
    const builtLines: JournalLine[] = jeLines
      .filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
      .map((l, idx) => ({
        JournalDetailID: Date.now() + idx,
        JournalID: 0,
        AccountID: Number(l.accountId),
        CostCenter: l.costCenter || 'الإدارة العامة',
        ProjectID: l.projectId ? Number(l.projectId) : null,
        Debit: Number(l.debit) || 0,
        Credit: Number(l.credit) || 0,
        Memo: l.memo.trim() || jeDesc.trim(),
      }));

    if (builtLines.length < 2) {
      onNotify?.('error', 'يجب إدخال سطرين على الأقل (مدين ودائن) بمبالغ موجبة.');
      return;
    }
    const totals = computeJournalTotals(builtLines);
    if (postNow && !totals.isBalanced) {
      onNotify?.('error', `لا يمكن ترحيل قيد غير متوازن (الفرق: ${fmt(totals.difference)}).`);
      return;
    }

    onAddJournalEntry(
      {
        JournalDate: jeDate,
        EntryType: 'يدوي',
        SourceModule: 'المحاسبة العامة',
        ReferenceNo: jeRef.trim() || 'MANUAL',
        Description: jeDesc.trim() || 'قيد يومي مزدوج',
        Status: 'مسودة',
        CreatedBy: '',
        ApprovedBy: '',
        PostedAt: '',
        lines: builtLines,
      },
      postNow
    );
    setJeDesc('');
    setJeRef('');
    setShowJeForm(false);
  };

  const handleSaveVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(vAmount) || 0;
    if (!vParty.trim() || amount <= 0) {
      onNotify?.('error', 'يرجى إدخال اسم الجهة ومبلغ صحيح أكبر من صفر.');
      return;
    }
    onAddVoucher({
      VoucherKind: vKind,
      VoucherDate: vDate,
      Counterparty: vParty.trim(),
      Amount: amount,
      Currency: db.settings.Currency,
      PaymentMethod: vMethod,
      CashAccountID: Number(vCashAccId),
      OffsetAccountID: Number(vOffsetAccId),
      ProjectID: vProjectId ? Number(vProjectId) : null,
      CostCenter: 'الإدارة العامة',
      SupportingRef: vRef.trim(),
      Description: vDesc.trim() || `سند ${vKind} — ${vParty.trim()}`,
      Status: 'مسودة',
      CreatedBy: '',
      ApprovedBy: '',
      PostedJournalID: null,
      Notes: '',
    });
    setVParty('');
    setVAmount('');
    setVRef('');
    setVDesc('');
    setShowVoucherForm(false);
  };

  const exportTrialBalanceExcel = () => {
    const wb = XLSX.utils.book_new();
    const headers = ['رقم الحساب', 'اسم الحساب', 'النوع', 'الطبيعة', 'مدين', 'دائن'];
    const data = trialBalance.rows.map((r) => [
      r.accountCode,
      r.accountName,
      r.accountType,
      r.nature,
      r.debitBalance,
      r.creditBalance,
    ]);
    data.push(['', 'الإجمالي', '', '', trialBalance.totalDebit, trialBalance.totalCredit]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
    ws['!views'] = [{ rightToLeft: true }];
    ws['!cols'] = [{ wch: 14 }, { wch: 34 }, { wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, ws, 'ميزان_المراجعة');
    XLSX.writeFile(wb, `LabHR_Trial_Balance_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onNotify?.('success', 'تم تصدير ميزان المراجعة بصيغة Excel بنجاح.');
  };

  const accNameById = (id: number) => {
    const a = accounts.find((x) => x.AccountID === id);
    return a ? `${a.AccountCode} — ${a.AccountName}` : `#${id}`;
  };

  const draftJournalsCount = journals.filter((j) => j.Status === 'مسودة').length;
  const draftVouchersCount = vouchers.filter((v) => v.Status === 'مسودة').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              المحاسبة العامة والسندات المالية
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              الأقسام 15–16: دليل الحسابات الشجري، القيود اليومية المزدوجة، سندات القبض والصرف والتسوية، وميزان المراجعة والقوائم المالية.
            </p>
          </div>
          {canApprove && (
            <button
              type="button"
              onClick={onPostPayrollToJournal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-indigo-700 hover:bg-indigo-800 text-white rounded-md whitespace-nowrap self-start sm:self-auto"
            >
              <ArrowLeftRight className="w-4 h-4" />
              ترحيل مسير الرواتب ({db.settings.ActivePayrollMonth}) إلى قيد يومي
            </button>
          )}
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-xs text-slate-500 font-medium">إجمالي الأصول</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
              {fmt(statements.totalAssets)} <span className="text-xs font-normal text-slate-500">{db.settings.Currency}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{accounts.length} حساباً في الدليل</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-xs text-slate-500 font-medium">الالتزامات + الملكية + الدخل</div>
            <div className="text-xl font-bold text-teal-800 tabular-nums mt-1">
              {fmt(statements.totalLiabilities + statements.totalEquity + statements.netIncome)} <span className="text-xs font-normal text-slate-500">{db.settings.Currency}</span>
            </div>
            <div className={`text-[11px] mt-0.5 font-semibold ${statements.balanceSheetBalanced ? 'text-emerald-700' : 'text-red-700'}`}>
              {statements.balanceSheetBalanced ? 'الميزانية متوازنة بدقة (= الأصول)' : 'فرق في توازن الميزانية'}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-xs text-slate-500 font-medium">صافي الربح / الدخل</div>
            <div className={`text-xl font-bold tabular-nums mt-1 ${statements.netIncome >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
              {fmt(statements.netIncome)} <span className="text-xs font-normal text-slate-500">{db.settings.Currency}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              إيرادات {fmt(statements.totalRevenue)} − مصروفات {fmt(statements.totalExpenses)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-xs text-slate-500 font-medium">مسودات بانتظار الترحيل</div>
            <div className="text-xl font-bold text-amber-700 tabular-nums mt-1">
              {draftJournalsCount + draftVouchersCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {draftJournalsCount} قيود · {draftVouchersCount} سندات مالية
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
          {(
            [
              { id: 'coa', label: `دليل الحسابات (${accounts.length})`, icon: BookOpen },
              { id: 'journals', label: `القيود اليومية (${journals.length})`, icon: ArrowLeftRight },
              { id: 'vouchers', label: `السندات المالية (${vouchers.length})`, icon: Wallet },
              { id: 'trial', label: 'ميزان المراجعة', icon: Scale },
              { id: 'statements', label: 'كشف الحساب والقوائم', icon: FileSpreadsheet },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap ${
                  tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Chart of Accounts */}
      {tab === 'coa' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs text-slate-600">
              الأرصدة تُحسب ديناميكياً من الرصيد الافتتاحي + القيود المرحّلة فقط.
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowAccForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                <Plus className="w-4 h-4" />
                حساب جديد
              </button>
            )}
          </div>

          {showAccForm && (
            <form onSubmit={handleSaveAccount} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="text-xs font-medium text-slate-700">
                  رقم الحساب
                  <input required value={accCode} onChange={(e) => setAccCode(e.target.value)} placeholder="5320" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  اسم الحساب
                  <input required value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="مصروف إيجارات" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الحساب الأب
                  <select value={accParentId} onChange={(e) => setAccParentId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">حساب رئيسي (بدون أب)</option>
                    {accounts.filter((a) => !a.IsPostable).map((a) => (
                      <option key={a.AccountID} value={a.AccountID}>
                        {a.AccountCode} — {a.AccountName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  نوع الحساب
                  <select
                    value={accType}
                    onChange={(e) => {
                      const next = e.target.value as AccountType;
                      setAccType(next);
                      setAccNature(next === 'أصول' || next === 'مصروفات' ? 'مدين' : 'دائن');
                    }}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {(['أصول', 'خصوم', 'حقوق ملكية', 'إيرادات', 'مصروفات'] as AccountType[]).map((tp) => (
                      <option key={tp} value={tp}>{tp}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الرصيد الافتتاحي
                  <input type="number" step="0.01" value={accOpening} onChange={(e) => setAccOpening(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
                </label>
                <label className="text-xs font-medium text-slate-700 flex items-center gap-2 pt-5">
                  <input type="checkbox" checked={accPostable} onChange={(e) => setAccPostable(e.target.checked)} className="accent-teal-700 w-4 h-4" />
                  قابل للترحيل المباشر (حساب فرعي)
                </label>
                <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                  ملاحظات
                  <input value={accNotes} onChange={(e) => setAccNotes(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAccForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">إلغاء</button>
                <button type="submit" className="px-4 py-2 text-xs font-bold bg-teal-700 text-white rounded-md">حفظ الحساب</button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">رقم الحساب</th>
                    <th className="py-3 px-4">اسم الحساب</th>
                    <th className="py-3 px-4">النوع</th>
                    <th className="py-3 px-4">الطبيعة</th>
                    <th className="py-3 px-4 text-center">التصنيف</th>
                    <th className="py-3 px-4 text-left">الرصيد الافتتاحي</th>
                    <th className="py-3 px-4 text-left">الرصيد الحالي</th>
                    <th className="py-3 px-4 text-center">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...accounts]
                    .sort((a, b) => a.AccountCode.localeCompare(b.AccountCode))
                    .map((acc) => {
                      const bal = acc.IsPostable ? computeAccountBalance(acc, journals) : 0;
                      const indentCls = acc.Level === 1 ? '' : acc.Level === 2 ? 'pr-8' : 'pr-12';
                      return (
                        <tr key={acc.AccountID} className={acc.IsPostable ? 'hover:bg-slate-50' : 'bg-slate-50/70 font-bold'}>
                          <td className="py-2.5 px-4 mono-num text-xs font-semibold text-slate-700">{acc.AccountCode}</td>
                          <td className={`py-2.5 px-4 ${indentCls} text-slate-900`}>{acc.AccountName}</td>
                          <td className="py-2.5 px-4 text-xs text-slate-600">{acc.AccountType}</td>
                          <td className="py-2.5 px-4 text-xs text-slate-600">{acc.AccountNature}</td>
                          <td className="py-2.5 px-4 text-center text-[11px]">
                            {acc.IsPostable ? (
                              <span className="text-teal-700 font-medium">فرعي قابل للترحيل</span>
                            ) : (
                              <span className="text-slate-500">رئيسي تجميعي</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-left mono-num text-xs text-slate-600">
                            {acc.IsPostable ? fmt(acc.OpeningBalance) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-left mono-num text-xs font-bold text-slate-900">
                            {acc.IsPostable ? fmt(bal) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => onToggleAccountStatus(acc.AccountID)}
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                                acc.Status === 'نشط'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-300'
                              }`}
                            >
                              {acc.Status}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Double-Entry Journal Entries */}
      {tab === 'journals' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs text-slate-600">
              يُشترط تساوي إجمالي المدين والدائن قبل الترحيل؛ وتعديل القيد المرحّل يتم بقيد عكسي موثق فقط.
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowJeForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                <Plus className="w-4 h-4" />
                قيد يومي جديد
              </button>
            )}
          </div>

          {showJeForm && (
            <div className="bg-white border border-teal-200 rounded-lg p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="text-xs font-medium text-slate-700">
                  التاريخ
                  <input type="date" value={jeDate} onChange={(e) => setJeDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المرجع
                  <input value={jeRef} onChange={(e) => setJeRef(e.target.value)} placeholder="مثال: INV-2026-99" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  البيان الرئيسي
                  <input value={jeDesc} onChange={(e) => setJeDesc(e.target.value)} placeholder="شرح مختصر للقيد المحاسبي..." className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full min-w-[780px] text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 px-2">الحساب</th>
                      <th className="py-2 px-2 w-28">مدين</th>
                      <th className="py-2 px-2 w-28">دائن</th>
                      <th className="py-2 px-2 w-36">المشروع</th>
                      <th className="py-2 px-2">البيان التفصيلي</th>
                      <th className="py-2 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {jeLines.map((ln, idx) => (
                      <tr key={idx}>
                        <td className="p-1.5">
                          <select
                            value={ln.accountId}
                            onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, accountId: e.target.value } : x)))}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          >
                            {postableAccounts.map((a) => (
                              <option key={a.AccountID} value={a.AccountID}>
                                {a.AccountCode} — {a.AccountName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={ln.debit}
                            onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, debit: e.target.value, credit: e.target.value ? '' : x.credit } : x)))}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded mono-num"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={ln.credit}
                            onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, credit: e.target.value, debit: e.target.value ? '' : x.debit } : x)))}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded mono-num"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={ln.projectId}
                            onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, projectId: e.target.value } : x)))}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          >
                            <option value="">عام</option>
                            {projects.map((p) => (
                              <option key={p.ProjectID} value={p.ProjectID}>{p.ProjectName}</option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            value={ln.memo}
                            onChange={(e) => setJeLines((prev) => prev.map((x, i) => (i === idx ? { ...x, memo: e.target.value } : x)))}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          {jeLines.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setJeLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-slate-400 hover:text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-3 flex-wrap text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setJeLines((prev) => [
                        ...prev,
                        { accountId: String(postableAccounts[0]?.AccountID ?? 3), debit: '', credit: '', costCenter: 'الإدارة العامة', projectId: '', memo: '' },
                      ])
                    }
                    className="px-3 py-1.5 border border-slate-300 rounded hover:bg-slate-50"
                  >
                    + إضافة سطر
                  </button>
                  <span className="mono-num">المدين: <strong>{fmt(jeDraftTotals.totalDebit)}</strong></span>
                  <span className="mono-num">الدائن: <strong>{fmt(jeDraftTotals.totalCredit)}</strong></span>
                  <span className={`font-bold ${jeDraftTotals.isBalanced ? 'text-emerald-700' : 'text-red-700'}`}>
                    {jeDraftTotals.isBalanced ? 'متوازن ✓' : `الفرق: ${fmt(jeDraftTotals.difference)}`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setShowJeForm(false)} className="px-3 py-2 text-xs border border-slate-300 rounded-md">إلغاء</button>
                  <button type="button" onClick={() => handleSaveJournal(false)} className="px-3.5 py-2 text-xs font-semibold border border-teal-700 text-teal-800 rounded-md hover:bg-teal-50">حفظ كمسودة</button>
                  {canApprove && (
                    <button type="button" onClick={() => handleSaveJournal(true)} disabled={!jeDraftTotals.isBalanced} className="px-4 py-2 text-xs font-bold bg-teal-700 disabled:bg-slate-300 text-white rounded-md">
                      حفظ وترحيل
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <AdvancedFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="بحث برقم القيد، البيان، النوع أو الحالة..."
            dateFrom={dateFrom}
            onDateFromChange={setDateFrom}
            dateTo={dateTo}
            onDateToChange={setDateTo}
            resultCount={visibleJournals.length}
            totalCount={journals.length}
            onClear={() => {
              setSearchQuery('');
              setDateFrom('');
              setDateTo('');
            }}
          />

          <div className="space-y-3">
            {visibleJournals.map((je) => {
              const totals = computeJournalTotals(je.lines);
              return (
                <div key={je.JournalID} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span dir="ltr" className="mono-num text-xs font-bold text-slate-900">{je.JournalNo}</span>
                      <span dir="ltr" className="mono-num text-xs text-slate-500">{je.JournalDate}</span>
                      <span className="text-xs font-semibold text-indigo-800">{je.EntryType}</span>
                      <span className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                        je.Status === 'مرحّل'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : je.Status === 'معكوس'
                            ? 'bg-slate-100 text-slate-600 border-slate-300'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>
                        {je.Status}
                      </span>
                      <span className="text-xs text-slate-700 font-medium">{je.Description}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {canApprove && je.Status === 'مسودة' && (
                        <button
                          type="button"
                          onClick={() => onPostJournalEntry(je.JournalID)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-emerald-700 text-white rounded hover:bg-emerald-800"
                        >
                          <Check className="w-3 h-3" /> ترحيل
                        </button>
                      )}
                      {canApprove && je.Status === 'مرحّل' && je.EntryType !== 'عكسي' && (
                        <button
                          type="button"
                          onClick={() => onReverseJournalEntry(je.JournalID)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 text-slate-700 rounded hover:bg-amber-50 hover:text-amber-800"
                        >
                          <RotateCcw className="w-3 h-3" /> قيد عكسي
                        </button>
                      )}
                      {canDelete && je.Status === 'مسودة' && (
                        <button
                          type="button"
                          onClick={() => onDeleteDraftJournal(je.JournalID)}
                          className="p-1 text-slate-400 hover:text-red-700 rounded"
                          aria-label={`حذف مسودة القيد ${je.JournalNo}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-xs text-right">
                      <tbody className="divide-y divide-slate-100">
                        {je.lines.map((ln) => (
                          <tr key={ln.JournalDetailID}>
                            <td className="py-2 px-4 font-medium text-slate-800">{accNameById(ln.AccountID)}</td>
                            <td className="py-2 px-4 text-slate-500">{ln.Memo}</td>
                            <td className="py-2 px-4 text-left mono-num w-32 text-emerald-800 font-semibold">
                              {ln.Debit > 0 ? fmt(ln.Debit) : '—'}
                            </td>
                            <td className="py-2 px-4 text-left mono-num w-32 text-indigo-800 font-semibold">
                              {ln.Credit > 0 ? fmt(ln.Credit) : '—'}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50/70 font-bold text-slate-900">
                          <td className="py-2 px-4" colSpan={2}>الإجمالي (المراجع: {je.ApprovedBy || 'لم يُعتمد بعد'})</td>
                          <td className="py-2 px-4 text-left mono-num">{fmt(totals.totalDebit)}</td>
                          <td className="py-2 px-4 text-left mono-num">{fmt(totals.totalCredit)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Financial Vouchers */}
      {tab === 'vouchers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5">
              {(['all', 'قبض', 'صرف', 'تسوية'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setVoucherFilter(k)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded border ${
                    voucherFilter === k
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {k === 'all' ? `الكل (${vouchers.length})` : `سندات ${k}`}
                </button>
              ))}
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowVoucherForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                <Plus className="w-4 h-4" />
                سند مالي جديد
              </button>
            )}
          </div>

          {showVoucherForm && (
            <form onSubmit={handleSaveVoucher} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="text-xs font-medium text-slate-700">
                  نوع السند
                  <select value={vKind} onChange={(e) => setVKind(e.target.value as VoucherKind)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="قبض">سند قبض</option>
                    <option value="صرف">سند صرف</option>
                    <option value="تسوية">سند تسوية</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  التاريخ
                  <input type="date" value={vDate} onChange={(e) => setVDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المستلم من / المستفيد
                  <input required value={vParty} onChange={(e) => setVParty(e.target.value)} placeholder="اسم العميل أو المورد" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المبلغ ({db.settings.Currency})
                  <input required type="number" step="0.01" min="0.01" value={vAmount} onChange={(e) => setVAmount(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الصندوق / البنك
                  <select value={vCashAccId} onChange={(e) => setVCashAccId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    {postableAccounts.map((a) => (
                      <option key={a.AccountID} value={a.AccountID}>{a.AccountCode} — {a.AccountName}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الحساب المقابل
                  <select value={vOffsetAccId} onChange={(e) => setVOffsetAccId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    {postableAccounts.map((a) => (
                      <option key={a.AccountID} value={a.AccountID}>{a.AccountCode} — {a.AccountName}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  طريقة الدفع
                  <select value={vMethod} onChange={(e) => setVMethod(e.target.value as PaymentMethod)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="تحويل بنكي">تحويل بنكي</option>
                    <option value="نقدي">نقدي</option>
                    <option value="شيك">شيك</option>
                    <option value="بطاقة">بطاقة</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المشروع
                  <select value={vProjectId} onChange={(e) => setVProjectId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">عام</option>
                    {projects.map((p) => (
                      <option key={p.ProjectID} value={p.ProjectID}>{p.ProjectName}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  مرجع المستند المؤيد
                  <input value={vRef} onChange={(e) => setVRef(e.target.value)} placeholder="رقم الفاتورة أو العقد" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700 lg:col-span-3">
                  البيان
                  <input value={vDesc} onChange={(e) => setVDesc(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowVoucherForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">إلغاء</button>
                <button type="submit" className="px-4 py-2 text-xs font-bold bg-teal-700 text-white rounded-md">حفظ السند (مسودة)</button>
              </div>
            </form>
          )}

          <AdvancedFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="بحث برقم السند، الجهة، البيان أو الحالة..."
            dateFrom={dateFrom}
            onDateFromChange={setDateFrom}
            dateTo={dateTo}
            onDateToChange={setDateTo}
            resultCount={visibleVouchers.length}
            totalCount={vouchers.length}
            onClear={() => {
              setSearchQuery('');
              setDateFrom('');
              setDateTo('');
            }}
          />

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[940px] text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">رقم السند</th>
                    <th className="py-3 px-4">النوع</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">الجهة / المستفيد</th>
                    <th className="py-3 px-4">البيان والحسابات</th>
                    <th className="py-3 px-4 text-left">المبلغ</th>
                    <th className="py-3 px-4 text-center">الحالة</th>
                    <th className="py-3 px-4">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleVouchers.map((v) => (
                    <tr key={v.VoucherID} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span dir="ltr" className="mono-num text-xs font-bold text-slate-800">{v.VoucherNo}</span>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-indigo-800 whitespace-nowrap">سند {v.VoucherKind}</td>
                      <td className="py-3 px-4 mono-num text-xs text-slate-600 whitespace-nowrap">{v.VoucherDate}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{v.Counterparty}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{v.Description}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {v.PaymentMethod} · {accNameById(v.CashAccountID)} ↔ {accNameById(v.OffsetAccountID)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-left text-xs font-bold text-slate-900 whitespace-nowrap">
                        <span dir="ltr" className="mono-num">{fmt(v.Amount)}</span> <span className="text-[11px] font-normal text-slate-500">{v.Currency}</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                          v.Status === 'مرحّل'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : v.Status === 'ملغي'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}>
                          {v.Status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {canApprove && v.Status === 'مسودة' && (
                            <button
                              type="button"
                              onClick={() => onPostVoucher(v.VoucherID)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-emerald-700 text-white rounded hover:bg-emerald-800"
                            >
                              <Check className="w-3 h-3" /> ترحيل وقيد
                            </button>
                          )}
                          {canApprove && v.Status === 'مسودة' && (
                            <button
                              type="button"
                              onClick={() => onCancelVoucher(v.VoucherID)}
                              className="px-2 py-1 text-xs border border-slate-300 text-red-700 rounded hover:bg-red-50"
                            >
                              إلغاء
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPrintVoucher(v)}
                            className="p-1.5 border border-slate-200 text-slate-600 rounded hover:bg-slate-100"
                            title="طباعة السند"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Trial Balance */}
      {tab === 'trial' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded border ${
              trialBalance.isBalanced
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}>
              <CheckCircle2 className="w-4 h-4" />
              {trialBalance.isBalanced
                ? `ميزان المراجعة متوازن تماماً (المدين = الدائن = ${fmt(trialBalance.totalDebit)} ${db.settings.Currency})`
                : `يوجد فرق في ميزان المراجعة: ${fmt(Math.abs(trialBalance.totalDebit - trialBalance.totalCredit))}`}
            </div>
            <button
              type="button"
              onClick={exportTrialBalanceExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md"
            >
              <FileSpreadsheet className="w-4 h-4" />
              تصدير ميزان المراجعة Excel
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">رقم الحساب</th>
                    <th className="py-3 px-4">اسم الحساب</th>
                    <th className="py-3 px-4">التصنيف</th>
                    <th className="py-3 px-4 text-left">أرصدة مدينة</th>
                    <th className="py-3 px-4 text-left">أرصدة دائنة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trialBalance.rows.map((r) => (
                    <tr key={r.accountId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 mono-num text-xs font-semibold text-slate-700">{r.accountCode}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{r.accountName}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{r.accountType}</td>
                      <td className="py-2.5 px-4 text-left mono-num text-xs font-semibold text-emerald-800">
                        {r.debitBalance > 0 ? fmt(r.debitBalance) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-left mono-num text-xs font-semibold text-indigo-800">
                        {r.creditBalance > 0 ? fmt(r.creditBalance) : '—'}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-900 text-white font-bold">
                    <td className="py-3 px-4" colSpan={3}>الإجمالي العام لميزان المراجعة</td>
                    <td className="py-3 px-4 text-left mono-num">{fmt(trialBalance.totalDebit)}</td>
                    <td className="py-3 px-4 text-left mono-num">{fmt(trialBalance.totalCredit)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Account Ledger & Financial Statements */}
      {tab === 'statements' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">قائمة الدخل (الأرباح والخسائر)</h3>
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-emerald-800">الإيرادات</div>
                {statements.revenueByAccount.map((r) => (
                  <div key={r.code} className="flex justify-between pr-3">
                    <span>{r.code} — {r.name}</span>
                    <span className="mono-num">{fmt(r.balance)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold border-t border-slate-100 pt-1">
                  <span>إجمالي الإيرادات</span>
                  <span className="mono-num text-emerald-800">{fmt(statements.totalRevenue)}</span>
                </div>
                <div className="font-bold text-red-700 pt-2">المصروفات</div>
                {statements.expensesByAccount.map((e) => (
                  <div key={e.code} className="flex justify-between pr-3">
                    <span>{e.code} — {e.name}</span>
                    <span className="mono-num">{fmt(e.balance)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold border-t border-slate-100 pt-1">
                  <span>إجمالي المصروفات</span>
                  <span className="mono-num text-red-700">{fmt(statements.totalExpenses)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold border-t-2 border-slate-900 pt-2 mt-2">
                  <span>صافي الربح / الخسارة</span>
                  <span className={`mono-num ${statements.netIncome >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {fmt(statements.netIncome)} {db.settings.Currency}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">المركز المالي (الميزانية العمومية)</h3>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>إجمالي الأصول</span>
                  <span className="mono-num">{fmt(statements.totalAssets)} {db.settings.Currency}</span>
                </div>
                <div className="flex justify-between text-slate-700 pt-1">
                  <span>إجمالي الخصوم والالتزامات</span>
                  <span className="mono-num">{fmt(statements.totalLiabilities)}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>حقوق الملكية</span>
                  <span className="mono-num">{fmt(statements.totalEquity)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>صافي ربح الفترة</span>
                  <span className="mono-num">{fmt(statements.netIncome)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold border-t-2 border-slate-900 pt-2 mt-2">
                  <span>إجمالي الخصوم وحقوق الملكية والربح</span>
                  <span className="mono-num">
                    {fmt(statements.totalLiabilities + statements.totalEquity + statements.netIncome)} {db.settings.Currency}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">كشف الحساب التفصيلي (الأستاذ المساعد)</h3>
              <select
                value={ledgerAccountId}
                onChange={(e) => setLedgerAccountId(Number(e.target.value))}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                {postableAccounts.map((a) => (
                  <option key={a.AccountID} value={a.AccountID}>{a.AccountCode} — {a.AccountName}</option>
                ))}
              </select>
            </div>
            {ledgerData && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4">التاريخ</th>
                      <th className="py-2.5 px-4">رقم القيد</th>
                      <th className="py-2.5 px-4">النوع</th>
                      <th className="py-2.5 px-4">البيان</th>
                      <th className="py-2.5 px-4 text-left">مدين</th>
                      <th className="py-2.5 px-4 text-left">دائن</th>
                      <th className="py-2.5 px-4 text-left">الرصيد التراكمي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="bg-slate-50/70 font-semibold">
                      <td className="py-2 px-4" colSpan={6}>الرصيد الافتتاحي</td>
                      <td className="py-2 px-4 text-left mono-num">{fmt(ledgerData.openingBalance)}</td>
                    </tr>
                    {ledgerData.rows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="py-2 px-4 mono-num">{r.date}</td>
                        <td className="py-2 px-4 mono-num font-semibold">{r.journalNo}</td>
                        <td className="py-2 px-4">{r.entryType}</td>
                        <td className="py-2 px-4 text-slate-600">{r.description}</td>
                        <td className="py-2 px-4 text-left mono-num text-emerald-800">{r.debit > 0 ? fmt(r.debit) : '—'}</td>
                        <td className="py-2 px-4 text-left mono-num text-indigo-800">{r.credit > 0 ? fmt(r.credit) : '—'}</td>
                        <td className="py-2 px-4 text-left mono-num font-bold text-slate-900">{fmt(r.runningBalance)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-900 text-white font-bold">
                      <td className="py-2.5 px-4" colSpan={6}>الرصيد الختامي</td>
                      <td className="py-2.5 px-4 text-left mono-num">{fmt(ledgerData.closingBalance)} {db.settings.Currency}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Official Voucher Modal */}
      {printVoucher && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between print:hidden">
              <h3 className="text-sm font-bold text-slate-900">معاينة السند المالي الرسمي</h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-teal-700 text-white rounded-md">
                  <Printer className="w-3.5 h-3.5" /> طباعة
                </button>
                <button type="button" onClick={() => setPrintVoucher(null)} className="p-1.5 text-slate-500 hover:text-slate-900">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-8 space-y-5 text-sm">
              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
                <div>
                  <div className="text-lg font-bold text-slate-900">{db.settings.CompanyName}</div>
                  <div className="text-xs text-slate-500 mt-1">الإدارة المالية والمحاسبة العامة</div>
                </div>
                <div className="text-left">
                  <div className="text-base font-bold text-teal-800">سند {printVoucher.VoucherKind}</div>
                  <div className="mono-num text-xs text-slate-600 mt-1">{printVoucher.VoucherNo}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div><span className="text-slate-500">التاريخ:</span> <strong className="mono-num">{printVoucher.VoucherDate}</strong></div>
                <div><span className="text-slate-500">طريقة الدفع:</span> <strong>{printVoucher.PaymentMethod}</strong></div>
                <div><span className="text-slate-500">الجهة / المستفيد:</span> <strong>{printVoucher.Counterparty}</strong></div>
                <div><span className="text-slate-500">المبلغ:</span> <strong className="mono-num text-sm">{fmt(printVoucher.Amount)} {printVoucher.Currency}</strong></div>
                <div className="col-span-2"><span className="text-slate-500">البيان:</span> <strong>{printVoucher.Description}</strong></div>
                <div><span className="text-slate-500">حساب الصندوق/البنك:</span> {accNameById(printVoucher.CashAccountID)}</div>
                <div><span className="text-slate-500">الحساب المقابل:</span> {accNameById(printVoucher.OffsetAccountID)}</div>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-10 text-center text-xs text-slate-600">
                <div className="border-t border-slate-300 pt-2">إعداد المحاسب<div className="font-semibold text-slate-900 mt-1">{printVoucher.CreatedBy || '—'}</div></div>
                <div className="border-t border-slate-300 pt-2">اعتماد المدير المالي<div className="font-semibold text-slate-900 mt-1">{printVoucher.ApprovedBy || '—'}</div></div>
                <div className="border-t border-slate-300 pt-2">توقيع المستلم</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
