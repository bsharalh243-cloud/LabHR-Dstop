import { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type {
  Department,
  EmployeeCore,
  LeaveRequest,
  LeaveType,
  PermissionRequest,
  Position,
  SystemSettings,
} from '../types/hr';

interface LeaveDecisionPrintModalProps {
  kind: 'leave' | 'permission';
  leave?: LeaveRequest;
  permission?: PermissionRequest;
  employee?: EmployeeCore;
  department?: Department;
  position?: Position;
  leaveType?: LeaveType;
  settings: SystemSettings;
  onClose: () => void;
}

export function LeaveDecisionPrintModal({
  kind,
  leave,
  permission,
  employee,
  department,
  position,
  leaveType,
  settings,
  onClose,
}: LeaveDecisionPrintModalProps) {
  useEffect(() => {
    document.body.classList.add('printing-dossier-sheet');
    return () => {
      document.body.classList.remove('printing-dossier-sheet');
    };
  }, []);

  const title =
    kind === 'leave'
      ? `قرار إجازة رسمي رقم #${leave?.LeaveID ?? '—'}`
      : `أمر مأذونية رسمي رقم #${permission?.PermissionID ?? '—'}`;
  const status = kind === 'leave' ? leave?.Status : permission?.Status;
  const reason = kind === 'leave' ? leave?.Reason : permission?.Reason;
  const notes = kind === 'leave' ? leave?.DecisionNotes : permission?.DecisionNotes;
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="print-sheet-overlay fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto">
      <div className="print-sheet-page bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-2xl p-8 space-y-6">
        <div className="no-print flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="text-sm font-bold text-slate-900">معاينة الطباعة الرسمية (A4)</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
            >
              <Printer className="w-4 h-4" />
              طباعة / حفظ PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-2 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <header className="flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            {settings.CompanyLogo && (
              <img
                src={settings.CompanyLogo}
                alt="شعار المنشأة"
                className="w-14 h-14 object-contain"
              />
            )}
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                {settings.CompanyName || 'نظام شؤون أفراد المعمل'}
              </h1>
              <p className="text-xs text-slate-600">
                {settings.CompanySubtitle || 'إدارة شؤون الأفراد والموارد البشرية'}
              </p>
            </div>
          </div>
          <div className="text-left text-xs text-slate-600 space-y-0.5">
            <div>تاريخ الإصدار: <span className="mono-num">{todayIso}</span></div>
            <div>الحالة: <strong className="text-slate-900">{status || '—'}</strong></div>
          </div>
        </header>

        <div className="text-center py-2">
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500 mt-1">
            {kind === 'leave' ? `نوع الإجازة: ${leaveType?.TypeName ?? '—'}` : 'إذن خروج / مأذونية إدارية'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs border border-slate-300 rounded-md p-4 bg-slate-50/50">
          <div><span className="text-slate-500 block">اسم الموظف</span><strong className="text-sm text-slate-900">{employee?.FullName ?? '—'}</strong></div>
          <div><span className="text-slate-500 block">الرقم الوظيفي</span><strong className="mono-num text-slate-900">{employee?.EmployeeCode ?? '—'}</strong></div>
          <div><span className="text-slate-500 block">الإدارة / القسم</span><strong className="text-slate-900">{department?.DepartmentName ?? '—'}</strong></div>
          <div><span className="text-slate-500 block">الوظيفة</span><strong className="text-slate-900">{position?.PositionName ?? '—'}</strong></div>
          {kind === 'leave' && leave ? (
            <>
              <div><span className="text-slate-500 block">من تاريخ</span><strong className="mono-num text-slate-900">{leave.StartDate}</strong></div>
              <div><span className="text-slate-500 block">إلى تاريخ</span><strong className="mono-num text-slate-900">{leave.EndDate}</strong></div>
              <div className="col-span-2 pt-1 border-t border-slate-200">
                <span className="text-slate-500">المدة الإجمالية المعتمدة: </span>
                <strong className="text-sm text-teal-800">{leave.DaysCount} يوم</strong>
                <span className="text-slate-500 mr-2">(الاحتساب بالأيام فقط)</span>
              </div>
            </>
          ) : permission ? (
            <>
              <div><span className="text-slate-500 block">تاريخ المأذونية</span><strong className="mono-num text-slate-900">{permission.PermissionDate}</strong></div>
              <div><span className="text-slate-500 block">النوع</span><strong className="text-slate-900">{permission.PermissionType}</strong></div>
            </>
          ) : null}
        </div>

        <div className="space-y-2 text-xs">
          <div className="border border-slate-200 rounded-md p-3">
            <span className="text-slate-500 block mb-1">السبب / المبرر</span>
            <p className="text-slate-800 leading-relaxed">{reason || 'لم يُذكر سبب محدد.'}</p>
          </div>
          {notes && (
            <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
              <span className="text-slate-500 block mb-1">ملاحظات القرار</span>
              <p className="text-slate-800 leading-relaxed">{notes}</p>
            </div>
          )}
        </div>

        <footer className="pt-8 grid grid-cols-3 gap-4 text-center text-xs text-slate-700">
          <div>
            <div className="font-semibold mb-8">{settings.SignatureRightLabel || 'توقيع الموظف'}</div>
            <div className="border-t border-slate-400 pt-1 text-slate-400">التوقيع والتاريخ</div>
          </div>
          <div>
            <div className="font-semibold mb-8">{settings.SignatureCenterLabel || 'رئيس القسم'}</div>
            <div className="border-t border-slate-400 pt-1 text-slate-400">التوقيع والاعتماد</div>
          </div>
          <div>
            <div className="font-semibold mb-8">{settings.SignatureLeftLabel || 'مدير المعمل / الموارد البشرية'}</div>
            <div className="border-t border-slate-400 pt-1 text-slate-400">الختم والاعتماد</div>
          </div>
        </footer>

        {settings.ReportFooterText && (
          <p className="text-[10px] text-center text-slate-500 pt-4 border-t border-slate-200">
            {settings.ReportFooterText}
          </p>
        )}
      </div>
    </div>
  );
}
