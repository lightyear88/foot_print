import { useState, useEffect } from 'react';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Users, Shield, Trash2, Search, RefreshCw } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';

interface UserItem {
  id: number; email: string; username: string; is_admin: boolean;
  is_active: boolean; created_at: string;
}

export default function Admin() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users', { params: { page, page_size: 20, search } });
      setUsers(res.data.items);
      setTotal(res.data.total);
    } catch (err) {
      toast.error('加载失败');
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await api.get('/stats/admin');
      setStats(res.data);
    } catch (err) {
      // not admin
    }
  };

  useEffect(() => { loadUsers(); loadStats(); }, [page]);

  const handleSearch = () => { setPage(1); loadUsers(); };

  const toggleActive = async (user: UserItem) => {
    try {
      await api.put(`/admin/users/${user.id}/toggle-active`);
      toast.success(user.is_active ? '已禁用' : '已启用');
      loadUsers();
    } catch (err: any) { toast.error(err.response?.data?.detail || '操作失败'); }
  };

  const toggleAdmin = async (user: UserItem) => {
    try {
      await api.put(`/admin/users/${user.id}/toggle-admin`);
      toast.success(user.is_admin ? '管理员已取消' : '已设为管理员');
      loadUsers();
    } catch (err: any) { toast.error(err.response?.data?.detail || '操作失败'); }
  };

  const deleteUser = (user: UserItem) => {
    setDeleteTarget(user);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/users/${deleteTarget.id}`);
      toast.success('用户已删除');
      setDeleteTarget(null);
      loadUsers();
    } catch (err: any) { toast.error(err.response?.data?.detail || '删除失败'); }
    finally { setDeleting(false); }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-xl font-bold text-gray-800">系统管理</h1>

      {/* 概览 */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: '总用户', value: stats.total_users, color: 'blue' },
            { label: '活跃用户', value: stats.active_users, color: 'green' },
            { label: '总标记', value: stats.total_markers, color: 'purple' },
            { label: '总照片', value: stats.total_photos, color: 'pink' },
            { label: '总足迹', value: stats.total_regions, color: 'orange' },
          ].map(item => (
            <div key={item.label} className={`bg-${item.color}-50 rounded-xl p-4 text-center border border-${item.color}-100`}>
              <div className={`text-2xl font-bold text-${item.color}-700`}>{item.value}</div>
              <div className={`text-xs text-${item.color}-500 mt-1`}>{item.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* 用户管理 */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-800 flex items-center gap-2">
            <Users className="w-4 h-4" /> 用户管理
          </h2>
          <div className="flex items-center gap-2">
            <input type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="搜索用户..." onKeyDown={e => e.key === 'Enter' && handleSearch()}
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 w-48" />
            <button onClick={handleSearch} className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Search className="w-4 h-4" />
            </button>
            <button onClick={loadUsers} className="p-1.5 hover:bg-gray-100 rounded-lg">
              <RefreshCw className="w-4 h-4 text-gray-400" />
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left">
                <th className="px-4 py-2.5 text-xs font-medium text-gray-500">用户</th>
                <th className="px-4 py-2.5 text-xs font-medium text-gray-500">邮箱</th>
                <th className="px-4 py-2.5 text-xs font-medium text-gray-500">状态</th>
                <th className="px-4 py-2.5 text-xs font-medium text-gray-500">角色</th>
                <th className="px-4 py-2.5 text-xs font-medium text-gray-500">注册时间</th>
                <th className="px-4 py-2.5 text-xs font-medium text-gray-500">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">加载中...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">无数据</td></tr>
              ) : (
                users.map(u => (
                  <tr key={u.id} className="border-t border-gray-50 hover:bg-gray-50/50">
                    <td className="px-4 py-3 font-medium text-gray-800">{u.username}</td>
                    <td className="px-4 py-3 text-gray-500">{u.email}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${u.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                        {u.is_active ? '正常' : '已禁用'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${u.is_admin ? 'bg-purple-50 text-purple-700' : 'bg-gray-100 text-gray-500'}`}>
                        {u.is_admin ? '管理员' : '用户'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString('zh-CN') : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button onClick={() => toggleActive(u)} className="p-1.5 rounded-lg hover:bg-gray-100 text-xs text-gray-500" title={u.is_active ? '禁用' : '启用'}>
                          {u.is_active ? '🚫' : '✅'}
                        </button>
                        <button onClick={() => toggleAdmin(u)} className="p-1.5 rounded-lg hover:bg-gray-100 text-xs text-gray-500" title={u.is_admin ? '取消管理员' : '设为管理员'}>
                          <Shield className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => deleteUser(u)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="删除">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {total > 20 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
            <span className="text-xs text-gray-400">共 {total} 个用户</span>
            <div className="flex gap-1">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1 border border-gray-200 rounded text-xs disabled:opacity-50">上一页</button>
              <button onClick={() => setPage(p => p + 1)} disabled={page * 20 >= total}
                className="px-3 py-1 border border-gray-200 rounded text-xs disabled:opacity-50">下一页</button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除用户"
        message={`确定删除用户「${deleteTarget?.username}」及其所有数据？此操作不可恢复。`}
        confirmLabel="确认删除"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
