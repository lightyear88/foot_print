import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { BarChart3, MapPin, Building2, Camera, Tag as TagIcon } from 'lucide-react';
import PageShell, { GhostButton } from '../components/PageShell';
import { CATEGORIES, getCategory, trimCity, trimProvince } from '../lib/categories';
import type { Marker } from '../types';

interface Stats {
  province_count: number;
  city_count: number;
  district_count: number;
  marker_count: number;
  photo_count: number;
}

const TOOLTIP = {
  backgroundColor: 'rgba(255,255,255,0.97)',
  borderColor: '#e5e7eb',
  borderWidth: 1,
  textStyle: { color: '#334155', fontSize: 12 },
  extraCssText: 'box-shadow:0 8px 24px rgba(15,23,42,0.12);border-radius:10px;',
};

/**
 * 足迹统计页。
 *
 * 从地图页右侧浮层抽出。浮层宽度只有 420px，图表被压得看不清，
 * 抽成整页后 KPI 与三张图表都能给出足够的呼吸空间。
 */
export default function Stats() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/stats'), api.get('/markers')])
      .then(([s, m]) => {
        setStats(s.data);
        setMarkers(m.data.items || []);
      })
      .catch(() => toast.error('加载统计数据失败'))
      .finally(() => setLoading(false));
  }, []);

  // 分类分布：固定按 CATEGORIES 顺序取色，保证图例与地图标记同色
  const categoryData = useMemo(() => {
    const counts: Record<string, number> = {};
    markers.forEach(m => {
      const key = getCategory(m.icon_type).value;
      counts[key] = (counts[key] || 0) + 1;
    });
    return CATEGORIES
      .map(c => ({ ...c, value: counts[c.value] || 0 }))
      .filter(c => c.value > 0);
  }, [markers]);

  // 省份分布
  const provinceData = useMemo(() => {
    const map: Record<string, number> = {};
    markers.forEach(m => {
      const key = trimProvince(m.province) || '未知';
      map[key] = (map[key] || 0) + 1;
    });
    return Object.entries(map).sort(([, a], [, b]) => b - a).slice(0, 10);
  }, [markers]);

  // 年度分布
  const yearData = useMemo(() => {
    const map: Record<string, number> = {};
    markers.forEach(m => {
      if (m.visit_date?.length >= 4) {
        const y = m.visit_date.slice(0, 4);
        map[y] = (map[y] || 0) + 1;
      }
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [markers]);

  // 月度节奏
  const monthData = useMemo(() => {
    const map: Record<string, number> = {};
    markers.forEach(m => {
      if (m.visit_date?.length >= 7) {
        const k = m.visit_date.slice(0, 7);
        map[k] = (map[k] || 0) + 1;
      }
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [markers]);

  // 城市 TOP
  const cityRank = useMemo(() => {
    const map: Record<string, number> = {};
    markers.forEach(m => {
      const key = trimCity(m.city);
      if (key) map[key] = (map[key] || 0) + 1;
    });
    return Object.entries(map).sort(([, a], [, b]) => b - a).slice(0, 8);
  }, [markers]);

  const donutOption = useMemo(() => ({
    tooltip: { trigger: 'item', ...TOOLTIP, formatter: '{b}：{c} 个（{d}%）' },
    legend: {
      type: 'scroll',
      orient: 'vertical',
      right: 0,
      top: 'center',
      itemWidth: 9,
      itemHeight: 9,
      itemGap: 10,
      icon: 'circle',
      textStyle: { fontSize: 11, color: '#64748b' },
    },
    series: [{
      type: 'pie',
      radius: ['52%', '76%'],
      center: ['34%', '50%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 8, borderColor: '#fff', borderWidth: 3 },
      label: {
        show: true,
        position: 'center',
        formatter: () => `{v|${markers.length}}\n{t|地点总数}`,
        rich: {
          v: { fontSize: 26, fontWeight: 700, color: '#1e293b', lineHeight: 32 },
          t: { fontSize: 11, color: '#94a3b8' },
        },
      },
      labelLine: { show: false },
      emphasis: {
        scaleSize: 6,
        itemStyle: { shadowBlur: 16, shadowColor: 'rgba(15,23,42,0.18)' },
      },
      data: categoryData.map(c => ({
        name: `${c.emoji} ${c.label}`,
        value: c.value,
        itemStyle: { color: c.color },
      })),
    }],
  }), [categoryData, markers.length]);

  const provinceOption = useMemo(() => ({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP },
    grid: { left: 0, right: 24, top: 8, bottom: 0, containLabel: true },
    xAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9' } },
      axisLabel: { fontSize: 10, color: '#94a3b8' },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: provinceData.map(([name]) => name),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { fontSize: 11, color: '#64748b' },
    },
    series: [{
      type: 'bar',
      barWidth: 14,
      data: provinceData.map(([, v], i) => ({
        value: v,
        itemStyle: {
          borderRadius: [0, 7, 7, 0],
          color: ['#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe'][Math.min(i, 3)],
        },
      })),
      label: { show: true, position: 'right', fontSize: 10, color: '#94a3b8' },
    }],
  }), [provinceData]);

  const yearOption = useMemo(() => ({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...TOOLTIP },
    grid: { left: 0, right: 16, top: 16, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      data: yearData.map(([y]) => y),
      axisLine: { lineStyle: { color: '#e5e7eb' } },
      axisTick: { show: false },
      axisLabel: { fontSize: 11, color: '#94a3b8' },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { fontSize: 10, color: '#94a3b8' },
    },
    series: [{
      type: 'bar',
      barWidth: 26,
      data: yearData.map(([, v]) => ({
        value: v,
        itemStyle: {
          borderRadius: [8, 8, 0, 0],
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: '#818cf8' },
              { offset: 1, color: '#6366f1' },
            ],
          },
        },
      })),
    }],
  }), [yearData]);

  const monthOption = useMemo(() => ({
    tooltip: { trigger: 'axis', ...TOOLTIP },
    grid: { left: 0, right: 16, top: 16, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: monthData.map(([k]) => k.replace('-', '/')),
      axisLine: { lineStyle: { color: '#e5e7eb' } },
      axisTick: { show: false },
      axisLabel: { fontSize: 10, color: '#94a3b8' },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { fontSize: 10, color: '#94a3b8' },
    },
    series: [{
      type: 'line',
      smooth: true,
      symbolSize: 6,
      data: monthData.map(([, v]) => v),
      lineStyle: { width: 2.5, color: '#0ea5e9' },
      itemStyle: { color: '#0ea5e9', borderWidth: 2, borderColor: '#fff' },
      areaStyle: {
        color: {
          type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: 'rgba(14,165,233,0.26)' },
            { offset: 1, color: 'rgba(14,165,233,0.02)' },
          ],
        },
      },
    }],
  }), [monthData]);

  const kpis = [
    { label: '省份', value: stats?.province_count ?? 0, icon: <MapPin className="w-4 h-4" />, bg: 'from-indigo-500 to-indigo-600' },
    { label: '城市', value: stats?.city_count ?? 0, icon: <Building2 className="w-4 h-4" />, bg: 'from-amber-500 to-orange-500' },
    { label: '标记点', value: stats?.marker_count ?? 0, icon: <MapPin className="w-4 h-4" />, bg: 'from-emerald-500 to-teal-600' },
    { label: '照片', value: stats?.photo_count ?? 0, icon: <Camera className="w-4 h-4" />, bg: 'from-pink-500 to-rose-500' },
  ];

  if (loading) {
    return (
      <PageShell icon={<BarChart3 className="w-5 h-5" />} title="足迹统计">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {[0, 1, 2, 3].map(i => <div key={i} className="fp-skeleton h-[92px] rounded-2xl" />)}
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {[0, 1, 2].map(i => <div key={i} className="fp-skeleton h-[260px] rounded-2xl" />)}
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      icon={<BarChart3 className="w-5 h-5" />}
      title="足迹统计"
      description="分类构成、地域分布与出行节奏"
      actions={<GhostButton icon={<MapPin className="w-3.5 h-3.5" />} onClick={() => navigate('/')}>回到地图</GhostButton>}
    >
      {/* KPI */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className="fp-card fp-item-in relative overflow-hidden px-4 py-4"
            style={{ ['--i' as string]: i }}
          >
            <div className={`absolute -right-5 -top-5 w-20 h-20 rounded-full bg-gradient-to-br ${k.bg} opacity-[0.09]`} />
            <div className={`w-8 h-8 rounded-xl bg-gradient-to-br ${k.bg} text-white flex items-center justify-center mb-2.5 shadow-sm`}>
              {k.icon}
            </div>
            <div className="text-2xl font-bold text-gray-800 fp-num">{k.value}</div>
            <div className="text-[11px] text-gray-400 mt-0.5">{k.label}</div>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* 分类构成 */}
        <div className="fp-card p-5 md:col-span-2">
          <h3 className="text-sm font-semibold text-gray-700 mb-1">分类构成</h3>
          <p className="text-[11px] text-gray-400 mb-2">共 {categoryData.length} 类</p>
          <ReactECharts option={donutOption} style={{ height: 250 }} />
        </div>

        {/* 年度分布 */}
        <div className="fp-card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3">年度分布</h3>
          <ReactECharts option={yearOption} style={{ height: 220 }} />
        </div>

        {/* 出行节奏 */}
        <div className="fp-card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3">出行节奏</h3>
          <ReactECharts option={monthOption} style={{ height: 220 }} />
        </div>

        {/* 省份 TOP */}
        <div className="fp-card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3">省份 TOP {provinceData.length}</h3>
          <ReactECharts option={provinceOption} style={{ height: Math.max(160, provinceData.length * 30) }} />
        </div>

        {/* 城市排行 */}
        <div className="fp-card p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-3">
            <TagIcon className="w-3.5 h-3.5 text-gray-400" />
            到访城市
          </h3>
          {cityRank.length === 0 ? (
            <p className="text-xs text-gray-300 py-8 text-center">暂无数据</p>
          ) : (
            <div className="space-y-2.5">
              {cityRank.map(([name, count], i) => {
                const max = cityRank[0][1] || 1;
                return (
                  <div key={name} className="fp-item-in flex items-center gap-3" style={{ ['--i' as string]: i }}>
                    <span className="w-5 text-[11px] font-bold text-gray-300 fp-num flex-shrink-0 text-center">{i + 1}</span>
                    <span className="text-xs text-gray-600 w-16 flex-shrink-0 truncate">{name}</span>
                    <div className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500"
                        style={{ width: `${Math.max(8, (count / max) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-gray-400 fp-num w-6 text-right flex-shrink-0">{count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
