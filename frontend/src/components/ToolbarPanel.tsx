import { useState } from 'react';
import {
  Plus, Search, Filter, Globe,
  PanelLeftClose, SlidersHorizontal, ChevronDown, ChevronRight,
  Layers, Boxes, Check, Pipette,
} from 'lucide-react';
import { useCollapseState } from '../hooks/useCollapseState';
import { DOCK_X, dockMaxHeightClass, dockTopClass } from '../lib/dock';
import { CLUSTER_STYLES, type ClusterStyle } from '../lib/cluster-style';
import type { CSSProperties } from 'react';

type LevelKey = 'province' | 'city' | 'district';
type ClusterKey = 'small' | 'medium' | 'large';

interface Props {
  settingsOnly?: boolean;
  onCollapse?: () => void;
  onAddMarker: () => void;
  onToggleSearch: () => void;
  onToggleFilter: () => void;
  showBaseSwitcher: boolean;
  onToggleBaseMap: () => void;
  currentBaseMap: string;
  onSwitchBaseMap: (key: string) => void;
  showSearch: boolean;
  showFilter: boolean;
  showRegionLevels: { province: boolean; city: boolean; district: boolean };
  onToggleRegionLevel: (key: LevelKey) => void;
  levelColors: { province: string; city: string; district: string };
  onSetLevelColor: (key: LevelKey, color: string) => void;
  clusterColors: { small: string; medium: string; large: string };
  clusterStyle: ClusterStyle;
  onSetClusterStyle: (style: ClusterStyle) => void;
  onSetClusterColor: (key: ClusterKey, color: string) => void;
  showColorPicker: string | null;
  setShowColorPicker: (v: string | null) => void;
  showClusterColorPicker: string | null;
  setShowClusterColorPicker: (v: string | null) => void;
}

const BASE_MAPS: Record<string, { name: string }> = {
  gaode: { name: '🗺️ 标准' },
  satellite: { name: '🛰️ 卫星' },
  wikimedia: { name: '🌍 国际' },
  cartodb: { name: '🗾 浅色' },
};

const LEVEL_ROWS: { key: LevelKey; label: string; icon: string }[] = [
  { key: 'province', label: '省级', icon: '🏛️' },
  { key: 'city', label: '市级', icon: '🏙️' },
  { key: 'district', label: '区县', icon: '📍' },
];

const CLUSTER_ROWS: { key: ClusterKey; label: string; icon: string }[] = [
  { key: 'small', label: '≤15', icon: '🔵' },
  { key: 'medium', label: '16-50', icon: '🟠' },
  { key: 'large', label: '>50', icon: '🔴' },
];

/**
 * 调色板。
 *
 * 挑色时最在意两件事：相邻色在浅色地图上能不能分开、当前选中的是哪一个。
 * 所以第一组直接把三个层级和三个聚合的**默认值排在最前**，
 * 打开就能看到自己正在用的是哪几个，不用在一堆陌生色里找。
 */
const PALETTE: { name: string; colors: string[] }[] = [
  {
    name: '推荐',
    colors: ['#6366f1', '#f59e0b', '#10b981', '#f43f5e', '#0ea5e9'],
  },
  {
    name: '扩展',
    colors: ['#8b5cf6', '#06b6d4', '#84cc16', '#f97316', '#ec4899'],
  },
  {
    name: '中性',
    colors: ['#1e293b', '#475569', '#94a3b8', '#cbd5e1', '#e2e8f0'],
  },
];

