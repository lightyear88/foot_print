import { X, FilterX } from 'lucide-react';
import type { Marker } from '../types';

interface IconType {
  value: string;
  label: string;
  emoji: string;
  /** 分类主题色，选中态直接沿用地图标记的配色 */
  color?: string;
}

interface Filters {
  icon_types: string[];
  visit_year: number | null;
  level: string | null;
}

interface Props {
  iconTypes: IconType[];
  markers: Marker[];
  filters: Filters;
  onChange: (f: Filters) => void;
  onClose: () => void;
}

export default function FilterPanel({ iconTypes, markers, filters, onChange, onClose }: Props) {
  // 从 markers 中提取有数据的年份
  const availableYears = [...new Set(
    markers.map(m => m.visit_date?.slice(0, 4)).filter(Boolean) as string[]
  )].sort((a, b) => b.localeCompare(a));

  const toggleIconType = (value: string) => {
    const newList = filters.icon_types.includes(value)
      ? filters.icon_types.filter(t => t !== value)
      : [...filters.icon_types, value];
    onChange({ ...filters, icon_types: newList });
  };

  const clearAll = () => {
    onChange({ icon_types: [], visit_year: null, level: null });
  };

  const hasActiveFilter = filters.icon_types.length > 0 || filters.visit_year || filters.level;

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-slate-200/80 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
        <h3 className="text-sm font-semibold text-slate-800">筛选条件</h3>
        <button onClick={onClose} aria-label="关闭筛选" className="fp-press p-1 rounded-lg hover:bg-white/70 text-slate-400 hover:text-slate-600">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-4 max-h-[26rem] overflow-auto">
        {/* 按类型 */}
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-2">按类型</label>
          <div className="grid grid-cols-5 gap-1.5">
            {iconTypes.map(opt => {
              const selected = filters.icon_types.includes(opt.value);
              return (
                <button key={opt.value} aria-pressed={selected} onClick={() => toggleIconType(opt.value)}
                  className={`fp-press flex flex-col items-center gap-1 py-2 rounded-xl border ${
                    selected ? 'shadow-sm' : 'border-slate-100 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                  style={selected ? { borderColor: opt.color || '#6366f1', backgroundColor: `${opt.color || '#6366f1'}0f` } : undefined}>
                  <span className="text-lg leading-none">{opt.emoji}</span>
                  <span className={`text-[10px] leading-tight text-center ${selected ? 'font-medium' : 'text-slate-500'}`}
                    style={selected ? { color: opt.color || '#4f46e5' } : undefined}>
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 按年份 */}
        {availableYears.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-2">按年份</label>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => onChange({ ...filters, visit_year: null })}
                className={`fp-press px-3 py-1.5 rounded-lg text-xs border ${
                  !filters.visit_year ? 'border-indigo-500 bg-indigo-50 text-indigo-700 font-medium' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                }`}>
                全部
              </button>
              {availableYears.map(y => (
                <button key={y} onClick={() => onChange({ ...filters, visit_year: parseInt(y) })}
                  className={`fp-press px-3 py-1.5 rounded-lg text-xs border fp-num ${
                    filters.visit_year === parseInt(y) ? 'border-indigo-500 bg-indigo-50 text-indigo-700 font-medium' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}>
                  {y}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 按行政区级别 */}
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-2">按行政区级别</label>
          <div className="flex gap-1.5">
            {[
              { value: null, label: '全部' },
              { value: 'province', label: '省级' },
              { value: 'city', label: '市级' },
              { value: 'district', label: '县级' },
            ].map(opt => (
              <button key={opt.label} onClick={() => onChange({ ...filters, level: opt.value })}
                className={`fp-press px-3 py-1.5 rounded-lg text-xs border transition-all flex-1 ${
                  filters.level === opt.value
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                }`}>
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {hasActiveFilter && (
        <div className="px-4 py-3 border-t border-slate-100">
          <button onClick={clearAll}
            className="fp-press w-full py-2 text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg inline-flex items-center justify-center gap-1.5">
            <FilterX className="w-3.5 h-3.5" />
            清除所有筛选
          </button>
        </div>
      )}
    </div>
  );
}
