import type { HRDatabase, NavSectionId } from '../types/hr';
import { getExpiringComplianceItems } from './hrEngine';

export interface BriefingItem {
  id: string;
  category: 'approvals' | 'leaves' | 'visits' | 'compliance' | 'debts' | 'remittances' | 'gate';
  severity: 'urgent' | 'warning' | 'info';
  title: string;
  detail: string;
  count: number;
  targetSection: NavSectionId;
}

export interface MorningBriefingSummary {
  items: BriefingItem[];
  totalAlerts: number;
  upcomingLeavesCount: number;
  upcomingVisitsCount: number;
  pendingApprovalsCount: number;
  expiringDocsCount: number;
  dueDebtsCount: number;
  dueDebtsAmount: number;
  pendingRemittancesCount: number;
  insideLabCount: number;
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Computes an offline, zero-demo-data morning operational briefing directly from live user records.
 */
export function computeMorningBriefing(
  db: HRDatabase,
  todayIso: string = new Date().toISOString().slice(0, 10),
  horizonDays: number = 7
): MorningBriefingSummary {
  const today = todayIso.slice(0, 10);
  const horizonEnd = addDaysIso(today, horizonDays);

  const pendingLeaves = db.leaveRequests.filter((l) => l.Status === 'قيد الانتظار');
  const pendingPermissions = db.permissions.filter((p) => p.Status === 'قيد الانتظار');
  const pendingApprovalsCount = pendingLeaves.length + pendingPermissions.length;

  const upcomingLeaves = db.leaveRequests.filter(
    (l) => l.Status === 'معتمد' && l.StartDate >= today && l.StartDate <= horizonEnd
  );

  const upcomingVisits = (db.scheduledVisits ?? []).filter(
    (v) =>
      v.Status !== 'ملغي' &&
      v.Status !== 'مكتمل' &&
      v.VisitDate >= today &&
      v.VisitDate <= horizonEnd
  );

  const alertDays = db.settings.ComplianceAlertDays > 0 ? db.settings.ComplianceAlertDays : 30;
  const expiringItems = getExpiringComplianceItems(db, today, alertDays);

  const debtHorizon = addDaysIso(today, db.settings.DebtAlertDays && db.settings.DebtAlertDays > 0 ? db.settings.DebtAlertDays : horizonDays);
  const dueDebts = (db.debts ?? []).filter((d) => {
    const remaining = Math.max(0, (Number(d.TotalAmount) || 0) - (Number(d.PaidAmount) || 0));
    return (
      d.Status !== 'مسددة' &&
      remaining > 0 &&
      Boolean(d.DueDate) &&
      d.DueDate <= debtHorizon
    );
  });
  const dueDebtsAmount = dueDebts.reduce(
    (sum, d) => sum + Math.max(0, (Number(d.TotalAmount) || 0) - (Number(d.PaidAmount) || 0)),
    0
  );

  const pendingRemittances = (db.remittances ?? []).filter(
    (r) => r.Status === 'معلق'
  );

  const gateLogs = db.labEntryExitLogs ?? [];
  const sortedGate = [...gateLogs].sort(
    (a, b) =>
      `${a.LogDate} ${a.LogTime}`.localeCompare(`${b.LogDate} ${b.LogTime}`) ||
      a.EntryExitID - b.EntryExitID
  );
  const latestByPerson = new Map<string, string>();
  for (const log of sortedGate) {
    const key = log.EmployeeID ? `emp:${log.EmployeeID}` : `name:${log.PersonName.trim().toLowerCase()}`;
    latestByPerson.set(key, log.Direction);
  }
  const insideLabCount = Array.from(latestByPerson.values()).filter((d) => d === 'دخول').length;

  const items: BriefingItem[] = [];

  if (pendingApprovalsCount > 0) {
    items.push({
      id: 'pending-approvals',
      category: 'approvals',
      severity: 'urgent',
      title: 'طلبات إجازات ومأذونيات بانتظار الاعتماد',
      detail: `${pendingLeaves.length} إجازة · ${pendingPermissions.length} مأذونية`,
      count: pendingApprovalsCount,
      targetSection: 'leaves',
    });
  }

  if (expiringItems.length > 0) {
    const expiredCount = expiringItems.filter((i) => i.daysRemaining < 0).length;
    items.push({
      id: 'expiring-compliance',
      category: 'compliance',
      severity: expiredCount > 0 ? 'urgent' : 'warning',
      title: 'وثائق وهويات وعقود قريبة الانتهاء أو منتهية',
      detail: expiredCount > 0 ? `${expiredCount} منتهي · ${expiringItems.length - expiredCount} قريب الانتهاء` : `خلال ${alertDays} يوماً`,
      count: expiringItems.length,
      targetSection: 'employees',
    });
  }

  if (dueDebts.length > 0) {
    const overdueCount = dueDebts.filter((d) => d.DueDate < today).length;
    items.push({
      id: 'due-debts',
      category: 'debts',
      severity: overdueCount > 0 ? 'urgent' : 'warning',
      title: 'مديونيات مستحقة أو متأخرة السداد',
      detail: `المبلغ المتبقي: ${dueDebtsAmount.toLocaleString('en-US')} ${db.settings.Currency ?? ''}`.trim(),
      count: dueDebts.length,
      targetSection: 'debts',
    });
  }

  if (upcomingLeaves.length > 0) {
    items.push({
      id: 'upcoming-leaves',
      category: 'leaves',
      severity: 'info',
      title: `إجازات معتمدة تبدأ خلال ${horizonDays} أيام`,
      detail: 'تحقق من تغطية الورديات داخل المعمل قبل بدايتها',
      count: upcomingLeaves.length,
      targetSection: 'schedule',
    });
  }

  if (upcomingVisits.length > 0) {
    items.push({
      id: 'upcoming-visits',
      category: 'visits',
      severity: 'info',
      title: `زيارات مجدولة خلال ${horizonDays} أيام`,
      detail: 'مراجعة مواعيد الاستقبال والتنسيق',
      count: upcomingVisits.length,
      targetSection: 'schedule',
    });
  }

  if (pendingRemittances.length > 0) {
    items.push({
      id: 'pending-remittances',
      category: 'remittances',
      severity: 'warning',
      title: 'حوالات معلقة أو قيد التحويل',
      detail: 'تحتاج متابعة وتأكيد الصرف',
      count: pendingRemittances.length,
      targetSection: 'debts',
    });
  }

  if (insideLabCount > 0) {
    items.push({
      id: 'inside-lab',
      category: 'gate',
      severity: 'info',
      title: 'متواجدون داخل المعمل حالياً',
      detail: 'حركات دخول لم يُسجّل لها خروج بعد',
      count: insideLabCount,
      targetSection: 'gate_log',
    });
  }

  return {
    items,
    totalAlerts: items.reduce((s, i) => s + (i.category === 'gate' ? 0 : i.count), 0),
    upcomingLeavesCount: upcomingLeaves.length,
    upcomingVisitsCount: upcomingVisits.length,
    pendingApprovalsCount,
    expiringDocsCount: expiringItems.length,
    dueDebtsCount: dueDebts.length,
    dueDebtsAmount,
    pendingRemittancesCount: pendingRemittances.length,
    insideLabCount,
  };
}

export interface CalendarDayEvent {
  id: string;
  kind: 'day_shift' | 'night_shift' | 'leave' | 'permission' | 'holiday' | 'visit';
  title: string;
  subtitle?: string;
  employeeId?: number;
  departmentId?: number;
  status?: string;
}

export interface CalendarDayCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  events: CalendarDayEvent[];
  leaveCount: number;
  hasConflict: boolean;
  conflictNote?: string;
}

