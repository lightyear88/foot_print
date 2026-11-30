import { useEffect, useState } from 'react';
import { Search, X, Loader2, MapPin } from 'lucide-react';
import type { Marker } from '../types';
import { getCategory, formatLocation } from '../lib/categories';
import Button from './ui/Button';
interface Props { onSearch: (keyword: string, signal?: AbortSignal) => Promise<void>; results: Marker[]; onLocate: (marker: Marker) => void; onClose: () => void; }
export default function SearchBar({ onSearch, results, onLocate, onClose }: Props) {
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    setLoading(!!keyword.trim());
    const timer = setTimeout(async () => {
      try { await onSearch(keyword, controller.signal); }
      catch { if (!controller.signal.aborted) setError(true); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, keyword.trim() ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [keyword, onSearch, retry]);
  return <div className="fp-card !shadow-md overflow-hidden" role="region" aria-label="搜索足迹">
    <div className="flex items-center px-3.5 py-3 border-b border-slate-100 gap-2.5">
      <Search className="w-4 h-4 text-slate-400 shrink-0" />
      <input aria-label="搜索地点或描述" type="search" value={keyword} onChange={e => setKeyword(e.target.value)} onKeyDown={e => e.key === 'Escape' && onClose()} placeholder="搜索地点、描述…" autoFocus className="flex-1 min-w-0 text-[13px] outline-none bg-transparent placeholder:text-slate-400" />
      <Button size="icon" variant="ghost" aria-label="关闭搜索" onClick={onClose} icon={<X className="w-4 h-4" />} />
    </div>
    <div aria-live="polite">
      {loading ? <div className="py-8 flex gap-2 justify-center items-center text-xs text-slate-500" role="status"><Loader2 className="w-4 h-4 animate-spin" />正在搜索足迹…</div> : error ? <div className="p-6 text-center"><p className="text-xs text-slate-500 mb-3">搜索暂时不可用，请重试。</p><Button size="sm" onClick={() => setRetry(v => v + 1)}>重新搜索</Button></div> : !keyword.trim() ? <div className="px-4 py-8 text-center text-xs text-slate-500"><MapPin className="w-5 h-5 mx-auto mb-3 text-slate-400" />输入关键词，找到记忆里的那一站</div> : results.length ? <div className="max-h-72 overflow-auto py-1">
        {results.map((m, i) => { const cat = getCategory(m.icon_type); return <button key={m.id} onClick={() => onLocate(m)} className="fp-item-in w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 text-left transition-colors" style={{ ['--i' as string]: i }}>
          <span className="w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0" style={{ backgroundColor: `${cat.color}14` }}>{cat.emoji}</span><div className="min-w-0 flex-1"><p className="text-[13px] font-medium truncate">{m.name}</p><p className="text-xs text-slate-500 truncate mt-0.5">{formatLocation(m.province, m.city) || `${m.latitude.toFixed(4)}, ${m.longitude.toFixed(4)}`}{m.visit_date ? ` · ${m.visit_date}` : ''}</p></div>
        </button>; })}
      </div> : <div className="px-4 py-8 text-center"><p className="text-xs text-slate-600">没有匹配「{keyword}」的地点</p><p className="text-xs text-slate-500 mt-1">试试省份、城市或其他地点名称</p></div>}
    </div>
  </div>;
}
