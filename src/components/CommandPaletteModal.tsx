import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import type { HRDatabase, NavSectionId } from '../types/hr';

interface CommandPaletteModalProps {
  open: boolean;
  db: HRDatabase;
  onClose: () => void;
  onNavigate: (section: NavSectionId) => void;
  onOpenEmployee: (employeeId: number) => void;
  onNewEmployee: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  group: string;
  action: () => void;
}

export function CommandPaletteModal({
  open,
  db,
  onClose,
  onNavigate,
  onOpenEmployee,
  onNewEmployee,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const navs: PaletteItem[] = [
      { id: 'n-dash', label: 'لوحة المعلومات والإحصائيات', hint: 'مؤشرات ورسوم بيانية', group: 'التنقل', action: () => onNavigate('dashboard') },
      { id: 'n-rep', label: 'مركز التقارير الشامل', hint: '26 تقريراً وملف 360° للطباعة والتصدير', group: 'التنقل', action: () => onNavigate('reports') },
      { id: 'n-org', label: 'الهيكل التنظيمي', hint: 'الإدارات والوظائف', group: 'التنقل', action: () => onNavigate('organization') },
      { id: 'n-field', label: 'المواقع والعمل الميداني', hint: 'المواقع · دورات العمل · تحركات المعمل', group: 'التنقل', action: () => onNavigate('fieldops') },
      { id: 'n-emp', label: 'الموظفون', hint: 'الملفات الثلاثة المقسمة 1:1 والمرفقات', group: 'التنقل', action: () => onNavigate('employees') },
      { id: 'n-cnt', label: 'العقود والبدلات', hint: 'تعديل وإضافة عقود', group: 'التنقل', action: () => onNavigate('contracts') },
      { id: 'n-att', label: 'الحضور والورديات', hint: 'استيراد Excel/CSV · ورديتان ليلية ونهارية', group: 'التنقل', action: () => onNavigate('attendance') },
      { id: 'n-lv', label: 'الإجازات والمأذونيات والعطلات', hint: 'الأرصدة والموافقات الجماعية والعطلات', group: 'التنقل', action: () => onNavigate('leaves') },
      { id: 'n-pay', label: 'مسير الرواتب', hint: 'احتساب وصرف وتصحيح', group: 'التنقل', action: () => onNavigate('payroll') },
      { id: 'n-ln', label: 'السلف والمكافآت والرعاية والمساعدات والعُهد', hint: 'متابعة السلف والرعاية والمساعدات والعُهد', group: 'التنقل', action: () => onNavigate('loans') },
      { id: 'n-perf', label: 'التقييم والتدريب', hint: 'الأداء والدورات', group: 'التنقل', action: () => onNavigate('performance') },
      { id: 'n-act', label: 'المحاسبة والسندات المالية', hint: 'دليل الحسابات والقيود والسندات', group: 'التنقل', action: () => onNavigate('accounting') },
      { id: 'n-exp', label: 'مصروفات ونفقات', hint: 'تسجيل ومتابعة المصروفات والنفقات', group: 'التنقل', action: () => onNavigate('expenses') },
      { id: 'n-sup', label: 'المشتريات والمخازن', hint: 'الموردون وأوامر الشراء والمخزون', group: 'التنقل', action: () => onNavigate('supply') },
      { id: 'n-acc', label: 'أستوديو Microsoft Access', hint: 'بناء .accdb · 47 جدولاً · 34 استعلاماً', group: 'التنقل', action: () => onNavigate('schema') },
      { id: 'n-set', label: 'مركز التحكم والإعدادات', hint: 'الشعار · المعادلات · الصلاحيات · النسخ الاحتياطي', group: 'التنقل', action: () => onNavigate('settings') },
      { id: 'n-gate', label: 'الدخول والخروج من وإلى المعمل', hint: 'سجل البوابة المباشر للموظفين والزوار', group: 'التنقل', action: () => onNavigate('gate_log') },
      { id: 'n-sched', label: 'جدولة الزيارات والإجازات', hint: 'الجدول الزمني الموحد للزيارات والإجازات', group: 'التنقل', action: () => onNavigate('schedule') },
      { id: 'n-debts', label: 'المديونيات والحوالات', hint: 'ديون لنا/علينا والحوالات الصادرة والواردة', group: 'التنقل', action: () => onNavigate('debts') },
      { id: 'a-new', label: 'إضافة موظف جديد', hint: 'فتح نموذج الإدخال المرن', group: 'إجراءات سريعة', action: onNewEmployee },
    ];
    const emps: PaletteItem[] = db.employees.map((e) => ({
      id: `e-${e.EmployeeID}`,
      label: e.FullName,
      hint: `${e.EmployeeCode} · ${e.Status} · ${e.Mobile}`,
      group: 'الموظفون',
      action: () => onOpenEmployee(e.EmployeeID),
    }));
    const depts: PaletteItem[] = db.departments.map((d) => ({
      id: `d-${d.DepartmentID}`,
      label: d.DepartmentName,
      hint: `إدارة · ${d.DepartmentCode}`,
      group: 'الإدارات',
      action: () => onNavigate('organization'),
    }));
    const positions: PaletteItem[] = db.positions.map((p) => ({
      id: `pos-${p.PositionID}`,
      label: p.PositionName,
      hint: `وظيفة · الدرجة ${p.JobGrade}`,
      group: 'الوظائف',
      action: () => onNavigate('organization'),
    }));
    const projects: PaletteItem[] = (db.projects ?? []).map((p) => ({
      id: `prj-${p.ProjectID}`,
      label: p.ProjectName,
      hint: `${p.ProjectCode} · ${p.ClientName} · ${p.Status}`,
      group: 'المشاريع',
      action: () => onNavigate('fieldops'),
    }));
    const sites: PaletteItem[] = (db.sites ?? []).map((s) => ({
      id: `site-${s.SiteID}`,
      label: s.SiteName,
      hint: `${s.SiteCode} · ${s.City} · ${s.Status}`,
      group: 'المواقع',
      action: () => onNavigate('fieldops'),
    }));
    const cycles: PaletteItem[] = (db.workCycles ?? []).map((c) => {
      const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID)?.FullName ?? '';
      return {
        id: `cyc-${c.CycleID}`,
        label: `${c.CycleCode} — ${emp}`,
        hint: `دورة عمل · ${c.WorkStartDate} إلى ${c.RestEndDate || c.WorkEndDate} · ${c.Status}`,
        group: 'دورات العمل',
        action: () => onNavigate('fieldops'),
      };
    });
    const labMoves: PaletteItem[] = (db.labMoves ?? []).map((m) => {
      const emp = db.employees.find((e) => e.EmployeeID === m.EmployeeID)?.FullName ?? '';
      return {
        id: `lab-${m.LabMoveID}`,
        label: `${m.MoveCode} — ${emp}`,
        hint: `حركة معمل · ${m.LabName} · ${m.Status}`,
        group: 'حركة المعمل',
        action: () => onNavigate('fieldops'),
      };
    });
    const holidays: PaletteItem[] = (db.holidays ?? []).map((h) => ({
      id: `hol-${h.HolidayID}`,
      label: h.HolidayName,
      hint: `عطلة رسمية · ${h.HolidayDate}`,
      group: 'العطلات الرسمية',
      action: () => onNavigate('leaves'),
    }));
    const careRecords: PaletteItem[] = (db.careRecords ?? []).map((c) => {
      const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID)?.FullName ?? '';
      return {
        id: `care-${c.CareID}`,
        label: `${c.CareCode} — ${emp}`,
        hint: `${c.CareType} · ${c.Amount} · ${c.Status}`,
        group: 'الرعاية',
        action: () => onNavigate('loans'),
      };
    });
    const contracts: PaletteItem[] = db.contracts.map((c) => {
      const emp = db.employees.find((e) => e.EmployeeID === c.EmployeeID)?.FullName ?? '';
      return {
        id: `cnt-${c.ContractID}`,
        label: `${c.ContractNo} — ${emp}`,
        hint: `${c.ContractType} · ${c.Status}`,
        group: 'العقود',
        action: () => onNavigate('contracts'),
      };
    });
    const loans: PaletteItem[] = db.loans.map((l) => {
      const emp = db.employees.find((e) => e.EmployeeID === l.EmployeeID)?.FullName ?? '';
      return {
        id: `ln-${l.LoanID}`,
        label: `سلفة #${l.LoanID} — ${emp}`,
        hint: `${l.TotalAmount} · ${l.Status}`,
        group: 'السلف',
        action: () => onNavigate('loans'),
      };
    });
    const assets: PaletteItem[] = db.assets.map((a) => ({
      id: `ast-${a.AssetID}`,
      label: a.AssetName,
      hint: `${a.Category} · ${a.SerialNo || 'بدون تسلسلي'} · ${a.Status}`,
      group: 'العهد والأصول',
      action: () => onNavigate('loans'),
    }));
    return [
      ...navs,
      ...emps,
      ...projects,
      ...sites,
      ...cycles,
      ...labMoves,
      ...holidays,
      ...careRecords,
      ...contracts,
      ...loans,
      ...assets,
      ...depts,
      ...positions,
    ];
  }, [db, onNavigate, onNewEmployee, onOpenEmployee]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center pt-[10vh] px-4 no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="بحث سريع في النظام"
    >
      <div
        className="w-full max-w-xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن موظف، مشروع، موقع، دورة عمل، معمل، عقد، عهدة، أو إعداد..."
            className="flex-1 text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق البحث السريع"
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">لا توجد نتائج مطابقة لـ "{query}".</div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.action();
                  onClose();
                }}
                className="w-full px-4 py-2.5 text-right hover:bg-teal-50/60 transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{item.label}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {item.group} · {item.hint}
                  </div>
                </div>
                <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
          <span>اختصار الفتح السريع: <span className="mono-num">Ctrl + K</span></span>
          <span>إغلاق: <span className="mono-num">Esc</span></span>
        </div>
      </div>
    </div>
  );
}