/**
 * Builds a Saturday-first Arabic monthly calendar grid (42 cells) aggregating shifts,
 * leaves, permissions, official holidays, and scheduled visits with conflict detection.
 */
export function buildMonthlyScheduleGrid(
  db: HRDatabase,
  year: number,
  monthZeroBased: number,
  departmentFilter: string = 'all'
): CalendarDayCell[] {
  const empDeptMap = new Map<number, number>();
  const empNameMap = new Map<number, string>();
  for (const e of db.employees) {
    empDeptMap.set(e.EmployeeID, e.DepartmentID);
    empNameMap.set(e.EmployeeID, e.FullName);
  }
  const shiftMap = new Map<number, { ShiftName: string; StartTime: string; EndTime: string }>();
  for (const s of db.shifts) {
    shiftMap.set(s.ShiftID, { ShiftName: s.ShiftName, StartTime: s.StartTime, EndTime: s.EndTime });
  }
  const matchDept = (empId?: number | null) => {
    if (!departmentFilter || departmentFilter === 'all') return true;
    if (!empId) return false;
    return String(empDeptMap.get(empId) ?? '') === departmentFilter;
  };

  const firstOfMonth = new Date(Date.UTC(year, monthZeroBased, 1));
  // JS getUTCDay(): Sun=0..Sat=6 -> Saturday-first offset: Sat=0, Sun=1, Mon=2..Fri=6
  const startOffset = (firstOfMonth.getUTCDay() + 1) % 7;
  const gridStart = new Date(Date.UTC(year, monthZeroBased, 1 - startOffset));

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setUTCDate(gridStart.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const inCurrentMonth = d.getUTCMonth() === monthZeroBased && d.getUTCFullYear() === year;
    const events: CalendarDayEvent[] = [];

    // Holidays
    for (const h of db.holidays ?? []) {
      if (iso === h.HolidayDate) {
        events.push({
          id: `hol-${h.HolidayID}-${iso}`,
          kind: 'holiday',
          title: h.HolidayName,
          subtitle: 'عطلة رسمية',
        });
      }
    }

    // Attendance / shifts
    const activeShiftEmployees = new Set<number>();
    for (const a of db.attendance) {
      if (a.AttendanceDate !== iso || !matchDept(a.EmployeeID)) continue;
      const sh = shiftMap.get(a.ShiftID);
      const isNight =
        (sh?.ShiftName ?? '').includes('ليل') ||
        (sh?.ShiftName ?? '').includes('مساء') ||
        (sh?.StartTime ?? '08:00') >= '17:00';
      activeShiftEmployees.add(a.EmployeeID);
      events.push({
        id: `att-${a.AttendanceID}-${iso}`,
        kind: isNight ? 'night_shift' : 'day_shift',
        title: empNameMap.get(a.EmployeeID) ?? `#${a.EmployeeID}`,
        subtitle: sh?.ShiftName || (isNight ? 'وردية ليلية' : 'وردية نهارية'),
        employeeId: a.EmployeeID,
        departmentId: empDeptMap.get(a.EmployeeID),
        status: a.Status,
      });
    }

    // Leaves
    const leaveEmployees = new Set<number>();
    for (const l of db.leaveRequests) {
      if (l.Status === 'مرفوض' || !matchDept(l.EmployeeID)) continue;
      if (iso >= l.StartDate && iso <= l.EndDate) {
        leaveEmployees.add(l.EmployeeID);
        events.push({
          id: `lv-${l.LeaveID}-${iso}`,
          kind: 'leave',
          title: empNameMap.get(l.EmployeeID) ?? `#${l.EmployeeID}`,
          subtitle: l.Status,
          employeeId: l.EmployeeID,
          departmentId: empDeptMap.get(l.EmployeeID),
          status: l.Status,
        });
      }
    }

    // Permissions
    for (const p of db.permissions) {
      if (p.Status === 'مرفوض' || !matchDept(p.EmployeeID)) continue;
      if (p.PermissionDate === iso) {
        events.push({
          id: `pm-${p.PermissionID}-${iso}`,
          kind: 'permission',
          title: empNameMap.get(p.EmployeeID) ?? `#${p.EmployeeID}`,
          subtitle: 'مأذونية',
          employeeId: p.EmployeeID,
          departmentId: empDeptMap.get(p.EmployeeID),
          status: p.Status,
        });
      }
    }

    // Visits
    for (const v of db.scheduledVisits ?? []) {
      if (v.Status === 'ملغي' || !matchDept(v.HostEmployeeID)) continue;
      if (iso === v.VisitDate) {
        events.push({
          id: `vs-${v.VisitID}-${iso}`,
          kind: 'visit',
          title: v.VisitorName,
          subtitle: v.Purpose || v.Location || (v.HostEmployeeID ? empNameMap.get(v.HostEmployeeID) : v.Organization),
          employeeId: v.HostEmployeeID ?? undefined,
          departmentId: v.HostEmployeeID ? empDeptMap.get(v.HostEmployeeID) : undefined,
          status: v.Status,
        });
      }
    }

    // Detect conflicts: employee scheduled on shift AND on leave on the same day, or 2+ overlapping leaves in same dept
    const shiftLeaveOverlap = [...leaveEmployees].filter((id) => activeShiftEmployees.has(id));
    let hasConflict = false;
    let conflictNote: string | undefined;
    if (shiftLeaveOverlap.length > 0) {
      hasConflict = true;
      conflictNote = `تعارض: ${shiftLeaveOverlap.length} موظف مسجّل بالحضور والإجازة معاً`;
    } else if (leaveEmployees.size >= 2) {
      const deptLeaveCounts = new Map<number, number>();
      for (const empId of leaveEmployees) {
        const dId = empDeptMap.get(empId) ?? -1;
        deptLeaveCounts.set(dId, (deptLeaveCounts.get(dId) ?? 0) + 1);
      }
      const maxSameDept = Math.max(0, ...deptLeaveCounts.values());
      if (maxSameDept >= 2) {
        hasConflict = true;
        conflictNote = `تنبيه تغطية: ${maxSameDept} إجازات متزامنة بنفس القسم`;
      }
    }

    cells.push({
      isoDate: iso,
      dayNumber: d.getUTCDate(),
      inCurrentMonth,
      events,
      leaveCount: leaveEmployees.size,
      hasConflict,
      conflictNote,
    });
  }

  return cells;
}
