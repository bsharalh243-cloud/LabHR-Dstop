import { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Clock3,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { HRDatabase, OvertimeRequest } from '../types/hr';
import {
  buildDecisionAuditRows,
  buildUnifiedDecisionRows,
  computeDecisionCounts,
  filterDecisionRows,
  parseDecisionKey,
  type DecisionKind,
  type DecisionStatus,
  type DecisionStatusFilter,
  type DecisionTarget,
  type UnifiedDecisionRow,
} from '../utils/decisionReview';
import { exportDecisionAuditCsv, exportDecisionAuditExcel } from '../utils/excelWorkbook';
import { getActiveUser } from '../utils/fieldOpsAndGovernance';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface BulkDecisionReviewViewProps {
  db: HRDatabase;
  canCreate?: boolean;
  canApprove?: boolean;
  canDelete?: boolean;
  onBulkDecisionAction: (targets: DecisionTarget[], status: DecisionStatus, bulkNotes: string) => void;
  onAddOvertime: (req: Omit<OvertimeRequest, 'OvertimeID'>) => void;
  onDeleteDecision: (target: DecisionTarget) => void;
  onNotify?: (type: 'success' | 'info' | 'error', text: string) => void;
}

export function BulkDecisionReviewView({
  db,
  canApprove = true,
  canDelete = true,
  onBulkDecisionAction,
  onDeleteDecision,
  onNotify,
}: BulkDecisionReviewViewProps) {
  const [statusFilter, setStatusFilter] = useState<DecisionStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'leave' | 'permission'>('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [bulkNotes, setBulkNotes] = useState('');

  const allRows = useMemo(() => buildUnifiedDecisionRows(db, { includeOvertime: false }), [db]);
  const counts = useMemo(() => computeDecisionCounts(allRows), [allRows]);
  const visibleRows = useMemo(
    () =>
      filterDecisionRows(allRows, {
        statusFilter,
        typeFilter,
        searchQuery,
        departmentId: departmentFilter,
        dateFrom,
        dateTo,
      }),
    [allRows, statusFilter, typeFilter, searchQuery, departmentFilter, dateFrom, dateTo]
  );

  // Prune stale keys automatically when computing active selection
  const validKeySet = useMemo(() => new Set(allRows.map((r) => r.key)), [allRows]);
  const activeSelectedKeys = useMemo(
    () => selectedKeys.filter((k) => validKeySet.has(k)),
    [selectedKeys, validKeySet]
  );
  const selectedSet = useMemo(() => new Set(activeSelectedKeys), [activeSelectedKeys]);

  const auditPreview = useMemo(
    () => buildDecisionAuditRows(allRows, activeSelectedKeys),
    [allRows, activeSelectedKeys]
  );

  const visibleAllSelected =
    visibleRows.length > 0 && visibleRows.every((r) => selectedSet.has(r.key));

  const toggleRow = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleAllVisible = () => {
    if (visibleAllSelected) {
      const visibleKeySet = new Set(visibleRows.map((r) => r.key));
      setSelectedKeys((prev) => prev.filter((k) => !visibleKeySet.has(k)));
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...visibleRows.map((r) => r.key)])));
    }
  };

  const selectByPredicate = (predicate: (r: UnifiedDecisionRow) => boolean) => {
    setSelectedKeys(visibleRows.filter(predicate).map((r) => r.key));
  };

  const clearSelection = () => setSelectedKeys([]);

  const handleApplyBulkDecision = (status: DecisionStatus) => {
    const targets = activeSelectedKeys
      .map(parseDecisionKey)
      .filter((t): t is DecisionTarget => t !== null);
    if (targets.length === 0) {
      onNotify?.('error', 'يرجى تحديد طلب واحد على الأقل قبل تنفيذ القرار الجماعي.');
      return;
    }
    onBulkDecisionAction(targets, status, bulkNotes);
    setBulkNotes('');
    setSelectedKeys([]);
  };

  const activeReviewer =
    getActiveUser(db)?.FullName || db.settings.DefaultAdminName || 'مدير الموارد البشرية';

  const handleExportAudit = (format: 'xlsx' | 'csv') => {
    const { exportRows, summary } = auditPreview;
    if (exportRows.length === 0) {
      onNotify?.(
        'error',
        activeSelectedKeys.length > 0
          ? 'البنود المحددة حالياً معلّقة فقط — يجب تحديد بنود مقبولة أو مرفوضة لتصدير ملخص التدقيق.'
          : 'يرجى تحديد بنود مقبولة أو مرفوضة أولاً لتصدير تقرير ملخص التدقيق.'
      );
      return;
    }

    if (format === 'xlsx') {
      exportDecisionAuditExcel(exportRows, summary, db.settings, activeReviewer);
    } else {
      exportDecisionAuditCsv(exportRows);
    }

    const excludedNote =
      summary.excludedPendingCount > 0
        ? ` (تم استبعاد ${summary.excludedPendingCount} بند معلق تلقائياً)`
        : '';
    onNotify?.(
      'success',
      `تم تصدير ملخص التدقيق (${summary.totalExported} بند: ${summary.approvedCount} مقبول · ${summary.rejectedCount} مرفوض) بصيغة ${format === 'xlsx' ? 'Excel' : 'CSV'}${excludedNote}.`
    );
  };

  const statusBadge = (status: DecisionStatus) => {
    if (status === 'معتمد') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
          <Check className="w-3 h-3" /> مقبول
        </span>
      );
    }
    if (status === 'مرفوض') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
          <X className="w-3 h-3" /> مرفوض
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <Clock3 className="w-3 h-3" /> معلق
      </span>
    );
  };

  const kindColor = (kind: DecisionKind) => {
    if (kind === 'leave') return 'text-teal-800 bg-teal-50 border-teal-200';
    return 'text-slate-700 bg-slate-100 border-slate-200';
  };

  return (
    <div className="space-y-5">
      {/* KPI summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <div className="text-xs text-slate-500 font-medium">إجمالي القرارات</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{counts.all}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">إجازات · مأذونيات</div>
        </div>
        <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-4 py-3">
          <div className="text-xs text-amber-800 font-medium">بانتظار المراجعة (معلق)</div>
          <div className="text-2xl font-bold text-amber-900 tabular-nums mt-1">{counts.pending}</div>
          <div className="text-[11px] text-amber-700 mt-0.5">
            {counts.pendingLeave} إجازة · {counts.pendingPermission} مأذونية
          </div>
        </div>
        <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg px-4 py-3">
          <div className="text-xs text-emerald-800 font-medium">مقبول (معتمد)</div>
          <div className="text-2xl font-bold text-emerald-900 tabular-nums mt-1">{counts.approved}</div>
          <div className="text-[11px] text-emerald-700 mt-0.5">جاهز للتضمين في التدقيق</div>
        </div>
        <div className="bg-red-50/60 border border-red-200 rounded-lg px-4 py-3">
          <div className="text-xs text-red-700 font-medium">مرفوض</div>
          <div className="text-2xl font-bold text-red-900 tabular-nums mt-1">{counts.rejected}</div>
          <div className="text-[11px] text-red-700 mt-0.5">مع توثيق سبب وملاحظات الرفض</div>
        </div>
      </div>

      {/* Advanced Filters (Department, Request Type, Dates) */}
      <AdvancedFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث بالموظف أو المرجع أو السبب..."
        departments={db.departments}
        departmentId={departmentFilter}
        onDepartmentChange={setDepartmentFilter}
        requestType={typeFilter}
        onRequestTypeChange={(v) => setTypeFilter(v as 'all' | 'leave' | 'permission')}
        requestTypeOptions={[
          { value: 'all', label: 'كل الأنواع (إجازة / مأذونية)' },
          { value: 'leave', label: 'إجازة' },
          { value: 'permission', label: 'مأذونية' },
        ]}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        totalCount={allRows.length}
        filteredCount={visibleRows.length}
      />

      {/* Top Quick-Filter Buttons Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            className="flex items-center gap-1.5 flex-wrap"
            role="group"
            aria-label="أزرار التصفية السريعة لحالة القرارات"
          >
            {(
              [
                { id: 'all', label: 'الكل', count: counts.all, activeCls: 'bg-slate-900 text-white border-slate-900' },
                { id: 'pending', label: 'معلق', count: counts.pending, activeCls: 'bg-amber-600 text-white border-amber-600' },
                { id: 'approved', label: 'مقبول', count: counts.approved, activeCls: 'bg-emerald-700 text-white border-emerald-700' },
                { id: 'rejected', label: 'مرفوض', count: counts.rejected, activeCls: 'bg-red-700 text-white border-red-700' },
              ] as const
            ).map((btn) => {
              const isActive = statusFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setStatusFilter(btn.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-md border transition-colors whitespace-nowrap ${
                    isActive
                      ? btn.activeCls
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span>{btn.label}</span>
                  <span
                    className={`px-1.5 py-0.5 text-[11px] rounded tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {btn.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-slate-500">
            يتم احتساب الإجازات والالتزامات بالأيام فقط (لا توجد ساعات عمل إضافي).
          </div>
        </div>

        {/* Selection Helpers */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-500 font-medium">تحديد سريع:</span>
            <button
              type="button"
              onClick={toggleAllVisible}
              className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700"
            >
              {visibleAllSelected ? 'إلغاء تحديد الظاهرين' : `الظاهرون (${visibleRows.length})`}
            </button>
            <button
              type="button"
              onClick={() => selectByPredicate((r) => r.status === 'قيد الانتظار')}
              className="px-2.5 py-1 rounded border border-amber-200 bg-amber-50/60 hover:bg-amber-100 text-amber-800"
            >
              المعلّقون فقط
            </button>
            <button
              type="button"
              onClick={() =>
                selectByPredicate((r) => r.status === 'معتمد' || r.status === 'مرفوض')
              }
              className="px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100 text-emerald-800"
            >
              المقبول والمرفوض (للتدقيق)
            </button>
            {activeSelectedKeys.length > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600"
              >
                مسح التحديد
              </button>
            )}
          </div>
          <div className="text-slate-600 tabular-nums">
            المحدد: <strong className="text-slate-900">{activeSelectedKeys.length}</strong> بند
            {activeSelectedKeys.length > 0 && (
              <>
                {' '}
                · قابل للتصدير (مقبول/مرفوض):{' '}
                <strong className="text-teal-800">{auditPreview.summary.totalExported}</strong>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bulk Decision Action & Audit Export Bar */}
      <div className="bg-slate-900 text-white rounded-lg p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-end gap-3">
          <label className="flex-1 text-xs font-medium text-slate-200">
            ملاحظات جماعية مخصصة (تُطبَّق على جميع البنود المحددة وتُحفظ في سجل التدقيق)
            <input
              type="text"
              value={bulkNotes}
              onChange={(e) => setBulkNotes(e.target.value)}
              placeholder="مثال: معتمد ضمن ميزانية ديسمبر 2026 بعد مراجعة مدير الإدارة..."
              className="mt-1.5 w-full px-3 py-2 text-sm bg-white text-slate-900 border border-slate-300 rounded-md placeholder:text-slate-400"
            />
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            {canApprove && (
              <>
                <button
                  type="button"
                  disabled={activeSelectedKeys.length === 0}
                  onClick={() => handleApplyBulkDecision('معتمد')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-white rounded-md transition-colors whitespace-nowrap"
                >
                  <CheckCheck className="w-4 h-4" />
                  قبول المحدد ({activeSelectedKeys.length})
                </button>
                <button
                  type="button"
                  disabled={activeSelectedKeys.length === 0}
                  onClick={() => handleApplyBulkDecision('مرفوض')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-red-600 hover:bg-red-500 disabled:bg-slate-700 disabled:text-slate-400 text-white rounded-md transition-colors whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4" />
                  رفض المحدد ({activeSelectedKeys.length})
                </button>
              </>
            )}
            <div className="hidden sm:block h-7 w-px bg-slate-700 mx-0.5" />
            <button
              type="button"
              onClick={() => handleExportAudit('xlsx')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white rounded-md transition-colors whitespace-nowrap"
              title="تصدير بنود القرار المقبولة والمرفوضة المحددة إلى ملف Excel"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ملخص التدقيق Excel ({auditPreview.summary.totalExported})
            </button>
            <button
              type="button"
              onClick={() => handleExportAudit('csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 rounded-md transition-colors whitespace-nowrap"
              title="تصدير بنود القرار المقبولة والمرفوضة المحددة إلى ملف CSV"
            >
              <Download className="w-4 h-4" />
              ملخص التدقيق CSV
            </button>
          </div>
        </div>
        {auditPreview.summary.excludedPendingCount > 0 && (
          <div className="text-[11px] text-amber-300">
            تنبيه: يوجد {auditPreview.summary.excludedPendingCount} بند معلّق ضمن التحديد الحالي —
            عند التصدير يُدرَج تلقائياً المقبول والمرفوض فقط في تقرير ملخص التدقيق.
          </div>
        )}
      </div>

      {/* Decisions Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={visibleAllSelected}
                    onChange={toggleAllVisible}
                    aria-label="تحديد جميع الصفوف الظاهرة"
                    className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3">المرجع</th>
                <th className="py-3 px-3">نوع الطلب</th>
                <th className="py-3 px-3">الموظف والإدارة</th>
                <th className="py-3 px-3">التاريخ / الفترة</th>
                <th className="py-3 px-3 text-center">المدة</th>
                <th className="py-3 px-3">سبب الطلب</th>
                <th className="py-3 px-3">الحالة</th>
                <th className="py-3 px-3">ملاحظات القرار والمراجع</th>
                <th className="py-3 px-3">إجراء فردي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-slate-500">
                    لا توجد قرارات مطابقة لعوامل التصفية الحالية.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isSelected = selectedSet.has(row.key);
                  return (
                    <tr
                      key={row.key}
                      className={`transition-colors ${
                        isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(row.key)}
                          aria-label={`تحديد ${row.refCode} للموظف ${row.employeeName}`}
                          className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <span dir="ltr" className="mono-num text-xs font-semibold text-slate-700">
                          {row.refCode}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded whitespace-nowrap ${kindColor(
                            row.kind
                          )}`}
                        >
                          {row.kindLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{row.subTypeLabel}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{row.employeeName}</div>
                        <div className="text-[11px] text-slate-500">
                          <span dir="ltr" className="mono-num">
                            {row.employeeCode}
                          </span>{' '}
                          · {row.departmentName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">
                        {row.kind === 'leave' && row.periodLabel.includes(' إلى ') ? (
                          <span className="inline-flex items-center gap-1">
                            <span dir="ltr" className="mono-num">
                              {row.periodLabel.split(' إلى ')[0]}
                            </span>
                            <span className="text-slate-400">إلى</span>
                            <span dir="ltr" className="mono-num">
                              {row.periodLabel.split(' إلى ')[1]}
                            </span>
                          </span>
                        ) : (
                          <span dir="ltr" className="mono-num inline-block">
                            {row.periodLabel}
                          </span>
                        )}
                        <div className="text-[11px] text-slate-500 mt-0.5">{row.payrollEffect}</div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="font-bold tabular-nums text-slate-900">
                          {row.durationValue}
                        </span>{' '}
                        <span className="text-[11px] text-slate-500">{row.durationUnit}</span>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[190px]">
                        {row.reason || '—'}
                      </td>
                      <td className="py-3 px-3">{statusBadge(row.status)}</td>
                      <td className="py-3 px-3 text-xs max-w-[230px]">
                        {row.decisionNotes ? (
                          <div className="text-slate-800 font-medium">{row.decisionNotes}</div>
                        ) : (
                          <div className="text-slate-400">—</div>
                        )}
                        {(row.approvedBy || row.reviewedAt) && (
                          <div className="text-[11px] text-slate-500 mt-1 flex flex-col gap-0.5">
                            {row.approvedBy && <span>{row.approvedBy}</span>}
                            {row.reviewedAt && (
                              <span dir="ltr" className="mono-num whitespace-nowrap text-right">
                                {row.reviewedAt}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1 flex-wrap">
                          {canApprove &&
                            (row.status === 'قيد الانتظار' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onBulkDecisionAction(
                                      [{ kind: row.kind, id: row.id }],
                                      'معتمد',
                                      bulkNotes
                                    )
                                  }
                                  title="قبول"
                                  className="p-1.5 bg-emerald-700 text-white rounded hover:bg-emerald-800"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onBulkDecisionAction(
                                      [{ kind: row.kind, id: row.id }],
                                      'مرفوض',
                                      bulkNotes
                                    )
                                  }
                                  title="رفض"
                                  className="p-1.5 border border-slate-300 text-red-700 rounded hover:bg-red-50"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onBulkDecisionAction(
                                    [{ kind: row.kind, id: row.id }],
                                    'قيد الانتظار',
                                    ''
                                  )
                                }
                                title="إعادة إلى معلق"
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-200 text-slate-600 rounded hover:bg-slate-100"
                              >
                                <RotateCcw className="w-3 h-3" /> تراجع
                              </button>
                            ))}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteDecision({ kind: row.kind, id: row.id })}
                              aria-label={`حذف ${row.refCode}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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
    </div>
  );
}
