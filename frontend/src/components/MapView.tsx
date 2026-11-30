import { useEffect, useRef, useState, useCallback, memo } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import type { ClusterStyle } from '../lib/cluster-style';
import type { LatLng, LeafletMouseEvent } from 'leaflet';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Marker, Photo, Region } from '../types';
import { getCategory, ICON_LABELS, ICON_EMOJI, ICON_COLORS } from '../lib/categories';
import { MOTION, prefersReducedMotion, useReducedMotion } from '../lib/motion';

interface Props {
  markers: Marker[];
  regions: Region[];
  selectedMarker: Marker | null;
  showRegionLevels: { province: boolean; city: boolean; district: boolean };
  levelColors: { province: string; city: string; district: string };
  clusterColors: { small: string; medium: string; large: string };
  clusterStyle: ClusterStyle;
  onMapClick: (latlng: LatLng) => void;
  onMarkerClick: (marker: Marker) => void;
  onEditMarker: (marker: Marker) => void;
  onDeleteMarker: (id: number) => void;
  onPhotoUploaded: () => void;
  onViewPhotos: (photos: Photo[], index: number) => void;
  center: [number, number];
  zoom: number;
  fitRequest: number;
}

/**
 * 地点标记：浅色圆角贴片 + 分类描边 + emoji。
 *
 * 早先是「裸 emoji + 文字阴影」直接浮在地图上，浅色底图勉强能看，
 * 切到卫星图后 emoji 和背景糊在一起、边界全无。加一层白色贴片把
 * 图标从底图里拎出来，顺带让同色描边承担「分类」的视觉编码。
 */
