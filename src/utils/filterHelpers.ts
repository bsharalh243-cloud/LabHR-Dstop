import type { HRDatabase } from '../types/hr';

export type RequestTypeFilter = 'all' | 'leave' | 'permission' | 'visit';

/**
 * Checks whether a single ISO date (YYYY-MM-DD or YYYY-MM-DDTHH:mm...) falls within [dateFrom, dateTo] inclusive.
 */
export function matchesDateRange(
  value: string | undefined | null,
  dateFrom: string,
  dateTo: string
): boolean {
  const from = dateFrom.trim();
  const to = dateTo.trim();
  if (!from && !to) return true;
  const datePart = (value ?? '').trim().slice(0, 10);
  if (!datePart) return false;
  if (from && datePart < from) return false;
  if (to && datePart > to) return false;
  return true;
}

/**
 * Checks whether a [startDate, endDate] interval overlaps [filterFrom, filterTo] inclusive.
 */
export function matchesDateOverlap(
  startDate: string | undefined | null,
  endDate: string | undefined | null,
  filterFrom: string,
  filterTo: string
): boolean {
  const from = filterFrom.trim();
  const to = filterTo.trim();
  if (!from && !to) return true;
  const start = (startDate ?? '').trim().slice(0, 10);
  const end = (endDate ?? startDate ?? '').trim().slice(0, 10);
  if (!start && !end) return false;
  const effStart = start || end;
  const effEnd = end || start;
  if (from && effEnd < from) return false;
  if (to && effStart > to) return false;
  return true;
}

/**
 * Checks whether an employee belongs to the selected department ('all' matches everything).
 */
export function matchesEmployeeDept(
  dbOrEmployees: Pick<HRDatabase, 'employees'> | HRDatabase['employees'],
  employeeId: number | undefined | null,
  departmentFilter: string
): boolean {
  if (!departmentFilter || departmentFilter === 'all') return true;
  if (!employeeId) return false;
  const list = Array.isArray(dbOrEmployees) ? dbOrEmployees : dbOrEmployees.employees;
  const emp = list.find((e) => e.EmployeeID === employeeId);
  return emp ? String(emp.DepartmentID) === departmentFilter : false;
}

/**
 * Checks whether a direct DepartmentID (e.g. on an expense or position) matches the filter.
 */
export function matchesDirectDept(
  departmentId: number | undefined | null,
  departmentFilter: string
): boolean {
  if (!departmentFilter || departmentFilter === 'all') return true;
  if (!departmentId) return false;
  return String(departmentId) === departmentFilter;
}

/**
 * Matches a comma/whitespace-insensitive Arabic or Latin search term against candidate fields.
 */
export function matchesSearchText(
  searchQuery: string,
  fields: Array<string | number | undefined | null>
): boolean {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) =>
    f !== undefined && f !== null && String(f).toLowerCase().includes(q)
  );
}
