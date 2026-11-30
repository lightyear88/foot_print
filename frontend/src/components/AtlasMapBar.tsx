import { Filter, Search, SlidersHorizontal } from 'lucide-react';

interface Props {
  count: number;
  loading: boolean;
  searchOpen: boolean;
  filterOpen: boolean;
  settingsOpen: boolean;
  activeFilters: number;
  onSearch: () => void;
  onFilter: () => void;
  onSettings: () => void;
}

export default function AtlasMapBar({ count, loading, searchOpen, filterOpen, settingsOpen, activeFilters, onSearch, onFilter, onSettings }: Props) {
  return <div className="fp-atlas-map-bar" role="toolbar" aria-label="地图视图操作">
    <div className="fp-atlas-map-caption"><span className="fp-atlas-live-dot" /><strong>探索地图</strong><span className="fp-num">{loading ? '…' : `${count} 个地点`}</span></div>
    <div className="fp-atlas-map-actions">
      <button type="button" className="fp-press" aria-label="搜索" aria-expanded={searchOpen} data-active={searchOpen} onClick={onSearch}><Search className="w-4 h-4" /><span>搜索</span></button>
      <button type="button" className="fp-press" aria-label="筛选" aria-expanded={filterOpen} data-active={filterOpen || activeFilters > 0} onClick={onFilter}><Filter className="w-4 h-4" /><span>筛选</span>{activeFilters > 0 && <b className="fp-num">{activeFilters}</b>}</button>
      <span className="fp-atlas-action-divider" />
      <button type="button" className="fp-press" aria-label="地图设置" aria-expanded={settingsOpen} data-active={settingsOpen} title={settingsOpen ? '收起工具栏' : '展开工具栏'} onClick={onSettings}><SlidersHorizontal className="w-4 h-4" /><span className="fp-atlas-settings-label">地图设置</span></button>
    </div>
  </div>;
}
