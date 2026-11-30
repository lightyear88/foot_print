import { ArrowRight, ArrowUpRight, CalendarDays, MapPin, Navigation } from 'lucide-react';
import { useMemo } from 'react';
import type { Marker } from '../types';
import { formatLocation, getCategory } from '../lib/categories';
import Button from './ui/Button';

interface Props {
  markers: Marker[];
  selectedId?: number;
  loading: boolean;
  error: boolean;
  filtered: boolean;
  onLocate: (marker: Marker) => void;
  onTimeline: () => void;
  onClear: () => void;
}

export default function AtlasJournal({ markers, selectedId, loading, error, filtered, onLocate, onTimeline, onClear }: Props) {
  const recent = useMemo(() => [...markers].sort((a, b) => (b.visit_date || '').localeCompare(a.visit_date || '') || b.id - a.id).slice(0, 6), [markers]);
  const dated = useMemo(() => markers.map(m => m.visit_date).filter(Boolean).sort(), [markers]);
  const photoMarker = useMemo(() => markers.find(m => m.photos?.length), [markers]);
  const photo = photoMarker?.photos.find(p => p.is_cover) || photoMarker?.photos[0];

  return <section className="fp-atlas-journal" aria-label="最近足迹">
    <header className="fp-atlas-journal-header">
      <div><span className="fp-atlas-eyebrow">TRAVEL JOURNAL</span><h2>最近足迹</h2></div>
      <span className="fp-badge fp-num">{loading || error ? '—' : `${markers.length} 个地点`}</span>
    </header>
    <div className="fp-atlas-journal-list">
      {loading ? <div aria-label="正在加载最近足迹" role="status">{[0,1,2,3,4].map(i => <div className="fp-atlas-place" key={i}><div className="fp-skeleton w-11 h-11 flex-shrink-0" /><div className="flex-1"><div className="fp-skeleton h-3 w-24 mb-2" /><div className="fp-skeleton h-2.5 w-16" /></div></div>)}</div>
      : error ? <div className="fp-atlas-journal-empty"><MapPin className="w-5 h-5" /><p>连接恢复后，最近足迹会显示在这里。</p></div>
      : recent.length === 0 ? <div className="fp-atlas-journal-empty"><MapPin className="w-5 h-5" /><h3>{filtered ? '没有匹配的足迹' : '等你记录第一站'}</h3><p>{filtered ? '调整筛选条件，继续探索。' : '地点、照片和此刻的心情，都可以留在这里。'}</p>{filtered && <Button size="sm" onClick={onClear}>清除筛选</Button>}</div>
      : recent.map((marker, index) => {
        const category = getCategory(marker.icon_type);
        const cover = marker.photos?.find(p => p.is_cover) || marker.photos?.[0];
        return <button type="button" key={marker.id} className="fp-atlas-place fp-item-in" data-marker-id={marker.id}
          aria-label={`在地图上定位：${marker.name}`} aria-pressed={selectedId === marker.id}
          style={{ ['--i' as string]: index }} onClick={() => onLocate(marker)}>
          <span className="fp-atlas-place-image" style={{ backgroundColor: `${category.color}0d`, color: category.color }}>
            <span aria-hidden="true">{category.emoji}</span>
            {cover && <img src={cover.url} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />}
          </span>
          <span className="fp-atlas-place-copy"><strong>{marker.name}</strong><span>{formatLocation(marker.province, marker.city) || category.label}</span><time dateTime={marker.visit_date || undefined}>{marker.visit_date?.replace(/-/g, '.') || '未记录日期'}</time></span>
          <Navigation className="fp-atlas-place-locate w-3.5 h-3.5" aria-hidden="true" />
        </button>;
      })}
    </div>
    {photo && photoMarker && <button type="button" className="fp-atlas-photo-note" onClick={() => onLocate(photoMarker)} aria-label={`回看照片地点：${photoMarker.name}`}>
      <img src={photo.url} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} /><span><small>照片里的那一站</small><strong>{photoMarker.name}<ArrowUpRight className="w-3.5 h-3.5" /></strong></span>
    </button>}
    <footer className="fp-atlas-journal-footer">
      {dated.length > 0 && <p><CalendarDays className="w-3.5 h-3.5" /><span className="fp-num">{dated[0].replace(/-/g, '.')} — {dated[dated.length - 1].replace(/-/g, '.')}</span></p>}
      <button type="button" className="fp-press" onClick={onTimeline}>回看完整时间轴<ArrowRight className="w-3.5 h-3.5" /></button>
    </footer>
  </section>;
}
