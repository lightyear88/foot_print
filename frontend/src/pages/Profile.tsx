import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Edit3, Clock, TrendingUp, Award, User, Lock } from 'lucide-react';
import { getCategory, trimCity, trimProvince, formatLocation } from '../lib/categories';
import PageShell from '../components/PageShell';
import Chart from '../components/Chart';
import Button from '../components/ui/Button';
import Dialog from '../components/ui/Dialog';
import Field, { FormError } from '../components/ui/Field';
import { EmptyState, ErrorState, PageSkeleton } from '../components/ui/Feedback';
import type { Marker } from '../types';
interface Stats { province_count: number; city_count: number; marker_count: number; photo_count: number; by_year: { name: string; value: number }[]; }

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [editor, setEditor] = useState<'profile' | 'password' | null>(null);
  const [username, setUsername] = useState(user?.username || '');
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const saveLock = useRef(false);
  const loadData = useCallback(async () => {
    setLoading(true); setError(false);
    try { const [s, m] = await Promise.all([api.get('/stats'), api.get('/markers')]); setStats(s.data); setMarkers(m.data.items || []); }
    catch { setError(true); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadData(); }, [loadData]);
  const openEditor = (type: 'profile' | 'password') => {
    setFormError(''); setUsername(user?.username || ''); setOldPw(''); setNewPw(''); setConfirmPw(''); setEditor(type);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveLock.current) return;
    setFormError('');
    if (editor === 'password' && newPw !== confirmPw) { setFormError('两次输入的新密码不一致'); return; }
    saveLock.current = true; setSaving(true);
    try {
      if (editor === 'profile') { const res = await api.put('/auth/me', { username }); updateUser(res.data); toast.success('资料已更新'); }
      else { await api.put('/auth/me/password', { old_password: oldPw, new_password: newPw }); toast.success('密码已修改'); setOldPw(''); setNewPw(''); setConfirmPw(''); }
      setEditor(null);
    } catch (err: any) { setFormError(err.response?.data?.detail || '保存失败，请稍后重试'); }
    finally { saveLock.current = false; setSaving(false); }
  };

  const counts: Record<string, number> = {};
  markers.forEach(m => { counts[m.icon_type] = (counts[m.icon_type] || 0) + 1; });
  const iconEntries = Object.entries(counts).sort(([, a], [, b]) => b - a);
  const iconDistOption = { tooltip: { trigger: 'item' }, series: [{ type: 'pie', radius: ['45%', '70%'], itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 4 }, label: { formatter: '{b}\n{d}%', fontSize: 10, color: '#626977' }, emphasis: { scaleSize: 2 }, data: iconEntries.map(([key, value]) => ({ name: getCategory(key).label, value, itemStyle: { color: getCategory(key).color } })) }] };
  const yearBarOption = { tooltip: { trigger: 'axis' }, grid: { left: 28, right: 16, top: 12, bottom: 26 }, xAxis: { type: 'category', data: stats?.by_year?.map(y => y.name), axisLine: { lineStyle: { color: '#e4e7ec' } }, axisTick: { show: false }, axisLabel: { fontSize: 11, color: '#626977' } }, yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#f2f4f7' } } }, series: [{ type: 'bar', barMaxWidth: 24, itemStyle: { color: '#6366f1', borderRadius: [4, 4, 0, 0] }, data: stats?.by_year?.map(y => y.value) }] };
  const recentMarkers = [...markers].sort((a, b) => (b.visit_date || '').localeCompare(a.visit_date || '')).slice(0, 6);
  const provinces = [...new Set(markers.map(m => m.province).filter(Boolean))];
  const cities = [...new Set(markers.map(m => m.city).filter(Boolean))];
  const achievements = [
    { icon: '🗺️', label: '探索者', desc: `${provinces.length} 个省份`, unlocked: provinces.length >= 1 },
    { icon: '🏙️', label: '城市猎人', desc: `${cities.length} 个城市`, unlocked: cities.length >= 5 },
    { icon: '📸', label: '摄影达人', desc: `${stats?.photo_count || 0} 张照片`, unlocked: (stats?.photo_count || 0) >= 10 },
    { icon: '⭐', label: '足迹收集', desc: `${stats?.marker_count || 0} 个标记`, unlocked: (stats?.marker_count || 0) >= 20 },
  ];
  const statCards = [{ label: '省份', value: stats?.province_count || 0 }, { label: '城市', value: stats?.city_count || 0 }, { label: '标记点', value: stats?.marker_count || 0 }, { label: '照片', value: stats?.photo_count || 0 }];

  return <PageShell icon={<User className="w-5 h-5" />} title="个人中心" description="你的旅行档案，以及每一步积累的风景">
    <div className="space-y-6">
      <section className="fp-card p-5 sm:p-6 fp-page-in">
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-14 h-14 rounded-xl border border-indigo-100 bg-indigo-50 flex items-center justify-center text-indigo-600 text-xl font-semibold">{user?.username?.[0]?.toUpperCase() || 'U'}</div>
          <div className="flex-1 min-w-0"><h2 className="text-base font-semibold truncate">{user?.username}</h2><p className="text-xs text-slate-500 truncate">{user?.email}</p><p className="text-[11px] text-slate-500 mt-1">注册于 {user?.created_at ? new Date(user.created_at).toLocaleDateString('zh-CN') : '—'}</p></div>
          <div className="flex gap-2 w-full sm:w-auto"><Button size="sm" onClick={() => openEditor('profile')} icon={<Edit3 className="w-3.5 h-3.5" />}>编辑资料</Button><Button size="sm" onClick={() => openEditor('password')} icon={<Lock className="w-3.5 h-3.5" />}>修改密码</Button></div>
        </div>
      </section>
      {loading ? <PageSkeleton /> : error ? <div className="fp-card"><ErrorState title="个人足迹加载失败" onRetry={loadData} /></div> : <>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{statCards.map((card, i) => <div key={card.label} className="fp-card fp-item-in p-5" style={{ ['--i' as string]: i }}><p className="text-xs text-slate-500 mb-4">{card.label}</p><div className="fp-metric">{card.value}</div></div>)}</div>
        <section className="fp-card p-5 sm:p-6">
          <h3 className="fp-section-title flex items-center gap-2 mb-4"><Award className="w-4 h-4 text-slate-500" />旅行成就</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{achievements.map(ach => <div key={ach.label} className={`rounded-lg p-4 border ${ach.unlocked ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50'}`}><span className={`text-xl ${ach.unlocked ? '' : 'grayscale opacity-50'}`} aria-hidden="true">{ach.icon}</span><p className="text-xs font-medium mt-3">{ach.label}<span className="ml-2 text-[10px] text-slate-500">{ach.unlocked ? '已达成' : '未达成'}</span></p><p className="text-xs text-slate-500 mt-1">{ach.desc}</p></div>)}</div>
        </section>
        {(provinces.length > 0 || cities.length > 0) && <section className="fp-card p-5 sm:p-6"><h3 className="fp-section-title flex items-center gap-2 mb-4"><TrendingUp className="w-4 h-4 text-slate-500" />足迹分布</h3>
          <div className="space-y-4">{[{ label: '省份', list: provinces, trim: trimProvince }, { label: '城市', list: cities, trim: trimCity }].map(group => group.list.length > 0 && <div key={group.label} className="flex gap-4"><span className="text-xs text-slate-500 pt-1 shrink-0">{group.label}</span><div className="flex flex-wrap gap-1.5">{group.list.slice(0, group.label === '城市' ? 20 : undefined).map(name => <span key={name} className="fp-badge">{group.trim(name)}</span>)}{group.label === '城市' && cities.length > 20 && <span className="fp-badge">+{cities.length - 20}</span>}</div></div>)}</div>
        </section>}
        {(iconEntries.length > 0 || !!stats?.by_year?.length) && <div className="grid md:grid-cols-2 gap-4">{iconEntries.length > 0 && <section className="fp-card p-5"><h3 className="fp-section-title mb-4">类型分布</h3><Chart label="个人足迹类型分布" option={iconDistOption} style={{ height: 240 }} /></section>}{!!stats?.by_year?.length && <section className="fp-card p-5"><h3 className="fp-section-title mb-4">年度探索趋势</h3><Chart label="个人年度探索趋势" option={yearBarOption} style={{ height: 240 }} /></section>}</div>}
        <section className="fp-card p-5 sm:p-6"><h3 className="fp-section-title flex gap-2 items-center mb-4"><Clock className="w-4 h-4 text-slate-500" />最近足迹</h3>{recentMarkers.length ? <div className="divide-y divide-slate-100">{recentMarkers.map((m, i) => <div key={m.id} className="flex items-center gap-3 py-3 fp-item-in" style={{ ['--i' as string]: i }}><span className="fp-icon-tile text-base">{getCategory(m.icon_type).emoji}</span><div className="flex-1 min-w-0"><p className="text-[13px] font-medium truncate">{m.name}</p><p className="text-xs text-slate-500">{formatLocation(m.province, m.city)}</p></div><span className="text-xs text-slate-500 fp-num shrink-0">{m.visit_date || '未记录日期'}</span></div>)}</div> : <EmptyState title="还没有记录足迹" description="从地图添加你的第一个地点，慢慢积累属于自己的旅行档案。" />}</section>
      </>}
    </div>
    <Dialog open={editor !== null} title={editor === 'profile' ? '编辑资料' : '修改密码'} description={editor === 'profile' ? '设置一个熟悉的名字。' : '使用至少 6 位的新密码保护你的账号。'} onClose={() => setEditor(null)} busy={saving}>
      <form onSubmit={save} className="space-y-4"><FormError>{formError}</FormError><fieldset disabled={saving} className="space-y-4">
        {editor === 'profile' ? <Field label="昵称" required><input className="fp-input" value={username} onChange={e => setUsername(e.target.value)} required minLength={2} maxLength={100} autoComplete="nickname" autoFocus /></Field> : <>
          <Field label="原密码" required><input type="password" className="fp-input" value={oldPw} onChange={e => setOldPw(e.target.value)} required autoComplete="current-password" autoFocus /></Field>
          <Field label="新密码" required><input type="password" className="fp-input" value={newPw} onChange={e => setNewPw(e.target.value)} required minLength={6} maxLength={100} autoComplete="new-password" /></Field>
          <Field label="确认新密码" required><input type="password" className="fp-input" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} required autoComplete="new-password" /></Field>
        </>}
      </fieldset><div className="fp-dialog-footer"><Button disabled={saving} onClick={() => setEditor(null)}>取消</Button><Button type="submit" variant="primary" loading={saving}>{editor === 'profile' ? '保存资料' : '确认修改'}</Button></div></form>
    </Dialog>
  </PageShell>;
}
