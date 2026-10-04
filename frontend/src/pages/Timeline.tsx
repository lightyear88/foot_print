import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Clock, MapPin, CalendarDays, Plane } from 'lucide-react';
import PageShell, { GhostButton } from '../components/PageShell';
import TimelineView from '../components/TimelineView';
import { requestFocusMarker } from '../lib/focus';
import type { Marker } from '../types';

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

  useEffect(() => {
    api
      .get('/markers')
      .then(res => setMarkers(res.data.items || []))
      .catch(() => toast.error('加载足迹数据失败'))
      .finally(() => setLoading(false));
  }, []);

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
    { label: '地点', value: markers.length, icon: <MapPin className="w-3.5 h-3.5" />, tone: 'text-indigo-500' },
    { label: '月份', value: summary.months, icon: <CalendarDays className="w-3.5 h-3.5" />, tone: 'text-amber-500' },
    { label: '城市', value: summary.cities, icon: <Plane className="w-3.5 h-3.5" />, tone: 'text-emerald-500' },
    { label: '年份', value: summary.years, icon: <Clock className="w-3.5 h-3.5" />, tone: 'text-sky-500' },
  ];

  return (
    <PageShell
      icon={<Clock className="w-5 h-5" />}
      title="时间轴"
      description="按月回溯每一段足迹，点击地点可回到地图定位"
      actions={<GhostButton icon={<MapPin className="w-3.5 h-3.5" />} onClick={() => navigate('/')}>回到地图</GhostButton>}
    >
      {/* 概览 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className="fp-card fp-item-in px-4 py-3.5"
            style={{ ['--i' as string]: i }}
          >
            <div className={`flex items-center gap-1.5 ${s.tone} mb-1`}>
              {s.icon}
              <span className="text-[11px] font-medium">{s.label}</span>
            </div>
            <div className="text-2xl font-bold text-gray-800 fp-num">{s.value}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[0, 1, 2, 3, 4].map(i => (
            <div key={i} className="flex items-center gap-3">
              <div className="fp-skeleton w-[21px] h-[21px] rounded-full" />
              <div className="fp-skeleton h-4 w-24" />
              <div className="fp-skeleton h-4 flex-1 ml-8" />
            </div>
          ))}
        </div>
      ) : (
        <TimelineView markers={markers} onLocate={handleLocate} />
      )}
    </PageShell>
  );
}
