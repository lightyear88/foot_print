import { useEffect, useRef, useState } from 'react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { MapPin, CheckCircle2 } from 'lucide-react';
import type { Marker } from '../types';
import PlaceSearch from './PlaceSearch';
import DatePicker from './DatePicker';
import Dialog from './ui/Dialog';
import Button from './ui/Button';
import Field, { FormError } from './ui/Field';
import { CATEGORIES } from '../lib/categories';
interface Props { latlng: [number, number] | null; marker: Marker | null; onSaved: () => void; onClose: () => void; }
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
      toast.success(marker ? '标记点已更新' : '标记点已添加'); onSaved();
    } catch (err: any) { setError(err.response?.data?.detail || '保存失败，请重试'); }
    finally { lock.current = false; setSaving(false); }
  };
  return <Dialog open title={marker ? '编辑标记点' : '添加标记点'} description="收藏一个地点，记下这一站的故事。" onClose={onClose} busy={saving} wide>
    <form onSubmit={handleSubmit} className="space-y-5" aria-busy={saving}>
      <FormError>{error}</FormError>
      <fieldset disabled={saving} className="space-y-5">
        <div><label className="fp-label" htmlFor="marker-place-search">搜索地点</label><PlaceSearch id="marker-place-search" onSelect={handlePlaceSelect} placeholder="搜索景点、地标或城市…" />
          <p className="fp-hint flex items-center gap-1.5 min-h-[20px]">{latitude && longitude ? <><CheckCircle2 className="w-3 h-3 text-emerald-600" /><span className="fp-num">位置已确定 · {parseFloat(latitude).toFixed(4)}, {parseFloat(longitude).toFixed(4)}</span></> : <><MapPin className="w-3 h-3" />选择搜索结果以确定位置</>}</p>
        </div>
        <Field label="地点名称" required><input value={name} onChange={e => setName(e.target.value)} required className="fp-input" placeholder="为这个地点起个名字" /></Field>
        <div><label className="fp-label" htmlFor="marker-date">访问日期 <span className="text-slate-500 font-normal text-xs ml-1">选填</span></label><DatePicker id="marker-date" value={visitDate} onChange={setVisitDate} placeholder="选择访问日期" /></div>
        <div><label className="fp-label" id="category-label">地点分类</label><div className="grid grid-cols-5 gap-1.5" role="group" aria-labelledby="category-label">
          {CATEGORIES.map(opt => { const selected = iconType === opt.value; return <button key={opt.value} type="button" aria-pressed={selected} onClick={() => setIconType(opt.value)} className={`fp-press flex flex-col items-center gap-1.5 py-2.5 rounded-lg border ${selected ? '' : 'border-slate-200 hover:bg-slate-50'}`} style={selected ? { borderColor: opt.color, backgroundColor: `${opt.color}0c` } : undefined}><div className="text-xl leading-none">{opt.emoji}</div><span className="text-[10px] sm:text-[11px] text-slate-600 leading-snug text-center" style={selected ? { color: opt.color } : undefined}>{opt.label}</span></button>; })}
        </div></div>
        <Field label="详细描述" hint="留下一点此刻的感受，下次回看时更有温度。"><textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="这段旅程，有什么想记住的？" className="fp-input resize-y min-h-[88px]" /></Field>
      </fieldset>
      <div className="fp-dialog-footer"><Button onClick={onClose} disabled={saving}>取消</Button><Button type="submit" variant="primary" loading={saving}>保存</Button></div>
    </form>
  </Dialog>;
}
