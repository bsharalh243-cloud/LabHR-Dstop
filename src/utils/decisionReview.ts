import type {
  HRDatabase,
  LeaveRequest,
  OvertimeRequest,
  PermissionRequest,
} from '../types/hr';
import { generateMonthlyPayroll } from './hrEngine';

export type DecisionKind = 'leave' | 'overtime' | 'permission';
export type DecisionStatus = 'قيد الانتظار' | 'معتمد' | 'مرفوض';
export type DecisionStatusFilter = 'all' | 'pending' | 'approved' | 'rejected';

export interface DecisionTarget {
  kind: DecisionKind;
  id: number;
}

export interface UnifiedDecisionRow {
  key: string; // `${kind}:${id}`
  kind: DecisionKind;
  kindLabel: string;
  refCode: string;
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  departmentId: number;
  departmentName: string;
  dateSort: string;
  endDate: string;
  periodLabel: string;
  subTypeLabel: string;
  durationValue: number;
  durationUnit: 'يوم' | 'ساعة';
  multiplier?: number;
  payrollEffect: string;
  reason: string;
  status: DecisionStatus;
  approvedBy: string;
  decisionNotes: string;
  reviewedAt: string;
  requestDate: string;
}

export interface DecisionCounts {
  all: number;
  pending: number;
  approved: number;
  rejected: number;
  pendingLeave: number;
  pendingOvertime: number;
  pendingPermission: number;
  pendingOvertimeHours: number;
}

export interface DecisionAuditSummary {
  totalExported: number;
  approvedCount: number;
  rejectedCount: number;
  leaveCount: number;
  overtimeCount: number;
  permissionCount: number;
  approvedLeaveDays: number;
  approvedOvertimeHours: number;
  approvedPermissionHours: number;
  excludedPendingCount: number;
}

export function makeDecisionKey(kind: DecisionKind, id: number): string {
  return `${kind}:${id}`;
}

export function parseDecisionKey(key: string): DecisionTarget | null {
  const [kind, rawId] = key.split(':');
  const id = Number(rawId);
  if (
    (kind === 'leave' || kind === 'overtime' || kind === 'permission') &&
    Number.isFinite(id) &&
    id > 0
  ) {
    return { kind, id };
  }
  return null;
}

export function statusFilterMatches(
  status: DecisionStatus,
  filter: DecisionStatusFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'pending') return status === 'قيد الانتظار';
  if (filter === 'approved') return status === 'معتمد';
  if (filter === 'rejected') return status === 'مرفوض';
  return true;
}

