import { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  value: string; // YYYY-MM-DD or empty
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
}

const MONTHS_CN = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const WEEKDAYS_CN = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * 自定义日期选择器
 * - 大尺寸日历面板
 * - 一目了然的月份切换
 * - 优雅的圆角和阴影
 * - 支持点击外部关闭
 */
export default function DatePicker({ value, onChange, placeholder = '选择日期', className = '', required = false }: Props) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(value ? parseInt(value.slice(0, 4)) : new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(value ? parseInt(value.slice(5, 7)) - 1 : new Date().getMonth());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // 当打开时同步 value
  useEffect(() => {
    if (open && value) {
      setViewYear(parseInt(value.slice(0, 4)));
      setViewMonth(parseInt(value.slice(5, 7)) - 1);
    }
  }, [open, value]);

  const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const firstDayWeekday = (y: number, m: number) => new Date(y, m, 1).getDay();

  const prevMonth = () => {
    if (viewMonth === 0) { setViewYear(viewYear - 1); setViewMonth(11); }
    else setViewMonth(viewMonth - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewYear(viewYear + 1); setViewMonth(0); }
    else setViewMonth(viewMonth + 1);
  };

  const today = new Date();
  const isToday = (y: number, m: number, d: number) =>
    y === today.getFullYear() && m === today.getMonth() && d === today.getDate();
  const isSelected = (y: number, m: number, d: number) => {
    if (!value) return false;
    return value === `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };

  const handleDayClick = (d: number) => {
    const v = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    onChange(v);
    setOpen(false);
  };

  const displayValue = value || '';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen(!open)}
        className={`w-full flex items-center justify-between gap-2 pl-9 pr-3 py-2.5 border rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm transition-all text-left ${
          open ? 'border-blue-500 ring-2 ring-blue-100' : 'border-gray-200 hover:border-gray-300'
        } ${required && !value ? 'border-red-200' : ''}`}>
        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <span className={displayValue ? 'text-gray-800' : 'text-gray-400'}>
          {displayValue || placeholder}
        </span>
      </button>

      {open && (
        <div className="absolute z-50 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 p-4 w-80 animate-in">
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <button type="button" onClick={prevMonth}
              className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors">
              <ChevronLeft className="w-4 h-4 text-gray-600" />
            </button>
            <div className="flex items-center gap-1">
              <select value={viewYear} onChange={e => setViewYear(parseInt(e.target.value))}
                className="px-2 py-1 text-sm font-semibold text-gray-800 bg-transparent hover:bg-gray-100 rounded cursor-pointer focus:outline-none">
                {Array.from({ length: 30 }, (_, i) => today.getFullYear() - 10 + i).map(y => (
                  <option key={y} value={y}>{y}年</option>
                ))}
              </select>
              <select value={viewMonth} onChange={e => setViewMonth(parseInt(e.target.value))}
                className="px-2 py-1 text-sm font-semibold text-gray-800 bg-transparent hover:bg-gray-100 rounded cursor-pointer focus:outline-none">
                {MONTHS_CN.map((m, i) => (
                  <option key={i} value={i}>{m}</option>
                ))}
              </select>
            </div>
            <button type="button" onClick={nextMonth}
              className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors">
              <ChevronRight className="w-4 h-4 text-gray-600" />
            </button>
          </div>

          {/* Weekday header */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS_CN.map(w => (
              <div key={w} className="text-center text-xs font-medium text-gray-400 py-1">{w}</div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayWeekday(viewYear, viewMonth) }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInMonth(viewYear, viewMonth) }, (_, i) => i + 1).map(d => {
              const selected = isSelected(viewYear, viewMonth, d);
              const todayFlag = isToday(viewYear, viewMonth, d);
              return (
                <button key={d} type="button" onClick={() => handleDayClick(d)}
                  className={`aspect-square text-sm rounded-lg transition-all ${
                    selected
                      ? 'bg-blue-500 text-white font-semibold shadow-md shadow-blue-200'
                      : todayFlag
                        ? 'bg-blue-50 text-blue-600 font-semibold hover:bg-blue-100'
                        : 'text-gray-700 hover:bg-gray-100'
                  }`}>
                  {d}
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
            <button type="button" onClick={() => { onChange(''); setOpen(false); }}
              className="text-xs text-gray-400 hover:text-gray-600 transition-colors">
              清除
            </button>
            <button type="button" onClick={() => {
              const t = new Date();
              onChange(`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`);
              setOpen(false);
            }}
              className="text-xs px-3 py-1.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors">
              今天
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
