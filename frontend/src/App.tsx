import { Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import Toasts from './components/ui/Toasts';
import { useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Profile = lazy(() => import('./pages/Profile'));
const Admin = lazy(() => import('./pages/Admin'));
const ImportExport = lazy(() => import('./pages/ImportExport'));
const Timeline = lazy(() => import('./pages/Timeline'));
const Stats = lazy(() => import('./pages/Stats'));

/** 品牌化的首屏过渡，替代一行「加载中...」，避免刷新时闪白 */
function AppLoader({ hint }: { hint: string }) {
  return (
    <div className="h-screen flex flex-col items-center justify-center gap-4 bg-[#f6f7f9]">
      <div className="w-12 h-12 rounded-xl bg-[var(--fp-brand)] flex items-center justify-center">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z" />
          <path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z" />
          <path d="M16 17h4M4 13h4" />
        </svg>
      </div>
      <div className="text-xs text-slate-500" role="status">{hint}</div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  
  // 还在初始化认证状态时显示加载
  if (loading) {
    return <AppLoader hint="正在加载履痕…" />;
  }
  
  // user 为 null 但 localStorage 中有 token 时，说明刚完成登录、React 状态尚未刷新
  // 短暂等待状态同步，不要立即重定向到 /login
  if (!user) {
    const hasToken = !!localStorage.getItem('token');
    if (hasToken) {
      return <AppLoader hint="正在进入…" />;
    }
    return <Navigate to="/login" replace />;
  }
  
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <AppLoader hint="正在加载…" />;
  if (!user?.is_admin) return <Navigate to="/" />;
  return <>{children}</>;
}

export default function App() {
  return (
    <>
      <Toasts />
      <Suspense fallback={<AppLoader hint="正在加载…" />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/" element={
          <ProtectedRoute><Layout /></ProtectedRoute>
        }>
          <Route index element={<Home />} />
          <Route path="timeline" element={<Timeline />} />
          <Route path="stats" element={<Stats />} />
          <Route path="profile" element={<Profile />} />
          <Route path="import-export" element={<ImportExport />} />
          <Route path="admin" element={<AdminRoute><Admin /></AdminRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      </Suspense>
    </>
  );
}