export function buildUnifiedDecisionRows(
  db: HRDatabase,
  options?: { includeOvertime?: boolean }
): UnifiedDecisionRow[] {
  const includeOvertime = options?.includeOvertime ?? true;
  const empMap = new Map(db.employees.map((e) => [e.EmployeeID, e]));
  const deptMap = new Map(db.departments.map((d) => [d.DepartmentID, d.DepartmentName]));
  const leaveTypeMap = new Map(db.leaveTypes.map((lt) => [lt.LeaveTypeID, lt]));

  const rows: UnifiedDecisionRow[] = [];

  for (const lv of db.leaveRequests) {
    const emp = empMap.get(lv.EmployeeID);
    const lt = leaveTypeMap.get(lv.LeaveTypeID);
    rows.push({
      key: makeDecisionKey('leave', lv.LeaveID),
      kind: 'leave',
      kindLabel: 'طلب إجازة',
      refCode: `LV-${lv.LeaveID}`,
      id: lv.LeaveID,
      employeeId: lv.EmployeeID,
      employeeName: emp?.FullName ?? `موظف #${lv.EmployeeID}`,
      employeeCode: emp?.EmployeeCode ?? '—',
      departmentId: emp?.DepartmentID ?? 0,
      departmentName: (emp && deptMap.get(emp.DepartmentID)) || '—',
      dateSort: lv.StartDate,
      endDate: lv.EndDate,
      periodLabel: `${lv.StartDate} إلى ${lv.EndDate}`,
      subTypeLabel: lt?.TypeName ?? 'إجازة',
      durationValue: lv.DaysCount,
      durationUnit: 'يوم',
      payrollEffect: lt?.IsPaid === false ? 'خصم غير مدفوعة' : 'مدفوعة الأجر',
      reason: lv.Reason || '',
      status: lv.Status,
      approvedBy: lv.ApprovedBy || '',
      decisionNotes: lv.DecisionNotes || '',
      reviewedAt: lv.ReviewedAt || '',
      requestDate: lv.RequestDate || lv.StartDate,
    });
  }

  if (includeOvertime) {
    for (const ot of db.overtimeRequests ?? []) {
      const emp = empMap.get(ot.EmployeeID);
      rows.push({
        key: makeDecisionKey('overtime', ot.OvertimeID),
        kind: 'overtime',
        kindLabel: 'إذن عمل إضافي',
        refCode: `OT-${ot.OvertimeID}`,
        id: ot.OvertimeID,
        employeeId: ot.EmployeeID,
        employeeName: emp?.FullName ?? `موظف #${ot.EmployeeID}`,
        employeeCode: emp?.EmployeeCode ?? '—',
        departmentId: emp?.DepartmentID ?? 0,
        departmentName: (emp && deptMap.get(emp.DepartmentID)) || '—',
        dateSort: ot.OvertimeDate,
        endDate: ot.OvertimeDate,
        periodLabel: `${ot.OvertimeDate} (${ot.FromTime}-${ot.ToTime})`,
        subTypeLabel: `معامل ×${ot.Multiplier}`,
        durationValue: ot.HoursCount,
        durationUnit: 'ساعة',
        multiplier: ot.Multiplier,
        payrollEffect: `تعويض إضافي ×${ot.Multiplier}`,
        reason: ot.Reason || '',
        status: ot.Status,
        approvedBy: ot.ApprovedBy || '',
        decisionNotes: ot.DecisionNotes || '',
        reviewedAt: ot.ReviewedAt || '',
        requestDate: ot.RequestDate || ot.OvertimeDate,
      });
    }
  }

  for (const pm of db.permissions) {
    const emp = empMap.get(pm.EmployeeID);
    rows.push({
      key: makeDecisionKey('permission', pm.PermissionID),
      kind: 'permission',
      kindLabel: 'مأذونية ساعات',
      refCode: `PM-${pm.PermissionID}`,
      id: pm.PermissionID,
      employeeId: pm.EmployeeID,
      employeeName: emp?.FullName ?? `موظف #${pm.EmployeeID}`,
      employeeCode: emp?.EmployeeCode ?? '—',
      departmentId: emp?.DepartmentID ?? 0,
      departmentName: (emp && deptMap.get(emp.DepartmentID)) || '—',
      dateSort: pm.PermissionDate,
      endDate: pm.PermissionDate,
      periodLabel: `${pm.PermissionDate} (${pm.FromTime}-${pm.ToTime})`,
      subTypeLabel: pm.PermissionType,
      durationValue: pm.HoursCount,
      durationUnit: 'ساعة',
      payrollEffect: 'سجل استئذان ساعي',
      reason: pm.Reason || '',
      status: pm.Status,
      approvedBy: pm.ApprovedBy || '',
      decisionNotes: pm.DecisionNotes || '',
      reviewedAt: pm.ReviewedAt || '',
      requestDate: pm.PermissionDate,
    });
  }

  // Pending first, then newest date descending
  return rows.sort((a, b) => {
    const aPend = a.status === 'قيد الانتظار' ? 0 : 1;
    const bPend = b.status === 'قيد الانتظار' ? 0 : 1;
    if (aPend !== bPend) return aPend - bPend;
    return b.dateSort.localeCompare(a.dateSort);
  });
}

