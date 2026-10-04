import { useEffect, useRef, useState, useCallback, memo } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import type { LatLng, LeafletMouseEvent } from 'leaflet';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Marker, Photo, Region } from '../types';
import { getCategory, ICON_LABELS, ICON_EMOJI, ICON_COLORS } from '../lib/categories';

interface Props {
  markers: Marker[];
  regions: Region[];
  selectedMarker: Marker | null;
  showRegionLevels: { province: boolean; city: boolean; district: boolean };
  levelColors: { province: string; city: string; district: string };
  clusterColors: { small: string; medium: string; large: string };
  onMapClick: (latlng: LatLng) => void;
  onMarkerClick: (marker: Marker) => void;
  onEditMarker: (marker: Marker) => void;
  onDeleteMarker: (id: number) => void;
  onPhotoUploaded: () => void;
  onViewPhotos: (photos: Photo[], index: number) => void;
  center: [number, number];
  zoom: number;
}

/**
 * 地点标记：白底圆形贴片 + 同色描边 + emoji。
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
const provincePolygons: Map<string, { coords: number[][]; adcode: string }> = new Map();

function extractPolygon(feature: any): number[][][] | null {
  const g = feature?.geometry;
  if (!g) return null;
  if (g.type === 'Polygon') return g.coordinates;
  if (g.type === 'MultiPolygon') return g.coordinates.flat();
  return null;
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

/** 将 hex 颜色提亮 amount（0-255）作为渐变的浅色端 */
function lightenHex(hex: string, amount: number): string {
  const r = Math.min(255, parseInt(hex.slice(1, 3), 16) + amount);
  const g = Math.min(255, parseInt(hex.slice(3, 5), 16) + amount);
  const b = Math.min(255, parseInt(hex.slice(5, 7), 16) + amount);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

async function loadJSON(url: string): Promise<any> {
  try { const r = await fetch(url); return r.ok ? r.json() : null; } catch { return null; }
}

async function loadCityGeoJSON(adcode: string): Promise<any> {
  if (cityGeoJSONCache.has(adcode)) return cityGeoJSONCache.get(adcode);
  const data = await loadJSON(`https://geo.datav.aliyun.com/areas_v3/bound/${adcode}_full.json`);
  if (data) cityGeoJSONCache.set(adcode, data);
  return data;
}

function MapView({ markers, regions, selectedMarker, showRegionLevels, levelColors, clusterColors, onMapClick, onMarkerClick, onEditMarker, onDeleteMarker, onPhotoUploaded, onViewPhotos, center, zoom }: Props) {
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const provinceLayerRef = useRef<L.GeoJSON | null>(null);
  const cityLayersRef = useRef<L.GeoJSON[]>([]);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // ===== 初始化 =====
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center, zoom, zoomControl: false, attributionControl: false });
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

    loadJSON('https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json').then(geojson => {
      if (!geojson || !mapRef.current) return;
      chinaGeoJSON = geojson;
      provincePolygons.clear();
      (geojson.features || []).forEach((f: any) => {
        const name = f.properties?.name || '';
        const adcode = String(f.properties?.adcode || '');
        const poly = extractPolygon(f);
        if (poly && name) provincePolygons.set(name, { coords: poly[0], adcode });
      });
      provinceLayerRef.current = L.geoJSON(geojson, {
        style: () => ({ color: '#cbd5e1', weight: 0.6, fillOpacity: 0, dashArray: '3 5' }),
        interactive: false,
        onEachFeature: (_f: any, l: any) => l.bindTooltip('', { sticky: false, opacity: 0 }),
      }).addTo(mapRef.current!);
      updateAllLayers();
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
    useEffect(() => {
      if (!mapRef.current) return;
      if (!flyReadyRef.current) {
        flyReadyRef.current = true;
        mapRef.current.setView(center, zoom, { animate: false });
        return;
      }
      mapRef.current.flyTo(center, zoom, { duration: 0.8 });
    }, [center[0], center[1], zoom]);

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

    // --- 省份着色：仅基于标记点在多边形内的判断，不再依赖 manualNames ---
    const visitedFromMarkers = new Set<string>();
    markers.forEach(m => {
      for (const [name, info] of provincePolygons) {
        // 快速 bbox 过滤：标记经纬度必须在省界范围内
        const ring = info.coords;
        let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
        for (const p of ring) {
          if (p[0] < minLng) minLng = p[0];
          if (p[0] > maxLng) maxLng = p[0];
          if (p[1] < minLat) minLat = p[1];
          if (p[1] > maxLat) maxLat = p[1];
        }
        if (m.longitude < minLng || m.longitude > maxLng || m.latitude < minLat || m.latitude > maxLat) continue;
        if (pointInPolygon([m.longitude, m.latitude], ring)) { visitedFromMarkers.add(name); break; }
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
          if (pointInPolygon([m.longitude, m.latitude], info.coords)) {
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
        if (!cityGeo || !mapRef.current) continue;

        if (showRegionLevels.city) {
          // 市级：直接渲染城市边界
          const layer = L.geoJSON(cityGeo, {
            style: (feature: any) => {
              const cityName = feature?.properties?.name || '';
              let hasMarker = false;
              if (feature.geometry) {
                const poly = extractPolygon(feature);
                if (poly) {
                  // 计算市级的 bbox
                  let cMinLng = Infinity, cMaxLng = -Infinity, cMinLat = Infinity, cMaxLat = -Infinity;
                  for (const p of poly[0]) {
                    if (p[0] < cMinLng) cMinLng = p[0];
                    if (p[0] > cMaxLng) cMaxLng = p[0];
                    if (p[1] < cMinLat) cMinLat = p[1];
                    if (p[1] > cMaxLat) cMaxLat = p[1];
                  }
                  hasMarker = markers.some(m => {
                    if (m.longitude < cMinLng || m.longitude > cMaxLng || m.latitude < cMinLat || m.latitude > cMaxLat) return false;
                    return markerProvMap.get(`${m.latitude},${m.longitude}`) === provAdcode &&
                    pointInPolygon([m.longitude, m.latitude], poly[0])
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
                return poly ? pointInPolygon([m.longitude, m.latitude], poly[0]) : false;
              });
              if (hasMarker) l.bindTooltip(name, { sticky: false, direction: 'center', opacity: 0.85 });
              // 记录城市 adcode 供区县级使用（仅基于标记点）
              if (hasMarker) {
                cityAdcodesNeeded.add(adcode);
                markers.forEach(m => {
                  const poly = extractPolygon(f);
                  if (poly && pointInPolygon([m.longitude, m.latitude], poly[0])) {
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
              pointInPolygon([m.longitude, m.latitude], poly[0])
            );
            if (hasMarker) {
              const adcode = String(f.properties?.adcode || '');
              cityAdcodesNeeded.add(adcode);
              markers.forEach(m => {
                if (pointInPolygon([m.longitude, m.latitude], poly[0])) {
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
          if (!distGeo || !mapRef.current) continue;

          const layer = L.geoJSON(distGeo, {
            style: (feature: any) => {
              const distName = feature?.properties?.name || '';
              let hasMarker = false;
              if (feature.geometry) {
                const poly = extractPolygon(feature);
                if (poly) {
                  hasMarker = markers.some(m =>
                    markerCityAdcode.get(`${m.latitude},${m.longitude}`) === cityAdcode &&
                    pointInPolygon([m.longitude, m.latitude], poly[0])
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
                return poly ? pointInPolygon([m.longitude, m.latitude], poly[0]) : false;
              });
              if (hasMarker) l.bindTooltip(name, { sticky: false, direction: 'center', opacity: 0.85 });
            },
          }).addTo(mapRef.current!);
          cityLayersRef.current.push(layer);
        }
      }
    }
  }, [markers, regions, showRegionLevels, levelColors, clearCityLayers]);

  useEffect(() => { updateAllLayers(); }, [updateAllLayers]);

  // ===== 标记点图层：始终显示 + 聚合 =====
  useEffect(() => {
    if (!mapRef.current || !markerLayerRef.current) return;
    markerLayerRef.current.clearLayers();
    if (markers.length === 0) return;

    if (markers.length > 10) {
      const cluster = (L as any).markerClusterGroup({
        maxClusterRadius: 55,
        spiderfyOnMaxZoom: false,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: false,
        iconCreateFunction: (c: any) => {
          const count = c.getChildCount();
          let color: string, size: number, font: number, tier: string;
          if (count > 50) {
            size = 52; font = 16; color = clusterColors.large;  tier = 'lg';
          } else if (count > 15) {
            size = 44; font = 14; color = clusterColors.medium; tier = 'md';
          } else {
            size = 38; font = 13; color = clusterColors.small;  tier = 'sm';
          }
          // 徽章的实际视觉尺寸交给 CSS 的自定义属性，样式与配色都在 index.css 里定义，
          // 便于统一处理渐变、内高光、外环、同色光晕与弹入动画。
          return L.divIcon({
            html: `<div class="fp-cluster fp-cluster-${tier}"
              style="--cluster:${color};--cluster-lt:${lightenHex(color, 38)};--cluster-shadow:${hexToRgba(color, 0.55)};--size:${size}px;--font:${font}px">
              <span class="fp-cluster-count">${count}</span>
            </div>`,
            className: 'fp-cluster-wrap',
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });
        },
      });

      // 自定义聚合点击：平滑飞到最佳视角
      cluster.on('clusterclick', (e: any) => {
        const childMarkers = e.layer.getAllChildMarkers();
        if (childMarkers.length === 1) {
          // 单个标记：直接展开
          const m = childMarkers[0];
          const latlng = m.getLatLng();
          mapRef.current?.flyTo([latlng.lat, latlng.lng], 16, { duration: 1.0 });
          // 动画结束后强制重绘瓦片（解决国际地图切底图后点击聚合不加载的问题）
          setTimeout(() => mapRef.current?.invalidateSize(), 1100);
          m.fire('click');
          return;
        }
        // 少量标记（≤3 个）：用 spiderfy 展开避免重叠无法点击
        if (childMarkers.length <= 3) {
          e.layer.spiderfy();
          return;
        }
        // 多个标记：飞到最佳范围
        const group = L.featureGroup(childMarkers);
        const bounds = group.getBounds();
        if (bounds.isValid() && mapRef.current) {
          mapRef.current.flyToBounds(bounds, {
            padding: [50, 50],
            maxZoom: 16,
            duration: 1.2,
          });
          // 动画结束后强制重绘瓦片
          setTimeout(() => mapRef.current?.invalidateSize(), 1300);
        }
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
  }, [markers, clusterColors]);

  return <div className="relative w-full h-full"><div ref={containerRef} className="w-full h-full" /></div>;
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
  const pg = photos.length > 0 ? `<div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(56px,1fr));gap:4px;">${photos.map((p: Photo, i: number) => `<img src="${p.url}" alt="${p.original_name}" style="width:100%;height:48px;object-fit:cover;border-radius:6px;cursor:pointer;transition:transform .15s;" onmouseover="this.style.transform='scale(1.06)'" onmouseout="this.style.transform='scale(1)'" />`).join('')}</div>` : '';
  const uid = `pu-${marker.id}`;
  const locStr = (marker.province || marker.city) ? `${marker.province || ''} ${marker.city || ''}`.trim() : '';

  c.innerHTML = `<div style="font-family:system-ui,-apple-system,sans-serif;">
    <!-- 顶部色条 -->
    <div style="height:3px;background:linear-gradient(90deg,${color},${color}cc);margin:-12px -12px 10px;border-radius:4px 4px 0 0;"></div>
    <!-- 标题行：emoji + 名称 + 操作按钮 -->
    <div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:8px;">
      <div style="width:40px;height:40px;border-radius:10px;background:${color}15;display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">${emoji}</div>
      <div style="flex:1;min-width:0;">
        <h3 style="font-weight:600;font-size:15px;color:#1e293b;margin:0;line-height:1.4;">${marker.name}</h3>
        <div style="display:flex;align-items:center;gap:6px;margin-top:3px;flex-wrap:wrap;">
          <span style="font-size:10px;padding:1px 6px;border-radius:6px;background:${color}15;color:${color};font-weight:500;">${label}</span>
          ${locStr ? `<span style="font-size:10px;color:#94a3b8;">📍 ${locStr}</span>` : ''}
        </div>
      </div>
      <div style="display:flex;gap:4px;flex-shrink:0;">
        <button class="eb" style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;background:#f1f5f9;border:none;border-radius:6px;cursor:pointer;color:#64748b;transition:all .15s;" onmouseover="this.style.background='#e2e8f0'" onmouseout="this.style.background='#f1f5f9'" title="编辑">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="db" style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;background:#fef2f2;border:none;border-radius:6px;cursor:pointer;color:#ef4444;transition:all .15s;" onmouseover="this.style.background='#fee2e2'" onmouseout="this.style.background='#fef2f2'" title="删除">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    </div>
    ${marker.description ? `<p style="font-size:12px;color:#64748b;margin:0 0 8px;line-height:1.5;padding:6px 8px;background:#f8fafc;border-radius:6px;">${marker.description}</p>` : ''}
    ${marker.visit_date ? `<p style="font-size:11px;color:#94a3b8;margin:0 0 8px;">📅 ${marker.visit_date}</p>` : ''}
    ${pg}
    <div style="margin-top:10px;display:flex;gap:6px;">
      <label for="${uid}" style="flex:1;display:flex;align-items:center;justify-content:center;gap:4px;padding:6px 12px;background:linear-gradient(135deg,${color},${color}dd);color:#fff;border-radius:8px;font-size:12px;cursor:pointer;transition:all .15s;font-weight:500;" onmouseover="this.style.opacity='0.9'" onmouseout="this.style.opacity='1'">
        📷 上传照片
      </label>
      <input type="file" id="${uid}" accept="image/*" multiple style="display:none;"/>
    </div>
  </div>`;

  setTimeout(() => {
    c.querySelector('.eb')?.addEventListener('click', () => onEdit(marker));
    c.querySelector('.db')?.addEventListener('click', () => onDelete(marker.id));
    const inp = c.querySelector(`#${uid}`) as HTMLInputElement;
    inp?.addEventListener('change', async e => {
      const fs = (e.target as HTMLInputElement).files; if (!fs?.length) return;
      const loadingToast = toast.loading('上传中...');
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
      }
    });
    if (photos.length > 0) {
      const imgs = c.querySelectorAll('.popup-content img, img[alt]');
      // attach to photo grid images specifically
      c.querySelectorAll('img').forEach((img, i) => {
        img.addEventListener('click', () => onViewPhotos(photos, i));
      });
    }
  }, 0);
  return c;
}

export default memo(MapView);
