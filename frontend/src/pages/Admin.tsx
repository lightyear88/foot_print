import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Users, Shield, Trash2, Search, RefreshCw, Ban, CheckCircle2, UserPlus, ArrowRightLeft, AlertTriangle, Copy, MoveRight } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import PageShell from '../components/PageShell';
import Button from '../components/ui/Button';
import Dialog from '../components/ui/Dialog';
import Field, { FormError } from '../components/ui/Field';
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

  // 新建用户
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ email: '', username: '', password: '', isAdmin: false });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const createLock = useRef(false);

  // 数据转移（把源账号的足迹交给目标账号）
  const [transferTarget, setTransferTarget] = useState<UserItem | null>(null);
  const [transferUsers, setTransferUsers] = useState<UserItem[]>([]);
  const [transferSource, setTransferSource] = useState('');
  const [transferMode, setTransferMode] = useState<'copy' | 'move'>('copy');
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferWorking, setTransferWorking] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [transferResult, setTransferResult] = useState('');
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

  const openCreate = () => {
    setCreateForm({ email: '', username: '', password: '', isAdmin: false });
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createLock.current) return;
    createLock.current = true; setCreating(true); setCreateError('');
    try {
      const res = await api.post('/admin/users', {
        email: createForm.email.trim(),
        username: createForm.username.trim(),
        password: createForm.password,
        is_admin: createForm.isAdmin,
      });
      toast.success(`已创建账号「${res.data.username}」`);
      setCreateOpen(false);
      loadUsers(); loadStats();
    } catch (err: any) {
      setCreateError(err.response?.data?.detail || '创建失败，请重试');
    } finally { createLock.current = false; setCreating(false); }
  };

  const openTransfer = async (target: UserItem) => {
    setTransferTarget(target); setTransferUsers([]); setTransferSource(''); setTransferMode('copy');
    setTransferError(''); setTransferResult(''); setTransferLoading(true);
    try {
      const res = await api.get('/admin/users', { params: { page: 1, page_size: 200 } });
      const all: UserItem[] = res.data.items || [];
      const others = all.filter(u => u.id !== target.id);
      setTransferUsers(others);
      setTransferSource(others[0] ? String(others[0].id) : '');
    } catch {
      setTransferError('无法加载账号列表，请关闭后重试');
    } finally { setTransferLoading(false); }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget || !transferSource || transferWorking) return;
    setTransferWorking(true); setTransferError('');
    try {
      const res = await api.post(`/admin/users/${transferTarget.id}/transfer-data`, {
        source_user_id: Number(transferSource),
        mode: transferMode,
      });
      const message = transferMode === 'move'
        ? `已转移 ${res.data.markers} 条足迹、${res.data.regions} 个行政区`
        : `已导入 ${res.data.markers} 条足迹、${res.data.regions} 个行政区、${res.data.photos} 张照片`;
      setTransferResult(message);
      toast.success(message);
      loadUsers(); loadStats();
    } catch (err: any) {
      setTransferError(err.response?.data?.detail || '转移失败，请重试');
    } finally { setTransferWorking(false); }
  };

  const actionTitle = !action ? '' : action.type === 'delete' ? '删除用户' : action.type === 'active' ? (action.user.is_active ? '禁用用户' : '启用用户') : (action.user.is_admin ? '取消管理员权限' : '设置管理员');
  const actionMessage = !action ? '' : action.type === 'delete' ? `将删除「${action.user.username}」及其所有足迹和照片。此操作无法恢复。` : action.type === 'active' ? `确定${action.user.is_active ? '禁用' : '启用'}「${action.user.username}」的账号吗？` : `确定${action.user.is_admin ? '取消' : '授予'}「${action.user.username}」的管理员权限吗？`;
  return <PageShell icon={<Shield className="w-5 h-5" />} title="系统管理" description="查看系统使用情况，管理用户与访问权限" actions={<span className="fp-badge"><Shield className="w-3 h-3" />管理员工作区</span>}>
    <div className="space-y-6">
      {statsError ? <div className="fp-card"><ErrorState title="系统概览加载失败" onRetry={loadStats} /></div> : <div className="grid grid-cols-2 md:grid-cols-5 gap-3">{[
        { label: '总用户', value: stats?.total_users }, { label: '活跃用户', value: stats?.active_users }, { label: '总标记', value: stats?.total_markers }, { label: '总照片', value: stats?.total_photos }, { label: '覆盖行政区', value: stats?.total_regions },
      ].map((item, i) => <div key={item.label} className="fp-card fp-item-in p-4" style={{ ['--i' as string]: i }}><p className="text-xs text-slate-500 mb-4">{item.label}</p>{stats ? <div className="fp-metric">{item.value}</div> : <div className="fp-skeleton w-12 h-8" aria-label="加载中" />}</div>)}</div>}
      <section className="fp-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 border-b border-slate-100">
          <div className="flex items-center gap-2"><Users className="w-4 h-4 text-slate-500" /><h2 className="fp-section-title">用户管理</h2>{!loading && !error && <span className="fp-badge fp-num">{total}</span>}</div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button size="sm" icon={<UserPlus className="w-4 h-4" />} onClick={openCreate} disabled={loading}>新建用户</Button>
            <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 min-w-0 sm:flex-none"><div className="relative flex-1 min-w-0"><Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" /><input aria-label="搜索用户" value={search} onChange={e => setSearch(e.target.value)} placeholder="搜索昵称或邮箱" className="fp-input !pl-9 sm:w-52" /></div><Button type="submit" size="sm" disabled={loading}>搜索</Button><Button size="icon" aria-label="刷新用户列表" title="刷新用户列表" onClick={loadUsers} disabled={loading} icon={<RefreshCw className="w-4 h-4" />} /></form>
          </div>
        </div>
        {error ? <ErrorState title="用户列表加载失败" onRetry={loadUsers} /> : !loading && !users.length ? <EmptyState icon={<Users className="w-5 h-5" />} title={query ? '没有找到匹配的用户' : '暂无用户数据'} description={query ? '尝试其他昵称或邮箱，或清除当前搜索条件。' : '新注册的用户会显示在这里。'} action={query ? <Button size="sm" onClick={() => { setSearch(''); setQuery(''); setPage(1); }}>清除搜索</Button> : undefined} /> : <div className="overflow-x-auto" aria-busy={loading}>
          <table className="w-full text-[13px] whitespace-nowrap"><caption className="sr-only">系统用户列表</caption><thead><tr className="bg-slate-50 text-left">{['用户', '邮箱', '状态', '角色', '注册时间', '操作'].map(label => <th key={label} scope="col" className="px-5 py-3 text-xs font-medium text-slate-500">{label}</th>)}</tr></thead>
            <tbody>{loading ? Array.from({ length: 5 }, (_, i) => <tr key={i} className="border-t border-slate-100">{Array.from({ length: 6 }, (_, j) => <td key={j} className="px-5 py-4"><div className="fp-skeleton h-4 w-16" /></td>)}</tr>) : users.map(u => <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/60 transition-colors">
              <td className="px-5 py-4 font-medium">{u.username}</td><td className="px-5 py-4 text-slate-500">{u.email}</td>
              <td className="px-5 py-4"><span className={`fp-badge ${u.is_active ? '!bg-emerald-50 !text-emerald-700' : '!bg-red-50 !text-red-700'}`}><span className={`w-1 h-1 rounded-full ${u.is_active ? 'bg-emerald-500' : 'bg-red-500'}`} />{u.is_active ? '正常' : '已禁用'}</span></td>
              <td className="px-5 py-4"><span className={`fp-badge ${u.is_admin ? '!bg-indigo-50 !text-indigo-700' : ''}`}>{u.is_admin ? '管理员' : '用户'}</span></td>
              <td className="px-5 py-4 text-slate-500 text-xs fp-num">{u.created_at ? new Date(u.created_at).toLocaleDateString('zh-CN') : '—'}</td>
              <td className="px-5 py-3"><div className="flex gap-1"><Button size="icon" variant="ghost" disabled={working} onClick={() => setAction({ type: 'active', user: u })} aria-label={`${u.is_active ? '禁用' : '启用'} ${u.username}`} title={u.is_active ? '禁用' : '启用'} icon={u.is_active ? <Ban className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />} /><Button size="icon" variant="ghost" disabled={working} onClick={() => setAction({ type: 'admin', user: u })} aria-label={`${u.is_admin ? '取消管理员' : '设为管理员'} ${u.username}`} title={u.is_admin ? '取消管理员' : '设为管理员'} icon={<Shield className="w-4 h-4" />} /><Button size="icon" variant="ghost" disabled={working} onClick={() => openTransfer(u)} aria-label={`导入或转移足迹给 ${u.username}`} title="导入 / 转移足迹" icon={<ArrowRightLeft className="w-4 h-4" />} /><Button size="icon" variant="ghost" className="!text-red-600 hover:!bg-red-50" disabled={working} onClick={() => setAction({ type: 'delete', user: u })} aria-label={`删除 ${u.username}`} title="删除" icon={<Trash2 className="w-4 h-4" />} /></div></td>
            </tr>)}</tbody>
          </table>{loading && <span role="status" className="sr-only">正在加载用户列表…</span>}
        </div>}
        {!error && <div className="flex items-center justify-between px-5 py-4 border-t border-slate-100"><span className="text-xs text-slate-500 fp-num">共 {total} 个用户 · 第 {page} / {Math.max(1, Math.ceil(total / 20))} 页</span><div className="flex gap-2"><Button size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1 || loading}>上一页</Button><Button size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= total || loading}>下一页</Button></div></div>}
      </section>
    </div>
    <ConfirmDialog open={!!action} title={actionTitle} message={actionMessage} confirmLabel={actionTitle} variant={action?.type === 'delete' ? 'danger' : 'warning'} loading={working} error={actionError} onConfirm={confirmAction} onCancel={() => { setAction(null); setActionError(''); }} />

    <Dialog open={createOpen} title="新建用户" description="创建后可用邮箱和初始密码直接登录。" busy={creating}
      onClose={() => { if (!creating) { setCreateOpen(false); setCreateError(''); } }}>
      <form onSubmit={handleCreate} className="space-y-3.5" aria-busy={creating}>
        <FormError>{createError}</FormError>
        <fieldset disabled={creating} className="space-y-3.5">
          <Field label="邮箱" required><input type="email" required className="fp-input" placeholder="name@example.com" value={createForm.email} onChange={e => setCreateForm({ ...createForm, email: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="昵称" required><input required minLength={2} maxLength={100} className="fp-input" placeholder="怎么称呼" value={createForm.username} onChange={e => setCreateForm({ ...createForm, username: e.target.value })} /></Field>
            <Field label="初始密码" required><input type="password" required minLength={6} maxLength={100} className="fp-input" placeholder="至少 6 位" value={createForm.password} onChange={e => setCreateForm({ ...createForm, password: e.target.value })} /></Field>
          </div>
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50 transition-colors">
            <input type="checkbox" className="mt-0.5 accent-indigo-600" checked={createForm.isAdmin} onChange={e => setCreateForm({ ...createForm, isAdmin: e.target.checked })} />
            <span className="text-[13px] text-slate-700"><span className="font-medium">设为管理员</span><span className="block text-xs text-slate-500 mt-0.5">可管理用户、查看系统配置与操作日志。</span></span>
          </label>
        </fieldset>
        <div className="fp-dialog-footer">
          <Button onClick={() => { setCreateOpen(false); setCreateError(''); }} disabled={creating}>取消</Button>
          <Button type="submit" variant="primary" loading={creating}>创建账号</Button>
        </div>
      </form>
    </Dialog>

    <Dialog open={!!transferTarget} title="导入 / 转移足迹"
      description={transferTarget ? `把源账号的数据交给「${transferTarget.username}」` : undefined} busy={transferWorking}
      onClose={() => { if (!transferWorking) { setTransferTarget(null); setTransferResult(''); setTransferError(''); } }}>
      <form onSubmit={handleTransfer} className="space-y-3.5" aria-busy={transferWorking}>
        <FormError>{transferError}</FormError>
        {transferLoading ? <div className="fp-skeleton h-10 w-full" aria-label="加载账号" /> : transferUsers.length === 0 ? (
          <p className="fp-hint !mt-0">没有其它账号可作为来源。先「新建用户」，再把当前账号的足迹转过去。</p>
        ) : (
          <>
            <div>
              <label className="fp-label" htmlFor="transfer-source">源账号</label>
              <select id="transfer-source" className="fp-input" value={transferSource} onChange={e => setTransferSource(e.target.value)} disabled={transferWorking || !!transferResult}>
                {transferUsers.map(u => <option key={u.id} value={u.id}>{u.username} · {u.email}</option>)}
              </select>
            </div>
            <div>
              <span className="fp-label">处理方式</span>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="处理方式">
                {([
                  { key: 'copy', icon: <Copy className="w-4 h-4" />, title: '复制一份', desc: '源账号数据保留' },
                  { key: 'move', icon: <MoveRight className="w-4 h-4" />, title: '整体转移', desc: '源账号不再拥有' },
                ] as const).map(opt => (
                  <button key={opt.key} type="button" role="radio" aria-checked={transferMode === opt.key}
                    disabled={transferWorking || !!transferResult} onClick={() => setTransferMode(opt.key)}
                    className={`flex items-start gap-2 rounded-lg border p-2.5 text-left transition-colors ${transferMode === opt.key ? 'border-indigo-400 bg-indigo-50/70 text-indigo-700' : 'border-slate-200 hover:bg-slate-50 text-slate-600'}`}>
                    <span className="mt-0.5">{opt.icon}</span>
                    <span className="text-[12px] leading-tight"><span className="block font-medium">{opt.title}</span><span className={`block mt-0.5 text-[11px] ${transferMode === opt.key ? 'text-indigo-500' : 'text-slate-400'}`}>{opt.desc}</span></span>
                  </button>
                ))}
              </div>
            </div>
            <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-amber-700 bg-amber-50 border border-amber-100 rounded-lg p-3">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
              <span>{transferMode === 'copy'
                ? '会把源账号的全部足迹、照片和行政区复制一份到目标账号；源账号数据保持不变，两边删除照片互不影响。'
                : '会把源账号的全部足迹与行政区改挂到目标账号，照片跟随足迹一起移动；源账号将不再拥有它们。'}</span>
            </p>
          </>
        )}
        {transferResult && <div className="fp-alert fp-alert-success">{transferResult}</div>}
        <div className="fp-dialog-footer">
          <Button onClick={() => { setTransferTarget(null); setTransferResult(''); setTransferError(''); }} disabled={transferWorking}>{transferResult ? '完成' : '取消'}</Button>
          <Button type="submit" variant="primary" loading={transferWorking} disabled={!transferSource || transferLoading || !!transferResult}>
            {transferMode === 'copy' ? '确认导入' : '确认转移'}
          </Button>
        </div>
      </form>
    </Dialog>
  </PageShell>;
}
