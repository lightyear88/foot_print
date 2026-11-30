import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Mail, Lock, User, Eye, EyeOff, Loader2, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthShell, { AuthField, authInputClass, authSubmitClass } from '../components/AuthShell';
import { FormError } from '../components/ui/Field';

export default function Register() {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { user, register } = useAuth();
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
    if (password !== confirmPw) {
      setError('两次输入的密码不一致');
      return;
    }
    setLoading(true);
    try {
      await register(email, username, password);
      toast.success('注册成功');
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.detail || '暂时无法注册，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  // 前端即时校验，减少一次无谓的提交往返
  const rules = [
    { label: '至少 6 位', ok: password.length >= 6 },
    { label: '两次一致', ok: password.length > 0 && password === confirmPw },
  ];

  return (
    <AuthShell
      title="创建账号"
      subtitle="用邮箱注册，开始记录你的履痕"
      footer={
        <>
          已有账号？
          <Link to="/login" className="text-indigo-600 hover:text-indigo-700 font-medium ml-1">
            立即登录
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>
        <FormError>{error}</FormError>
        <fieldset disabled={loading} className="space-y-4">
        <AuthField label="昵称" icon={<User className="w-[18px] h-[18px]" />}>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="怎么称呼你"
            autoComplete="nickname"
            className={authInputClass}
          />
        </AuthField>

        <AuthField label="邮箱" icon={<Mail className="w-[18px] h-[18px]" />}>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className={authInputClass}
          />
        </AuthField>

        <AuthField label="密码" icon={<Lock className="w-[18px] h-[18px]" />}>
          <input
            type={showPw ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="至少 6 位"
            autoComplete="new-password"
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

        <AuthField label="确认密码" icon={<Lock className="w-[18px] h-[18px]" />}>
          <input
            type={showPw ? 'text' : 'password'}
            required
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="再次输入密码"
            autoComplete="new-password"
            className={authInputClass}
          />
        </AuthField>

        {/* 密码规则即时反馈 */}
          <div className={`flex gap-4 min-h-[18px] ${password.length ? '' : 'invisible'}`} aria-live="polite">
            {rules.map(r => (
              <span
                key={r.label}
                className={`inline-flex items-center gap-1 text-[11px] transition-colors ${
                  r.ok ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                <Check className="w-3 h-3" /> {r.label}
              </span>
            ))}
          </div>
        </fieldset>

        <button type="submit" disabled={loading} aria-busy={loading} className={`${authSubmitClass} mt-2`}>
          {loading ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> 注册中…
            </span>
          ) : (
            '注册'
          )}
        </button>
      </form>
    </AuthShell>
  );
}
