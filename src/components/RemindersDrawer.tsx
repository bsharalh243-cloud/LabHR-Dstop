import { useState } from 'react';
import { BellRing, Check, Plus, Trash2, X } from 'lucide-react';
import type { HRDatabase } from '../types/hr';
import type { PersonalReminder } from '../utils/operationsSuite';

interface RemindersDrawerProps {
  db: HRDatabase;
  reminders: PersonalReminder[];
  onSaveReminders: (next: PersonalReminder[]) => void;
  onClose: () => void;
}

export function RemindersDrawer({
  db,
  reminders,
  onSaveReminders,
  onClose,
}: RemindersDrawerProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [priority, setPriority] = useState<PersonalReminder['priority']>('عادي');
  const [employeeId, setEmployeeId] = useState<string>('');
  const [departmentId, setDepartmentId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [showDone, setShowDone] = useState(false);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: PersonalReminder = {
      id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      dueDate,
      priority,
      employeeId: employeeId ? Number(employeeId) : null,
      departmentId: departmentId ? Number(departmentId) : null,
      notes: notes.trim(),
      done: false,
      createdAt: new Date().toISOString(),
    };
    onSaveReminders([item, ...reminders]);
    setTitle('');
    setNotes('');
  };

  const toggleDone = (id: string) => {
    onSaveReminders(reminders.map((r) => (r.id === id ? { ...r, done: !r.done } : r)));
  };

  const remove = (id: string) => {
    onSaveReminders(reminders.filter((r) => r.id !== id));
  };

  const empMap = new Map(db.employees.map((e) => [e.EmployeeID, e.FullName]));
  const deptMap = new Map(db.departments.map((d) => [d.DepartmentID, d.DepartmentName]));
  const visible = reminders
    .filter((r) => (showDone ? true : !r.done))
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-label="المهام والتذكيرات الشخصية اليومية"
    >
      <div className="bg-white border-r border-slate-200 shadow-2xl w-full max-w-md h-full flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">المهام والتذكيرات الشخصية</h2>
              <p className="text-[11px] text-slate-500">
                تظهر التذكيرات المستحقة تلقائياً في الملخص الصباحي (أوفلاين).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Add Form */}
        <form onSubmit={handleAdd} className="p-4 border-b border-slate-200 bg-slate-50/60 space-y-2.5 text-xs">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان المهمة أو التذكير (مثال: متابعة فحص طبي)..."
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as PersonalReminder['priority'])}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
            >
              <option value="عادي">عادي</option>
              <option value="مهم">مهم</option>
              <option value="عاجل">عاجل</option>
            </select>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
            >
              <option value="">ربط بموظف (اختياري)</option>
              {db.employees.map((e) => (
                <option key={e.EmployeeID} value={String(e.EmployeeID)}>
                  {e.FullName}
                </option>
              ))}
            </select>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
            >
              <option value="">ربط بقسم (اختياري)</option>
              {db.departments.map((d) => (
                <option key={d.DepartmentID} value={String(d.DepartmentID)}>
                  {d.DepartmentName}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظة مختصرة (اختياري)..."
            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            إضافة تذكير
          </button>
        </form>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700">
              القائمة ({visible.length})
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showDone}
                onChange={(e) => setShowDone(e.target.checked)}
              />
              إظهار المنجَزة
            </label>
          </div>

          {visible.length === 0 ? (
            <div className="text-center py-10 text-slate-500 border border-dashed border-slate-300 rounded-md">
              لا توجد مهام أو تذكيرات مسجلة حالياً.
            </div>
          ) : (
            <ul className="space-y-2">
              {visible.map((item) => (
                <li
                  key={item.id}
                  className={`border rounded-md p-3 space-y-1.5 ${
                    item.done
                      ? 'bg-slate-50 border-slate-200 opacity-65'
                      : item.priority === 'عاجل'
                        ? 'bg-rose-50/60 border-rose-200'
                        : item.priority === 'مهم'
                          ? 'bg-amber-50/60 border-amber-200'
                          : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleDone(item.id)}
                      className="flex items-start gap-2 text-right flex-1 min-w-0"
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          item.done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-400'
                        }`}
                      >
                        {item.done && <Check className="w-3 h-3" />}
                      </span>
                      <span className={`font-semibold ${item.done ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                        {item.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      className="text-slate-400 hover:text-rose-600 p-0.5"
                      aria-label="حذف التذكير"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 pr-6">
                    <span className="tabular-nums">{item.dueDate}</span>
                    <span>· {item.priority}</span>
                    {item.employeeId && empMap.get(item.employeeId) && (
                      <span>· {empMap.get(item.employeeId)}</span>
                    )}
                    {item.departmentId && deptMap.get(item.departmentId) && (
                      <span>· {deptMap.get(item.departmentId)}</span>
                    )}
                  </div>
                  {item.notes && <p className="text-[11px] text-slate-500 pr-6">{item.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
