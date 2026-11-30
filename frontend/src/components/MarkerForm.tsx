import { useEffect, useRef, useState } from 'react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { MapPin, CheckCircle2, Sparkles } from 'lucide-react';
import type { Marker } from '../types';
import PlaceSearch from './PlaceSearch';
import DatePicker from './DatePicker';
import Dialog from './ui/Dialog';
import Button from './ui/Button';
import Field, { FormError } from './ui/Field';
import { CATEGORIES, getCategory } from '../lib/categories';

interface Props { latlng: [number, number] | null; marker: Marker | null; onSaved: () => void; onClose: () => void; }

/**
 * 添加 / 编辑足迹。
 *
 * 布局刻意压紧：位置是唯一的主输入（一整块浅色定位卡），名称与日期并排，
 * 分类做成 10 个小方块，描述只留两行。目的是一屏之内看完、少滚动，
 * 同时用细边、微阴影和统一的 11px 标签保持精致感。
 */
export default function MarkerForm({ latlng, marker, onSaved, onClose }: Props) {
  const [name, setName] = useState(marker?.name || '');
  const [latitude, setLatitude] = useState(marker ? marker.latitude.toFixed(6) : latlng ? latlng[0].toFixed(6) : '');
  const [longitude, setLongitude] = useState(marker ? marker.longitude.toFixed(6) : latlng ? latlng[1].toFixed(6) : '');
  const [description, setDescription] = useState(marker?.description || '');
  const [iconType, setIconType] = useState(marker?.icon_type || 'city');
  const [visitDate, setVisitDate] = useState(marker?.visit_date || '');
  const [province, setProvince] = useState(marker?.province || '');
  const [city, setCity] = useState(marker?.city || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const category = getCategory(iconType);
  const located = Boolean(latitude && longitude);

  useEffect(() => { if (latlng) { setLatitude(latlng[0].toFixed(6)); setLongitude(latlng[1].toFixed(6)); } }, [latlng]);

  const handlePlaceSelect = (lat: number, lng: number, selectedName: string, selectedProvince?: string, selectedCity?: string) => {
    setLatitude(lat.toFixed(6)); setLongitude(lng.toFixed(6));
    if (!name.trim()) setName(selectedName);
    if (selectedProvince) setProvince(selectedProvince);
    if (selectedCity) setCity(selectedCity);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lock.current) return;
    const lat = parseFloat(latitude), lng = parseFloat(longitude);
    if (!name.trim()) { setError('请输入地点名称'); return; }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { setError('请先搜索并选择一个地点，确定经纬度。'); return; }
    lock.current = true; setSaving(true); setError('');
    try {
      const data = { name, latitude: lat, longitude: lng, province, city, description, icon_type: iconType, visit_date: visitDate };
      if (marker) await api.put(`/markers/${marker.id}`, data);
      else await api.post('/markers', data);
      toast.success(marker ? '足迹已更新' : '足迹已添加'); onSaved();
    } catch (err: any) { setError(err.response?.data?.detail || '保存失败，请重试'); }
    finally { lock.current = false; setSaving(false); }
  };

  return <Dialog open compact title={marker ? '编辑足迹' : '记下这一站'} description="位置、日期，再留一句话。" onClose={onClose} busy={saving}>
    <form onSubmit={handleSubmit} className="space-y-3" aria-busy={saving}>
      <FormError>{error}</FormError>
      <fieldset disabled={saving} className="space-y-3">

        {/* 定位：整张表单的主输入 */}
        <div className="fp-locator">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="fp-micro" htmlFor="marker-place-search">位置</label>
            <span className={`fp-status ${located ? 'is-ok' : ''}`}>
              {located ? <CheckCircle2 className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}
              {located ? '已定位' : '待选择'}
            </span>
          </div>
          <PlaceSearch id="marker-place-search" onSelect={handlePlaceSelect} placeholder="搜索景点、地标或城市…" />
          <div className="mt-2 flex items-center gap-2 flex-wrap min-h-[22px]">
            {located
              ? <span className="fp-coord fp-num">{parseFloat(latitude).toFixed(4)}, {parseFloat(longitude).toFixed(4)}</span>
              : <span className="text-[11px] text-slate-400">选择一条搜索结果，坐标会自动填入</span>}
            {(province || city) && <span className="fp-coord">{province}{city}</span>}
          </div>
        </div>

        {/* 名称 + 日期 */}
        <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
          <Field label="地点名称" required>
            <input value={name} onChange={e => setName(e.target.value)} required className="fp-input" placeholder="例如：西湖断桥" />
          </Field>
          <div>
            <label className="fp-label" htmlFor="marker-date">访问日期 <span className="text-slate-400 font-normal">选填</span></label>
            <DatePicker id="marker-date" value={visitDate} onChange={setVisitDate} placeholder="选择日期" />
          </div>
        </div>

        {/* 分类：紧凑方块 */}
        <div>
          <div className="flex items-baseline justify-between mb-1.5">
            <span className="fp-label !mb-0" id="category-label">分类</span>
            <span className="text-[11px] font-medium" style={{ color: category.color }}>{category.emoji} {category.label}</span>
          </div>
          <div className="grid grid-cols-5 gap-1" role="group" aria-labelledby="category-label">
            {CATEGORIES.map(opt => {
              const selected = iconType === opt.value;
              return <button key={opt.value} type="button" aria-pressed={selected} onClick={() => setIconType(opt.value)}
                className={`fp-choice ${selected ? 'is-selected' : ''}`}
                style={selected ? { color: opt.color, borderColor: opt.color, background: `${opt.color}0f` } : undefined}>
                <span aria-hidden="true" className="text-[15px] leading-none">{opt.emoji}</span>
                <span className="text-[10px] leading-none tracking-tight">{opt.label}</span>
              </button>;
            })}
          </div>
        </div>

        {/* 描述 */}
        <div>
          <div className="flex items-baseline justify-between mb-1.5">
            <label className="fp-label !mb-0" htmlFor="marker-desc">留一句话</label>
            <span className="text-[10px] text-slate-400 fp-num">{description.length}/200</span>
          </div>
          <textarea id="marker-desc" value={description} maxLength={200} onChange={e => setDescription(e.target.value)}
            rows={2} placeholder="那天发生了什么？"
            className="fp-input resize-none !min-h-[62px] !py-2" />
        </div>
      </fieldset>

      <div className="fp-dialog-footer !mt-0.5 !pt-3 items-center">
        <span className="mr-auto hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400">
          <Sparkles className="w-3 h-3" />{marker ? '修改后立即生效' : '保存后会出现在地图上'}
        </span>
        <Button onClick={onClose} disabled={saving} size="sm">取消</Button>
        <Button type="submit" variant="primary" loading={saving} size="sm">{marker ? '保存修改' : '保存足迹'}</Button>
      </div>
    </form>
  </Dialog>;
}
