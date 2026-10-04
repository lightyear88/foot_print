import { useState } from 'react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { X, Plus } from 'lucide-react';
import type { Marker } from '../types';
import PlaceSearch from './PlaceSearch';
import DatePicker from './DatePicker';
import { CATEGORIES } from '../lib/categories';

const ICON_OPTIONS = CATEGORIES;

interface Props {
  latlng: [number, number] | null;
  marker: Marker | null;
  onSaved: () => void;
  onClose: () => void;
}

export default function MarkerForm({ latlng, marker, onSaved, onClose }: Props) {
  const [name, setName] = useState(marker?.name || '');
  const [latitude, setLatitude] = useState<string>(
    marker ? marker.latitude.toFixed(6) : (latlng ? latlng[0].toFixed(6) : '')
  );
  const [longitude, setLongitude] = useState<string>(
    marker ? marker.longitude.toFixed(6) : (latlng ? latlng[1].toFixed(6) : '')
  );
  const [description, setDescription] = useState(marker?.description || '');
  const [iconType, setIconType] = useState(marker?.icon_type || 'city');
  const [visitDate, setVisitDate] = useState(marker?.visit_date || '');
  const [saving, setSaving] = useState(false);
  const [hasCoords, setHasCoords] = useState(latlng !== null || marker !== null);

  const [province, setProvince] = useState(marker?.province || '');
  const [city, setCity] = useState(marker?.city || '');

  const handlePlaceSelect = (lat: number, lng: number, selectedName: string, selectedProvince?: string, selectedCity?: string) => {
    setLatitude(lat.toFixed(6));
    setLongitude(lng.toFixed(6));
    if (!name.trim()) {
      setName(selectedName);
    }
    if (selectedProvince) setProvince(selectedProvince);
    if (selectedCity) setCity(selectedCity);
    setHasCoords(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error('请输入地点名称'); return; }
    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);
    if (isNaN(lat) || isNaN(lng)) { toast.error('请先搜索并选择一个地点来确定经纬度'); return; }

    setSaving(true);
    try {
      const data = { name, latitude: lat, longitude: lng, province, city, description, icon_type: iconType, visit_date: visitDate };
      if (marker) {
        await api.put(`/markers/${marker.id}`, data);
        toast.success('标记点已更新');
      } else {
        await api.post('/markers', data);
        toast.success('标记点已添加');
      }
      onSaved();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const coordInfo = hasCoords && latitude && longitude
    ? `${parseFloat(latitude).toFixed(4)}, ${parseFloat(longitude).toFixed(4)}`
    : '点击地图选择位置或搜索地点';

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-auto animate-fade-in-up">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 sticky top-0 bg-white/95 backdrop-blur z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center flex-shrink-0">
              <Plus className="w-4 h-4 text-white" />
            </div>
            <h2 className="text-base font-semibold text-slate-800">
              {marker ? '编辑标记点' : '添加标记点'}
            </h2>
          </div>
          <button onClick={onClose} className="fp-press p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* 地点搜索 */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              搜索地点 <span className="text-rose-400">*</span>
            </label>
            <PlaceSearch
              onSelect={handlePlaceSelect}
              placeholder="输入地点名称，如：天安门、西湖..."
            />
            <p className="mt-1 text-xs text-slate-400">{coordInfo}</p>
          </div>

          {/* 名称 */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">地点名称</label>
            <input type="text" value={name} onChange={e => setName(e.target.value)}
              placeholder="可自定义名称"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none text-sm transition-shadow" />
          </div>

          {/* 访问日期 */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">访问日期</label>
            <DatePicker value={visitDate} onChange={setVisitDate} placeholder="选择访问日期" />
          </div>

          {/* 分类 */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">地点分类</label>
            <div className="grid grid-cols-5 gap-2">
              {ICON_OPTIONS.map(opt => {
                const selected = iconType === opt.value;
                return (
                  <button key={opt.value} type="button" onClick={() => setIconType(opt.value)}
                    className={`fp-press group relative flex flex-col items-center gap-1 p-2 rounded-xl border-2 ${
                      selected ? 'shadow-sm' : 'border-slate-100 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                    style={selected ? { borderColor: opt.color, backgroundColor: `${opt.color}0f` } : undefined}>
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center text-xl transition-transform group-hover:scale-110"
                      style={{ backgroundColor: selected ? `${opt.color}1a` : '#f8fafc' }}>
                      {opt.emoji}
                    </div>
                    <span className={`text-[10px] font-medium leading-tight text-center ${selected ? '' : 'text-slate-500'}`}
                      style={selected ? { color: opt.color } : undefined}>
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 描述 */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">详细描述</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3}
              placeholder="记录你的旅行记忆..."
              className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none text-sm resize-none transition-shadow" />
          </div>

          {/* 操作按钮 */}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="fp-press flex-1 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-50">
              取消
            </button>
            <button type="submit" disabled={saving}
              className="fp-press flex-1 py-2.5 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg hover:shadow-indigo-200 disabled:opacity-50 disabled:shadow-none">
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
