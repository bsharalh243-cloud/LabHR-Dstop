import type { HRDatabase } from '../types/hr';
import { computeComprehensiveAnalytics, runDataDoctor } from './analyticsAndDoctor';
import { getEmployeeLeaveSummary, getExpiringComplianceItems } from './hrEngine';
import { buildAllEmployees360Matrix } from './employee360';

export interface LiveQueryPreviewResult {
  headers: string[];
  rows: Array<Array<string | number>>;
  note: string;
}

export function previewAccessQuery(db: HRDatabase, queryName: string): LiveQueryPreviewResult | null {
  const empMap = new Map(db.employees.map((e) => [e.EmployeeID, e]));
  const deptMap = new Map(db.departments.map((d) => [d.DepartmentID, d]));
  const posMap = new Map(db.positions.map((p) => [p.PositionID, p]));
  const finMap = new Map(db.employeeFinancial.map((f) => [f.EmployeeID, f]));
  const analytics = computeComprehensiveAnalytics(db);
  const issues = runDataDoctor(db);

  switch (queryName) {
    case 'qryExecutiveKPISnapshot':
      return {
        headers: ['م', 'المحور', 'المؤشر الإحصائي', 'القيمة الحالية', 'ملاحظات تحليلية'],
        rows: [
          [1, 'القوى العاملة', 'الموظفون النشطون', analytics.activeEmployees, `من أصل ${analytics.totalEmployees} سجل موظف`],
          [2, 'الرواتب والمالية', 'إجمالي صافي الرواتب', analytics.totalNetPayroll.toLocaleString('en-US'), db.settings.Currency],
          [3, 'الرواتب والمالية', 'متوسط صافي الراتب', Math.round(analytics.avgNetSalary).toLocaleString('en-US'), `إجمالي الأساسي: ${analytics.totalBasicSalary.toLocaleString('en-US')}`],
          [4, 'الحضور والانضباط', 'نسبة الالتزام بالدوام', `${analytics.punctualityRate}%`, `إجمالي الإضافي: ${analytics.totalOvertimeHours} ساعة`],
          [5, 'السلف والعهد', 'رصيد السلف المتبقي', analytics.loansRemaining.toLocaleString('en-US'), `نسبة التحصيل: ${analytics.loansCollectionRate}%`],
          [6, 'الطلبات والامتثال', 'طلبات إجازة ومأذونيات معلقة', analytics.pendingLeavesCount + analytics.pendingPermissionsCount, `تنبيهات وثائق: ${analytics.complianceAlertsTotal}`],
          [7, 'التقييم والتدريب', 'متوسط تقييم الأداء', `${analytics.avgAppraisalScore}/100`, `ساعات التدريب: ${analytics.totalTrainingHours}`],
          [8, 'صحة البيانات', 'فحص قاعدة البيانات', issues.filter((i) => i.severity === 'error' || i.severity === 'warning').length === 0 ? 'سليمة' : `${issues.filter((i) => i.severity !== 'info').length} ملاحظات`, 'مطابقة 1:1 للقرار 1 = 2'],
        ],
        note: 'نتائج محسوبة لحظياً من بياناتك الحالية — تطابق مخرجات qryExecutiveKPISnapshot داخل Access.',
      };

    case 'qryEmployeesFull':
      return {
        headers: ['الرقم الوظيفي', 'الاسم الكامل', 'الإدارة', 'المنصب', 'الجوال', 'الراتب الأساسي', 'الحالة'],
        rows: db.employees.map((e) => [
          e.EmployeeCode,
          e.FullName,
          deptMap.get(e.DepartmentID)?.DepartmentName ?? '—',
          posMap.get(e.PositionID)?.PositionName ?? '—',
          e.Mobile,
          (finMap.get(e.EmployeeID)?.BasicSalary ?? 0).toLocaleString('en-US'),
          e.Status,
        ]),
        note: 'دمج الجداول الثلاثة المقسمة 1:1 (tblEmployees + tblEmployeeFinancial + tblEmployeeCompliance).',
      };

    case 'qryDepartmentCosts':
      return {
        headers: ['الرمز', 'الإدارة', 'العدد', 'إجمالي الأساسي', 'إجمالي الصافي', 'المتوسط', 'متوسط التقييم'],
        rows: analytics.byDepartment.map((d) => [
          d.code,
          d.name,
          d.headcount,
          Math.round(d.basicSum).toLocaleString('en-US'),
          Math.round(d.netSum).toLocaleString('en-US'),
          Math.round(d.avgSalary).toLocaleString('en-US'),
          `${d.avgScore}/100`,
        ]),
        note: 'مجمع حسب الإدارة مع حساب العدد والإجمالي والمتوسط ومتوسط تقييم الأداء.',
      };

    case 'qryPayrollMonthlySummary': {
      const grouped = new Map<string, { count: number; basic: number; allow: number; ot: number; loans: number; ded: number; net: number }>();
      for (const p of db.payroll) {
        const cur = grouped.get(p.PayrollMonth) ?? { count: 0, basic: 0, allow: 0, ot: 0, loans: 0, ded: 0, net: 0 };
        cur.count += 1;
        cur.basic += p.BasicSalary;
        cur.allow += p.TotalAllowances;
        cur.ot += p.OvertimePay;
        cur.loans += p.LoanInstallment;
        cur.ded += p.TotalDeductions;
        cur.net += p.NetSalary;
        grouped.set(p.PayrollMonth, cur);
      }
      return {
        headers: ['الشهر', 'القسائم', 'الأساسي', 'البدلات', 'الإضافي', 'السلف', 'الخصومات', 'الصافي'],
        rows: Array.from(grouped.entries()).map(([m, v]) => [
          m,
          v.count,
          Math.round(v.basic).toLocaleString('en-US'),
          Math.round(v.allow).toLocaleString('en-US'),
          Math.round(v.ot).toLocaleString('en-US'),
          Math.round(v.loans).toLocaleString('en-US'),
          Math.round(v.ded).toLocaleString('en-US'),
          Math.round(v.net).toLocaleString('en-US'),
        ]),
        note: 'تجميع شهري لكل بنود الرواتب والخصومات وصافي الصرف.',
      };
    }

    case 'qryAttendanceSummary': {
      const grouped = new Map<string, { code: string; name: string; month: string; onTime: number; late: number; absent: number; lateMin: number; ot: number }>();
      for (const a of db.attendance) {
        const emp = empMap.get(a.EmployeeID);
        if (!emp) continue;
        const month = a.AttendanceDate.slice(0, 7);
        const key = `${a.EmployeeID}-${month}`;
        const cur = grouped.get(key) ?? { code: emp.EmployeeCode, name: emp.FullName, month, onTime: 0, late: 0, absent: 0, lateMin: 0, ot: 0 };
        if (a.Status === 'حاضر') cur.onTime += 1;
        if (a.Status === 'متأخر') cur.late += 1;
        if (a.Status === 'غائب') cur.absent += 1;
        cur.lateMin += a.LateMinutes;
        cur.ot += a.OvertimeHours;
        grouped.set(key, cur);
      }
      return {
        headers: ['الرقم', 'الاسم', 'الشهر', 'حاضر', 'متأخر', 'غائب', 'دقائق التأخير', 'ساعات الإضافي'],
        rows: Array.from(grouped.values()).map((r) => [r.code, r.name, r.month, r.onTime, r.late, r.absent, r.lateMin, Math.round(r.ot * 10) / 10]),
        note: 'ملخص الانضباط والعمل الإضافي لكل موظف وشهراً.',
      };
    }

    case 'qryLeaveBalances': {
      const year = Number(db.settings.ActivePayrollMonth.slice(0, 4)) || 2026;
      return {
        headers: ['الرقم', 'الاسم الكامل', 'الاستحقاق السنوي', 'مستهلك مدفوع', 'غير مدفوع', 'المتبقي'],
        rows: db.employees.map((e) => {
          const s = getEmployeeLeaveSummary(db, e.EmployeeID, year);
          return [e.EmployeeCode, e.FullName, s.entitlement, s.usedPaidDays, s.usedUnpaidDays, s.remainingPaidDays];
        }),
        note: `أرصدة الإجازات لعام ${year} مقارنةً بجدول tblEmployeeFinancial.`,
      };
    }

    case 'qryActiveLoans':
      return {
        headers: ['الرقم', 'الاسم الكامل', 'إجمالي السلفة', 'القسط الشهري', 'المسدد', 'المتبقي', 'نسبة التحصيل'],
        rows: db.loans
          .filter((l) => l.Status === 'نشطة')
          .map((l) => {
            const emp = empMap.get(l.EmployeeID);
            const rem = Math.max(0, l.TotalAmount - l.PaidAmount);
            const pct = l.TotalAmount > 0 ? Math.round((l.PaidAmount / l.TotalAmount) * 1000) / 10 : 0;
            return [
              emp?.EmployeeCode ?? '—',
              emp?.FullName ?? '—',
              l.TotalAmount.toLocaleString('en-US'),
              l.MonthlyInstallment.toLocaleString('en-US'),
              l.PaidAmount.toLocaleString('en-US'),
              rem.toLocaleString('en-US'),
              `${pct}%`,
            ];
          }),
        note: 'السلف النشطة فقط مع نسبة التحصيل التلقائية.',
      };

    case 'qryExpiringDocuments': {
      const alerts = getExpiringComplianceItems(db, '2026-12-19', db.settings.ComplianceAlertDays);
      return {
        headers: ['الرقم', 'الاسم الكامل', 'نوع التنبيه', 'تاريخ الانتهاء', 'الأيام المتبقية', 'الأولوية'],
        rows: alerts.map((a) => [a.employeeCode, a.employeeName, a.category, a.expiryDate, a.daysRemaining, a.severity]),
        note: `الوثائق المنتهية أو القريبة من الانتهاء خلال ${db.settings.ComplianceAlertDays} يوماً.`,
      };
    }

    case 'qryAssetsCustody':
      return {
        headers: ['الرقم', 'الموظف', 'الإدارة', 'الأصل', 'الرقم التسلسلي', 'الحالة'],
        rows: db.assets
          .filter((a) => a.Status !== 'مرتجع')
          .map((a) => {
            const emp = empMap.get(a.EmployeeID);
            return [
              emp?.EmployeeCode ?? '—',
              emp?.FullName ?? '—',
              emp ? deptMap.get(emp.DepartmentID)?.DepartmentName ?? '—' : '—',
              a.AssetName,
              a.SerialNo,
              a.Status,
            ];
          }),
        note: 'العهد القائمة غير المرتجعة للاستخدام في إخلاء الطرف.',
      };

    case 'qryWorkforceByNationality': {
      const counts = new Map<string, number>();
      for (const e of db.employees) {
        if (!e.IsActive || e.Status === 'منتهي') continue;
        const key = e.Nationality || 'غير محدد';
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const total = Array.from(counts.values()).reduce((s, n) => s + n, 0) || 1;
      return {
        headers: ['الجنسية', 'عدد الموظفين', 'النسبة %'],
        rows: Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([nat, cnt]) => [nat, cnt, `${Math.round((cnt / total) * 1000) / 10}%`]),
        note: 'توزيع القوى العاملة النشطة حسب الجنسية.',
      };
    }

    case 'qryTenureBrackets':
      return {
        headers: ['فئة الأقدمية', 'عدد الموظفين'],
        rows: analytics.byTenure.map((t) => [t.name, t.value]),
        note: 'توزيع الموظفين حسب سنوات الخدمة في المنشأة.',
      };

    case 'qryAllowancesBreakdown': {
      const map = new Map<string, { count: number; total: number }>();
      for (const al of db.allowances) {
        const cur = map.get(al.AllowanceType) ?? { count: 0, total: 0 };
        cur.count += 1;
        cur.total += al.Amount;
        map.set(al.AllowanceType, cur);
      }
      return {
        headers: ['نوع البدل', 'عدد السجلات', 'إجمالي المبلغ'],
        rows: Array.from(map.entries()).map(([k, v]) => [k, v.count, v.total.toLocaleString('en-US')]),
        note: 'تجميع البدلات الشهرية حسب النوع.',
      };
    }

    case 'qryOrgChartHierarchy': {
      const counts = new Map<number, number>();
      for (const e of db.employees) {
        if (e.DirectManagerID) counts.set(e.DirectManagerID, (counts.get(e.DirectManagerID) ?? 0) + 1);
      }
      return {
        headers: ['رمز المدير', 'اسم المدير', 'الإدارة', 'عدد المرؤوسين المباشرين'],
        rows: Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([mId, cnt]) => {
            const m = empMap.get(mId);
            return [m?.EmployeeCode ?? '—', m?.FullName ?? '—', m ? deptMap.get(m.DepartmentID)?.DepartmentName ?? '—' : '—', cnt];
          }),
        note: 'يعرض كل مدير مباشر وعدد الموظفين التابعين له.',
      };
    }

    case 'qryWorkforceByGenderAndType': {
      const map = new Map<string, { g: string; t: string; c: string; n: number }>();
      for (const e of db.employees) {
        if (!e.IsActive) continue;
        const key = `${e.Gender}|${e.EmploymentType}|${e.EmployeeCategory}`;
        const cur = map.get(key) ?? { g: e.Gender, t: e.EmploymentType, c: e.EmployeeCategory, n: 0 };
        cur.n += 1;
        map.set(key, cur);
      }
      return {
        headers: ['الجنس', 'نوع التوظيف', 'الفئة', 'العدد'],
        rows: Array.from(map.values()).map((r) => [r.g, r.t, r.c, r.n]),
        note: 'تحليل ديموغرافي لنسبة الدوام الدائم والمحدد والمتعاقدين.',
      };
    }

    case 'qryPayrollDetailedSlip':
      return {
        headers: ['الشهر', 'الرمز', 'الموظف', 'الإدارة', 'البنك', 'الآيبان', 'الأساسي', 'البدلات', 'الاستقطاعات', 'الصافي', 'الحالة'],
        rows: db.payroll.map((pr) => {
          const e = empMap.get(pr.EmployeeID);
          const f = finMap.get(pr.EmployeeID);
          return [
            pr.PayrollMonth,
            e?.EmployeeCode ?? '—',
            e?.FullName ?? '—',
            e ? deptMap.get(e.DepartmentID)?.DepartmentName ?? '—' : '—',
            f?.BankName || '—',
            f?.IBAN || '—',
            pr.BasicSalary.toLocaleString('en-US'),
            pr.TotalAllowances.toLocaleString('en-US'),
            pr.TotalDeductions.toLocaleString('en-US'),
            pr.NetSalary.toLocaleString('en-US'),
            pr.Status,
          ];
        }),
        note: 'تفصيل كامل لقسائم الرواتب مع الحساب البنكي والآيبان.',
      };

    case 'qrySalaryBandsByPosition':
      return {
        headers: ['المنصب', 'الدرجة', 'الحد الأدنى', 'الحد الأعلى', 'عدد الشاغلين', 'متوسط الفعلي'],
        rows: db.positions.map((pos) => {
          const incs = db.employees.filter((e) => e.PositionID === pos.PositionID && e.IsActive);
          const avg = incs.length > 0 ? Math.round(incs.reduce((s, e) => s + (finMap.get(e.EmployeeID)?.BasicSalary ?? 0), 0) / incs.length) : 0;
          return [
            pos.PositionName,
            pos.JobGrade,
            pos.MinSalary.toLocaleString('en-US'),
            pos.MaxSalary.toLocaleString('en-US'),
            incs.length,
            avg.toLocaleString('en-US'),
          ];
        }),
        note: 'مقارنة الرواتب الفعلية بنطاق الأجر المعتمد لكل منصب وظيفي.',
      };

    case 'qryBonusesAndPenaltiesMonthly': {
      const bRows = db.bonuses.map((b) => {
        const e = empMap.get(b.EmployeeID);
        return [e?.EmployeeCode ?? '—', e?.FullName ?? '—', b.Month, 'مكافأة', b.BonusType, `+${b.Amount.toLocaleString('en-US')}`];
      });
      const pRows = db.penalties.map((p) => {
        const e = empMap.get(p.EmployeeID);
        return [e?.EmployeeCode ?? '—', e?.FullName ?? '—', p.Month, 'جزاء', p.PenaltyType, `-${p.Amount.toLocaleString('en-US')}`];
      });
      return {
        headers: ['الرمز', 'الموظف', 'الشهر', 'النوع', 'البند', 'الأثر المالي'],
        rows: [...bRows, ...pRows],
        note: 'صافي المكافآت المضافة والجزاءات المخصومة شهرياً.',
      };
    }

    case 'qryAttendanceDailyKPI':
      return {
        headers: ['التاريخ', 'في الموعد', 'متأخر', 'غائب', 'إجازة'],
        rows: [...analytics.attendanceTrend].reverse().map((d) => [d.date, d.onTime, d.late, d.absent, d.leave]),
        note: 'تتبع يومي للانضباط والغياب والتأخير عبر جميع الموظفين.',
      };

    case 'qryPendingApprovals': {
      const lvRows = db.leaveRequests
        .filter((l) => l.Status === 'قيد الانتظار')
        .map((l) => {
          const e = empMap.get(l.EmployeeID);
          return ['إجازة', l.LeaveID, e?.EmployeeCode ?? '—', e?.FullName ?? '—', l.StartDate, `${l.DaysCount} يوم`, l.Status];
        });
      const pmRows = db.permissions
        .filter((p) => p.Status === 'قيد الانتظار')
        .map((p) => {
          const e = empMap.get(p.EmployeeID);
          return ['مأذونية', p.PermissionID, e?.EmployeeCode ?? '—', e?.FullName ?? '—', p.PermissionDate, `${p.HoursCount} ساعة`, p.Status];
        });
      return {
        headers: ['النوع', 'المرجع', 'الرمز', 'الموظف', 'التاريخ', 'المدة', 'الحالة'],
        rows: [...lvRows, ...pmRows].length > 0 ? [...lvRows, ...pmRows] : [['—', 0, '—', 'لا توجد طلبات معلقة حالياً', '—', '—', 'مكتمل']],
        note: 'قائمة موحدة بجميع طلبات الإجازة والمأذونيات بانتظار الاعتماد.',
      };
    }

    case 'qryPerformanceTraining':
      return {
        headers: ['الرمز', 'الموظف', 'الإدارة', 'متوسط التقييم', 'إجمالي ساعات التدريب'],
        rows: db.employees.map((e) => {
          const apps = db.appraisals.filter((a) => a.EmployeeID === e.EmployeeID);
          const avg = apps.length > 0 ? `${Math.round((apps.reduce((s, a) => s + a.Score, 0) / apps.length) * 10) / 10}/100` : '—';
          const hrs = db.training.filter((t) => t.EmployeeID === e.EmployeeID).reduce((s, t) => s + t.Hours, 0);
          return [e.EmployeeCode, e.FullName, deptMap.get(e.DepartmentID)?.DepartmentName ?? '—', avg, `${hrs} س`];
        }),
        note: 'يربط متوسط تقييم الأداء بساعات التدريب المكتسبة لكل موظف.',
      };

    case 'qryProjectsBudgetSummary':
      return {
        headers: ['رمز المشروع', 'اسم المشروع', 'العميل', 'الحالة', 'المعتمد', 'المصروف', 'المتبقي', 'نسبة التنفيذ'],
        rows: analytics.projectBudgetSeries.map((p) => [
          p.code,
          p.name,
          (db.projects ?? []).find((x) => x.ProjectID === p.projectId)?.ClientName || '—',
          p.status,
          p.budget.toLocaleString('en-US'),
          p.spent.toLocaleString('en-US'),
          p.remaining.toLocaleString('en-US'),
          `${p.utilizationPct}%`,
        ]),
        note: 'متابعة الميزانية المعتمدة والمصروف الفعلي ونسب التنفيذ لكل مشروع.',
      };

    case 'qrySitesByProject': {
      const prjMap = new Map((db.projects ?? []).map((p) => [p.ProjectID, p]));
      return {
        headers: ['رمز الموقع', 'الموقع', 'المشروع', 'المنطقة', 'المدينة', 'المشرف', 'الحالة'],
        rows: (db.sites ?? []).map((s) => [
          s.SiteCode,
          s.SiteName,
          prjMap.get(s.ProjectID)?.ProjectName ?? '—',
          s.Region,
          s.City,
          s.SupervisorID ? empMap.get(s.SupervisorID)?.FullName ?? '—' : '—',
          s.Status,
        ]),
        note: 'حصر المواقع الميدانية وربطها بالمشاريع والمشرفين.',
      };
    }

    case 'qryWorkCyclesDays': {
      const prjMap = new Map((db.projects ?? []).map((p) => [p.ProjectID, p]));
      const siteMap = new Map((db.sites ?? []).map((s) => [s.SiteID, s]));
      const daySpan = (s?: string, e?: string) => {
        if (!s || !e) return 0;
        const d = Math.floor((new Date(e).getTime() - new Date(s).getTime()) / 86400000);
        return d >= 0 ? d + 1 : 0;
      };
      return {
        headers: ['الدورة', 'الموظف', 'المشروع', 'الموقع', 'أيام العمل', 'أيام الراحة', 'الإجمالي', 'الحالة'],
        rows: (db.workCycles ?? []).map((c) => {
          const w = daySpan(c.WorkStartDate, c.WorkEndDate);
          const r = daySpan(c.RestStartDate, c.RestEndDate);
          return [
            c.CycleCode,
            empMap.get(c.EmployeeID)?.FullName ?? '—',
            c.ProjectID ? prjMap.get(c.ProjectID)?.ProjectName ?? '—' : '—',
            c.SiteID ? siteMap.get(c.SiteID)?.SiteName ?? '—' : '—',
            w,
            r,
            w + r,
            c.Status,
          ];
        }),
        note: 'تُحتسب دورات العمل بالأيام فقط والراحة الدورية مدفوعة لا تُخصم غياباً.',
      };
    }

    case 'qryWorkCyclesOverlaps': {
      const cycles = db.workCycles ?? [];
      const rows: Array<Array<string | number>> = [];
      for (let i = 0; i < cycles.length; i++) {
        const a = cycles[i];
        if (a.Status === 'ملغى') continue;
        const aEnd = a.RestEndDate || a.WorkEndDate;
        for (let j = i + 1; j < cycles.length; j++) {
          const b = cycles[j];
          if (b.Status === 'ملغى' || a.EmployeeID !== b.EmployeeID) continue;
          const bEnd = b.RestEndDate || b.WorkEndDate;
          if (a.WorkStartDate <= bEnd && b.WorkStartDate <= aEnd) {
            rows.push([a.CycleCode, b.CycleCode, empMap.get(a.EmployeeID)?.FullName ?? '—', `${a.WorkStartDate} → ${aEnd}`, `${b.WorkStartDate} → ${bEnd}`]);
          }
        }
      }
      return {
        headers: ['الدورة الأولى', 'الدورة الثانية', 'الموظف', 'فترة الأولى', 'فترة الثانية'],
        rows: rows.length > 0 ? rows : [['—', '—', 'لا توجد تداخلات زمنية حالياً', '—', '—']],
        note: 'فحص تلقائي لتعارض فترات دورات العمل لنفس الموظف.',
      };
    }

    case 'qryLabMovesDuration': {
      const prjMap = new Map((db.projects ?? []).map((p) => [p.ProjectID, p]));
      const stay = (a: string, b?: string) => {
        const end = b || '2026-12-19';
        const d = Math.floor((new Date(end).getTime() - new Date(a).getTime()) / 86400000);
        return d >= 0 ? d + 1 : 0;
      };
      return {
        headers: ['الرمز', 'الموظف', 'المعمل / المخيم', 'المشروع', 'الدخول', 'الخروج', 'الأيام', 'الحالة'],
        rows: (db.labMoves ?? []).map((m) => [
          m.MoveCode,
          empMap.get(m.EmployeeID)?.FullName ?? '—',
          m.LabName,
          m.ProjectID ? prjMap.get(m.ProjectID)?.ProjectName ?? '—' : '—',
          m.EntryDate,
          m.ExitDate || 'موجود حالياً',
          stay(m.EntryDate, m.ExitDate),
          m.Status,
        ]),
        note: 'سجل حركة دخول وخروج المعمل ومدة الإقامة بالأيام.',
      };
    }

    case 'qryLabCurrentlyInside': {
      const stay = (a: string) => {
        const d = Math.floor((new Date('2026-12-19').getTime() - new Date(a).getTime()) / 86400000);
        return d >= 0 ? d + 1 : 0;
      };
      const open = (db.labMoves ?? []).filter((m) => m.Status === 'مفتوح' && !m.ExitDate);
      return {
        headers: ['الرمز', 'الموظف', 'المعمل / المخيم', 'تاريخ الدخول', 'أيام الإقامة حتى اليوم', 'السبب'],
        rows:
          open.length > 0
            ? open.map((m) => [m.MoveCode, empMap.get(m.EmployeeID)?.FullName ?? '—', m.LabName, m.EntryDate, stay(m.EntryDate), m.Reason || '—'])
            : [['—', 'لا يوجد موظفون داخل المعمل حالياً', '—', '—', 0, '—']],
        note: 'رصد لحظي للموجودين داخل المعمل أو المخيم الميداني الآن.',
      };
    }

    case 'qryHolidaysCalendar': {
      const prjMap = new Map((db.projects ?? []).map((p) => [p.ProjectID, p]));
      return {
        headers: ['التاريخ', 'المناسبة', 'النوع', 'نطاق التطبيق', 'ملاحظات'],
        rows: (db.holidays ?? []).map((h) => [
          h.HolidayDate,
          h.HolidayName,
          h.HolidayType,
          h.AppliesToAll ? 'جميع الموظفين' : h.ProjectID ? prjMap.get(h.ProjectID)?.ProjectName ?? 'مشروع محدد' : 'مخصص',
          h.Notes || '—',
        ]),
        note: 'تقويم العطلات الرسمية والمشروطة بمشروع محدد.',
      };
    }

    case 'qryCareRecordsSummary': {
      const map = new Map<string, { type: string; status: string; count: number; total: number }>();
      for (const c of db.careRecords ?? []) {
        const key = `${c.CareType}|${c.Status}`;
        const cur = map.get(key) ?? { type: c.CareType, status: c.Status, count: 0, total: 0 };
        cur.count += 1;
        cur.total += c.Amount || 0;
        map.set(key, cur);
      }
      return {
        headers: ['نوع الرعاية', 'الحالة', 'عدد السجلات', 'الإجمالي', 'المتوسط'],
        rows: Array.from(map.values()).map((r) => [
          r.type,
          r.status,
          r.count,
          r.total.toLocaleString('en-US'),
          Math.round(r.total / Math.max(1, r.count)).toLocaleString('en-US'),
        ]),
        note: 'تحليل الرعاية الطبية والاجتماعية المنفصلة محاسبياً عن مسير الرواتب.',
      };
    }

    case 'qryPayrollBankWPS':
      return {
        headers: ['الشهر', 'الرمز', 'الموظف', 'الهوية', 'البنك', 'الآيبان', 'طريقة الصرف', 'الصافي', 'الحالة'],
        rows: db.payroll.map((pr) => {
          const e = empMap.get(pr.EmployeeID);
          const f = finMap.get(pr.EmployeeID);
          return [
            pr.PayrollMonth,
            e?.EmployeeCode ?? '—',
            e?.FullName ?? '—',
            e?.NationalID ?? '—',
            f?.BankName || '—',
            f?.IBAN || '—',
            f?.PaymentMethod || '—',
            pr.NetSalary.toLocaleString('en-US'),
            pr.Status,
          ];
        }),
        note: 'كشف جاهز لإجراءات التحويل البنكي ونظام حماية الأجور (WPS).',
      };

    case 'qrySalaryDistributionBrackets':
      return {
        headers: ['شريحة الراتب الأساسي', 'عدد الموظفين', 'النسبة %'],
        rows: analytics.salaryBrackets.map((b) => [
          b.name,
          b.value,
          `${analytics.activeEmployees > 0 ? Math.round((b.value / analytics.activeEmployees) * 1000) / 10 : 0}%`,
        ]),
        note: 'توزيع الموظفين النشطين على شرائح الرواتب الأساسية الأربع.',
      };

    case 'qryDataHealthCheck':
    case 'qryDataDoctorOrphans':
      return {
        headers: ['الفئة', 'الشدة', 'العنوان', 'قابل للإصلاح التلقائي'],
        rows:
          issues.length === 0
            ? [['عام', 'سليم', 'لا توجد أي أخطاء أو سجلات فرعية مفقودة في قاعدة البيانات.', '—']]
            : issues.map((i) => [i.category, i.severity, i.title, i.autoFixable ? 'نعم' : 'استشاري']),
        note: 'نتائج فحص سلامة الجداول المقسمة 1:1 والروابط المرجعية.',
      };

    case 'qryEmployee360Master': {
      const matrix = buildAllEmployees360Matrix(db);
      return {
        headers: ['الرمز', 'الاسم الكامل', 'الإدارة', 'المنصب', 'الأساسي', 'البدلات', 'الصافي', 'السلف المتبقية', 'رصيد الإجازة', 'الانضباط %', 'التقييم', 'التدريب س', 'العهد', 'السجلات المرتبطة'],
        rows: matrix.map((r) => [
          r.EmployeeCode,
          r.FullName,
          r.DepartmentName,
          r.PositionName,
          r.BasicSalary.toLocaleString('en-US'),
          r.TotalAllowances.toLocaleString('en-US'),
          r.NetSalary.toLocaleString('en-US'),
          r.LoansRemaining.toLocaleString('en-US'),
          r.RemainingLeaveDays,
          `${r.PunctualityRate}%`,
          r.AvgAppraisalScore || '—',
          r.TrainingHoursTotal,
          r.AssetsInCustodyCount,
          r.TotalLinkedRecords,
        ]),
        note: 'استعلام شامل 360° يدمج كافة بيانات الموظف المقسمة 1:1 مع جميع ارتباطاته عبر النظام.',
      };
    }

    case 'qryAllEmployees360Summary': {
      const matrix = buildAllEmployees360Matrix(db);
      return {
        headers: ['الرمز', 'الاسم', 'الحالة', 'المكافآت', 'الجزاءات', 'الخصومات', 'السلف المتبقية', 'مشاريع يديرها', 'دورات عمل', 'معمل', 'طلبات إضافي', 'وثائق', 'عهد'],
        rows: matrix.map((r) => [
          r.EmployeeCode,
          r.FullName,
          r.Status,
          r.AllTimeBonuses.toLocaleString('en-US'),
          r.AllTimePenalties.toLocaleString('en-US'),
          r.AllTimeCustomDeductions.toLocaleString('en-US'),
          r.LoansRemaining.toLocaleString('en-US'),
          r.ManagedProjectsCount,
          r.WorkCyclesCount,
          r.LabMovesCount,
          r.OvertimeRequestsCount,
          r.DocumentsCount,
          r.AssetsInCustodyCount,
        ]),
        note: 'مصفوفة شاملة 360° لجميع الموظفين تشمل الرواتب والبدلات والمكافآت والميدان والامتثال والعهد.',
      };
    }

    default:
      return null;
  }
}
