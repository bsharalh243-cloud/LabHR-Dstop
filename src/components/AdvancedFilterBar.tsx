import { useEffect, useState, type ReactNode } from 'react';
import { Bookmark, BookmarkPlus, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { Department } from '../types/hr';
import {
  deleteFilterPreset,
  listFilterPresets,
  saveFilterPreset,
  type SavedFilterPreset,
} from '../utils/uiPreferences';

export interface AdvancedFilterOption {
  value: string;
  label: string;
}

interface AdvancedFilterBarProps {
  storageKey?: string;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  departments?: Department[];
  departmentId?: string;
  onDepartmentChange?: (value: string) => void;
  showDepartment?: boolean;
  requestType?: string;
  onRequestTypeChange?: (value: string) => void;
  requestTypeOptions?: AdvancedFilterOption[];
  requestTypeLabel?: string;
  dateFrom?: string;
  onDateFromChange?: (value: string) => void;
  dateTo?: string;
  onDateToChange?: (value: string) => void;
  showDateRange?: boolean;
  dateLabel?: string;
  totalCount?: number;
  filteredCount?: number;
  resultCount?: number;
  onReset?: () => void;
  onClear?: () => void;
  extraControls?: ReactNode;
}

const DEFAULT_REQUEST_TYPE_OPTIONS: AdvancedFilterOption[] = [
  { value: 'all', label: 'كل الأنواع (إجازة / مأذونية)' },
  { value: 'leave', label: 'إجازة' },
  { value: 'permission', label: 'مأذونية' },
];

export function AdvancedFilterBar({
  storageKey,
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'بحث بالاسم أو الرمز أو التفاصيل...',
  departments = [],
  departmentId = 'all',
  onDepartmentChange,
  showDepartment = true,
  requestType = 'all',
  onRequestTypeChange,
  requestTypeOptions = DEFAULT_REQUEST_TYPE_OPTIONS,
  requestTypeLabel = 'نوع الطلب',
  dateFrom = '',
  onDateFromChange,
  dateTo = '',
  onDateToChange,
  showDateRange = true,
  dateLabel = 'التاريخ',
  totalCount,
  filteredCount,
  resultCount,
  onReset,
  onClear,
  extraControls,
}: AdvancedFilterBarProps) {
  const effectiveFilteredCount = filteredCount ?? resultCount;
  const effectiveReset = onReset ?? onClear;
  const hasSearch = Boolean(searchQuery && searchQuery.trim().length > 0);
  const hasDept = showDepartment && departmentId !== 'all';
  const hasReqType = Boolean(onRequestTypeChange) && requestType !== 'all';
  const hasDates = showDateRange && Boolean(dateFrom || dateTo);
  const isDirty = hasSearch || hasDept || hasReqType || hasDates;

  const presetBucket = storageKey || '';
  const [presets, setPresets] = useState<SavedFilterPreset[]>([]);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    if (!presetBucket) {
      setPresets([]);
      return;
    }
    const refreshPresets = () => setPresets(listFilterPresets(presetBucket));
    refreshPresets();
    window.addEventListener('labhr:system-metadata-changed', refreshPresets);
    return () => window.removeEventListener('labhr:system-metadata-changed', refreshPresets);
  }, [presetBucket]);

  const handleReset = () => {
    if (effectiveReset) {
      effectiveReset();
      return;
    }
    onSearchChange?.('');
    onDepartmentChange?.('all');
    onRequestTypeChange?.('all');
    onDateFromChange?.('');
    onDateToChange?.('');
  };

  const handleSavePreset = () => {
    if (!presetBucket || !presetName.trim()) return;
    const next = saveFilterPreset(presetBucket, presetName.trim(), {
      searchQuery: searchQuery ?? '',
      departmentId,
      requestType,
      dateFrom,
      dateTo,
    });
    setPresets(next);
    setPresetName('');
    setSavingPreset(false);
  };

  const handleApplyPreset = (preset: SavedFilterPreset) => {
    if (onSearchChange && preset.state.searchQuery !== undefined) {
      onSearchChange(preset.state.searchQuery);
    }
    if (onDepartmentChange && preset.state.departmentId !== undefined) {
      onDepartmentChange(preset.state.departmentId);
    }
    if (onRequestTypeChange && preset.state.requestType !== undefined) {
      onRequestTypeChange(preset.state.requestType);
    }
    if (onDateFromChange && preset.state.dateFrom !== undefined) {
      onDateFromChange(preset.state.dateFrom);
    }
    if (onDateToChange && preset.state.dateTo !== undefined) {
      onDateToChange(preset.state.dateTo);
    }
  };

  const handleDeletePreset = (id: string) => {
    if (!presetBucket) return;
    setPresets(deleteFilterPreset(presetBucket, id));
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5 no-print">
      <div className="flex flex-wrap items-end gap-2.5">
        {onSearchChange && (
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              بحث نصي
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pr-8 pl-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        )}

        {showDepartment && onDepartmentChange && (
          <div className="min-w-[165px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              القسم / الإدارة
            </label>
            <select
              aria-label="تصفية حسب القسم"
              value={departmentId}
              onChange={(e) => onDepartmentChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-teal-600"
            >
              <option value="all">جميع الأقسام والإدارات</option>
              {departments.map((d) => (
                <option key={d.DepartmentID} value={String(d.DepartmentID)}>
                  {d.DepartmentName}
                </option>
              ))}
            </select>
          </div>
        )}

        {onRequestTypeChange && (
          <div className="min-w-[165px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {requestTypeLabel}
            </label>
            <select
              aria-label={requestTypeLabel}
              value={requestType}
              onChange={(e) => onRequestTypeChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-teal-600"
            >
              {requestTypeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {showDateRange && onDateFromChange && (
          <div className="min-w-[140px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {dateLabel} من
            </label>
            <input
              type="date"
              aria-label={`${dateLabel} من`}
              value={dateFrom}
              onChange={(e) => onDateFromChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 mono-num focus:outline-none focus:border-teal-600"
            />
          </div>
        )}

        {showDateRange && onDateToChange && (
          <div className="min-w-[140px]">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {dateLabel} إلى
            </label>
            <input
              type="date"
              aria-label={`${dateLabel} إلى`}
              value={dateTo}
              onChange={(e) => onDateToChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 mono-num focus:outline-none focus:border-teal-600"
            />
          </div>
        )}

        {extraControls}

        {(isDirty || presetBucket || (typeof effectiveFilteredCount === 'number' && typeof totalCount === 'number')) && (
          <div className="flex items-center gap-2 mr-auto pt-4 flex-wrap">
            {typeof effectiveFilteredCount === 'number' && typeof totalCount === 'number' && (
              <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                عرض <strong className="text-slate-800">{effectiveFilteredCount}</strong> من {totalCount}
              </span>
            )}
            {presetBucket && isDirty && !savingPreset && (
              <button
                type="button"
                onClick={() => setSavingPreset(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap"
              >
                <BookmarkPlus className="w-3 h-3" />
                حفظ الفلتر
              </button>
            )}
            {isDirty && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                مسح الفلاتر
              </button>
            )}
          </div>
        )}
      </div>

      {presetBucket && (savingPreset || presets.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Bookmark className="w-3 h-3" />
            الفلاتر المحفوظة:
          </span>

          {savingPreset && (
            <div className="inline-flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSavePreset();
                  } else if (e.key === 'Escape') {
                    setSavingPreset(false);
                    setPresetName('');
                  }
                }}
                placeholder="اسم الفلتر المفضل..."
                className="px-2 py-1 text-[11px] border border-teal-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-teal-600 w-40"
              />
              <button
                type="button"
                onClick={handleSavePreset}
                className="px-2 py-1 text-[11px] font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md"
              >
                حفظ
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavingPreset(false);
                  setPresetName('');
                }}
                className="px-2 py-1 text-[11px] text-slate-600 border border-slate-300 rounded-md"
              >
                إلغاء
              </button>
            </div>
          )}

          {presets.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center border border-slate-200 bg-slate-50 rounded-md overflow-hidden"
            >
              <button
                type="button"
                onClick={() => handleApplyPreset(p)}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800"
              >
                {p.name}
              </button>
              <button
                type="button"
                onClick={() => handleDeletePreset(p.id)}
                title={`حذف الفلتر ${p.name}`}
                aria-label={`حذف الفلتر ${p.name}`}
                className="px-1.5 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border-r border-slate-200"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