function createIcon(iconType: string = 'default'): L.DivIcon {
  const cat = getCategory(iconType);
  const html = `<div class="fp-pin" style="--pin:${cat.color};--pin-shadow:${hexToRgba(cat.color, 0.45)}">
    <span class="fp-pin-emoji">${cat.emoji}</span>
  </div>`;
  return L.divIcon({
    className: 'fp-pin-wrap',
    html,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

// ===== 底图 =====
export const BASE_MAPS: Record<string, { name: string; url: string; attribution: string; subdomains?: string[] }> = {
  gaode: { name: '🗺️ 标准', url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', attribution: '高德', subdomains: ['1','2','3','4'] },
  satellite: { name: '🛰️ 卫星', url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}', attribution: '高德', subdomains: ['1','2','3','4'] },
  wikimedia: { name: '🌍 国际', url: 'https://maps.wikimedia.org/osm-intl/{z}/{x}/{y}.png', attribution: 'Wikimedia' },
  cartodb: { name: '🗾 浅色', url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png', attribution: 'CartoDB', subdomains: ['a','b','c','d'] },
};

// ===== GeoJSON 缓存 =====
let chinaGeoJSON: any = null;
const cityGeoJSONCache: Map<string, any> = new Map();
const provincePolygons: Map<string, { rings: number[][][]; adcode: string }> = new Map();

/** 把 Polygon / MultiPolygon 拍平成「外环列表」，每个元素是一条环 */
function extractPolygon(feature: any): number[][][] | null {
  const g = feature?.geometry;
  if (!g) return null;
  if (g.type === 'Polygon') return g.coordinates;
  if (g.type === 'MultiPolygon') return g.coordinates.flat();
  return null;
}

/** 命中任意一条环就算在该行政区内（沿海岛屿常拆成多个多边形） */
function containsPoint(rings: number[][][], lng: number, lat: number): boolean {
  return rings.some(ring => pointInPolygon([lng, lat], ring));
}

/** 所有环合并后的包围盒；用于快速排除明显不在范围内的标记 */
function boundsOf(rings: number[][][]): [number, number, number, number] {
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const ring of rings) {
    for (const p of ring) {
      if (p[0] < minLng) minLng = p[0];
      if (p[0] > maxLng) maxLng = p[0];
      if (p[1] < minLat) minLat = p[1];
      if (p[1] > maxLat) maxLat = p[1];
    }
  }
  return [minLng, maxLng, minLat, maxLat];
}

function pointInPolygon([px, py]: [number, number], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

/** 将 hex 颜色转为 rgba 字符串 */
function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}


async function loadJSON(url: string): Promise<any> {
  try { const r = await fetch(url); return r.ok ? r.json() : null; } catch { return null; }
}

/**
 * 行政区边界统一走自己的后端代理。
 * 浏览器直连 geo.datav.aliyun.com 会 403（对方按来源拦截），
 * 代理层同时做了进程内缓存与 7 天浏览器缓存。
 */
async function loadCityGeoJSON(adcode: string): Promise<any> {
  if (cityGeoJSONCache.has(adcode)) return cityGeoJSONCache.get(adcode);
  const data = await loadJSON(`/api/geo/${adcode}`);
  if (data) cityGeoJSONCache.set(adcode, data);
  return data;
}

function MapView({ markers, regions, selectedMarker, showRegionLevels, levelColors, clusterColors, clusterStyle, onMapClick, onMarkerClick, onEditMarker, onDeleteMarker, onPhotoUploaded, onViewPhotos, center, zoom, fitRequest }: Props) {
  const reducedMotion = useReducedMotion();
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const appearance = useRef({ clusterColors, clusterStyle });
  const provinceLayerRef = useRef<L.GeoJSON | null>(null);
  const cityLayersRef = useRef<L.GeoJSON[]>([]);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [geometryVersion, setGeometryVersion] = useState(0);
  /** 图层刷新序号：异步加载期间又被触发时，旧请求的结果直接丢弃 */
  const layerToken = useRef(0);

  // ===== 初始化 =====
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center, zoom, zoomControl: false, attributionControl: false,
      zoomAnimation: true, fadeAnimation: !prefersReducedMotion(), markerZoomAnimation: !prefersReducedMotion(),
      wheelDebounceTime: 55, wheelPxPerZoomLevel: 100,
    });
    baseLayerRef.current = L.tileLayer(BASE_MAPS.gaode.url, {
      attribution: BASE_MAPS.gaode.attribution,
      maxZoom: 19,
      subdomains: BASE_MAPS.gaode.subdomains,
      keepBuffer: 4,
      updateWhenZooming: false,
      crossOrigin: true,
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: LeafletMouseEvent) => { map.closePopup(); onMapClick(e.latlng); });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);
    mapRef.current = map;

    loadJSON('/api/geo/100000').then(geojson => {
      if (!geojson || mapRef.current !== map) return;
      chinaGeoJSON = geojson;
      provincePolygons.clear();
      (geojson.features || []).forEach((f: any) => {
        const name = f.properties?.name || '';
        const adcode = String(f.properties?.adcode || '');
        const poly = extractPolygon(f);
        if (poly && name) provincePolygons.set(name, { rings: poly, adcode });
      });
      provinceLayerRef.current = L.geoJSON(geojson, {
        style: () => ({ color: '#cbd5e1', weight: 0.6, fillOpacity: 0, dashArray: '3 5' }),
        interactive: false,
        onEachFeature: (_f: any, l: any) => l.bindTooltip('', { sticky: false, opacity: 0 }),
      }).addTo(mapRef.current!);
      setGeometryVersion(version => version + 1);
    }).catch(() => {});

    return () => { map.remove(); mapRef.current = null; };
  }, []);

  // ===== 容器尺寸变化时自动调整地图（侧边栏折叠/展开后触发）=====
  useEffect(() => {
    if (!containerRef.current || !mapRef.current) return;
    const observer = new ResizeObserver(() => {
      if (mapRef.current) mapRef.current.invalidateSize();
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

    // ===== 响应外部 center / zoom 变化 =====
    // 首次用 setView（瞬间定位，不动画），后续用 flyTo（平滑过渡）
    const flyReadyRef = useRef(false);
    const fittedRequestRef = useRef(0);
    useEffect(() => {
      if (!mapRef.current) return;
      if (fitRequest !== fittedRequestRef.current && !selectedMarker) return;
      if (!flyReadyRef.current) {
        flyReadyRef.current = true;
        mapRef.current.setView(center, zoom, { animate: false });
        return;
      }
      if (mapRef.current.getCenter().equals(center) && mapRef.current.getZoom() === zoom) return;
      mapRef.current.flyTo(center, zoom, { animate: !reducedMotion, duration: MOTION.overlay / 1000 });
    }, [center, zoom, fitRequest]);

  // Explicit overview requests use the actual canvas size, including narrow screens.
  // Keep ordinary filtering and manual panning independent of this viewport action.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitRequest || fitRequest === fittedRequestRef.current || !markers.length || selectedMarker) return;
    const initial = fittedRequestRef.current === 0;
    fittedRequestRef.current = fitRequest;
    map.fitBounds(L.latLngBounds(markers.map(m => [m.latitude, m.longitude] as [number, number])), {
      padding: [32, 32], maxZoom: markers.length === 1 ? 14 : 17,
      animate: !initial && !reducedMotion, duration: MOTION.overlay / 1000,
    });
  }, [fitRequest, selectedMarker]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.options.zoomAnimation = !reducedMotion;
    mapRef.current.options.fadeAnimation = !reducedMotion;
    mapRef.current.options.markerZoomAnimation = !reducedMotion;
    if (reducedMotion) mapRef.current.stop();
  }, [reducedMotion]);

  // ===== 底图切换 =====
  const switchBaseMap = useCallback((key: string) => {
    if (!mapRef.current || !baseLayerRef.current) return;
    const cfg = BASE_MAPS[key] || BASE_MAPS.gaode;
    // 先移除旧图层，再创建新图层（比 setUrl 更可靠，避免国际底图瓦片残留）
    mapRef.current.removeLayer(baseLayerRef.current);
    baseLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
      subdomains: cfg.subdomains || 'abc',
      keepBuffer: 4,
      updateWhenZooming: false,
      crossOrigin: true,
    }).addTo(mapRef.current);
    // 切换后立即强制重绘
    setTimeout(() => mapRef.current?.invalidateSize(), 100);
  }, []);
  useEffect(() => { (window as any).__switchBaseMap = switchBaseMap; }, [switchBaseMap]);

  // ===== 清除城市图层 =====
  const clearCityLayers = useCallback(() => {
    cityLayersRef.current.forEach(l => l.remove());
    cityLayersRef.current = [];
  }, []);

  // ===== 更新全部图层 =====
  const updateAllLayers = useCallback(async () => {
    if (!mapRef.current || !provinceLayerRef.current) return;
    const token = ++layerToken.current;

    // --- 省份着色：仅基于标记点在多边形内的判断，不再依赖 manualNames ---
    const visitedFromMarkers = new Set<string>();
    markers.forEach(m => {
      for (const [name, info] of provincePolygons) {
        // 快速 bbox 过滤：标记经纬度必须在省界范围内
        const [minLng, maxLng, minLat, maxLat] = boundsOf(info.rings);
        if (m.longitude < minLng || m.longitude > maxLng || m.latitude < minLat || m.latitude > maxLat) continue;
        if (containsPoint(info.rings, m.longitude, m.latitude)) { visitedFromMarkers.add(name); break; }
      }
    });

    provinceLayerRef.current.eachLayer((layer: any) => {
      const fn: string = layer.feature?.properties?.name || '';
      const sn = fn.replace(/省|市|自治区|特别行政区/g, '');
      const visited = visitedFromMarkers.has(fn) || visitedFromMarkers.has(sn);
      const active = showRegionLevels.province;
      // 始终使用当前层级统一颜色（不再用数据库里每个 region 的独立颜色）
      layer.setStyle({
        color: (active && visited) ? levelColors.province : '#cbd5e1',
        weight: (active && visited) ? 1.8 : 0.6,
        fillColor: (active && visited) ? levelColors.province : 'transparent',
        fillOpacity: (active && visited) ? 0.22 : 0,
        dashArray: (active && visited) ? undefined : '3 5',
      });
      layer.unbindTooltip();
      if (active && visited) layer.bindTooltip(fn, { sticky: false, direction: 'center', opacity: 0.85 });
    });

    // --- 市级/区县级行政区边界 ---
    clearCityLayers();
    if (showRegionLevels.city || showRegionLevels.district) {
      // 找出每个 marker 所属的省份
      const provAdcodesNeeded = new Set<string>();
      const markerProvMap = new Map<string, string>(); // "lat,lng" -> province adcode
      markers.forEach(m => {
        for (const [name, info] of provincePolygons) {
          if (containsPoint(info.rings, m.longitude, m.latitude)) {
            provAdcodesNeeded.add(info.adcode);
            markerProvMap.set(`${m.latitude},${m.longitude}`, info.adcode);
            break;
          }
        }
      });

      // 收集城市 adcode（用于区县级别）
      const cityAdcodesNeeded = new Set<string>();
      const markerCityAdcode = new Map<string, string>(); // "lat,lng" -> city adcode

      for (const provAdcode of provAdcodesNeeded) {
        const cityGeo = await loadCityGeoJSON(provAdcode);
        if (!cityGeo || !mapRef.current || token !== layerToken.current) continue;

        if (showRegionLevels.city) {
          // 市级：直接渲染城市边界
          const layer = L.geoJSON(cityGeo, {
            style: (feature: any) => {
              const cityName = feature?.properties?.name || '';
              let hasMarker = false;
              if (feature.geometry) {
                const poly = extractPolygon(feature);
                if (poly) {
                  const [cMinLng, cMaxLng, cMinLat, cMaxLat] = boundsOf(poly);
                  hasMarker = markers.some(m => {
                    if (m.longitude < cMinLng || m.longitude > cMaxLng || m.latitude < cMinLat || m.latitude > cMaxLat) return false;
                    return markerProvMap.get(`${m.latitude},${m.longitude}`) === provAdcode &&
                    containsPoint(poly, m.longitude, m.latitude);
                  });
                }
              }
              // 仅基于标记点判断，无标记点不染色
              const visited = hasMarker;
              return {
                color: visited ? levelColors.city : '#e2e8f0',
                weight: visited ? 2 : 0.8,
                fillColor: visited ? levelColors.city : 'transparent',
                fillOpacity: visited ? 0.18 : 0,
                dashArray: visited ? undefined : '2 4',
              };
            },
            interactive: false,
            onEachFeature: (f: any, l: any) => {
              const name = f.properties?.name || '';
              const adcode = String(f.properties?.adcode || '');
              const hasMarker = markers.some(m => {
                const poly = extractPolygon(f);
                return poly ? containsPoint(poly, m.longitude, m.latitude) : false;
              });
              if (hasMarker) l.bindTooltip(name, { sticky: false, direction: 'center', opacity: 0.85 });
              // 记录城市 adcode 供区县级使用（仅基于标记点）
              if (hasMarker) {
                cityAdcodesNeeded.add(adcode);
                markers.forEach(m => {
                  const poly = extractPolygon(f);
                  if (poly && containsPoint(poly, m.longitude, m.latitude)) {
                    markerCityAdcode.set(`${m.latitude},${m.longitude}`, adcode);
                  }
                });
              }
            },
          }).addTo(mapRef.current!);
          cityLayersRef.current.push(layer);
        } else {
          // 区县级：先遍历城市 GeoJSON 收集有 marker 的城市 adcode
          (cityGeo.features || []).forEach((f: any) => {
            const poly = extractPolygon(f);
            if (!poly) return;
            const hasMarker = markers.some(m =>
              markerProvMap.get(`${m.latitude},${m.longitude}`) === provAdcode &&
              containsPoint(poly, m.longitude, m.latitude)
            );
            if (hasMarker) {
              const adcode = String(f.properties?.adcode || '');
              cityAdcodesNeeded.add(adcode);
              markers.forEach(m => {
                if (containsPoint(poly, m.longitude, m.latitude)) {
                  markerCityAdcode.set(`${m.latitude},${m.longitude}`, adcode);
                }
              });
            }
          });
        }
      }

      // 区县级：加载并渲染区县 GeoJSON
      if (showRegionLevels.district) {
        for (const cityAdcode of cityAdcodesNeeded) {
          const distGeo = await loadCityGeoJSON(cityAdcode); // district = city-level GeoJSON
          if (!distGeo || !mapRef.current || token !== layerToken.current) continue;

          const layer = L.geoJSON(distGeo, {
            style: (feature: any) => {
              const distName = feature?.properties?.name || '';
              let hasMarker = false;
              if (feature.geometry) {
                const poly = extractPolygon(feature);
                if (poly) {
                  hasMarker = markers.some(m =>
                    markerCityAdcode.get(`${m.latitude},${m.longitude}`) === cityAdcode &&
                    containsPoint(poly, m.longitude, m.latitude)
                  );
                }
              }
              const visited = hasMarker;
              return {
                color: visited ? levelColors.district : '#e2e8f0',
                weight: visited ? 2 : 0.8,
                fillColor: visited ? levelColors.district : 'transparent',
                fillOpacity: visited ? 0.18 : 0,
                dashArray: visited ? undefined : '2 4',
              };
            },
            interactive: false,
            onEachFeature: (f: any, l: any) => {
              const name = f.properties?.name || '';
              const hasMarker = markers.some(m => {
                const poly = extractPolygon(f);
                return poly ? containsPoint(poly, m.longitude, m.latitude) : false;
              });
              if (hasMarker) l.bindTooltip(name, { sticky: false, direction: 'center', opacity: 0.85 });
            },
          }).addTo(mapRef.current!);
          cityLayersRef.current.push(layer);
        }
      }
    }
  }, [markers, regions, showRegionLevels, levelColors, clearCityLayers]);

  useEffect(() => { updateAllLayers(); }, [updateAllLayers, geometryVersion]);

  useEffect(() => {
    appearance.current = { clusterColors, clusterStyle };
    clusterRef.current?.refreshClusters();
  }, [clusterColors, clusterStyle]);

  // ===== 标记点图层：始终显示 + 聚合 =====
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markerLayerRef.current) return;
    markerLayerRef.current.clearLayers();
    clusterRef.current = null;
    if (markers.length === 0) return;

    if (markers.length > 10) {
      let clickZoomPending = false;
      const releaseClickZoom = () => { clickZoomPending = false; };
      const cluster = L.markerClusterGroup({
        animate: !reducedMotion,
        maxClusterRadius: 55,
        spiderfyOnMaxZoom: false,
        spiderfyDistanceMultiplier: 1.2,
        spiderLegPolylineOptions: { className: 'fp-spider-leg', interactive: false, weight: 1.25, color: '#576586', opacity: 0.48 },
        showCoverageOnHover: false,
        zoomToBoundsOnClick: false,
        iconCreateFunction: c => {
          const count = c.getChildCount();
          const tier = count > 50 ? 'large' : count > 15 ? 'medium' : 'small';
          const size = count > 999 ? 64 : tier === 'large' ? 54 : tier === 'medium' ? 48 : 44;
          const { clusterColors: colors, clusterStyle: shape } = appearance.current;
          const badge = document.createElement('div');
          badge.className = 'fp-cluster';
          badge.dataset.shape = shape;
          badge.style.setProperty('--cluster', colors[tier] ?? '#6366f1');
          badge.style.setProperty('--size', size + 'px');
          badge.style.setProperty('--font', (count > 999 ? 11 : count > 99 ? 12 : 14) + 'px');
          const glyph = document.createElement('span');
          glyph.className = 'fp-cluster-glyph';
          glyph.setAttribute('aria-hidden', 'true');
          const label = document.createElement('span');
          label.className = 'fp-cluster-count';
          label.textContent = String(count);
          badge.append(glyph, label);
          return L.divIcon({
            html: badge,
            className: 'fp-cluster-wrap',
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });
        },
      });

      cluster.on('clusterclick', (event: L.LeafletEvent & { layer: L.MarkerCluster }) => {
        const classes = map.getPane('mapPane')?.classList;
        if (clickZoomPending || classes?.contains('leaflet-zoom-anim') || classes?.contains('leaflet-cluster-anim')) return;
        const group = event.layer;
        const bounds = group.getBounds();
        const current = map.getZoom();
        if (group.getChildCount() <= 3 || current >= map.getMaxZoom() ||
          bounds.getNorthEast().equals(bounds.getSouthWest())) {
          group.spiderfy();
          return;
        }
        // One native zoom; the cluster layer then interpolates its split/merge.
        const target = Math.min(map.getMaxZoom(), current + 3,
          Math.max(current + 1, map.getBoundsZoom(bounds, false, L.point(100, 100))));
        clickZoomPending = true;
        map.once('zoomend', releaseClickZoom);
        map.setView(bounds.getCenter(), target, { animate: !prefersReducedMotion() });
      });
      markers.forEach(m => {
        const mk = L.marker([m.latitude, m.longitude], { icon: createIcon(m.icon_type) });
        // Hover tooltip 显示地点名称
        mk.bindTooltip(m.name, { direction: 'top', offset: [0, -42], opacity: 0.95, className: 'marker-name-tooltip' });
        mk.bindPopup(createPopupContent(m, onEditMarker, onDeleteMarker, onPhotoUploaded, onViewPhotos));
        mk.on('click', () => onMarkerClick(m));
        cluster.addLayer(mk);
      });
      markerLayerRef.current.addLayer(cluster);
      clusterRef.current = cluster;
      return () => { map.off('zoomend', releaseClickZoom); };
    } else {
      markers.forEach(m => {
        const mk = L.marker([m.latitude, m.longitude], { icon: createIcon(m.icon_type) });
        // Hover tooltip 显示地点名称
        mk.bindTooltip(m.name, { direction: 'top', offset: [0, -42], opacity: 0.95, className: 'marker-name-tooltip' });
        mk.bindPopup(createPopupContent(m, onEditMarker, onDeleteMarker, onPhotoUploaded, onViewPhotos));
        mk.on('click', () => onMarkerClick(m));
        markerLayerRef.current!.addLayer(mk);
      });
    }
  }, [markers, reducedMotion]);

  return <div className="relative w-full h-full"><div ref={containerRef} className="w-full h-full" /></div>;
}

