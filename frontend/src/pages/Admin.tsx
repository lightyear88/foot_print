import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Users, Shield, Trash2, Search, RefreshCw, Ban, CheckCircle2 } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import PageShell from '../components/PageShell';
import Button from '../components/ui/Button';
import { EmptyState, ErrorState } from '../components/ui/Feedback';
interface UserItem { id: number; email: string; username: string; is_admin: boolean; is_active: boolean; created_at: string; }
interface AdminStats { total_users: number; active_users: number; total_markers: number; total_photos: number; total_regions: number; }
type Action = { type: 'delete' | 'active' | 'admin'; user: UserItem };
export default function Admin() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [working, setWorking] = useState(false);
  const [actionError, setActionError] = useState('');
  const lock = useRef(false);
  const request = useRef(0);
  const loadUsers = useCallback(async () => {
    const id = ++request.current;
    setLoading(true); setError(false);
    try {
      const res = await api.get('/admin/users', { params: { page, page_size: 20, search: query } });
      if (id === request.current) { setUsers(res.data.items || []); setTotal(res.data.total); }
    } catch { if (id === request.current) setError(true); }
    finally { if (id === request.current) setLoading(false); }
  }, [page, query]);
  const loadStats = useCallback(async () => {
    setStatsError(false);
    try { const res = await api.get('/stats/admin'); setStats(res.data); }
    catch { setStatsError(true); }
  }, []);
  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => { loadStats(); }, [loadStats]);
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (page === 1 && query === search.trim()) loadUsers();
    else { setPage(1); setQuery(search.trim()); }
  };
  const confirmAction = async () => {
    if (!action || lock.current) return;
    lock.current = true; setWorking(true); setActionError('');
    try {
      if (action.type === 'delete') await api.delete(`/admin/users/${action.user.id}`);
      else await api.put(`/admin/users/${action.user.id}/toggle-${action.type}`);
      toast.success(action.type === 'delete' ? '用户已删除' : action.type === 'active' ? (action.user.is_active ? '用户已禁用' : '用户已启用') : (action.user.is_admin ? '已取消管理员权限' : '已设为管理员'));
      setAction(null);
      if (action.type === 'delete' && users.length === 1 && page > 1) setPage(p => p - 1);
      else loadUsers();
      loadStats();
    } catch (err: any) { setActionError(err.response?.data?.detail || '操作失败，请重试'); }
    finally { lock.current = false; setWorking(false); }
  };
  const actionTitle = !action ? '' : action.type === 'delete' ? '删除用户' : action.type === 'active' ? (action.user.is_active ? '禁用用户' : '启用用户') : (action.user.is_admin ? '取消管理员权限' : '设置管理员');
  const actionMessage = !action ? '' : action.type === 'delete' ? `将删除「${action.user.username}」及其所有足迹和照片。此操作无法恢复。` : action.type === 'active' ? `确定${action.user.is_active ? '禁用' : '启用'}「${action.user.username}」的账号吗？` : `确定${action.user.is_admin ? '取消' : '授予'}「${action.user.username}」的管理员权限吗？`;
  return <PageShell icon={<Shield className="w-5 h-5" />} title="系统管理" description="查看系统使用情况，管理用户与访问权限" actions={<span className="fp-badge"><Shield className="w-3 h-3" />管理员工作区</span>}>
    <div className="space-y-6">
      {statsError ? <div className="fp-card"><ErrorState title="系统概览加载失败" onRetry={loadStats} /></div> : <div className="grid grid-cols-2 md:grid-cols-5 gap-3">{[
        { label: '总用户', value: stats?.total_users }, { label: '活跃用户', value: stats?.active_users }, { label: '总标记', value: stats?.total_markers }, { label: '总照片', value: stats?.total_photos }, { label: '总足迹', value: stats?.total_regions },
      ].map((item, i) => <div key={item.label} className="fp-card fp-item-in p-4" style={{ ['--i' as string]: i }}><p className="text-xs text-slate-500 mb-4">{item.label}</p>{stats ? <div className="fp-metric">{item.value}</div> : <div className="fp-skeleton w-12 h-8" aria-label="加载中" />}</div>)}</div>}
      <section className="fp-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 border-b border-slate-100">
          <div className="flex items-center gap-2"><Users className="w-4 h-4 text-slate-500" /><h2 className="fp-section-title">用户管理</h2>{!loading && !error && <span className="fp-badge fp-num">{total}</span>}</div>
          <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:w-auto"><div className="relative flex-1 min-w-0"><Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" /><input aria-label="搜索用户" value={search} onChange={e => setSearch(e.target.value)} placeholder="搜索昵称或邮箱" className="fp-input !pl-9 sm:w-52" /></div><Button type="submit" size="sm" disabled={loading}>搜索</Button><Button size="icon" aria-label="刷新用户列表" title="刷新用户列表" onClick={loadUsers} disabled={loading} icon={<RefreshCw className="w-4 h-4" />} /></form>
        </div>
        {error ? <ErrorState title="用户列表加载失败" onRetry={loadUsers} /> : !loading && !users.length ? <EmptyState icon={<Users className="w-5 h-5" />} title={query ? '没有找到匹配的用户' : '暂无用户数据'} description={query ? '尝试其他昵称或邮箱，或清除当前搜索条件。' : '新注册的用户会显示在这里。'} action={query ? <Button size="sm" onClick={() => { setSearch(''); setQuery(''); setPage(1); }}>清除搜索</Button> : undefined} /> : <div className="overflow-x-auto" aria-busy={loading}>
          <table className="w-full text-[13px] whitespace-nowrap"><caption className="sr-only">系统用户列表</caption><thead><tr className="bg-slate-50 text-left">{['用户', '邮箱', '状态', '角色', '注册时间', '操作'].map(label => <th key={label} scope="col" className="px-5 py-3 text-xs font-medium text-slate-500">{label}</th>)}</tr></thead>
            <tbody>{loading ? Array.from({ length: 5 }, (_, i) => <tr key={i} className="border-t border-slate-100">{Array.from({ length: 6 }, (_, j) => <td key={j} className="px-5 py-4"><div className="fp-skeleton h-4 w-16" /></td>)}</tr>) : users.map(u => <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/60 transition-colors">
              <td className="px-5 py-4 font-medium">{u.username}</td><td className="px-5 py-4 text-slate-500">{u.email}</td>
              <td className="px-5 py-4"><span className={`fp-badge ${u.is_active ? '!bg-emerald-50 !text-emerald-700' : '!bg-red-50 !text-red-700'}`}><span className={`w-1 h-1 rounded-full ${u.is_active ? 'bg-emerald-500' : 'bg-red-500'}`} />{u.is_active ? '正常' : '已禁用'}</span></td>
              <td className="px-5 py-4"><span className={`fp-badge ${u.is_admin ? '!bg-indigo-50 !text-indigo-700' : ''}`}>{u.is_admin ? '管理员' : '用户'}</span></td>
              <td className="px-5 py-4 text-slate-500 text-xs fp-num">{u.created_at ? new Date(u.created_at).toLocaleDateString('zh-CN') : '—'}</td>
              <td className="px-5 py-3"><div className="flex gap-1"><Button size="icon" variant="ghost" disabled={working} onClick={() => setAction({ type: 'active', user: u })} aria-label={`${u.is_active ? '禁用' : '启用'} ${u.username}`} title={u.is_active ? '禁用' : '启用'} icon={u.is_active ? <Ban className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />} /><Button size="icon" variant="ghost" disabled={working} onClick={() => setAction({ type: 'admin', user: u })} aria-label={`${u.is_admin ? '取消管理员' : '设为管理员'} ${u.username}`} title={u.is_admin ? '取消管理员' : '设为管理员'} icon={<Shield className="w-4 h-4" />} /><Button size="icon" variant="ghost" className="!text-red-600 hover:!bg-red-50" disabled={working} onClick={() => setAction({ type: 'delete', user: u })} aria-label={`删除 ${u.username}`} title="删除" icon={<Trash2 className="w-4 h-4" />} /></div></td>
            </tr>)}</tbody>
          </table>{loading && <span role="status" className="sr-only">正在加载用户列表…</span>}
        </div>}
        {!error && <div className="flex items-center justify-between px-5 py-4 border-t border-slate-100"><span className="text-xs text-slate-500 fp-num">共 {total} 个用户 · 第 {page} / {Math.max(1, Math.ceil(total / 20))} 页</span><div className="flex gap-2"><Button size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1 || loading}>上一页</Button><Button size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= total || loading}>下一页</Button></div></div>}
      </section>
    </div>
    <ConfirmDialog open={!!action} title={actionTitle} message={actionMessage} confirmLabel={actionTitle} variant={action?.type === 'delete' ? 'danger' : 'warning'} loading={working} error={actionError} onConfirm={confirmAction} onCancel={() => { setAction(null); setActionError(''); }} />
  </PageShell>;
}