export function computeDecisionCounts(rows: UnifiedDecisionRow[]): DecisionCounts {
  let pending = 0;
  let approved = 0;
  let rejected = 0;
  let pendingLeave = 0;
  let pendingOvertime = 0;
  let pendingPermission = 0;
  let pendingOvertimeHours = 0;

  for (const r of rows) {
    if (r.status === 'قيد الانتظار') {
      pending++;
      if (r.kind === 'leave') pendingLeave++;
      else if (r.kind === 'overtime') {
        pendingOvertime++;
        pendingOvertimeHours += r.durationValue;
      } else pendingPermission++;
    } else if (r.status === 'معتمد') {
      approved++;
    } else {
      rejected++;
    }
  }

  return {
    all: rows.length,
    pending,
    approved,
    rejected,
    pendingLeave,
    pendingOvertime,
    pendingPermission,
    pendingOvertimeHours: Math.round(pendingOvertimeHours * 100) / 100,
  };
}

export function filterDecisionRows(
  rows: UnifiedDecisionRow[],
  options: {
    statusFilter: DecisionStatusFilter;
    typeFilter: 'all' | DecisionKind;
    searchQuery: string;
    departmentId?: string;
    dateFrom?: string;
    dateTo?: string;
  }
): UnifiedDecisionRow[] {
  const q = options.searchQuery.trim().toLowerCase();
  const dept = options.departmentId?.trim() ?? 'all';
  const from = options.dateFrom?.trim() ?? '';
  const to = options.dateTo?.trim() ?? '';
  return rows.filter((r) => {
    if (!statusFilterMatches(r.status, options.statusFilter)) return false;
    if (options.typeFilter !== 'all' && r.kind !== options.typeFilter) return false;
    if (dept && dept !== 'all' && String(r.departmentId) !== dept) return false;
    if (from && (r.endDate || r.dateSort) < from) return false;
    if (to && r.dateSort > to) return false;
    if (q) {
      const hay = [
        r.refCode,
        r.kindLabel,
        r.employeeName,
        r.employeeCode,
        r.departmentName,
        r.subTypeLabel,
        r.reason,
        r.decisionNotes,
        r.approvedBy,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildDecisionAuditRows(
  rows: UnifiedDecisionRow[],
  selectedKeys: Iterable<string>
): { exportRows: UnifiedDecisionRow[]; summary: DecisionAuditSummary } {
  const keySet = new Set(selectedKeys);
  const selectedRows = rows.filter((r) => keySet.has(r.key));
  const exportRows = selectedRows.filter(
    (r) => r.status === 'معتمد' || r.status === 'مرفوض'
  );
  const excludedPendingCount = selectedRows.length - exportRows.length;

  let approvedCount = 0;
  let rejectedCount = 0;
  let leaveCount = 0;
  let overtimeCount = 0;
  let permissionCount = 0;
  let approvedLeaveDays = 0;
  let approvedOvertimeHours = 0;
  let approvedPermissionHours = 0;

  for (const r of exportRows) {
    const isApproved = r.status === 'معتمد';
    if (isApproved) approvedCount++;
    else rejectedCount++;

    if (r.kind === 'leave') {
      leaveCount++;
      if (isApproved) approvedLeaveDays += r.durationValue;
    } else if (r.kind === 'overtime') {
      overtimeCount++;
      if (isApproved) approvedOvertimeHours += r.durationValue;
    } else {
      permissionCount++;
      if (isApproved) approvedPermissionHours += r.durationValue;
    }
  }

  return {
    exportRows,
    summary: {
      totalExported: exportRows.length,
      approvedCount,
      rejectedCount,
      leaveCount,
      overtimeCount,
      permissionCount,
      approvedLeaveDays: Math.round(approvedLeaveDays * 100) / 100,
      approvedOvertimeHours: Math.round(approvedOvertimeHours * 100) / 100,
      approvedPermissionHours: Math.round(approvedPermissionHours * 100) / 100,
      excludedPendingCount,
    },
  };
}

export function applyBulkDecisionToDb(
  db: HRDatabase,
  targets: DecisionTarget[],
  status: DecisionStatus,
  bulkNotes: string,
  reviewerName: string,
  reviewedAt: string
): { nextDb: HRDatabase; changedCount: number; leaveIds: number[]; overtimeIds: number[]; permissionIds: number[] } {
  const leaveIdSet = new Set(targets.filter((t) => t.kind === 'leave').map((t) => t.id));
  const otIdSet = new Set(targets.filter((t) => t.kind === 'overtime').map((t) => t.id));
  const permIdSet = new Set(targets.filter((t) => t.kind === 'permission').map((t) => t.id));
  const trimmedNotes = bulkNotes.trim();
  const isRevert = status === 'قيد الانتظار';

  let changedCount = 0;
  const leaveIds: number[] = [];
  const overtimeIds: number[] = [];
  const permissionIds: number[] = [];

  const nextLeaves: LeaveRequest[] = db.leaveRequests.map((r) => {
    if (!leaveIdSet.has(r.LeaveID)) return r;
    changedCount++;
    leaveIds.push(r.LeaveID);
    return {
      ...r,
      Status: status,
      ApprovedBy: isRevert ? '' : reviewerName,
      DecisionNotes: isRevert ? '' : trimmedNotes || r.DecisionNotes || '',
      ReviewedAt: isRevert ? '' : reviewedAt,
    };
  });

  const nextOvertime: OvertimeRequest[] = (db.overtimeRequests ?? []).map((o) => {
    if (!otIdSet.has(o.OvertimeID)) return o;
    changedCount++;
    overtimeIds.push(o.OvertimeID);
    return {
      ...o,
      Status: status,
      ApprovedBy: isRevert ? '' : reviewerName,
      DecisionNotes: isRevert ? '' : trimmedNotes || o.DecisionNotes || '',
      ReviewedAt: isRevert ? '' : reviewedAt,
    };
  });

  const nextPerms: PermissionRequest[] = db.permissions.map((p) => {
    if (!permIdSet.has(p.PermissionID)) return p;
    changedCount++;
    permissionIds.push(p.PermissionID);
    return {
      ...p,
      Status: status,
      ApprovedBy: isRevert ? '' : reviewerName,
      DecisionNotes: isRevert ? '' : trimmedNotes || p.DecisionNotes || '',
      ReviewedAt: isRevert ? '' : reviewedAt,
    };
  });

  if (changedCount === 0) {
    return { nextDb: db, changedCount: 0, leaveIds, overtimeIds, permissionIds };
  }

  const nextAuditId = Math.max(0, ...db.auditLog.map((a) => a.AuditID)) + 1;
  const actionLabel = status === 'معتمد' ? 'اعتماد' : status === 'مرفوض' ? 'رفض' : 'تعديل';
  const refParts = [
    ...leaveIds.map((id) => `LV-${id}`),
    ...overtimeIds.map((id) => `OT-${id}`),
    ...permissionIds.map((id) => `PM-${id}`),
  ];
  const detailsParts = [
    isRevert
      ? `إعادة ${changedCount} قرارات إلى قيد الانتظار`
      : `مراجعة جماعية (${status === 'معتمد' ? 'قبول' : 'رفض'}) لعدد ${changedCount} بنود (إجازات: ${leaveIds.length} · عمل إضافي: ${overtimeIds.length} · مأذونيات: ${permissionIds.length})`,
    trimmedNotes ? `— ملاحظات القرار: ${trimmedNotes}` : '',
  ].filter(Boolean);

  const nextDb: HRDatabase = {
    ...db,
    leaveRequests: nextLeaves,
    overtimeRequests: nextOvertime,
    permissions: nextPerms,
    auditLog: [
      {
        AuditID: nextAuditId,
        Timestamp: reviewedAt,
        UserName: reviewerName,
        Action: actionLabel,
        EntityTable: 'tblLeaves / tblOvertimeRequests / tblPermissions',
        RecordRef: refParts.length <= 5 ? refParts.join(', ') : `BATCH-${changedCount}`,
        Details: detailsParts.join(' '),
      },
      ...db.auditLog,
    ],
  };

  if (leaveIds.length > 0) {
    nextDb.payroll = generateMonthlyPayroll(nextDb, nextDb.settings.ActivePayrollMonth);
  }

  return { nextDb, changedCount, leaveIds, overtimeIds, permissionIds };
}
