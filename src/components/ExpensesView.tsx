import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import type { ExpenseRecord, HRDatabase } from '../types/hr';
import { exportRowsToCsv } from '../utils/hrEngine';
import { matchesDateRange, matchesDirectDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface ExpensesViewProps {
  db: HRDatabase;
  onAddExpense: (record: Omit<ExpenseRecord, 'ExpenseID' | 'ExpenseCode'>) => void;
  onUpdateExpense: (record: ExpenseRecord) => void;
  onDeleteExpense: (id: number) => void;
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

const STATUS_BADGES: Record<ExpenseRecord['Status'], string> = {
  مسودة: 'bg-slate-100 text-slate-700 border-slate-200',
  معتمد: 'bg-sky-50 text-sky-700 border-sky-200',
  مدفوع: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ملغي: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function ExpensesView({
  db,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}: ExpensesViewProps) {
  const expenses = db.expenses ?? [];
  const currency = db.settings.Currency ?? '';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ExpenseRecord['Status']>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);

  const [expenseDate, setExpenseDate] = useState(todayIso());
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [beneficiary, setBeneficiary] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [departmentId, setDepartmentId] = useState<string>('');
  const [approvedBy, setApprovedBy] = useState('');
  const [status, setStatus] = useState<ExpenseRecord['Status']>('مسودة');
  const [notes, setNotes] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(expenses.map((e) => e.Category.trim()).filter(Boolean))),
    [expenses]
  );

  const paymentMethods = useMemo(
    () => Array.from(new Set(expenses.map((e) => e.PaymentMethod.trim()).filter(Boolean))),
    [expenses]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (statusFilter !== 'all' && e.Status !== statusFilter) return false;
      if (categoryFilter !== 'all' && e.Category !== categoryFilter) return false;
      if (!matchesDirectDept(e.DepartmentID, deptFilter)) return false;
      if (!matchesDateRange(e.ExpenseDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return (
        e.ExpenseCode.toLowerCase().includes(q) ||
        e.Description.toLowerCase().includes(q) ||
        e.Category.toLowerCase().includes(q) ||
        e.Beneficiary.toLowerCase().includes(q) ||
        e.ReferenceNo.toLowerCase().includes(q)
      );
    });
  }, [expenses, search, statusFilter, categoryFilter, deptFilter, dateFrom, dateTo]);

  const stats = useMemo(() => {
    const active = filtered.filter((e) => e.Status !== 'ملغي');
    const total = active.reduce((s, e) => s + (e.Amount || 0), 0);
    const paid = active.filter((e) => e.Status === 'مدفوع').reduce((s, e) => s + (e.Amount || 0), 0);
    const approved = active.filter((e) => e.Status === 'معتمد').reduce((s, e) => s + (e.Amount || 0), 0);
    const draft = active.filter((e) => e.Status === 'مسودة').reduce((s, e) => s + (e.Amount || 0), 0);
    return { count: active.length, total, paid, approved, draft };
  }, [filtered]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of filtered) {
      if (e.Status === 'ملغي') continue;
      const key = e.Category.trim() || 'غير مصنف';
      map.set(key, (map.get(key) ?? 0) + (e.Amount || 0));
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const resetForm = () => {
    setEditing(null);
    setExpenseDate(todayIso());
    setCategory('');
    setDescription('');
    setAmount('');
    setPaymentMethod('');
    setBeneficiary('');
    setReferenceNo('');
    setDepartmentId('');
    setApprovedBy('');
    setStatus('مسودة');
    setNotes('');
  };

  const openAdd = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (rec: ExpenseRecord) => {
    setEditing(rec);
    setExpenseDate(rec.ExpenseDate);
    setCategory(rec.Category);
    setDescription(rec.Description);
    setAmount(String(rec.Amount || ''));
    setPaymentMethod(rec.PaymentMethod);
    setBeneficiary(rec.Beneficiary);
    setReferenceNo(rec.ReferenceNo);
    setDepartmentId(rec.DepartmentID ? String(rec.DepartmentID) : '');
    setApprovedBy(rec.ApprovedBy);
    setStatus(rec.Status);
    setNotes(rec.Notes);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!description.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const payload = {
      ExpenseDate: expenseDate,
      Category: category.trim(),
      Description: description.trim(),
      Amount: numericAmount,
      PaymentMethod: paymentMethod.trim(),
      Beneficiary: beneficiary.trim(),
      ReferenceNo: referenceNo.trim(),
      DepartmentID: departmentId ? Number(departmentId) : null,
      ApprovedBy: approvedBy.trim(),
      Status: status,
      Notes: notes.trim(),
    };

    if (editing) {
      onUpdateExpense({ ...editing, ...payload });
    } else {
      onAddExpense(payload);
    }
    setFormOpen(false);
    resetForm();
  };

  const handleExport = () => {
    exportRowsToCsv(
      `expenses-${todayIso()}.csv`,
      ['الرمز', 'التاريخ', 'التصنيف', 'البيان', 'المبلغ', 'طريقة الدفع', 'المستفيد', 'المرجع', 'الإدارة', 'المعتمد', 'الحالة', 'ملاحظات'],
      filtered.map((e) => [
        e.ExpenseCode,
        e.ExpenseDate,
        e.Category,
        e.Description,
        e.Amount,
        e.PaymentMethod,
        e.Beneficiary,
        e.ReferenceNo,
        db.departments.find((d) => d.DepartmentID === e.DepartmentID)?.DepartmentName ?? '',
        e.ApprovedBy,
        e.Status,
        e.Notes,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">مصروفات ونفقات</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            تسجيل ومتابعة جميع المصروفات التشغيلية والإدارية والنثرية بتصنيفات مرنة يحددها المستخدم.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            تصدير CSV
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            تسجيل مصروف / نفقة
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">إجمالي المصروفات (غير الملغاة)</p>
          <p className="text-lg font-bold text-slate-900 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(stats.total, currency)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">{stats.count} سند / بند</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">مدفوعة فعلياً</p>
          <p className="text-lg font-bold text-emerald-700 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(stats.paid, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">معتمدة بانتظار الصرف</p>
          <p className="text-lg font-bold text-sky-700 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(stats.approved, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500">مسودات قيد المراجعة</p>
          <p className="text-lg font-bold text-slate-700 mt-1 mono-num whitespace-nowrap" dir="ltr">
            {fmtAmount(stats.draft, currency)}
          </p>
        </div>
      </div>

      {/* Category breakdown */}
      {byCategory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-800 mb-3">توزيع المصروفات حسب التصنيف</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {byCategory.map(([cat, sum]) => {
              const pct = stats.total > 0 ? Math.round((sum / stats.total) * 100) : 0;
              return (
                <div key={cat} className="border border-slate-100 rounded-lg p-2.5 bg-slate-50/70">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-700 truncate">{cat}</span>
                    <span className="mono-num text-slate-500" dir="ltr">{pct}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden mb-1.5">
                    <div className="h-full bg-teal-600 rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                  <div className="text-xs font-bold text-slate-900 mono-num" dir="ltr">
                    {fmtAmount(sum, currency)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <AdvancedFilterBar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="بحث بالرمز، البيان، التصنيف، المستفيد أو المرجع..."
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={filtered.length}
        totalCount={expenses.length}
        onClear={() => {
          setSearch('');
          setStatusFilter('all');
          setCategoryFilter('all');
          setDeptFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
        extraControls={
          <>
            <select
              aria-label="تصفية حسب الحالة"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ExpenseRecord['Status'])}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="all">جميع الحالات</option>
              <option value="مسودة">مسودة</option>
              <option value="معتمد">معتمد</option>
              <option value="مدفوع">مدفوع</option>
              <option value="ملغي">ملغي</option>
            </select>
            {categories.length > 0 && (
              <select
                aria-label="تصفية حسب التصنيف"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                <option value="all">جميع التصنيفات</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            )}
          </>
        }
      />

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">لا توجد مصروفات أو نفقات مسجلة حالياً</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              ابدأ بتسجيل أول مصروف أو نفقة، وسيقوم النظام بتجميع الإحصائيات والتصنيفات تلقائياً.
            </p>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
            >
              <Plus className="w-4 h-4" />
              إضافة أول مصروف
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                <tr>
                  <th className="text-right py-3 px-4 font-semibold">الرمز</th>
                  <th className="text-right py-3 px-4 font-semibold">التاريخ</th>
                  <th className="text-right py-3 px-4 font-semibold">التصنيف</th>
                  <th className="text-right py-3 px-4 font-semibold">البيان</th>
                  <th className="text-right py-3 px-4 font-semibold">المستفيد</th>
                  <th className="text-right py-3 px-4 font-semibold">طريقة الدفع</th>
                  <th className="text-right py-3 px-4 font-semibold">المبلغ</th>
                  <th className="text-right py-3 px-4 font-semibold">الحالة</th>
                  <th className="text-right py-3 px-4 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((rec) => (
                  <tr key={rec.ExpenseID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 mono-num whitespace-nowrap text-xs font-semibold text-slate-700" dir="ltr">
                      {rec.ExpenseCode}
                    </td>
                    <td className="py-3 px-4 mono-num whitespace-nowrap text-xs text-slate-600" dir="ltr">
                      {rec.ExpenseDate}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{rec.Category || '—'}</td>
                    <td className="py-3 px-4 text-slate-900">
                      <div className="font-medium">{rec.Description}</div>
                      {rec.ReferenceNo && (
                        <div className="text-[11px] text-slate-400 mono-num" dir="ltr">مرجع: {rec.ReferenceNo}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{rec.Beneficiary || '—'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{rec.PaymentMethod || '—'}</td>
                    <td className="py-3 px-4 font-bold text-slate-900 mono-num whitespace-nowrap" dir="ltr">
                      {fmtAmount(rec.Amount, currency)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-medium ${STATUS_BADGES[rec.Status]}`}>
                        {rec.Status}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {rec.Status !== 'مدفوع' && rec.Status !== 'ملغي' && (
                          <button
                            type="button"
                            title="تعيين كمدفوع"
                            onClick={() => onUpdateExpense({ ...rec, Status: 'مدفوع' })}
                            className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="تعديل"
                          onClick={() => openEdit(rec)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="حذف"
                          onClick={() => onDeleteExpense(rec.ExpenseID)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        >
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

      {/* Add/Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? `تعديل مصروف ${editing.ExpenseCode}` : 'تسجيل مصروف / نفقة جديدة'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 rounded-lg hover:bg-slate-200 text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ المصروف</label>
                  <input type="date" required value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المبلغ {currency ? `(${currency})` : ''}</label>
                  <input type="number" step="any" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">التصنيف (حر يكتبه المستخدم)</label>
                  <input type="text" list="expense-cats" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="مثال: تشغيل، صيانة، إيجار، نثريات" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  <datalist id="expense-cats">
                    {categories.map((c) => <option key={c} value={c} />)}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">طريقة الدفع</label>
                  <input type="text" list="expense-methods" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} placeholder="مثال: نقدي، تحويل، شيك" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  <datalist id="expense-methods">
                    {paymentMethods.map((m) => <option key={m} value={m} />)}
                  </datalist>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">بيان المصروف / النفقة</label>
                  <input type="text" required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="وصف واضح للمصروف" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المستفيد / الجهة</label>
                  <input type="text" value={beneficiary} onChange={(e) => setBeneficiary(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الفاتورة / المرجع</label>
                  <input type="text" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mono-num" dir="ltr" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الإدارة المرتبطة</label>
                  <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="">— غير مرتبط بإدارة —</option>
                    {db.departments.map((d) => (
                      <option key={d.DepartmentID} value={d.DepartmentID}>{d.DepartmentName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الحالة</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value as ExpenseRecord['Status'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="مسودة">مسودة</option>
                    <option value="معتمد">معتمد</option>
                    <option value="مدفوع">مدفوع</option>
                    <option value="ملغي">ملغي</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المعتمد / المسؤول</label>
                  <input type="text" value={approvedBy} onChange={(e) => setApprovedBy(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظات</label>
                  <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50">
                  إلغاء
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800">
                  {editing ? 'حفظ التعديلات' : 'تسجيل المصروف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
