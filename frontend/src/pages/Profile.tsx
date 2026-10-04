import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import toast from 'react-hot-toast';
import ReactECharts from 'echarts-for-react';
import { Edit3, MapPin, Camera, Clock, TrendingUp, Award, Calendar } from 'lucide-react';
import { getCategory, trimCity, trimProvince, formatLocation } from '../lib/categories';

interface Stats {
  province_count: number;
  city_count: number;
  district_count: number;
  marker_count: number;
  photo_count: number;
  by_region: { name: string; value: number }[];
  by_year: { name: string; value: number }[];
  by_tag: { name: string; value: number }[];
}

interface MarkerItem {
  id: number;
  name: string;
  icon_type: string;
  visit_date: string;
  province: string;
  city: string;
}

const COLORS = ['#6366f1', '#f59e0b', '#10b981', '#3b82f6', '#f43f5e', '#8b5cf6', '#0ea5e9', '#84cc16', '#ec4899', '#06b6d4'];

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [markers, setMarkers] = useState<MarkerItem[]>([]);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showChangePw, setShowChangePw] = useState(false);
  const [username, setUsername] = useState(user?.username || '');
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  useEffect(() => {
    api.get('/stats').then(res => setStats(res.data)).catch(console.error);
    api.get('/markers').then(res => setMarkers(res.data.items || [])).catch(console.error);
  }, []);

  const handleUpdateProfile = async () => {
    try {
      const res = await api.put('/auth/me', { username });
      updateUser(res.data);
      toast.success('资料已更新');
      setShowEditProfile(false);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || '更新失败');
    }
  };

  const handleChangePw = async () => {
    if (newPw !== confirmPw) { toast.error('新密码不一致'); return; }
    try {
      await api.put('/auth/me/password', { old_password: oldPw, new_password: newPw });
      toast.success('密码已修改');
      setShowChangePw(false);
      setOldPw(''); setNewPw(''); setConfirmPw('');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || '修改失败');
    }
  };

  // 图标类型分布
  const iconDist = stats?.by_tag?.length ? null : null; // by_tag no longer relevant; compute from markers
  const iconCounts: Record<string, number> = {};
  markers.forEach(m => {
    iconCounts[m.icon_type] = (iconCounts[m.icon_type] || 0) + 1;
  });
  const iconEntries = Object.entries(iconCounts).sort(([, a], [, b]) => b - a);
  const iconDistOption = iconEntries.length > 0 ? {
    tooltip: { trigger: 'item', backgroundColor: 'rgba(255,255,255,0.95)', borderColor: '#e5e7eb', textStyle: { fontSize: 12 } },
    series: [{
      type: 'pie', radius: ['45%', '72%'], center: ['50%', '50%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 3 },
      label: { show: true, position: 'outside', formatter: '{b}\n{d}%', fontSize: 10, color: '#6b7280' },
      labelLine: { length: 15, length2: 10, lineStyle: { color: '#d1d5db' } },
      data: iconEntries.map(([key, value], i) => ({
        name: `${getCategory(key).emoji} ${getCategory(key).label}`,
        value, itemStyle: { color: getCategory(key).color || COLORS[i % COLORS.length] },
      })),
    }],
  } : null;

  // 年度趋势
  const yearBarOption = stats?.by_year?.length ? {
    tooltip: { trigger: 'axis', backgroundColor: 'rgba(255,255,255,0.95)', borderColor: '#e5e7eb', textStyle: { fontSize: 12 } },
    grid: { left: 10, right: 20, top: 10, bottom: 25 },
    xAxis: { type: 'category', data: stats.by_year.map(y => y.name), axisLine: { lineStyle: { color: '#e5e7eb' } }, axisTick: { show: false }, axisLabel: { fontSize: 11, color: '#9ca3af' } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f3f4f6', type: 'dashed' } }, axisLabel: { fontSize: 10, color: '#9ca3af' } },
    series: [{
      data: stats.by_year.map(y => ({ value: y.value, itemStyle: { borderRadius: [6, 6, 0, 0], color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: '#818cf8' }, { offset: 1, color: '#6366f1' }] } } })),
      type: 'bar', barWidth: 22,
    }],
  } : null;

  // 最近足迹
  const recentMarkers = [...markers]
    .sort((a, b) => (b.visit_date || '').localeCompare(a.visit_date || ''))
    .slice(0, 6);

  // 省份列表
  const provinces = [...new Set(markers.map(m => m.province).filter(Boolean))];
  const cities = [...new Set(markers.map(m => m.city).filter(Boolean))];

  // 成就
  const achievements = [
    { icon: '🗺️', label: '探索者', desc: `${provinces.length} 个省份`, unlocked: provinces.length >= 1 },
    { icon: '🏙️', label: '城市猎人', desc: `${cities.length} 个城市`, unlocked: cities.length >= 5 },
    { icon: '📸', label: '摄影达人', desc: `${stats?.photo_count || 0} 张照片`, unlocked: (stats?.photo_count || 0) >= 10 },
    { icon: '⭐', label: '足迹收集', desc: `${stats?.marker_count || 0} 个标记`, unlocked: (stats?.marker_count || 0) >= 20 },
  ];

  const statCards = [
    { label: '省份', value: stats?.province_count || 0, icon: <MapPin className="w-4 h-4" />, bg: 'bg-indigo-50', text: 'text-indigo-700', iconColor: 'text-indigo-500' },
    { label: '城市', value: stats?.city_count || 0, icon: <MapPin className="w-4 h-4" />, bg: 'bg-amber-50', text: 'text-amber-700', iconColor: 'text-amber-500' },
    { label: '标记点', value: stats?.marker_count || 0, icon: <MapPin className="w-4 h-4" />, bg: 'bg-emerald-50', text: 'text-emerald-700', iconColor: 'text-emerald-500' },
    { label: '照片', value: stats?.photo_count || 0, icon: <Camera className="w-4 h-4" />, bg: 'bg-pink-50', text: 'text-pink-700', iconColor: 'text-pink-500' },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* 用户信息卡片 */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-400 to-indigo-600 flex items-center justify-center text-white text-2xl font-bold shadow-lg shadow-blue-200">
            {user?.username?.[0]?.toUpperCase() || 'U'}
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-800">{user?.username}</h2>
            <p className="text-sm text-gray-500">{user?.email}</p>
            <p className="text-xs text-gray-400 mt-1">注册于 {user?.created_at ? new Date(user.created_at).toLocaleDateString('zh-CN') : '-'}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => { setUsername(user?.username || ''); setShowEditProfile(true); }}
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs text-gray-600 hover:bg-gray-50 flex items-center gap-1">
              <Edit3 className="w-3 h-3" /> 编辑资料
            </button>
            <button onClick={() => setShowChangePw(true)}
              className="px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs hover:bg-blue-100">
              修改密码
            </button>
          </div>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {statCards.map(card => (
          <div key={card.label} className={`${card.bg} rounded-2xl p-4 border border-gray-100`}>
            <div className={`flex items-center gap-1.5 mb-1.5 ${card.iconColor}`}>
              {card.icon}
              <span className="text-xs font-medium">{card.label}</span>
            </div>
            <div className={`text-2xl font-bold ${card.text}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* 成就徽章 */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-3">
          <Award className="w-4 h-4 text-amber-500" /> 旅行成就
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {achievements.map(ach => (
            <div key={ach.label} className={`rounded-xl p-3 text-center border transition-all ${
              ach.unlocked ? 'bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200' : 'bg-gray-50 border-gray-100 opacity-60'
            }`}>
              <div className="text-2xl mb-1">{ach.unlocked ? ach.icon : '🔒'}</div>
              <div className={`text-xs font-semibold ${ach.unlocked ? 'text-amber-700' : 'text-gray-400'}`}>{ach.label}</div>
              <div className={`text-[10px] mt-0.5 ${ach.unlocked ? 'text-amber-500' : 'text-gray-300'}`}>{ach.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 省份/城市标签云 */}
      {(provinces.length > 0 || cities.length > 0) && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-3">
            <TrendingUp className="w-4 h-4 text-blue-500" /> 足迹分布
          </h3>
          {provinces.length > 0 && (
            <div className="mb-3">
              <p className="text-xs text-gray-400 mb-1.5">省份</p>
              <div className="flex flex-wrap gap-1.5">
                {provinces.map(p => (
                <span key={p} className="px-2.5 py-1 rounded-lg bg-indigo-50 text-[11px] text-indigo-600 font-medium">
                  {trimProvince(p)}
                </span>
                ))}
              </div>
            </div>
          )}
          {cities.length > 0 && (
            <div>
              <p className="text-xs text-gray-400 mb-1.5">城市</p>
              <div className="flex flex-wrap gap-1.5">
                {cities.slice(0, 20).map(c => (
                  <span key={c} className="px-2.5 py-1 rounded-lg bg-amber-50 text-[11px] text-amber-600 font-medium">
                    {trimCity(c)}
                  </span>
                ))}
                {cities.length > 20 && <span className="px-2.5 py-1 rounded-lg bg-gray-50 text-[11px] text-gray-400">+{cities.length - 20}</span>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 图表区 */}
      <div className="grid md:grid-cols-2 gap-4">
        {iconDistOption && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">类型分布</h3>
            <ReactECharts option={iconDistOption} style={{ height: 220 }} />
          </div>
        )}
        {yearBarOption && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">年度探索趋势</h3>
            <ReactECharts option={yearBarOption} style={{ height: 220 }} />
          </div>
        )}
      </div>

      {/* 最近足迹 */}
      {recentMarkers.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-3">
            <Clock className="w-4 h-4 text-blue-500" /> 最近足迹
          </h3>
          <div className="space-y-2">
            {recentMarkers.map(m => (
              <div key={m.id} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                <span className="text-xl">{getCategory(m.icon_type).emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-700 truncate">{m.name}</p>
                  <p className="text-xs text-gray-400">{formatLocation(m.province, m.city)}</p>
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-400 flex-shrink-0">
                  <Calendar className="w-3 h-3" />
                  {m.visit_date || '未记录'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 编辑资料弹窗 */}
      {showEditProfile && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm">
            <h3 className="font-semibold text-gray-800 mb-4">编辑资料</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">昵称</label>
                <input type="text" value={username} onChange={e => setUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowEditProfile(false)} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm text-gray-600">取消</button>
                <button onClick={handleUpdateProfile} className="flex-1 py-2 bg-blue-500 text-white rounded-lg text-sm">保存</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 修改密码弹窗 */}
      {showChangePw && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm">
            <h3 className="font-semibold text-gray-800 mb-4">修改密码</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">原密码</label>
                <input type="password" value={oldPw} onChange={e => setOldPw(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">新密码</label>
                <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">确认新密码</label>
                <input type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowChangePw(false)} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm text-gray-600">取消</button>
                <button onClick={handleChangePw} className="flex-1 py-2 bg-blue-500 text-white rounded-lg text-sm">确认</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
