import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import toast from 'react-hot-toast';
import { ArrowUpRight, Clock, MapPin, Plus } from 'lucide-react';
import PageShell, { GhostButton } from '../components/PageShell';
import TimelineView from '../components/TimelineView';
import { requestFocusMarker } from '../lib/focus';
import type { Marker, Photo } from '../types';
import PhotoViewer from '../components/PhotoViewer';
import { formatLocation, getCategory } from '../lib/categories';
import { EmptyState, ErrorState, PageSkeleton } from '../components/ui/Feedback';
import Button from '../components/ui/Button';
import '../styles/journey.css';

/**
 * 时间轴页。
 *
 * 原先它是地图页右侧 420px 的浮层，一屏只能看到两三个月；
 * 时间轴本质是「纵向浏览」的信息，抽成独立页面后可以完整铺开。
 */
export default function Timeline() {
  const navigate = useNavigate();
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [viewing, setViewing] = useState<{ photos: Photo[]; index: number } | null>(null);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(false);
    return api
      .get('/markers')
      .then(res => setMarkers(res.data.items || []))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { loadData(); }, [loadData]);

  const summary = useMemo(() => {
    const months = new Set<string>();
    const cities = new Set<string>();
    const years = new Set<string>();
    markers.forEach(m => {
      if (!m.visit_date) return;
      months.add(m.visit_date.slice(0, 7));
      years.add(m.visit_date.slice(0, 4));
    });
    markers.forEach(m => { if (m.city) cities.add(m.city); });
    return {
      months: months.size,
      cities: cities.size,
      years: years.size,
      dates: markers.map(m => m.visit_date).filter(Boolean).sort(),
      featured: [...markers].sort((a, b) => (b.visit_date || '').localeCompare(a.visit_date || '')).find(m => m.photos?.length),
      undated: markers.filter(m => !m.visit_date).length,
    };
  }, [markers]);

  // 点击地点 → 回到地图页并聚焦
  const handleLocate = useCallback(
    (marker: Marker) => {
      requestFocusMarker(marker.id);
      toast.success(`已定位到「${marker.name}」`, { duration: 1600 });
      navigate('/');
    },
    [navigate],
  );

  const stats = [
    { label: '记录地点', value: markers.length },
    { label: '走过城市', value: summary.cities },
    { label: '有足迹的月份', value: summary.months },
    { label: '留下回忆的年份', value: summary.years },
  ];
  const featured = summary.featured;
  const cover = featured?.photos.find(p => p.is_cover) || featured?.photos[0];
  const openPhotos = (photos: Photo[], index = 0) => setViewing({ photos, index });

  return (
    <div className="fp-journey h-full"><PageShell
      icon={<Clock className="w-5 h-5" />}
      title="时间轴"
      description="把走过的路，串成自己的故事。"
      width="xl"
      actions={<GhostButton icon={<MapPin className="w-3.5 h-3.5" />} onClick={() => navigate('/')}>回到地图</GhostButton>}
    >
      {/* 概览 */}
      {loading ? <PageSkeleton /> : error ? <div className="fp-card"><ErrorState title="时间轴加载失败" onRetry={loadData} /></div> : markers.length === 0 ? (
        <div className="fp-card"><EmptyState title="你的旅程，从这里开始" description="在地图上添加一个地点，时间轴会帮你把每一次出发整理成故事。" action={<Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/')}>前往地图添加足迹</Button>} /></div>
      ) : <>
      <section className="fp-journey-overview fp-page-in" aria-label="旅程概览">
        <div className="fp-journey-intro">
          <p className="fp-journey-eyebrow">THE PLACES WE REMEMBER</p>
          <h2>每一站，都有迹可循<span>。</span></h2>
          <p className="fp-journey-date fp-num">{summary.dates.length ? `${summary.dates[0].replace(/-/g, '.')} — ${summary.dates[summary.dates.length - 1].replace(/-/g, '.')}` : '为地点补充访问日期，留住每一次出发。'}</p>
          <div className="fp-journey-metrics">
            {stats.map(s => <div key={s.label}><strong className="fp-num">{s.value}</strong><span>{s.label}</span></div>)}
          </div>
          {summary.undated > 0 && <p className="fp-journey-undated">另有 {summary.undated} 个地点未记录访问日期，已收在时间轴末尾。</p>}
        </div>
        {featured && cover ? <button type="button" className="fp-journey-feature" aria-label={`查看${featured.name}的照片`} onClick={() => openPhotos(featured.photos, featured.photos.indexOf(cover))}>
          <span className="fp-journey-feature-fallback" aria-hidden="true">{getCategory(featured.icon_type).emoji}</span>
          <img src={cover.url} alt={`${featured.name}的旅行照片`} decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
          <span className="fp-journey-feature-caption"><small>照片里的那一站</small><strong>{featured.name}<ArrowUpRight className="w-4 h-4" /></strong><span>{formatLocation(featured.province, featured.city)}</span></span>
        </button> : <div className="fp-journey-feature-empty"><MapPin className="w-6 h-6" /><strong>走过的地方，值得被记住。</strong><span>为地点添加照片，回看时就多一份记忆。</span></div>}
      </section>
        <TimelineView markers={markers} onLocate={handleLocate} onViewPhotos={openPhotos} />
      </>}
    </PageShell>
    {viewing && <PhotoViewer photos={viewing.photos} index={viewing.index} onClose={() => setViewing(null)} />}
    </div>
  );
}
