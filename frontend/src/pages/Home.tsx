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
import { dockTopClass, secondaryPanelLeft } from '../lib/dock';
import { CATEGORIES } from '../lib/categories';
import { consumeFocusMarker } from '../lib/focus';
import {
  Plus, MapPin, Compass,
} from 'lucide-react';

export default function Home() {
  const navigate = useNavigate();
  const [toolbarCollapsed] = useCollapseState('toolbar');
  const [sidebarCollapsed] = useCollapseState('sidebar');
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [loading, setLoading] = useState(true);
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

  const [showColorPicker, setShowColorPicker] = useState<string | null>(null);
  const [showClusterColorPicker, setShowClusterColorPicker] = useState<string | null>(null);

  // 默认中心（中国地理中心）；首次加载标记后会由 autoFit 覆盖
  const [mapCenter, setMapCenter] = useState<[number, number]>([35.86, 104.19]);
  const [mapZoom, setMapZoom] = useState(5);
  const [currentBaseMap, setCurrentBaseMap] = useState('gaode');
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const initialViewSetRef = useRef(false);

  // 根据用户标记自动计算最佳视角
  const autoFitMarkers = useCallback((mkrs: Marker[]) => {
    if (mkrs.length === 0) return;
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
      console.error('加载数据失败:', err);
      toast.error('加载足迹数据失败');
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
    setDeleteTargetId(id);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    try {
      await api.delete(`/markers/${deleteTargetId}`);
      toast.success('已删除');
      setSelectedMarker(null);
      setDeleteTargetId(null);
      loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || '删除失败');
    } finally {
      setDeleting(false);
    }
  }, [deleteTargetId, loadData]);

  const handleFormSaved = useCallback(() => {
    setShowForm(false);
    setEditingMarker(null);
    setNewMarkerLatLng(null);
    loadData();
  }, [loadData]);

  const handleSearch = useCallback(async (keyword: string) => {
    if (!keyword.trim()) { setSearchResults([]); return; }
    try {
      const res = await api.post('/markers/search', { keyword, visit_year: filters.visit_year, page: 1, page_size: 50 });
      setSearchResults(res.data.items || []);
    } catch (err) { console.error('搜索失败:', err); }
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

  return (
    <div className="h-full relative">
      {/* 地图 */}
      <MapView
        markers={getFilteredMarkers}
        regions={regions}
        selectedMarker={selectedMarker}
        showRegionLevels={showRegionLevels}
        levelColors={levelColors}
        clusterColors={clusterColors}
        onMapClick={handleMapClick}
        onMarkerClick={handleMarkerClick}
        onEditMarker={handleEditMarker}
        onDeleteMarker={handleDeleteMarker}
        onPhotoUploaded={handlePhotoUploaded}
        onViewPhotos={handleViewPhotos}
        center={mapCenter}
        zoom={mapZoom}
      />

      {/* 左侧统一工具栏面板 */}
      <ToolbarPanel
        onAddMarker={() => { setShowForm(true); setEditingMarker(null); setNewMarkerLatLng(null); }}
        showBaseSwitcher={showBaseSwitcher} onToggleBaseMap={() => setShowBaseSwitcher(!showBaseSwitcher)}
        currentBaseMap={currentBaseMap} onSwitchBaseMap={switchBaseMap}
        showSearch={showSearch} onToggleSearch={() => { setShowSearch(!showSearch); if (!showSearch) setShowFilter(false); }}
        showFilter={showFilter} onToggleFilter={() => { setShowFilter(!showFilter); if (!showSearch) setShowSearch(false); }}
        showRegionLevels={showRegionLevels} onToggleRegionLevel={(key) => setShowRegionLevels(prev => ({ ...prev, [key]: !prev[key] }))}
        levelColors={levelColors} onSetLevelColor={(key, color) => setLevelColors(prev => ({ ...prev, [key]: color }))}
        clusterColors={clusterColors} onSetClusterColor={(key, color) => setClusterColors(prev => ({ ...prev, [key]: color }))}
        showColorPicker={showColorPicker} setShowColorPicker={setShowColorPicker}
        showClusterColorPicker={showClusterColorPicker} setShowClusterColorPicker={setShowClusterColorPicker}
      />

      {/* 二级面板 - 统一停靠列位置：始终紧贴工具栏右缘，搜索/筛选互斥 */}
      {showSearch && (
        <div
          data-dock="secondary"
          className={`absolute z-[1001] w-96 fp-drop-in ${dockTopClass(sidebarCollapsed)}`}
          style={{ left: secondaryPanelLeft(toolbarCollapsed) }}
        >
          <SearchBar onSearch={handleSearch} results={searchResults} onLocate={handleSearchLocate}
            onClose={() => { setShowSearch(false); setSearchResults([]); }} />
        </div>
      )}
      {showFilter && (
        <div
          data-dock="secondary"
          className={`absolute z-[1001] w-80 fp-drop-in ${dockTopClass(sidebarCollapsed)}`}
          style={{ left: secondaryPanelLeft(toolbarCollapsed) }}
        >
          <FilterPanel iconTypes={CATEGORIES} markers={markers} filters={filters} onChange={setFilters} onClose={() => setShowFilter(false)} />
        </div>
      )}

      {/* 底部概览：地图页唯一的常驻信息条，改成可点进统计页 */}
      <div className="absolute bottom-3 left-3 z-[1000] flex items-center gap-1 fp-surface rounded-2xl px-2 py-1.5">
        <Metric icon={<MapPin className="w-3.5 h-3.5" />} tone="text-indigo-500" label="省份" value={markerProvinceCount} />
        <span className="w-px h-5 bg-slate-200/80" />
        <Metric icon={<MapPin className="w-3.5 h-3.5" />} tone="text-amber-500" label="城市" value={markerCityCount} />
        <span className="w-px h-5 bg-slate-200/80" />
        <Metric icon={<Compass className="w-3.5 h-3.5" />} tone="text-emerald-500" label="标记" value={markers.length} />
        <button
          onClick={() => navigate('/stats')}
          className="fp-press ml-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
          title="查看完整统计"
        >
          统计详情
        </button>
      </div>

      {/* 品牌水印：放右上角。原先在右下角会和 Leaflet 的缩放控件、
          版权信息叠在一起，右上角是本页唯一完全空闲的区域。 */}
      <div className="absolute top-5 right-5 z-[500] text-[11px] text-slate-400/90 select-none pointer-events-none font-medium tracking-wide">
        履痕 TrailMark
      </div>

      {/* 首次加载的过渡提示 */}
      {loading && (
        <div className="absolute inset-0 z-[1200] flex items-center justify-center bg-[#f6f7f9]/70 backdrop-blur-[2px]">
          <div className="fp-surface rounded-2xl px-5 py-4 flex items-center gap-3">
            <span className="w-4 h-4 rounded-full border-2 border-indigo-200 border-t-indigo-500 animate-spin" />
            <span className="text-xs text-slate-500">正在加载足迹数据…</span>
          </div>
        </div>
      )}

      {/* 空状态：没有任何标记时给一个明确的下一步，而不是让用户对着空地图发呆 */}
      {!loading && markers.length === 0 && (
        <div className="absolute inset-0 z-[1100] flex items-center justify-center pointer-events-none">
          <div className="fp-surface rounded-3xl px-8 py-7 text-center pointer-events-auto max-w-xs">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-200">
              <MapPin className="w-7 h-7 text-white" />
            </div>
            <h3 className="text-sm font-semibold text-slate-700">还没有留下任何足迹</h3>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              从添加第一个地点开始，你的履痕会逐步在地图上铺开
            </p>
            <button
              onClick={() => { setShowForm(true); setEditingMarker(null); setNewMarkerLatLng(null); }}
              className="fp-press mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-200 hover:shadow-xl"
            >
              <Plus className="w-3.5 h-3.5" /> 添加第一个地点
            </button>
          </div>
        </div>
      )}

      {/* 筛选生效时的提示条，避免用户忘记自己开着筛选 */}
      {activeFilterCount > 0 && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[1000] fp-surface rounded-full pl-3.5 pr-1.5 py-1.5 flex items-center gap-3 fp-drop-in">
          <span className="text-[11px] text-slate-500">
            筛选生效中 · 显示 <span className="font-semibold text-slate-700 fp-num">{getFilteredMarkers.length}</span> / {markers.length}
          </span>
          <button
            onClick={() => setFilters({ icon_types: [], visit_year: null, level: null })}
            className="fp-press px-2.5 py-1 rounded-full text-[11px] font-medium text-indigo-600 hover:bg-indigo-50"
          >
            清除
          </button>
        </div>
      )}

      {/* 标记点表单弹窗 */}
      {showForm && (
        <MarkerForm latlng={newMarkerLatLng} marker={editingMarker}
          onSaved={handleFormSaved} onClose={() => { setShowForm(false); setEditingMarker(null); setNewMarkerLatLng(null); }} />
      )}

      {/* 照片查看器 */}
      {showPhotoViewer && (
        <PhotoViewer photos={viewerPhotos} index={viewerIndex} onClose={() => setShowPhotoViewer(false)} />
      )}

      {/* 删除确认弹窗 */}
      <ConfirmDialog
        open={deleteTargetId !== null}
        title="删除标记点"
        message="确定要删除这个标记点吗？删除后无法恢复，关联的照片也会被移除。"
        confirmLabel="确认删除"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}

/** 底部概览里的单个指标 */
function Metric({
  icon,
  tone,
  label,
  value,
}: {
  icon: React.ReactNode;
  tone: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl">
      <span className={tone}>{icon}</span>
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className="text-xs font-semibold text-slate-700 fp-num">{value}</span>
    </div>
  );
}
