import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Appraisal, HRDatabase, TrainingCourse } from '../types/hr';
import { matchesDateOverlap, matchesDateRange, matchesEmployeeDept } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

interface PerformanceViewProps {
  db: HRDatabase;
  onAddAppraisal: (a: Omit<Appraisal, 'AppraisalID'>) => void;
  onDeleteAppraisal: (id: number) => void;
  onAddTraining: (t: Omit<TrainingCourse, 'TrainingID'>) => void;
  onUpdateTrainingStatus: (id: number, status: TrainingCourse['Status']) => void;
  onDeleteTraining: (id: number) => void;
}

export function PerformanceView({
  db,
  onAddAppraisal,
  onDeleteAppraisal,
  onAddTraining,
  onUpdateTrainingStatus,
  onDeleteTraining,
}: PerformanceViewProps) {
  const [tab, setTab] = useState<'appraisals' | 'training'>('appraisals');
  const [showForm, setShowForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [empId, setEmpId] = useState(String(db.employees[0]?.EmployeeID ?? ''));
  const [period, setPeriod] = useState('');
  const [score, setScore] = useState('');
  const [goals, setGoals] = useState('');

  const [courseTitle, setCourseTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [hours, setHours] = useState('');
  const [courseStatus, setCourseStatus] = useState<TrainingCourse['Status']>('مجدول');

  const computeRating = (s: number): Appraisal['Rating'] => {
    if (s >= 90) return 'ممتاز';
    if (s >= 80) return 'جيد جداً';
    if (s >= 70) return 'جيد';
    if (s >= 60) return 'مقبول';
    return 'يحتاج تطوير';
  };

  const filteredAppraisals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.appraisals.filter((a) => {
      if (!matchesEmployeeDept(db.employees, a.EmployeeID, deptFilter)) return false;
      if (!matchesDateRange(a.ReviewDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === a.EmployeeID);
      return (emp?.FullName ?? '').toLowerCase().includes(q) || a.Period.toLowerCase().includes(q) || a.Rating.toLowerCase().includes(q) || a.GoalsSummary.toLowerCase().includes(q);
    });
  }, [db.appraisals, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const filteredTraining = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.training.filter((t) => {
      if (!matchesEmployeeDept(db.employees, t.EmployeeID, deptFilter)) return false;
      if (!matchesDateOverlap(t.StartDate, t.EndDate || t.StartDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const emp = db.employees.find((e) => e.EmployeeID === t.EmployeeID);
      return (emp?.FullName ?? '').toLowerCase().includes(q) || t.CourseTitle.toLowerCase().includes(q) || t.Provider.toLowerCase().includes(q) || t.Status.toLowerCase().includes(q);
    });
  }, [db.training, db.employees, searchQuery, deptFilter, dateFrom, dateTo]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    if (tab === 'appraisals') {
      const s = Number(score) || 0;
      onAddAppraisal({
        EmployeeID: Number(empId),
        Period: period.trim(),
        ReviewerName: db.settings.DefaultAdminName || '',
        Score: s,
        Rating: computeRating(s),
        GoalsSummary: goals.trim(),
        ReviewDate: today,
      });
      setGoals('');
    } else {
      if (!courseTitle.trim()) return;
      onAddTraining({
        EmployeeID: Number(empId),
        CourseTitle: courseTitle.trim(),
        Provider: provider.trim(),
        StartDate: today,
        EndDate: today,
        Hours: Number(hours) || 0,
        Status: courseStatus,
        CertificateNo: '',
      });
      setCourseTitle('');
      setProvider('');
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">تقييم الأداء والتدريب</h1>
          <p className="text-sm text-slate-500 mt-1">
            متابعة التقييمات الدورية (<span className="mono-num">tblAppraisals</span>) والدورات التدريبية (
            <span className="mono-num">tblTraining</span>).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => {
                setTab('appraisals');
                setShowForm(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                tab === 'appraisals' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              تقييم الأداء ({db.appraisals.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('training');
                setShowForm(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                tab === 'training' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              التدريب ({db.training.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {tab === 'appraisals' ? 'تقييم جديد' : 'تسجيل دورة'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs font-medium text-slate-700">
              الموظف
              <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                {db.employees.map((e) => (
                  <option key={e.EmployeeID} value={e.EmployeeID}>
                    {e.FullName}
                  </option>
                ))}
              </select>
            </label>
            {tab === 'appraisals' ? (
              <>
                <label className="text-xs font-medium text-slate-700">
                  فترة التقييم
                  <input type="text" value={period} onChange={(e) => setPeriod(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الدرجة (من 100)
                  <input type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  ملخص الأهداف
                  <input type="text" value={goals} onChange={(e) => setGoals(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </>
            ) : (
              <>
                <label className="text-xs font-medium text-slate-700">
                  اسم الدورة
                  <input type="text" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الجهة المنفذة
                  <input type="text" value={provider} onChange={(e) => setProvider(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs font-medium text-slate-700">
                    الساعات
                    <input type="number" value={hours} onChange={(e) => setHours(e.target.value)} className="mt-1 w-full px-2.5 py-2 text-sm border border-slate-300 rounded-md tabular-nums" />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    الحالة
                    <select value={courseStatus} onChange={(e) => setCourseStatus(e.target.value as TrainingCourse['Status'])} className="mt-1 w-full px-2 py-2 text-sm border border-slate-300 rounded-md bg-white">
                      <option value="مجدول">مجدول</option>
                      <option value="قيد التنفيذ">قيد التنفيذ</option>
                      <option value="مكتمل">مكتمل</option>
                    </select>
                  </label>
                </div>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-teal-700 text-white rounded-md">
              حفظ
            </button>
          </div>
        </form>
      )}

      <AdvancedFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={tab === 'appraisals' ? 'بحث باسم الموظف، الفترة، التقدير أو الأهداف...' : 'بحث باسم الموظف، اسم الدورة أو الجهة...'}
        departments={db.departments}
        departmentId={deptFilter}
        onDepartmentChange={setDeptFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        resultCount={tab === 'appraisals' ? filteredAppraisals.length : filteredTraining.length}
        totalCount={tab === 'appraisals' ? db.appraisals.length : db.training.length}
        onClear={() => {
          setSearchQuery('');
          setDeptFilter('all');
          setDateFrom('');
          setDateTo('');
        }}
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'appraisals' ? (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">الفترة</th>
                  <th className="py-3 px-4 text-center">الدرجة</th>
                  <th className="py-3 px-4">التقدير</th>
                  <th className="py-3 px-4">الملاحظات والأهداف</th>
                  <th className="py-3 px-4 w-14">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAppraisals.map((a) => (
                  <tr key={a.AppraisalID} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {db.employees.find((e) => e.EmployeeID === a.EmployeeID)?.FullName}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{a.Period}</td>
                    <td className="py-3 px-4 text-center mono-num font-bold">{a.Score}/100</td>
                    <td className={`py-3 px-4 text-xs font-semibold ${a.Score >= 85 ? 'text-emerald-700' : 'text-slate-700'}`}>
                      {a.Rating}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{a.GoalsSummary || '—'}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onDeleteAppraisal(a.AppraisalID)}
                        aria-label={`حذف تقييم #${a.AppraisalID}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">اسم الدورة</th>
                  <th className="py-3 px-4">الجهة</th>
                  <th className="py-3 px-4 text-center">الساعات</th>
                  <th className="py-3 px-4">الشهادة</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4 w-14">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTraining.map((t) => (
                  <tr key={t.TrainingID} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {db.employees.find((e) => e.EmployeeID === t.EmployeeID)?.FullName}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{t.CourseTitle}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{t.Provider || '—'}</td>
                    <td className="py-3 px-4 text-center tabular-nums">{t.Hours}</td>
                    <td className="py-3 px-4 mono-num text-xs text-slate-500">{t.CertificateNo || '—'}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`تحديث حالة دورة ${t.CourseTitle}`}
                        value={t.Status}
                        onChange={(e) => onUpdateTrainingStatus(t.TrainingID, e.target.value as TrainingCourse['Status'])}
                        className={`text-xs font-semibold border border-slate-200 rounded px-2 py-1 bg-white ${
                          t.Status === 'مكتمل' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        <option value="مجدول">مجدول</option>
                        <option value="قيد التنفيذ">قيد التنفيذ</option>
                        <option value="مكتمل">مكتمل</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onDeleteTraining(t.TrainingID)}
                        aria-label={`حذف دورة ${t.CourseTitle}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
