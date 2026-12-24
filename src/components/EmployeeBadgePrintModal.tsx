import { useEffect, useState } from 'react';
import { Printer, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Department, EmployeeCore, Position, SystemSettings } from '../types/hr';

interface EmployeeBadgePrintModalProps {
  employees: EmployeeCore[];
  departments: Department[];
  positions: Position[];
  settings: SystemSettings;
  onClose: () => void;
}

function QrSvgBadge({ value }: { value: string }) {
  const [svgDataUrl, setSvgDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 140,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setSvgDataUrl(url);
      })
      .catch(() => {
        if (active) setSvgDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value]);

  if (!svgDataUrl) {
    return (
      <div className="w-20 h-20 border border-slate-200 rounded bg-slate-50 flex items-center justify-center text-slate-400">
        <QrCode className="w-6 h-6" />
      </div>
    );
  }
  return <img src={svgDataUrl} alt={`رمز QR ${value}`} className="w-20 h-20 border border-slate-200 rounded bg-white p-0.5" />;
}

export function EmployeeBadgePrintModal({
  employees,
  departments,
  positions,
  settings,
  onClose,
}: EmployeeBadgePrintModalProps) {
  useEffect(() => {
    document.body.classList.add('printing-dossier-sheet');
    return () => {
      document.body.classList.remove('printing-dossier-sheet');
    };
  }, []);

  const deptName = (id: number) =>
    departments.find((d) => d.DepartmentID === id)?.DepartmentName ?? '—';
  const posName = (id: number) =>
    positions.find((p) => p.PositionID === id)?.PositionName ?? '—';

  return (
    <div className="print-sheet-overlay fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto">
      <div className="print-sheet-page bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-4xl p-6 space-y-5">
        <div className="no-print flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {employees.length === 1
                ? `بطاقة موظف جاهزة للطباعة: ${employees[0].FullName}`
                : `طباعة بطاقات الموظفين (${employees.length} بطاقة)`}
            </h2>
            <p className="text-xs text-slate-500">
              رمز QR مولّد محلياً بالكامل (أوفلاين 100%) لاستخدامه في بوابة الدخول والخروج السريعة
            </p>
          </div>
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

        <div className="print-badge-grid grid grid-cols-1 md:grid-cols-2 gap-4">
          {employees.map((emp) => {
            const qrPayload = emp.EmployeeCode || emp.FingerprintID || String(emp.EmployeeID);
            return (
              <div
                key={emp.EmployeeID}
                className="print-avoid-break border-2 border-slate-800 rounded-xl overflow-hidden bg-white flex flex-col"
              >
                <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {settings.CompanyLogo && (
                      <img
                        src={settings.CompanyLogo}
                        alt="شعار المنشأة"
                        className="w-8 h-8 rounded bg-white object-contain p-0.5 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {settings.CompanyName || 'نظام شؤون أفراد المعمل'}
                      </div>
                      <div className="text-[10px] text-slate-300 truncate">
                        {settings.CompanySubtitle || 'بطاقة تعريف وهوية عمل رسمية'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-teal-600 text-white font-medium shrink-0">
                    {emp.Status}
                  </span>
                </div>

                <div className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {emp.Photo ? (
                      <img
                        src={emp.Photo}
                        alt={emp.FullName}
                        className="w-16 h-16 rounded-lg object-cover border border-slate-300 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center text-lg font-bold text-slate-700 shrink-0">
                        {emp.FullName.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-bold text-slate-900 truncate">{emp.FullName}</div>
                      <div className="text-xs text-teal-700 font-medium truncate">{posName(emp.PositionID)}</div>
                      <div className="text-[11px] text-slate-600 truncate">{deptName(emp.DepartmentID)}</div>
                      <div className="text-[11px] text-slate-500 mono-num pt-0.5">
                        ID: {qrPayload}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-center gap-1">
                    <QrSvgBadge value={qrPayload} />
                    <span className="text-[9px] text-slate-500">امسح عند البوابة</span>
                  </div>
                </div>

                <div className="bg-slate-50 border-t border-slate-200 px-4 py-1.5 flex items-center justify-between text-[10px] text-slate-600">
                  <span>تاريخ التعيين: <span className="mono-num">{emp.HireDate || '—'}</span></span>
                  <span>الرقم الوطني: <span className="mono-num">{emp.NationalID || '—'}</span></span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
