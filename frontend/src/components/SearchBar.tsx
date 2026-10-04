import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { Marker } from '../types';
import { getCategory, formatLocation } from '../lib/categories';

interface Props {
  onSearch: (keyword: string) => void;
  results: Marker[];
  onLocate: (marker: Marker) => void;
  onClose: () => void;
}

export default function SearchBar({ onSearch, results, onLocate, onClose }: Props) {
  const [keyword, setKeyword] = useState('');

  const handleInput = (val: string) => {
    setKeyword(val);
    onSearch(val);
  };

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-slate-200/80 overflow-hidden">
      <div className="flex items-center px-3.5 py-3 border-b border-slate-100 bg-gradient-to-r from-amber-50/70 to-white">
        <Search className="w-4 h-4 text-slate-400 mr-2.5 flex-shrink-0" />
        <input
          type="text" value={keyword} onChange={e => handleInput(e.target.value)}
          placeholder="搜索地点、描述..."
          autoFocus
          className="flex-1 text-sm outline-none bg-transparent placeholder:text-slate-300"
        />
        <button onClick={onClose} className="fp-press p-1 rounded-lg hover:bg-white/70 text-slate-400 hover:text-slate-600 flex-shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      {results.length > 0 && (
        <div className="max-h-72 overflow-auto py-1">
          {results.map((m, i) => {
            const cat = getCategory(m.icon_type);
            const loc = formatLocation(m.province, m.city);
            return (
              <button
                key={m.id}
                onClick={() => onLocate(m)}
                className="fp-item-in w-full flex items-start gap-3 px-3.5 py-2.5 hover:bg-indigo-50/60 text-left transition-colors"
                style={{ ['--i' as string]: Math.min(i, 8) }}
              >
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-sm flex-shrink-0 mt-0.5"
                  style={{ backgroundColor: `${cat.color}14` }}
                >
                  {cat.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-700 truncate">{m.name}</p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {loc || `${m.latitude.toFixed(4)}, ${m.longitude.toFixed(4)}`}
                    {m.visit_date ? ` · ${m.visit_date}` : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {keyword && results.length === 0 && (
        <div className="px-4 py-8 text-center">
          <p className="text-xs text-slate-400">没有匹配「{keyword}」的地点</p>
          <p className="text-[11px] text-slate-300 mt-1">试试搜索省份、城市或地点名</p>
        </div>
      )}

      {!keyword && (
        <div className="px-4 py-6 text-center text-[11px] text-slate-300">
          输入关键词即可实时搜索你的足迹
        </div>
      )}
    </div>
  );
}
