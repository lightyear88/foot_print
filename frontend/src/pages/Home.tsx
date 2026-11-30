import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { LatLng } from 'leaflet';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Marker, Photo, Region } from '../types';
import MapView from '../components/MapView';
import MarkerForm from '../components/MarkerForm';
import SearchBar from '../components/SearchBar';
import FilterPanel from '../components/FilterPanel';
import ToolbarPanel from '../components/ToolbarPanel';
import PhotoViewer from '../components/PhotoViewer';
import ConfirmDialog from '../components/ConfirmDialog';
import { useCollapseState } from '../hooks/useCollapseState';
import { CATEGORIES } from '../lib/categories';
import { consumeFocusMarker } from '../lib/focus';
import { EmptyState, ErrorState } from '../components/ui/Feedback';
import Button from '../components/ui/Button';
import Dialog from '../components/ui/Dialog';
import AtlasHeader from '../components/AtlasHeader';
import AtlasJournal from '../components/AtlasJournal';
import AtlasMapBar from '../components/AtlasMapBar';
import '../styles/atlas.css';
import { readClusterStyle, saveClusterStyle } from '../lib/cluster-style';
import {
  Plus, Compass,
} from 'lucide-react';

export default function Home() {
  const navigate = useNavigate();
  const [toolbarCollapsed, setToolbarCollapsed] = useCollapseState('toolbar');
  const [sidebarCollapsed] = useCollapseState('sidebar');
  const [toolsVisible, setToolsVisible] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedMarker, setSelectedMarker] = useState<Marker | null>(null);
  const [editingMarker, setEditingMarker] = useState<Marker | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [showPhotoViewer, setShowPhotoViewer] = useState(false);
  const [showBaseSwitcher, setShowBaseSwitcher] = useState(false);
  const [viewerPhotos, setViewerPhotos] = useState<Photo[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [newMarkerLatLng, setNewMarkerLatLng] = useState<[number, number] | null>(null);
  const [filters, setFilters] = useState({ icon_types: [] as string[], visit_year: null as number | null, level: null as string | null });
  const [searchResults, setSearchResults] = useState<Marker[]>([]);

  // 读取持久化的区域层级设置
  const [showRegionLevels, setShowRegionLevels] = useState<{ province: boolean; city: boolean; district: boolean }>(() => {
    try {
      const saved = localStorage.getItem('fp_region_levels');
      if (saved) return JSON.parse(saved);
    } catch {}
    return { province: true, city: false, district: false };
  });
  const [levelColors, setLevelColors] = useState<{ province: string; city: string; district: string }>(() => {
    try {
      const saved = localStorage.getItem('fp_region_colors');
      if (saved) return JSON.parse(saved);
    } catch {}
    return { province: '#6366f1', city: '#f59e0b', district: '#10b981' };
  });

  // 区域层级设置变更时持久化
  useEffect(() => { localStorage.setItem('fp_region_levels', JSON.stringify(showRegionLevels)); }, [showRegionLevels]);
  useEffect(() => { localStorage.setItem('fp_region_colors', JSON.stringify(levelColors)); }, [levelColors]);

  // 聚合标记颜色（持久化）
  const [clusterColors, setClusterColors] = useState<{ small: string; medium: string; large: string }>(() => {
    try {
      const saved = localStorage.getItem('fp_cluster_colors');
      if (saved) return JSON.parse(saved);
    } catch {}
    return { small: '#6366f1', medium: '#f59e0b', large: '#f43f5e' };
  });
  useEffect(() => { localStorage.setItem('fp_cluster_colors', JSON.stringify(clusterColors)); }, [clusterColors]);
  const [clusterStyle, setClusterStyle] = useState(readClusterStyle);
  useEffect(() => { saveClusterStyle(clusterStyle); }, [clusterStyle]);

  const [showColorPicker, setShowColorPicker] = useState<string | null>(null);
  const [showClusterColorPicker, setShowClusterColorPicker] = useState<string | null>(null);

  // 默认中心（中国地理中心）；首次加载标记后会由 autoFit 覆盖
  const [mapCenter, setMapCenter] = useState<[number, number]>([35.86, 104.19]);
  const [mapZoom, setMapZoom] = useState(5);
  const [fitRequest, setFitRequest] = useState(0);
  const [currentBaseMap, setCurrentBaseMap] = useState('gaode');
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const deleteLock = useRef(false);
  const initialViewSetRef = useRef(false);

  // 根据用户标记自动计算最佳视角
  const autoFitMarkers = useCallback((mkrs: Marker[]) => {
    if (mkrs.length === 0) return;
    setFitRequest(request => request + 1);
    if (mkrs.length === 1) {
      setMapCenter([mkrs[0].latitude, mkrs[0].longitude]);
      setMapZoom(14);
      return;
    }
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    for (const m of mkrs) {
      if (m.latitude < minLat) minLat = m.latitude;
      if (m.latitude > maxLat) maxLat = m.latitude;
      if (m.longitude < minLng) minLng = m.longitude;
      if (m.longitude > maxLng) maxLng = m.longitude;
    }
    const pad = 0.15;
    const latSpan = (maxLat - minLat) * (1 + pad * 2) || 1;
    const lngSpan = (maxLng - minLng) * (1 + pad * 2) || 1;
    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;
    // 根据跨度查表估算合适 zoom（比 log2 公式更贴合实际体验）
    const maxSpan = Math.max(latSpan, lngSpan);
    let zoom: number;
    if (maxSpan <= 0.05) zoom = 17;
    else if (maxSpan <= 0.2) zoom = 15;
    else if (maxSpan <= 0.5) zoom = 13;
    else if (maxSpan <= 1.5) zoom = 12;
    else if (maxSpan <= 3) zoom = 11;
    else if (maxSpan <= 6) zoom = 9;
    else if (maxSpan <= 12) zoom = 7;
    else if (maxSpan <= 25) zoom = 6;
    else zoom = 5;
    setMapCenter([centerLat, centerLng]);
    setMapZoom(zoom);
  }, []);

  const loadData = useCallback(async () => {
    setLoadError(false);
    try {
      const [markersRes, regionsRes] = await Promise.all([
        api.get('/markers'),
        api.get('/regions'),
      ]);
      const items = markersRes.data.items || [];
      setMarkers(items);
      setRegions(regionsRes.data.items || []);
      // 首次加载时自动适配视角
      if (!initialViewSetRef.current && items.length > 0) {
        autoFitMarkers(items);
        initialViewSetRef.current = true;
      }
    } catch (err) {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [autoFitMarkers]);

  useEffect(() => { loadData(); }, [loadData]);

  // 从时间轴 / 统计页跳回时，聚焦到指定地点。
  // 这些页面与地图页没有父子关系，靠 lib/focus 的一次性信箱传递，取过即清空。
  const focusConsumedRef = useRef(false);
  useEffect(() => {
    if (focusConsumedRef.current || markers.length === 0) return;
    const id = consumeFocusMarker();
    if (id == null) return;
    focusConsumedRef.current = true;
    const target = markers.find(m => m.id === id);
    if (target) {
      setSelectedMarker(target);
      setMapCenter([target.latitude, target.longitude]);
      setMapZoom(15);
    }
  }, [markers]);

  const handleMapClick = useCallback((latlng: LatLng) => {
    // 仅当表单已打开时，点击地图更新坐标（作为搜索的辅助定位方式）
    if (showForm) {
      setNewMarkerLatLng([latlng.lat, latlng.lng]);
    }
  }, [showForm]);

  const handleMarkerClick = useCallback((marker: Marker) => {
    setSelectedMarker(marker);
    setMapCenter([marker.latitude, marker.longitude]);
    setMapZoom(15);
  }, []);

  const handleEditMarker = useCallback((marker: Marker) => {
    setEditingMarker(marker);
    setNewMarkerLatLng([marker.latitude, marker.longitude]);
    setShowForm(true);
  }, []);

  const handleDeleteMarker = useCallback(async (id: number) => {
    setDeleteError('');
    setDeleteTargetId(id);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTargetId || deleteLock.current) return;
    deleteLock.current = true;
    setDeleteError('');
    setDeleting(true);
    try {
      await api.delete(`/markers/${deleteTargetId}`);
      toast.success('已删除');
      setSelectedMarker(null);
      setDeleteTargetId(null);
      loadData();
    } catch (err: any) {
      setDeleteError(err.response?.data?.detail || '删除失败，请重试');
    } finally {
      setDeleting(false);
      deleteLock.current = false;
    }
  }, [deleteTargetId, loadData]);

  const handleFormSaved = useCallback(() => {
    setShowForm(false);
    setEditingMarker(null);
    setNewMarkerLatLng(null);
    loadData();
  }, [loadData]);

  const handleSearch = useCallback(async (keyword: string, signal?: AbortSignal) => {
    if (!keyword.trim()) { setSearchResults([]); return; }
      const res = await api.post('/markers/search', { keyword, visit_year: filters.visit_year, page: 1, page_size: 50 }, { signal });
      if (signal?.aborted) return;
      setSearchResults(res.data.items || []);
  }, [filters.visit_year]);

  const handleSearchLocate = useCallback((marker: Marker) => {
    setMapCenter([marker.latitude, marker.longitude]);
    setMapZoom(15);
    setSelectedMarker(marker);
    setShowSearch(false);
  }, []);

  const handlePhotoUploaded = useCallback(() => { loadData(); }, [loadData]);

  const handleViewPhotos = useCallback((photos: Photo[], index: number) => {
    setViewerPhotos(photos);
    setViewerIndex(index);
    setShowPhotoViewer(true);
  }, []);

  const switchBaseMap = (key: string) => {
    (window as any).__switchBaseMap?.(key);
    setCurrentBaseMap(key);
    setShowBaseSwitcher(false);
  };

  const getFilteredMarkers = useMemo(() => {
    let filtered = markers;
    if (filters.icon_types.length > 0) {
      filtered = filtered.filter(m => filters.icon_types.includes(m.icon_type));
    }
    if (filters.visit_year) {
      filtered = filtered.filter(m => m.visit_date?.startsWith(String(filters.visit_year)));
    }
    return filtered;
  }, [markers, filters]);

  // 从 markers 计算省/市数量（去重）
  const markerProvinceCount = useMemo(() => {
    const set = new Set<string>();
    markers.forEach(m => { if (m.province) set.add(m.province); });
    return set.size;
  }, [markers]);
  const markerCityCount = useMemo(() => {
    const set = new Set<string>();
    markers.forEach(m => { if (m.city) set.add(m.city); });
    return set.size;
  }, [markers]);

  const activeFilterCount = filters.icon_types.length + (filters.visit_year ? 1 : 0);

  const settingsOpen = toolsVisible && !toolbarCollapsed;
  const clearFilters = () => setFilters({ icon_types: [], visit_year: null, level: null });
  const openMarkerForm = () => {
    setShowForm(true); setEditingMarker(null); setNewMarkerLatLng(null);
    setShowSearch(false); setShowFilter(false); setToolsVisible(false);
  };
  const toggleSearch = () => {
    setShowSearch(!showSearch); setShowFilter(false); setToolsVisible(false);
  };
  const toggleFilter = () => {
    setShowFilter(!showFilter); setShowSearch(false); setToolsVisible(false);
  };
  const toggleSettings = () => {
    setToolsVisible(!settingsOpen); setToolbarCollapsed(false);
    setShowSearch(false); setShowFilter(false);
  };
  const closeSettings = () => {
    setToolsVisible(false);
    document.querySelector<HTMLButtonElement>('[aria-label="地图设置"]')?.focus();
  };
  const locateFromJournal = (marker: Marker) => {
    setJournalOpen(false); setShowSearch(false); setShowFilter(false); setToolsVisible(false);
    handleMarkerClick(marker);
  };
  const journal = <AtlasJournal markers={getFilteredMarkers} selectedId={selectedMarker?.id}
    loading={loading} error={loadError} filtered={activeFilterCount > 0}
    onLocate={locateFromJournal} onTimeline={() => navigate('/timeline')} onClear={clearFilters} />;

  return (
    <div className="fp-atlas" data-map-workspace="atlas" data-sidebar-collapsed={sidebarCollapsed}>
      <AtlasHeader counts={{ places: markers.length, provinces: markerProvinceCount, cities: markerCityCount }}
        pending={loading || loadError} onAdd={openMarkerForm} onTimeline={() => navigate('/timeline')}
        onShowJournal={() => setJournalOpen(true)} />
      <div className="fp-atlas-content">
        <section className="fp-atlas-map" aria-label="足迹地图工作区">
          <AtlasMapBar count={getFilteredMarkers.length} loading={loading} searchOpen={showSearch}
            filterOpen={showFilter} settingsOpen={settingsOpen} activeFilters={activeFilterCount}
            onSearch={toggleSearch} onFilter={toggleFilter} onSettings={toggleSettings} />
          <div className="fp-atlas-canvas">
            <div className="fp-atlas-leaflet">
              <MapView markers={getFilteredMarkers} regions={regions} selectedMarker={selectedMarker}
                showRegionLevels={showRegionLevels} levelColors={levelColors} clusterColors={clusterColors} clusterStyle={clusterStyle}
                onMapClick={handleMapClick} onMarkerClick={handleMarkerClick} onEditMarker={handleEditMarker}
                onDeleteMarker={handleDeleteMarker} onPhotoUploaded={handlePhotoUploaded} onViewPhotos={handleViewPhotos}
                center={mapCenter} zoom={mapZoom} fitRequest={fitRequest} />
            </div>
            {settingsOpen && <div onKeyDown={e => { if (e.key === 'Escape') closeSettings(); }}>
              <ToolbarPanel settingsOnly onCollapse={closeSettings} onAddMarker={openMarkerForm}
                showBaseSwitcher={showBaseSwitcher} onToggleBaseMap={() => setShowBaseSwitcher(!showBaseSwitcher)}
                currentBaseMap={currentBaseMap} onSwitchBaseMap={switchBaseMap}
                showSearch={showSearch} onToggleSearch={toggleSearch} showFilter={showFilter} onToggleFilter={toggleFilter}
                showRegionLevels={showRegionLevels} onToggleRegionLevel={key => setShowRegionLevels(prev => ({ ...prev, [key]: !prev[key] }))}
                levelColors={levelColors} onSetLevelColor={(key, color) => setLevelColors(prev => ({ ...prev, [key]: color }))}
                clusterColors={clusterColors} onSetClusterColor={(key, color) => setClusterColors(prev => ({ ...prev, [key]: color }))}
                clusterStyle={clusterStyle} onSetClusterStyle={setClusterStyle}
                showColorPicker={showColorPicker} setShowColorPicker={setShowColorPicker}
                showClusterColorPicker={showClusterColorPicker} setShowClusterColorPicker={setShowClusterColorPicker} />
            </div>}
            {showSearch && <div data-dock="secondary" className="absolute z-[1100] w-96 fp-drop-in">
              <SearchBar onSearch={handleSearch} results={searchResults} onLocate={handleSearchLocate}
                onClose={() => { setShowSearch(false); setSearchResults([]); }} />
            </div>}
            {showFilter && <div data-dock="secondary" className="absolute z-[1100] w-80 fp-drop-in">
              <FilterPanel iconTypes={CATEGORIES} markers={markers} filters={filters} onChange={setFilters} onClose={() => setShowFilter(false)} />
            </div>}
            <button type="button" className="fp-atlas-map-reset fp-press" disabled={!getFilteredMarkers.length}
              onClick={() => { autoFitMarkers(getFilteredMarkers); setSelectedMarker(null); }}>
              <Compass className="w-3.5 h-3.5" />查看全部足迹
            </button>
            {activeFilterCount > 0 && <div className="absolute bottom-[64px] left-4 z-[950] fp-surface rounded-lg pl-3 pr-1.5 py-1.5 flex items-center gap-3 animate-fade-in" role="status">
              <span className="text-[11px] text-slate-600">已筛选 · 显示 <strong className="fp-num">{getFilteredMarkers.length}</strong> / {markers.length}</span>
              <button type="button" className="fp-press px-2 py-1 rounded text-[11px] text-indigo-600 hover:bg-indigo-50" onClick={clearFilters}>清除</button>
            </div>}
            {loading && <div className="absolute inset-0 z-[1200] flex items-center justify-center bg-white/70" role="status">
              <div className="fp-card px-5 py-4 flex items-center gap-3 shadow-md"><span className="w-4 h-4 rounded-full border-2 border-indigo-200 border-t-indigo-500 animate-spin" /><span className="text-xs text-slate-600">正在展开你的足迹地图…</span></div>
            </div>}
            {!loading && loadError && <div className="absolute inset-0 z-[1100] flex items-center justify-center pointer-events-none p-4">
              <div className="fp-card shadow-md pointer-events-auto max-w-sm"><ErrorState title="足迹数据加载失败" description="已有足迹不会丢失，请检查连接后重新加载。" onRetry={() => { setLoading(true); loadData(); }} /></div>
            </div>}
            {!loading && !loadError && markers.length === 0 && !showForm && <div className="absolute inset-0 z-[900] flex items-center justify-center pointer-events-none p-4">
              <div className="fp-card shadow-md pointer-events-auto max-w-sm"><EmptyState title="从你的第一站开始" description="搜索一个到过的地方，把它留在自己的地图上。" action={<Button variant="primary" onClick={openMarkerForm} icon={<Plus className="w-3.5 h-3.5" />}>添加第一个地点</Button>} /></div>
            </div>}
          </div>
        </section>
      </div>
      <Dialog open={journalOpen} title="最近足迹" drawer onClose={() => setJournalOpen(false)}>
        <div className="fp-atlas-journal-body">{journal}</div>
      </Dialog>
      {showForm && <MarkerForm latlng={newMarkerLatLng} marker={editingMarker} onSaved={handleFormSaved}
        onClose={() => { setShowForm(false); setEditingMarker(null); setNewMarkerLatLng(null); }} />}
      {showPhotoViewer && <PhotoViewer photos={viewerPhotos} index={viewerIndex} onClose={() => setShowPhotoViewer(false)} />}
      <ConfirmDialog open={deleteTargetId !== null} title="删除标记点"
        message="确定要删除这个标记点吗？删除后无法恢复，关联的照片也会被移除。"
        confirmLabel="确认删除" variant="danger" loading={deleting} error={deleteError}
        onConfirm={confirmDelete} onCancel={() => setDeleteTargetId(null)} />
    </div>
  );
}
