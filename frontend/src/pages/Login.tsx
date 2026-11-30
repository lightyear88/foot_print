import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Mail, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthShell, { AuthField, authInputClass, authSubmitClass } from '../components/AuthShell';
import { FormError } from '../components/ui/Field';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { user, login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate('/');
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      toast.success('登录成功');
      // 不在这里 navigate，由 useEffect 监听 user 变化后自动跳转
    } catch (err: any) {
      setError(err.response?.data?.detail || '暂时无法登录，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="欢迎回来"
      subtitle="登录后继续记录你的旅程"
      footer={
        <>
          还没有账号？
          <Link to="/register" className="text-indigo-600 hover:text-indigo-700 font-medium ml-1">
            立即注册
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>
        <FormError>{error}</FormError>
        <AuthField label="邮箱" icon={<Mail className="w-[18px] h-[18px]" />}>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            disabled={loading}
            className={authInputClass}
          />
        </AuthField>

        <AuthField label="密码" icon={<Lock className="w-[18px] h-[18px]" />}>
          <input
            type={showPw ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="请输入密码"
            autoComplete="current-password"
            disabled={loading}
            className={authInputClass}
          />
          <button
            type="button"
            onClick={() => setShowPw(!showPw)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            title={showPw ? '隐藏密码' : '显示密码'}
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </AuthField>

        <button type="submit" disabled={loading} aria-busy={loading} className={`${authSubmitClass} mt-2`}>
          {loading ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> 登录中…
            </span>
          ) : (
            '登录'
          )}
        </button>
      </form>

      <div className="mt-6 flex items-center gap-3">
        <div className="flex-1 h-px bg-slate-100" />
        <span className="text-[11px] text-slate-300">演示账号</span>
        <div className="flex-1 h-px bg-slate-100" />
      </div>
      <button
        type="button"
        disabled={loading}
        onClick={() => { setEmail('admin@footprint.com'); setPassword('admin123'); }}
        className="fp-press mt-3 w-full py-2.5 rounded-lg text-xs text-slate-500 bg-slate-50 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
      >
        点击填入 admin@footprint.com / admin123
      </button>
    </AuthShell>
  );
}
