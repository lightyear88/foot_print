import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ChevronRight,
  ChevronDown,
  Navigation,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleDot,
} from 'lucide-react';
import type { Marker } from '../types';
import { getCategory, formatLocation } from '../lib/categories';
import { serpentinePath, clamp01 } from '../lib/curve';

interface Props {
  markers: Marker[];
  onLocate: (marker: Marker) => void;
}

interface CityGroup {
  city: string;
  province: string;
  markers: Marker[];
}

interface MonthGroup {
  date: string;
  cities: Map<string, CityGroup>;
  markersWithoutLocation: Marker[];
}

interface YearGroup {
  year: string;
  months: MonthGroup[];
  total: number;
}

/** 曲线在轨道上的一个锚点。key 为空表示首尾引线端点。 */
interface AnchorPoint {
  key: string;
  x: number;
  y: number;
}

type PlanItem =
  | { type: 'year'; key: string; yg: YearGroup }
  | { type: 'month'; key: string; month: MonthGroup; side: 'left' | 'right' };

/**
 * 曲线横向摆动的振幅，相对轨道宽度。
 *
 * 这个值决定「S 形」的观感：太大曲线会变成陡峭的之字折线，
 * 太小则退化成一条竖线。0.09 配合下面的卡片宽度，
 * 曲线通道恰好落在左右两列卡片之间的空隙里，两侧各留约 30px 余量。
 */
const AMP = 0.09;

/** 卡片占轨道宽度的比例。留出的中间通道 = 1 - 2 * CARD_W。 */
const CARD_W = 0.385;

const MONTH_NUM = (date: string): number | null => {
  if (date === '未记录日期') return null;
  const n = parseInt(date.split('-')[1], 10);
  return Number.isFinite(n) ? n : null;
};

/**
 * 时间轴——S 形流水轨道。
 *
 * 原先是一列「圆点 + 竖线」的常规列表，信息密度够但读起来像表格。
 * 现在改成：一条蜿蜒的曲线从顶部流到底部，月份卡片左右分列挂在曲线两侧，
 * 滚动时曲线像水位一样推进，经过的节点会亮起。
 *
 * 曲线的锚点全部来自真实 DOM 测量（offsetTop/offsetLeft），
 * 所以展开某个月份、窗口缩放、字体加载完毕后曲线都会自动重新贴合。
 */
