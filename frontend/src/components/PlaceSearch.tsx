import { useState, useRef, useEffect, useId } from 'react';
import { Search, MapPin, Loader2, Mountain, Landmark, Building2, Globe, AlertCircle, Star } from 'lucide-react';
import api from '../api/client';

interface PlaceItem {
  name: string;
  display: string;
  lat: number;
  lng: number;
  province: string;
  city: string;
  category: 'attraction' | 'city' | 'place' | 'building' | 'other';
  confidence: number;
  source: 'amap' | 'wikipedia' | 'nominatim';
  photo?: string;
  rating?: number;
  keytag?: string;
}

interface Props {
  id?: string;
  onSelect: (lat: number, lng: number, name: string, province?: string, city?: string) => void;
  placeholder?: string;
  className?: string;
}

/**
 * 地点搜索组件 - 通过后端 /api/search/places 调用高德地图 POI 搜索
 * 高德返回 GCJ-02 坐标，与前端地图瓦片坐标系一致
 */
export default function PlaceSearch({ id, onSelect, placeholder = '搜景点/地名，如华山、西湖、东京塔...', className = '' }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedName, setSelectedName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listId = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => () => { clearTimeout(debounceRef.current); abortRef.current?.abort(); }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setShowDropdown(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const searchPlaces = async (q: string) => {
    if (q.trim().length < 1) { setResults([]); setShowDropdown(false); return; }
    // 取消上一次请求
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/search/places', { params: { q }, signal: ctrl.signal });
      const items: PlaceItem[] = res.data.items || [];
      if (ctrl.signal.aborted) return;
      setResults(items);
      setActiveIndex(0);
      setShowDropdown(true);
      if (items.length === 0) setError(`未找到 "${q}"，试试其他关键词`);
    } catch (err: any) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      setError('搜索服务暂时不可用');
      setResults([]);
      setShowDropdown(true);
    } finally {
      if (abortRef.current === ctrl && !ctrl.signal.aborted) setLoading(false);
    }
  };

  const handleInput = (val: string) => {
    setQuery(val);
    abortRef.current?.abort();
    setResults([]);
    setError(null);
    setShowDropdown(!!val.trim());
    setLoading(!!val.trim());
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => searchPlaces(val), 250);
  };

  const handleSelect = (place: PlaceItem) => {
    clearTimeout(debounceRef.current);
    abortRef.current?.abort();
    setLoading(false);
    setSelectedName(place.name);
    setQuery('');
    setShowDropdown(false);
    onSelect(place.lat, place.lng, place.name, place.province, place.city);
  };

  const categoryIcon = (cat: PlaceItem['category']) => {
    const cls = 'w-4 h-4 flex-shrink-0';
    switch (cat) {
      case 'attraction': return <Mountain className={`${cls} text-emerald-500`} />;
      case 'building': return <Building2 className={`${cls} text-amber-500`} />;
      case 'city': return <Landmark className={`${cls} text-blue-500`} />;
      default: return <Globe className={`${cls} text-gray-400`} />;
    }
  };

  const categoryLabel = (cat: PlaceItem['category'], source: string) => {
    if (source === 'amap') {
      switch (cat) {
        case 'attraction': return '景点';
        case 'city': return '行政区';
        case 'building': return '建筑';
        case 'place': return '地点';
        default: return '地标';
      }
    }
    if (source === 'wikipedia') {
      switch (cat) {
        case 'attraction': return '景点';
        case 'city': return '行政区';
        case 'building': return '建筑';
        case 'place': return '地点';
        default: return '地标';
      }
    }
    return 'OSM';
  };

  // 置信度对应的视觉颜色
  const confidenceColor = (c: number) => {
    if (c >= 0.9) return 'text-emerald-600 bg-emerald-50';
    if (c >= 0.7) return 'text-blue-600 bg-blue-50';
    if (c >= 0.5) return 'text-gray-500 bg-gray-50';
    return 'text-gray-400 bg-gray-50';
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={listId}
          aria-activedescendant={showDropdown && results.length ? `${listId}-${activeIndex}` : undefined}
          autoComplete="off"
          type="text" value={query} onChange={e => handleInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape' && showDropdown) { e.preventDefault(); e.stopPropagation(); setShowDropdown(false); }
            if (!showDropdown || !results.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex(i => (i + 1) % results.length); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex(i => (i + results.length - 1) % results.length); }
            if (e.key === 'Enter') { e.preventDefault(); handleSelect(results[activeIndex]); }
          }}
          onFocus={() => { if (results.length > 0) setShowDropdown(true); }}
          placeholder={selectedName || placeholder}
          className="fp-input !pl-9 !pr-9"
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-500 animate-spin" />}
      </div>
      {selectedName && !query && (
        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-green-600 px-1"><MapPin className="w-3 h-3" />已选择: {selectedName}</div>
      )}
      {showDropdown && !loading && results.length > 0 && (
        <div id={listId} role="listbox" aria-label="地点搜索结果" className="absolute z-50 mt-1 w-full bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden max-h-64 overflow-y-auto fp-drop-in">
          {results.map((place, i) => (
            <button key={i} type="button" onClick={() => handleSelect(place)}
              id={`${listId}-${i}`} role="option" aria-selected={i === activeIndex} tabIndex={-1}
              className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-indigo-50 text-left transition-colors border-b border-gray-50 last:border-0 group ${i === activeIndex ? 'bg-slate-50' : ''}`}>
              {/* 照片缩略图 */}
              {place.photo ? (
                <img src={place.photo} alt={place.name}
                  className="w-10 h-10 rounded-lg object-cover flex-shrink-0 mt-0.5"
                  onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                  {categoryIcon(place.category)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-gray-800 truncate">{place.name}</p>
                  {place.rating && (
                    <span className="flex items-center gap-0.5 text-[10px] text-amber-500 flex-shrink-0">
                      <Star className="w-2.5 h-2.5 fill-amber-400" />{place.rating}
                    </span>
                  )}
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 ${confidenceColor(place.confidence)}`}>
                    {categoryLabel(place.category, place.source)}
                  </span>
                </div>
                <p className="text-xs text-gray-400 truncate mt-0.5">{place.display}</p>
                {place.keytag && (
                  <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600">
                    {place.keytag}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-gray-300 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                点击选择
              </div>
            </button>
          ))}
        </div>
      )}
      {showDropdown && !loading && results.length === 0 && error && (
        <div id={listId} role="status" className="absolute z-50 mt-1 w-full bg-white rounded-xl shadow-md border border-gray-200 p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
          <button type="button" className="text-indigo-600 shrink-0" onClick={() => searchPlaces(query)}>重试</button>
        </div>
      )}
    </div>
  );
}
