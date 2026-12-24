import { useState } from 'react';
import { Plus, Trash2, Building2, Briefcase, GitFork } from 'lucide-react';
import type { Department, HRDatabase, Position } from '../types/hr';
import {
  canDeleteDepartment,
  canDeletePosition,
  formatCurrency,
  getEmployeeFinancial,
} from '../utils/hrEngine';

interface OrganizationViewProps {
  db: HRDatabase;
  onAddDepartment: (dept: Omit<Department, 'DepartmentID'>) => void;
  onUpdateDepartment: (dept: Department) => void;
  onDeleteDepartment: (departmentId: number) => void;
  onAddPosition: (pos: Omit<Position, 'PositionID'>) => void;
  onDeletePosition: (positionId: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function OrganizationView({
  db,
  onAddDepartment,
  onUpdateDepartment,
  onDeleteDepartment,
  onAddPosition,
  onDeletePosition,
  onNotify,
}: OrganizationViewProps) {
  const [tab, setTab] = useState<'departments' | 'positions' | 'tree'>('departments');
  const [showDeptForm, setShowDeptForm] = useState(false);
  const [showPosForm, setShowPosForm] = useState(false);

  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptParent, setDeptParent] = useState<string>('');
  const [deptLocation, setDeptLocation] = useState('');
  const [deptNotes, setDeptNotes] = useState('');

  const [posName, setPosName] = useState('');
  const [posDeptId, setPosDeptId] = useState<string>(String(db.departments[0]?.DepartmentID ?? ''));
  const [posGrade, setPosGrade] = useState('');
  const [posMin, setPosMin] = useState('');
  const [posMax, setPosMax] = useState('');
  const [posDesc, setPosDesc] = useState('');

  const handleSaveDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) {
      onNotify('error', 'يرجى إدخال اسم الإدارة ورمزها.');
      return;
    }
    const exists = db.departments.some(
      (d) => d.DepartmentCode.toUpperCase() === deptCode.trim().toUpperCase()
    );
    if (exists) {
      onNotify('error', `رمز الإدارة (${deptCode}) موجود مسبقاً — الفهرس فريد (بلا تكرار).`);
      return;
    }
    onAddDepartment({
      DepartmentName: deptName.trim(),
      DepartmentCode: deptCode.trim().toUpperCase(),
      ParentDepartmentID: deptParent ? Number(deptParent) : null,
      ManagerID: null,
      Location: deptLocation.trim(),
      Notes: deptNotes.trim(),
    });
    setDeptName('');
    setDeptCode('');
    setDeptParent('');
    setDeptLocation('');
    setDeptNotes('');
    setShowDeptForm(false);
  };

  const handleSavePos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!posName.trim() || !posDeptId) {
      onNotify('error', 'يرجى إدخال اسم الوظيفة وتحديد الإدارة.');
      return;
    }
    onAddPosition({
      PositionName: posName.trim(),
      DepartmentID: Number(posDeptId),
      JobGrade: posGrade.trim(),
      MinSalary: Number(posMin) || 0,
      MaxSalary: Number(posMax) || 0,
      JobDescription: posDesc.trim(),
    });
    setPosName('');
    setPosDesc('');
    setShowPosForm(false);
  };

  const handleAttemptDeleteDept = (dept: Department) => {
    const check = canDeleteDepartment(db, dept.DepartmentID);
    if (!check.allowed) {
      onNotify('error', check.reason ?? 'لا يمكن حذف هذه الإدارة.');
      return;
    }
    onDeleteDepartment(dept.DepartmentID);
  };

  const handleAttemptDeletePos = (pos: Position) => {
    const check = canDeletePosition(db, pos.PositionID);
    if (!check.allowed) {
      onNotify('error', check.reason ?? 'لا يمكن حذف هذه الوظيفة.');
      return;
    }
    onDeletePosition(pos.PositionID);
  };

  const rootDepartments = db.departments.filter(
    (d) => !d.ParentDepartmentID || !db.departments.some((p) => p.DepartmentID === d.ParentDepartmentID)
  );

  const renderDeptNode = (dept: Department, depth = 0) => {
    const children = db.departments.filter((d) => d.ParentDepartmentID === dept.DepartmentID);
    const manager = db.employees.find((e) => e.EmployeeID === dept.ManagerID);
    const deptEmps = db.employees.filter((e) => e.DepartmentID === dept.DepartmentID && e.IsActive);
    const basicSum = deptEmps.reduce(
      (sum, e) => sum + (getEmployeeFinancial(db, e.EmployeeID)?.BasicSalary ?? 0),
      0
    );
    const posCount = db.positions.filter((p) => p.DepartmentID === dept.DepartmentID).length;

    return (
      <div key={dept.DepartmentID} className={depth > 0 ? 'mr-6 sm:mr-10 mt-3 border-r-2 border-slate-200 pr-4' : 'mt-3'}>
        <div className="bg-white border border-slate-200 border-r-4 border-r-teal-700 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-slate-900">{dept.DepartmentName}</span>
              <span dir="ltr" className="mono-num text-[11px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded">
                {dept.DepartmentCode}
              </span>
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>المدير: <strong className="text-slate-800">{manager?.FullName ?? 'غير معيّن'}</strong></span>
              {dept.Location && <span>الموقع: {dept.Location}</span>}
            </div>
          </div>
          <div className="flex items-center gap-5 text-xs shrink-0">
            <div className="text-center">
              <div className="text-slate-500">الموظفون</div>
              <div className="text-base font-bold text-slate-900 tabular-nums">{deptEmps.length}</div>
            </div>
            <div className="text-center">
              <div className="text-slate-500">الوظائف</div>
              <div className="text-base font-bold text-slate-900 tabular-nums">{posCount}</div>
            </div>
            <div className="text-left">
              <div className="text-slate-500">الرواتب الأساسية</div>
              <div className="text-sm font-bold text-teal-800 tabular-nums">
                {formatCurrency(basicSum, db.settings.Currency)}
              </div>
            </div>
          </div>
        </div>
        {children.length > 0 && (
          <div className="space-y-2">{children.map((ch) => renderDeptNode(ch, depth + 1))}</div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">الهيكل التنظيمي</h1>
          <p className="text-sm text-slate-500 mt-1">
            إدارة الإدارات والوظائف والشجرة التنظيمية مع فرض التكامل المرجعي وتعيين المديرين مباشرة.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => setTab('departments')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                tab === 'departments' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              الإدارات ({db.departments.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('positions')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                tab === 'positions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              الوظائف ({db.positions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tree')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                tab === 'tree' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              الشجرة التنظيمية
            </button>
          </div>

          {tab !== 'tree' && (
            <button
              type="button"
              onClick={() => (tab === 'departments' ? setShowDeptForm((v) => !v) : setShowPosForm((v) => !v))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {tab === 'departments' ? 'إضافة إدارة' : 'إضافة وظيفة'}
            </button>
          )}
        </div>
      </div>

      {tab === 'departments' && showDeptForm && (
        <form onSubmit={handleSaveDept} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">إضافة إدارة جديدة</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              اسم الإدارة *
              <input
                type="text"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="مثال: إدارة الجودة"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              رمز الإدارة * (فريد)
              <input
                type="text"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                placeholder="QA"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              الإدارة الأم
              <select
                value={deptParent}
                onChange={(e) => setDeptParent(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="">بدون (مستوى أعلى)</option>
                {db.departments.map((d) => (
                  <option key={d.DepartmentID} value={d.DepartmentID}>
                    {d.DepartmentName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              الموقع
              <input
                type="text"
                value={deptLocation}
                onChange={(e) => setDeptLocation(e.target.value)}
                placeholder="الرياض — الطابق 6"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            ملاحظات
            <input
              type="text"
              value={deptNotes}
              onChange={(e) => setDeptNotes(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDeptForm(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800"
            >
              حفظ الإدارة
            </button>
          </div>
        </form>
      )}

      {tab === 'positions' && showPosForm && (
        <form onSubmit={handleSavePos} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">إضافة وظيفة جديدة</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <label className="block text-xs font-medium text-slate-700 lg:col-span-2">
              اسم الوظيفة *
              <input
                type="text"
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                placeholder="مثال: أخصائي جودة"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              الإدارة *
              <select
                value={posDeptId}
                onChange={(e) => setPosDeptId(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {db.departments.map((d) => (
                  <option key={d.DepartmentID} value={d.DepartmentID}>
                    {d.DepartmentName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              الدرجة الوظيفية
              <input
                type="text"
                value={posGrade}
                onChange={(e) => setPosGrade(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs font-medium text-slate-700">
                الحد الأدنى
                <input
                  type="number"
                  value={posMin}
                  onChange={(e) => setPosMin(e.target.value)}
                  className="mt-1.5 w-full px-2.5 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                الحد الأعلى
                <input
                  type="number"
                  value={posMax}
                  onChange={(e) => setPosMax(e.target.value)}
                  className="mt-1.5 w-full px-2.5 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </label>
            </div>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            الوصف الوظيفي
            <input
              type="text"
              value={posDesc}
              onChange={(e) => setPosDesc(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPosForm(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800"
            >
              حفظ الوظيفة
            </button>
          </div>
        </form>
      )}

      {tab === 'tree' && (
        <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-5 space-y-2">
          <div className="text-xs text-slate-600 mb-3">
            عرض هرمي مباشر للهيكل التنظيمي مع عدد الموظفين والوظائف وإجمالي الرواتب الأساسية لكل إدارة.
          </div>
          {rootDepartments.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">لا توجد إدارات مسجلة بعد لبناء الشجرة التنظيمية.</div>
          ) : (
            rootDepartments.map((d) => renderDeptNode(d, 0))
          )}
        </div>
      )}

      {tab === 'departments' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الرمز</th>
                  <th className="py-3 px-4">اسم الإدارة</th>
                  <th className="py-3 px-4">الإدارة الأم</th>
                  <th className="py-3 px-4">المدير (تعديل سريع)</th>
                  <th className="py-3 px-4">الموقع</th>
                  <th className="py-3 px-4 text-center">الوظائف</th>
                  <th className="py-3 px-4 text-center">الموظفون</th>
                  <th className="py-3 px-4 w-16">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.departments.map((dept) => {
                  const parent = db.departments.find((d) => d.DepartmentID === dept.ParentDepartmentID);
                  const posCount = db.positions.filter((p) => p.DepartmentID === dept.DepartmentID).length;
                  const empCount = db.employees.filter((e) => e.DepartmentID === dept.DepartmentID).length;
                  return (
                    <tr key={dept.DepartmentID} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 mono-num text-xs font-medium text-slate-700">{dept.DepartmentCode}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{dept.DepartmentName}</td>
                      <td className="py-3 px-4 text-slate-600">{parent?.DepartmentName ?? '—'}</td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`تعيين مدير إدارة ${dept.DepartmentName}`}
                          value={dept.ManagerID ?? ''}
                          onChange={(e) =>
                            onUpdateDepartment({
                              ...dept,
                              ManagerID: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="text-xs border border-slate-200 rounded px-2 py-1 bg-white text-slate-800 hover:border-slate-300"
                        >
                          <option value="">غير معيّن</option>
                          {db.employees.map((em) => (
                            <option key={em.EmployeeID} value={em.EmployeeID}>
                              {em.FullName}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-xs">{dept.Location || '—'}</td>
                      <td className="py-3 px-4 text-center tabular-nums text-slate-800">{posCount}</td>
                      <td className="py-3 px-4 text-center tabular-nums text-slate-800">{empCount}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleAttemptDeleteDept(dept)}
                          aria-label={`حذف إدارة ${dept.DepartmentName}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
            التكامل المرجعي مفعل: حذف إدارة مرتبطة بوظائف أو موظفين يتم رفضه لحماية قاعدة البيانات.
          </div>
        </div>
      )}

      {tab === 'positions' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الدرجة</th>
                  <th className="py-3 px-4">اسم الوظيفة</th>
                  <th className="py-3 px-4">الإدارة</th>
                  <th className="py-3 px-4">الحد الأدنى</th>
                  <th className="py-3 px-4">الحد الأعلى</th>
                  <th className="py-3 px-4 text-center">الموظفون</th>
                  <th className="py-3 px-4 w-20">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.positions.map((pos) => {
                  const dept = db.departments.find((d) => d.DepartmentID === pos.DepartmentID);
                  const empCount = db.employees.filter((e) => e.PositionID === pos.PositionID).length;
                  return (
                    <tr key={pos.PositionID} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 mono-num text-xs font-medium text-slate-700">{pos.JobGrade}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <div>{pos.PositionName}</div>
                        {pos.JobDescription && (
                          <div className="text-xs font-normal text-slate-500 mt-0.5">{pos.JobDescription}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{dept?.DepartmentName ?? '—'}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-700">
                        {formatCurrency(pos.MinSalary, db.settings.Currency)}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-700">
                        {formatCurrency(pos.MaxSalary, db.settings.Currency)}
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums text-slate-800">{empCount}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleAttemptDeletePos(pos)}
                          aria-label={`حذف وظيفة ${pos.PositionName}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