// Text is inserted into a Leaflet HTML popup, so escape it at the presentation boundary.
function escapeHTML(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

// ===== 弹窗 =====
function createPopupContent(marker: Marker, onEdit: (m: Marker) => void, onDelete: (id: number) => void, onPhotoUploaded: () => void, onViewPhotos: (photos: Photo[], index: number) => void): HTMLElement {
  const c = document.createElement('div');
  const it = marker.icon_type || 'check';
  const emoji = ICON_EMOJI[it] || getCategory(it).emoji;
  const label = ICON_LABELS[it] || getCategory(it).label;
  const color = ICON_COLORS[it] || getCategory(it).color;

  c.className = 'popup-content';
  c.style.maxWidth = '300px';
  c.style.minWidth = '240px';

  const photos = marker.photos || [];
  const pg = photos.length > 0 ? `<div class="fp-popup-photos">${photos.map((p: Photo, i: number) => `<button type="button" class="fp-popup-photo" aria-label="查看照片 ${i + 1}"><img src="${escapeHTML(p.url)}" alt="${escapeHTML(p.original_name)}" loading="lazy" decoding="async" /></button>`).join('')}</div>` : '';

  const uid = `pu-${marker.id}`;
  const locStr = (marker.province || marker.city) ? `${marker.province || ''} ${marker.city || ''}`.trim() : '';

  c.innerHTML = `<div style="font-family:var(--fp-font);">
    <!-- 顶部色条 -->
    <div style="height:3px;background:${color};margin:-12px -12px 10px;border-radius:4px 4px 0 0;"></div>
    <!-- 标题行：emoji + 名称 + 操作按钮 -->
    <div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:8px;">
      <div style="width:40px;height:40px;border-radius:10px;background:${color}15;display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">${emoji}</div>
      <div style="flex:1;min-width:0;">
        <h3 style="font-weight:600;font-size:15px;color:#1e293b;margin:0;line-height:1.4;">${escapeHTML(marker.name)}</h3>
        <div style="display:flex;align-items:center;gap:6px;margin-top:3px;flex-wrap:wrap;">
          <span style="font-size:10px;padding:1px 6px;border-radius:6px;background:${color}15;color:${color};font-weight:500;">${label}</span>
          ${locStr ? `<span style="font-size:10px;color:var(--fp-faint);">📍 ${escapeHTML(locStr)}</span>` : ''}
        </div>
      </div>
      <div style="display:flex;gap:4px;flex-shrink:0;">
        <button class="eb" style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;background:#f1f5f9;border:none;border-radius:6px;cursor:pointer;color:#64748b;transition:background-color var(--fp-duration-hover) var(--fp-ease);" onmouseover="this.style.background='#e2e8f0'" onmouseout="this.style.background='#f1f5f9'" title="编辑">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="db" style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;background:#fef2f2;border:none;border-radius:6px;cursor:pointer;color:#ef4444;transition:background-color var(--fp-duration-hover) var(--fp-ease);" onmouseover="this.style.background='#fee2e2'" onmouseout="this.style.background='#fef2f2'" title="删除">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    </div>
    ${marker.description ? `<p style="font-size:12px;color:#64748b;margin:0 0 8px;line-height:1.5;padding:6px 8px;background:#f8fafc;border-radius:6px;">${escapeHTML(marker.description)}</p>` : ''}
    ${marker.visit_date ? `<p style="font-size:11px;color:var(--fp-faint);margin:0 0 8px;">📅 ${escapeHTML(marker.visit_date)}</p>` : ''}
    ${pg}
    <div style="margin-top:10px;display:flex;gap:6px;">
      <label for="${uid}" role="button" tabindex="0" class="fp-popup-upload" style="flex:1;display:flex;align-items:center;justify-content:center;gap:4px;padding:6px 12px;background:var(--fp-brand);color:#fff;border-radius:8px;font-size:12px;cursor:pointer;transition:background-color var(--fp-duration-hover) var(--fp-ease);font-weight:500;" >
        📷 上传照片
      </label>
      <input type="file" id="${uid}" accept="image/*" multiple style="display:none;"/>
    </div>
  </div>`;

  setTimeout(() => {
    c.querySelector('.eb')?.addEventListener('click', () => onEdit(marker));
    c.querySelector('.db')?.addEventListener('click', () => onDelete(marker.id));
    const inp = c.querySelector(`#${uid}`) as HTMLInputElement;
    const upload = c.querySelector('.fp-popup-upload') as HTMLElement;
    upload?.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !inp.disabled) { e.preventDefault(); inp.click(); } });
    inp?.addEventListener('change', async e => {
      const fs = (e.target as HTMLInputElement).files; if (!fs?.length) return;
      inp.disabled = true; upload.setAttribute('aria-busy', 'true'); upload.setAttribute('aria-disabled', 'true');
      const loadingToast = toast.loading('正在上传照片…');
      try {
        for (let i = 0; i < fs.length; i++) {
          const fd = new FormData(); fd.append('file', fs[i]);
          if (i === 0 && !marker.photos?.length) fd.append('is_cover', 'true');
          await api.post(`/photos/upload/${marker.id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        }
        toast.dismiss(loadingToast);
        toast.success('照片上传完成'); onPhotoUploaded();
      } catch {
        toast.dismiss(loadingToast);
        toast.error('上传失败，请重试');
      } finally { inp.disabled = false; inp.value = ''; upload.removeAttribute('aria-busy'); upload.removeAttribute('aria-disabled'); }
    });
    c.querySelectorAll('.fp-popup-photo').forEach((button, i) => {
      button.addEventListener('click', () => onViewPhotos(photos, i));
    });
  }, 0);
  return c;
}

export default memo(MapView);