export default function ToolbarPanel(props: Props) {
  const [collapsed, setCollapsed] = useCollapseState('toolbar');
  const [sidebarCollapsed] = useCollapseState('sidebar');
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  const toggleSection = (key: string) => {
    props.setShowColorPicker(null);
    props.setShowClusterColorPicker(null);
    setExpandedSection(expandedSection === key ? null : key);
  };

  return (
    <div
      data-dock="toolbar"
      className={`absolute z-[1100] ${props.settingsOnly ? 'fp-drop-in' : dockTopClass(sidebarCollapsed)}`}
      style={props.settingsOnly ? undefined : { left: DOCK_X }}
    >
      {/* 收起状态：只留 40×40 的展开按钮，与菜单按钮同列。
          图标用「控制面板」语义而不是 PanelLeft 系列 —— 收起态两个按钮并排时，
          只有图标和底色都不同才分得清哪个开菜单、哪个开工具栏。 */}
      {collapsed ? (
        <button
          onClick={() => setCollapsed(false)}
          className="fp-press w-10 h-10 rounded-xl bg-indigo-600 border border-indigo-600 shadow-sm flex items-center justify-center hover:bg-indigo-700 text-white "
          title="展开工具栏"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      ) : (
        /* 展开状态：完整面板 */
        <div className={`w-56 bg-white rounded-2xl shadow-xl border border-slate-200/80 flex flex-col overflow-hidden ${dockMaxHeightClass(sidebarCollapsed)}`}>
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2.5 bg-slate-50 border-b border-slate-200 flex-shrink-0">
            <span className="text-xs font-semibold text-slate-700 tracking-tight">{props.settingsOnly ? '地图设置' : '地图工具'}</span>
            <button
              onClick={() => { setCollapsed(true); props.onCollapse?.(); }}
              className="fp-press p-1 rounded-lg hover:bg-white/70 text-slate-400 hover:text-slate-600"
              title="收起工具栏"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Content */}
          <div className="p-2 space-y-0.5 overflow-y-auto flex-1">
            {/* 添加标记 */}
            {!props.settingsOnly && <button
              onClick={props.onAddMarker}
              className="fp-press flex items-center gap-2.5 px-3 py-2.5 w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-sm text-sm font-semibold"
            >
              <Plus className="w-4 h-4" /> 添加标记
            </button>}

            {/* 视图操作组 */}
            <div className="pt-2.5">
              <GroupLabel>视图</GroupLabel>
              <NavButton
                icon={<Globe className="w-4 h-4" />}
                label="底图"
                active={props.showBaseSwitcher}
                tone="emerald"
                onClick={props.onToggleBaseMap}
                trailing={BASE_MAPS[props.currentBaseMap]?.name?.replace(/^\S+\s*/, '')}
              />
              {props.showBaseSwitcher && (
                <div className="ml-2 pl-2 border-l-2 border-emerald-100 space-y-0.5 fp-drop-in">
                  {Object.entries(BASE_MAPS).map(([key, val]) => (
                    <button
                      key={key}
                      onClick={() => props.onSwitchBaseMap(key)}
                      className={`fp-press block w-full px-3 py-1.5 text-xs text-left rounded-lg ${
                        props.currentBaseMap === key
                          ? 'bg-emerald-50 text-emerald-700 font-medium'
                          : 'text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      {val.name}
                    </button>
                  ))}
                </div>
              )}

              {!props.settingsOnly && <NavButton
                icon={<Search className="w-4 h-4" />}
                label="搜索"
                active={props.showSearch}
                tone="amber"
                onClick={props.onToggleSearch}
              />}
              {!props.settingsOnly && <NavButton
                icon={<Filter className="w-4 h-4" />}
                label="筛选"
                active={props.showFilter}
                tone="purple"
                onClick={props.onToggleFilter}
              />}
            </div>

            {/* 着色组：视图层级 / 聚合标记
                这两个行必须和上面的 NavButton 用同一套排版（图标 + text-sm + 同款圆角），
                早先它们是 text-[10px] uppercase 的分组标题样式，夹在一堆 text-sm 菜单项里
                字号和字重都跳出来，看着像两组不同的东西。 */}
            <div className="pt-2.5">
              <GroupLabel>着色</GroupLabel>

              <SectionHeader
                icon={<Layers className="w-4 h-4" />}
                label="视图层级"
                open={expandedSection === 'levels'}
                onClick={() => toggleSection('levels')}
              />
              {expandedSection === 'levels' && (
                <div className="ml-2 pl-2 border-l-2 border-indigo-100 space-y-0.5 fp-drop-in">
                  {LEVEL_ROWS.map(({ key, label, icon }) => {
                    const enabled = props.showRegionLevels[key];
                    const pickerOpen = enabled && props.showColorPicker === key;
                    return (
                      <div key={key}>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              props.onToggleRegionLevel(key);
                              // 关掉层级时顺手收掉它的色盘，避免留下失效的展开态
                              if (enabled) props.setShowColorPicker(null);
                              props.setShowClusterColorPicker(null);
                            }}
                            className={`fp-press flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs flex-1 min-w-0 ${
                              enabled
                                ? 'bg-indigo-50 text-indigo-700 font-medium'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex-shrink-0">{icon}</span>
                            <span className="truncate">{label}</span>
                          </button>
                          {enabled && (
                            <SwatchButton
                              color={props.levelColors[key]}
                              open={pickerOpen}
                              onToggle={() => {
                                props.setShowClusterColorPicker(null);
                                props.setShowColorPicker(pickerOpen ? null : key);
                              }}
                            />
                          )}
                        </div>
                        {pickerOpen && (
                          <ColorPalette
                            current={props.levelColors[key]}
                            onPick={(c) => props.onSetLevelColor(key, c)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <SectionHeader
                icon={<Boxes className="w-4 h-4" />}
                label="聚合标记"
                open={expandedSection === 'cluster'}
                onClick={() => toggleSection('cluster')}
              />
              {expandedSection === 'cluster' && (
                <div className="ml-2 pl-2 border-l-2 border-indigo-100 space-y-0.5 fp-drop-in">
                  <div className="fp-cluster-picker" role="group" aria-label="聚合标记样式">
                    {CLUSTER_STYLES.map(style => <button key={style.id} type="button" className="fp-press"
                      aria-pressed={props.clusterStyle === style.id} onClick={() => props.onSetClusterStyle(style.id)}>
                      <span className="fp-cluster" data-shape={style.id} aria-hidden="true"
                        style={{ '--cluster': props.clusterColors.small, '--size': '34px', '--font': '11px' } as CSSProperties}>
                        <span className="fp-cluster-glyph" /><span className="fp-cluster-count">8</span>
                      </span>
                      <span>{style.label}</span>
                    </button>)}
                  </div>
                  {CLUSTER_ROWS.map(({ key, label, icon }) => {
                    const pickerOpen = props.showClusterColorPicker === key;
                    return (
                      <div key={key}>
                        <div className="flex items-center gap-1">
                          <span
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs flex-1 min-w-0 ${
                              pickerOpen ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'
                            }`}
                          >
                            <span className="flex-shrink-0">{icon}</span>
                            <span className="truncate">{label}</span>
                          </span>
                          <SwatchButton
                            color={props.clusterColors[key]}
                            open={pickerOpen}
                            onToggle={() => {
                              props.setShowColorPicker(null);
                              props.setShowClusterColorPicker(pickerOpen ? null : key);
                            }}
                          />
                        </div>
                        {pickerOpen && (
                          <ColorPalette
                            current={props.clusterColors[key]}
                            onPick={(c) => props.onSetClusterColor(key, c)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 分组小标题 */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2 pb-1 text-[10px] font-semibold text-slate-400 uppercase tracking-[0.14em]">
      {children}
    </div>
  );
}

/** 工具栏里的通用入口行 */
function NavButton({
  icon,
  label,
  active = false,
  tone = 'slate',
  onClick,
  trailing,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  tone?: 'slate' | 'emerald' | 'amber' | 'purple';
  onClick: () => void;
  trailing?: string;
}) {
  const activeClass = {
    slate: 'bg-slate-100 text-slate-800',
    emerald: 'bg-indigo-50 text-indigo-700',
    amber: 'bg-indigo-50 text-indigo-700',
    purple: 'bg-indigo-50 text-indigo-700',
  }[tone];

  return (
    <button
      onClick={onClick}
      className={`fp-press w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm ${
        active ? activeClass : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      }`}
    >
      {icon}
      <span>{label}</span>
      {trailing && <span className="ml-auto text-[10px] text-slate-400">{trailing}</span>}
    </button>
  );
}

/**
 * 可展开分组的标题行。
 *
 * 排版必须与 NavButton 完全一致（图标 + text-sm + 同样的 px/py/圆角），
 * 只是末尾多一个箭头。分组感由左侧的 GroupLabel 承担，不靠缩小字号 ——
 * 一旦用 text-[10px] uppercase，行内会同时出现两种字重两种字号，看着像坏掉了。
 */
function SectionHeader({
  icon,
  label,
  open,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`fp-press w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
        open ? 'bg-slate-100 text-slate-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      }`}
    >
      {icon}
      <span>{label}</span>
      {open ? (
        <ChevronDown className="w-3.5 h-3.5 ml-auto text-slate-400" />
      ) : (
        <ChevronRight className="w-3.5 h-3.5 ml-auto text-slate-500" />
      )}
    </button>
  );
}

/** 色块按钮：点击在该行下方内联展开色盘 */
function SwatchButton({ color, open, onToggle }: { color: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      aria-expanded={open}
      title={`选择颜色 · ${color.toUpperCase()}`}
      className={`fp-press w-5 h-5 rounded-full border-2 border-white shadow-sm flex-shrink-0  ${
        open ? 'ring-2 ring-offset-1 ring-indigo-400' : ''
      }`}
      style={{ backgroundColor: color }}
    />
  );
}

/**
 * 调色盘：内联在所选行的下方，占满工具栏宽度。
 *
 * 早先是 `absolute` 弹出的浮层，宽度约 236px，而外层内容区是 `overflow-y-auto`
 * 的滚动容器 —— 按 CSS 规则一轴非 visible 时另一轴会被强制成 auto，
 * 于是浮层一律被裁掉，色盘根本看不见。内联铺开既不会被裁，也不用关心层级与屏幕边缘。
 */
function ColorPalette({ current, onPick }: { current: string; onPick: (c: string) => void }) {
  const active = (current || '').toLowerCase();
  return (
    <div className="fp-palette fp-drop-in">
      {/* 当前色 + 取色器：先让人看清「现在是什么色」，再去挑 */}
      <div className="fp-palette-head">
        <span className="fp-palette-chip" style={{ backgroundColor: current }} />
        <span className="fp-palette-hex">{current.toUpperCase()}</span>
        <label className="fp-palette-custom" title="自定义颜色">
          <Pipette className="w-3 h-3" />
          <input aria-label="自定义颜色" type="color" value={current} onChange={(e) => onPick(e.target.value)} />
        </label>
      </div>

      {PALETTE.map(group => (
        <div key={group.name} className="fp-palette-group">
          <div className="fp-palette-label">{group.name}</div>
          <div className="grid grid-cols-5 gap-1.5">
            {group.colors.map(c => {
              const on = c.toLowerCase() === active;
              return (
                <button
                  key={c}
                  onClick={() => onPick(c)}
                  aria-pressed={on}
                  title={c.toUpperCase()}
                  className="fp-swatch"
                  style={{ backgroundColor: c }}
                >
                  {on && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
