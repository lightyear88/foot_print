import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Chart from '../components/Chart';
import api from '../api/client';
import { BarChart3, MapPin, Building2, Camera, CalendarDays, Clock3 } from 'lucide-react';
import PageShell, { GhostButton } from '../components/PageShell';
import { CATEGORIES, getCategory, trimCity, trimProvince } from '../lib/categories';
import type { Marker } from '../types';
import { EmptyState, ErrorState, PageSkeleton } from '../components/ui/Feedback';
import Button from '../components/ui/Button';
import '../styles/insights.css';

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
  const [error, setError] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(false);
    return Promise.all([api.get('/stats'), api.get('/markers')])
      .then(([s, m]) => {
        setStats(s.data);
        setMarkers(m.data.items || []);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { loadData(); }, [loadData]);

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
      label: { show: false },
      labelLine: { show: false },
      emphasis: {
        scaleSize: 2,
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
    grid: { left: 0, right: 32, top: 8, bottom: 0, containLabel: true },
    xAxis: {
      type: 'value',
      minInterval: 1,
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
          color: ['#4f46e5', '#818cf8', '#a5b4fc', '#c7d2fe'][Math.min(i, 3)],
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
      minInterval: 1,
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
          color: '#4f46e5',
        },
      })),
    }],
  }), [yearData]);

  const monthOption = useMemo(() => ({
    tooltip: { trigger: 'axis', ...TOOLTIP },
    grid: { left: 10, right: 30, top: 16, bottom: 0, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: monthData.map(([k]) => k.replace('-', '/')),
      axisLine: { lineStyle: { color: '#e5e7eb' } },
      axisTick: { show: false },
      axisLabel: { fontSize: 10, color: '#94a3b8', hideOverlap: true, formatter: (value: string) => value.slice(2) },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { fontSize: 10, color: '#94a3b8' },
    },
    series: [{
      type: 'line',
      smooth: true,
      symbolSize: 6,
      data: monthData.map(([, v]) => v),
      lineStyle: { width: 2, color: '#4f46e5' },
      itemStyle: { color: '#4f46e5', borderWidth: 2, borderColor: '#fff' },
      areaStyle: { color: 'rgba(99,102,241,0.06)' },
    }],
  }), [monthData]);

  const kpis = [
    { label: '记录地点', value: stats?.marker_count ?? 0, unit: '个', icon: <MapPin className="w-4 h-4" /> },
    { label: '到访省份', value: stats?.province_count ?? 0, unit: '个', icon: <MapPin className="w-4 h-4" /> },
    { label: '走过城市', value: stats?.city_count ?? 0, unit: '座', icon: <Building2 className="w-4 h-4" /> },
    { label: '留下照片', value: stats?.photo_count ?? 0, unit: '张', icon: <Camera className="w-4 h-4" /> },
  ];
  const datedCount = yearData.reduce((sum, [, count]) => sum + count, 0);
  const favorite = [...categoryData].sort((a, b) => b.value - a.value)[0];
  const datedShare = markers.length ? Math.round(datedCount / markers.length * 100) : 0;
  const wrap = (content: ReactNode) => <div className="fp-insights h-full">{content}</div>;

  if (loading) return wrap(<PageShell width="xl" icon={<BarChart3 className="w-5 h-5" />} title="足迹统计" description="从地域、偏好与时间，看见你的足迹。"><PageSkeleton /></PageShell>);
  if (error) return wrap(<PageShell width="xl" icon={<BarChart3 className="w-5 h-5" />} title="足迹统计"><div className="fp-card"><ErrorState title="统计数据加载失败" onRetry={loadData} /></div></PageShell>);
  if (!markers.length) return wrap(<PageShell width="xl" icon={<BarChart3 className="w-5 h-5" />} title="足迹统计" description="从地域、偏好与时间，看见你的足迹。"><div className="fp-card"><EmptyState title="从第一个地点开始积累" description="记录足迹后，这里会展示你的地域分布、地点偏好和出行节奏。" action={<Button variant="primary" onClick={() => navigate('/')}>前往地图</Button>} /></div></PageShell>);

  return (
    <div className="fp-insights h-full"><PageShell
      icon={<BarChart3 className="w-5 h-5" />}
      title="足迹统计"
      description="从地域、偏好与时间，看见你的足迹。"
      width="xl"
      actions={<><GhostButton icon={<Clock3 className="w-3.5 h-3.5" />} onClick={() => navigate('/timeline')}>回看时间轴</GhostButton><GhostButton icon={<MapPin className="w-3.5 h-3.5" />} onClick={() => navigate('/')}>回到地图</GhostButton></>}
    >
      {/* KPI */}
      <section className="fp-insights-overview" aria-label="足迹总览">
        <div className="fp-insights-overview-heading"><span>足迹总览</span><span className="fp-badge">全部记录</span></div>
      <div className="fp-insights-kpis">
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className="fp-insights-kpi fp-item-in"
            style={{ ['--i' as string]: i }}
          >
            <div className="fp-insights-kpi-label">{k.icon}<span>{k.label}</span></div>
            <div className="fp-insights-value fp-num">{k.value}<small>{k.unit}</small></div>
          </div>
        ))}
      </div>
      </section>
      <section className="fp-insights-digest" aria-label="统计摘要">
        <div><span>城市记录 TOP 1</span><strong>{cityRank[0]?.[0] || '未填写城市'}</strong><p>{cityRank.length ? `已记录 ${cityRank[0][1]} 个地点` : '为地点补充城市后显示排行'}</p></div>
        <div><span>记录最多的类型</span><strong>{favorite?.label || '暂无分类'}</strong><p>{favorite ? `${favorite.value} 个地点 · 共 ${categoryData.length} 类` : '按地图中的地点分类统计'}</p></div>
        <div><span>访问日期完整度</span><strong className="fp-num">{datedShare}<small>%</small></strong><p className="fp-num">{datedCount} / {markers.length} 个地点已填写日期</p></div>
      </section>
      <div className="fp-insights-section-title"><div><h2>足迹的时间与偏好</h2><p>每一次出发，都在留下自己的节奏。</p></div><span><CalendarDays className="w-3.5 h-3.5" />全部访问日期</span></div>
      <div className="fp-insights-primary">
        <section className="fp-insights-chart">
          <div className="fp-insights-chart-heading"><div><h3>出行节奏</h3><p>共 {monthData.length} 个有记录的月份</p></div><span className="fp-badge">按月</span></div>
          {monthData.length ? <Chart label="每月出行节奏" option={monthOption} style={{ height: 250 }} /> : <EmptyState title="还没有出行节奏数据" description="为地点补充访问日期，即可查看月度趋势。" />}
          <p className="fp-insights-chart-note">仅列出有记录的月份；未填写访问日期的地点不计入趋势。</p>
        </section>
        <section className="fp-insights-chart">
          <div className="fp-insights-chart-heading"><div><h3>分类构成</h3><p>沿用地图中的 {categoryData.length} 种地点分类</p></div></div>
          <div className="fp-insights-donut"><Chart label={`分类构成，共 ${categoryData.length} 类、${markers.length} 个地点`} option={donutOption} style={{ height: 250 }} /><div className="fp-insights-donut-total" aria-hidden="true"><strong className="fp-num">{markers.length}</strong><span>地点总数</span></div></div>
          <p className="fp-insights-chart-note">每个地点按当前分类统计。</p>
        </section>
      </div>
      <div className="fp-insights-section-title"><div><h2>记录落在了哪里</h2><p>按地点数量回看年份、地域和城市。</p></div></div>
      <div className="fp-insights-secondary">
        <section className="fp-insights-chart">
          <div className="fp-insights-chart-heading"><div><h3>年度分布</h3><p>按地点的访问年份统计</p></div></div>
          {yearData.length ? <Chart label="年度足迹分布" option={yearOption} style={{ height: 300 }} /> : <EmptyState title="还没有访问日期" description="为地点补充访问日期，即可查看年度分布。" />}
        </section>
        <section className="fp-insights-chart">
          <div className="fp-insights-chart-heading"><div><h3>省份 TOP {provinceData.length}</h3><p>各省份的记录地点数</p></div></div>
          <Chart label="到访省份排行" option={provinceOption} style={{ height: Math.max(240, provinceData.length * 30) }} />
        </section>
        <section className="fp-insights-chart">
          <div className="fp-insights-chart-heading"><div><h3>到访城市</h3><p>按记录地点数排序，展示前 {cityRank.length} 座</p></div></div>
          {cityRank.length === 0 ? <p className="fp-insights-chart-note py-8 text-center">暂无城市数据</p> : <ol className="fp-insights-cities">{cityRank.map(([name, count], i) => <li key={name} className="fp-item-in" style={{ ['--i' as string]: i }}>
            <span className="fp-insights-rank fp-num">{String(i + 1).padStart(2, '0')}</span><div><div><strong>{name}</strong><span className="fp-num">{count}<small> 个地点</small></span></div><div className="fp-insights-city-track"><span style={{ width: `${Math.max(8, count / cityRank[0][1] * 100)}%` }} /></div></div>
          </li>)}</ol>}
        </section>
      </div>
      <p className="fp-insights-source">统计范围为当前账号的全部足迹。地点数量代表保存的标记数，年度与月度数据按访问日期归属。</p>
    </PageShell></div>
  );
}