export default function TimelineView({ markers, onLocate }: Props) {
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set());
  const [expandedCities, setExpandedCities] = useState<Set<string>>(new Set());

  const [anchors, setAnchors] = useState<AnchorPoint[]>([]);
  const [pathLen, setPathLen] = useState(0);
  const [progress, setProgress] = useState(0);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [showIntro, setShowIntro] = useState(true);
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches,
  );

  const trackRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<SVGPathElement>(null);
  const nodeMap = useRef(new Map<string, HTMLElement>());
  const refCache = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const rafMeasure = useRef(0);

  // ===== 分组：年 → 月 → 省/市 → 地点 =====
  const { years, totalCities } = useMemo(() => {
    const sorted = [...markers].sort((a, b) => {
      if (!a.visit_date) return 1;
      if (!b.visit_date) return -1;
      return b.visit_date.localeCompare(a.visit_date);
    });

    const monthGroups: MonthGroup[] = [];
    let current: MonthGroup | null = null;

    sorted.forEach(m => {
      const key = m.visit_date ? m.visit_date.slice(0, 7) : '未记录日期';
      if (!current || current.date !== key) {
        current = { date: key, cities: new Map(), markersWithoutLocation: [] };
        monthGroups.push(current);
      }
      if (m.province || m.city) {
        const locKey = `${m.province || '未知'}|${m.city || '未知'}`;
        if (!current.cities.has(locKey)) {
          current.cities.set(locKey, {
            city: m.city || m.province || '未知',
            province: m.province || '未知',
            markers: [],
          });
        }
        current.cities.get(locKey)!.markers.push(m);
      } else {
        current.markersWithoutLocation.push(m);
      }
    });

    const citySet = new Set<string>();
    const yearMap = new Map<string, YearGroup>();
    for (const month of monthGroups) {
      const total =
        month.markersWithoutLocation.length +
        Array.from(month.cities.values()).reduce((s, g) => s + g.markers.length, 0);
      month.cities.forEach(g => {
        if (g.city && g.city !== '未知') citySet.add(g.city);
      });
      const year = month.date === '未记录日期' ? '未记录日期' : month.date.slice(0, 4);
      if (!yearMap.has(year)) yearMap.set(year, { year, months: [], total: 0 });
      const yg = yearMap.get(year)!;
      yg.months.push(month);
      yg.total += total;
    }

    return { years: Array.from(yearMap.values()), totalCities: citySet.size };
  }, [markers]);

  /**
   * 把「年 + 月」拍平成一维，同时给每个月定左右站位。
   * 站位用全局序号而非年内序号，否则跨年时会出现连续两个月同侧贴在一起。
   */
  const plan = useMemo<PlanItem[]>(() => {
    const items: PlanItem[] = [];
    let i = 0;
    years.forEach(yg => {
      items.push({ type: 'year', key: `y:${yg.year}`, yg });
      yg.months.forEach(month => {
        items.push({
          type: 'month',
          key: `m:${month.date}`,
          month,
          side: i % 2 === 0 ? 'left' : 'right',
        });
        i++;
      });
    });
    return items;
  }, [years]);

  const allMonthKeys = years.flatMap(y => y.months.map(m => m.date));
  const allExpanded = allMonthKeys.length > 0 && expandedMonths.size >= allMonthKeys.length;
  // 「未记录日期」是一个兜底分组，不算作年份，否则与页面顶部的年份统计对不上
  const yearCount = years.filter(y => /^\d{4}$/.test(y.year)).length;

  // ===== ref 收集：稳定引用，避免每次渲染都触发 detach/attach =====
  const setNode = useCallback((key: string) => {
    let fn = refCache.current.get(key);
    if (!fn) {
      fn = (el: HTMLElement | null) => {
        if (el) nodeMap.current.set(key, el);
        else nodeMap.current.delete(key);
      };
      refCache.current.set(key, fn);
    }
    return fn;
  }, []);

  // ===== 测量：把 DOM 位置换算成轨道坐标系下的锚点 =====
  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const w = track.clientWidth || 1;
    const pts: AnchorPoint[] = [];

    plan.forEach(item => {
      const el = nodeMap.current.get(item.key);
      if (!el) return;
      // 锚点靠近卡片头部而不是几何中心：展开后卡片可能很高，
      // 取中心会让曲线被拽进卡片中段，视觉上失去「挂在轨道上」的感觉。
      const y = el.offsetTop + Math.min(el.offsetHeight / 2, 40);
      const x =
        item.type === 'year'
          ? w / 2
          : w * (item.side === 'left' ? 0.5 - AMP : 0.5 + AMP);
      pts.push({ key: item.key, x, y });
    });

    if (pts.length) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      pts.unshift({ key: '', x: first.x, y: Math.max(first.y - 56, -12) });
      pts.push({ key: '', x: last.x, y: last.y + 56 });
    }

    setAnchors(prev => {
      if (
        prev.length === pts.length &&
        prev.every(
          (p, i) =>
            Math.abs(p.x - pts[i].x) < 0.5 && Math.abs(p.y - pts[i].y) < 0.5,
        )
      ) {
        return prev;
      }
      return pts;
    });
  }, [plan]);

  const scheduleMeasure = useCallback(() => {
    if (rafMeasure.current) return;
    rafMeasure.current = requestAnimationFrame(() => {
      rafMeasure.current = 0;
      measure();
    });
  }, [measure]);

  const planSig = plan.map(p => p.key).join('|');

  useLayoutEffect(() => {
    measure();
    const track = trackRef.current;
    if (!track) return;
    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(track);
    nodeMap.current.forEach(el => ro.observe(el));
    return () => ro.disconnect();
  }, [measure, scheduleMeasure, planSig, expandedMonths, expandedCities]);

  useEffect(() => {
    if (!showIntro) return;
    const t = setTimeout(() => setShowIntro(false), 2000);
    return () => clearTimeout(t);
  }, [showIntro]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const path = useMemo(() => serpentinePath(anchors), [anchors]);

  useLayoutEffect(() => {
    const el = fillRef.current;
    if (!el || !path) return;
    try {
      const len = el.getTotalLength();
      if (len > 0) setPathLen(len);
    } catch {
      /* 路径尚未布局完成时忽略 */
    }
  }, [path]);

  // ===== 滚动：推进水位 + 点亮当前节点 =====
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const root = track.closest('[data-scroll-root]') as HTMLElement | null;

    let raf = 0;
    const update = () => {
      raf = 0;
      const tRect = track.getBoundingClientRect();
      const rootRect = root?.getBoundingClientRect();
      const viewTop = rootRect ? rootRect.top : 0;
      const viewH = rootRect ? rootRect.height : window.innerHeight;

      // 水位线跟到视口下沿：读过的部分应该整屏都是亮的，
      // 只推到视线中心会让首屏大半截曲线还是灰的，看不出是「流水」。
      const waterY = viewTop + viewH - 64;
      setProgress(clamp01((waterY - tRect.top) / (tRect.height || 1)));

      // 高亮则按视线中心判定，两者语义不同，故意分开算。
      const sightY = viewTop + viewH * 0.44;
      const y = sightY - tRect.top;
      let best: string | null = null;
      let bestDist = Infinity;
      for (const a of anchors) {
        if (!a.key) continue;
        const d = Math.abs(a.y - y);
        if (d < bestDist) {
          bestDist = d;
          best = a.key;
        }
      }
      setActiveKey(prev => (prev === best ? prev : best));
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    const target: HTMLElement | Window = root ?? window;
    target.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      target.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [anchors]);

  const toggleMonth = (date: string) => {
    setExpandedMonths(prev => {
      const next = new Set(prev);
      if (next.has(date)) {
        next.delete(date);
        setExpandedCities(cities => {
          const n = new Set(cities);
          for (const k of n) if (k.startsWith(date + '|')) n.delete(k);
          return n;
        });
      } else {
        next.add(date);
      }
      return next;
    });
  };

  const toggleCity = (date: string, province: string, city: string) => {
    const ck = `${date}|${province}|${city}`;
    setExpandedCities(prev => {
      const next = new Set(prev);
      if (next.has(ck)) next.delete(ck);
      else next.add(ck);
      return next;
    });
  };

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedMonths(new Set());
      setExpandedCities(new Set());
    } else {
      setExpandedMonths(new Set(allMonthKeys));
    }
  };

  if (markers.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gray-50 flex items-center justify-center">
          <span className="text-3xl">🗺️</span>
        </div>
        <p className="text-sm text-gray-400 font-medium">暂无标记点数据</p>
        <p className="text-xs text-gray-300 mt-1">添加标记点后，这里将展示你的旅行时间线</p>
      </div>
    );
  }

  return (
    <div>
      {/* 工具行 */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-4 text-xs text-gray-400">
          <span>
            共 <span className="font-semibold text-gray-600 fp-num">{markers.length}</span> 个地点
          </span>
          <span className="w-px h-3 bg-gray-200" />
          <span>
            <span className="font-semibold text-gray-600 fp-num">{yearCount}</span> 个年份
          </span>
          <span className="w-px h-3 bg-gray-200" />
          <span>
            <span className="font-semibold text-gray-600 fp-num">{totalCities}</span> 座城市
          </span>
        </div>
        <button
          onClick={toggleAll}
          className="fp-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-gray-500 hover:text-gray-800 hover:bg-gray-100"
        >
          {allExpanded ? (
            <ChevronsDownUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronsUpDown className="w-3.5 h-3.5" />
          )}
          {allExpanded ? '全部收起' : '展开全部'}
        </button>
      </div>

      <div
        ref={trackRef}
        className={`fp-wind relative ${showIntro ? 'fp-wind-intro' : ''}`}
      >
        {/* 轨道：常年存在的虚线 + 随滚动推进的水位线 */}
        {wide && (
          <svg className="fp-wind-svg" aria-hidden="true">
            <defs>
              <linearGradient id="fpWindGrad" x1="0" y1="0" x2="0.35" y2="1">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="48%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#f472b6" />
              </linearGradient>
            </defs>
            <path d={path} className="fp-wind-track" />
            <path
              ref={fillRef}
              d={path}
              className="fp-wind-fill"
              style={
                {
                  '--wind-len': pathLen,
                  '--wind-off': pathLen * (1 - progress),
                } as CSSProperties
              }
            />
            {anchors
              .filter(a => a.key)
              .map(a => (
                <circle
                  key={a.key}
                  cx={a.x}
                  cy={a.y}
                  r={a.key === activeKey ? 6.5 : 4.5}
                  className={`fp-wind-node ${a.key === activeKey ? 'is-active' : ''}`}
                />
              ))}
          </svg>
        )}

        {plan.map(item => {
          if (item.type === 'year') {
            const counted = /^\d{4}$/.test(item.yg.year);
            const isActive = item.key === activeKey;
            return (
              <div
                key={item.key}
                ref={setNode(item.key)}
                data-year={item.yg.year}
                className="relative z-[1] flex justify-center py-5"
              >
                <div
                  className={`fp-wind-year fp-item-in ${isActive ? 'is-active' : ''}`}
                >
                  <span className="fp-wind-year-dot" />
                  <span className="text-sm font-bold text-gray-800 fp-num">
                    {item.yg.year}
                  </span>
                  {counted && (
                    <span className="text-[11px] text-gray-400 fp-num">
                      {item.yg.months.length} 个月 · {item.yg.total} 个地点
                    </span>
                  )}
                </div>
              </div>
            );
          }

          const { month, side } = item;
          const monthKey = month.date;
          const isExpanded = expandedMonths.has(monthKey);
          const monthTotal =
            month.markersWithoutLocation.length +
            Array.from(month.cities.values()).reduce((s, g) => s + g.markers.length, 0);
          const num = MONTH_NUM(monthKey);
          const isActive = item.key === activeKey;
          const cityGroups = Array.from(month.cities.values());
          const preview = [
            ...cityGroups.map(g => formatLocation(g.province, g.city)),
            ...month.markersWithoutLocation.map(m => m.name),
          ]
            .slice(0, 3)
            .join(' · ');

          return (
            <div
              key={item.key}
              ref={setNode(item.key)}
              className={`relative z-[1] flex py-12 ${
                side === 'left' ? 'justify-start' : 'justify-end'
              }`}
            >
              <div
                className={`fp-wind-card fp-item-in ${isExpanded ? 'is-open' : ''} ${
                  isActive ? 'is-active' : ''
                }`}
                style={{
                  width: wide ? `${CARD_W * 100}%` : '100%',
                }}
              >
                <button
                  data-month-toggle={monthKey}
                  onClick={() => toggleMonth(monthKey)}
                  className="w-full flex items-center gap-3 p-3 text-left"
                >
                  <div className="fp-wind-badge">
                    {num === null ? (
                      <CircleDot className="w-4 h-4" />
                    ) : (
                      <>
                        <span className="fp-wind-badge-num fp-num">{num}</span>
                        <span className="fp-wind-badge-unit">月</span>
                      </>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-sm font-semibold text-gray-800">
                        {num === null ? '未记录日期' : `${num} 月`}
                      </span>
                      <span className="text-[10px] text-gray-400 fp-num">
                        {monthTotal} 个地点
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400 truncate mt-0.5">
                      {preview || '暂无地点'}
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-300 flex-shrink-0 transition-transform duration-300 ${
                      isExpanded ? 'rotate-180 text-indigo-400' : ''
                    }`}
                  />
                </button>

                <div className={`fp-wind-expand ${isExpanded ? 'is-open' : ''}`}>
                  <div className="fp-wind-expand-inner">
                    <div className="px-3 pb-3 pt-1 border-t border-gray-100 ml-1">
                      {cityGroups.map(loc => {
                        const cityKey = `${monthKey}|${loc.province}|${loc.city}`;
                        const isCityExpanded = expandedCities.has(cityKey);
                        return (
                          <div key={cityKey}>
                            <button
                              onClick={() => toggleCity(monthKey, loc.province, loc.city)}
                              className="flex items-center gap-2 py-1.5 px-2 text-left rounded-lg w-full transition-colors hover:bg-gray-50 group"
                            >
                              <span className="text-sm leading-none flex-shrink-0">
                                {isCityExpanded ? '📂' : '📁'}
                              </span>
                              <span
                                className="text-xs font-medium text-gray-600 flex-1 min-w-0 truncate"
                                title={`${loc.province}${loc.city}`}
                              >
                                {formatLocation(loc.province, loc.city)}
                              </span>
                              <span className="text-[10px] text-gray-400 flex-shrink-0 fp-num">
                                {loc.markers.length}
                              </span>
                            </button>

                            {isCityExpanded && (
                              <div className="pt-0.5 pb-1.5 space-y-px">
                                {loc.markers.map(m => (
                                  <MarkerRow
                                    key={m.id}
                                    marker={m}
                                    onLocate={onLocate}
                                    indent
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {month.markersWithoutLocation.length > 0 && (
                        <div className="pt-0.5 pb-1.5 space-y-px">
                          {month.markersWithoutLocation.map(m => (
                            <MarkerRow key={m.id} marker={m} onLocate={onLocate} />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 时间轴里的一行地点，点击回到地图定位 */
function MarkerRow({
  marker,
  onLocate,
  indent = false,
}: {
  marker: Marker;
  onLocate: (m: Marker) => void;
  indent?: boolean;
}) {
  const cat = getCategory(marker.icon_type);
  return (
    <button
      onClick={() => onLocate(marker)}
      className={`w-full flex items-center gap-2.5 pr-2 py-2 rounded-xl transition-all text-left group/marker hover:bg-indigo-50/60 ${
        indent ? 'pl-3' : 'pl-2'
      }`}
    >
      <span
        className="w-6 h-6 rounded-lg flex items-center justify-center text-[13px] flex-shrink-0 transition-transform group-hover/marker:scale-110"
        style={{ backgroundColor: `${cat.color}14` }}
      >
        {cat.emoji}
      </span>
      <span className="text-xs text-gray-700 truncate flex-1 group-hover/marker:text-indigo-700 transition-colors">
        {marker.name}
      </span>
      <span className="inline-flex items-center gap-0.5 text-[10px] text-indigo-500 opacity-0 group-hover/marker:opacity-100 transition-opacity flex-shrink-0">
        定位
        <Navigation className="w-3 h-3" />
      </span>
    </button>
  );
}
