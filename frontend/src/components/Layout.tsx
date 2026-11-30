import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import ConfirmDialog from './ConfirmDialog';
import { useCollapseState } from '../hooks/useCollapseState';
import { DOCK_X } from '../lib/dock';
import {
  Map, User, Settings, Upload, Menu, LogOut, Footprints,
  PanelLeftClose, PanelLeftOpen, Clock, BarChart3,
} from 'lucide-react';

interface NavItem {
  to: string;
  icon: typeof Map;
  label: string;
  adminOnly?: boolean;
}

/** 按「看 / 管」分组，条目变多之后仍然一眼能扫到目标 */
const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: '足迹',
    items: [
      { to: '/', icon: Map, label: '足迹地图' },
      { to: '/timeline', icon: Clock, label: '时间轴' },
      { to: '/stats', icon: BarChart3, label: '足迹统计' },
    ],
  },
  {
    title: '我的',
    items: [
      { to: '/profile', icon: User, label: '个人中心' },
      { to: '/import-export', icon: Upload, label: '导入导出' },
      { to: '/admin', icon: Settings, label: '系统管理', adminOnly: true },
    ],
  },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useCollapseState('sidebar');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const mobilePanel = useRef<HTMLElement>(null);
  const mainPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      if (mobilePanel.current) mobilePanel.current.inert = desktop.matches ? sidebarCollapsed : !sidebarOpen;
      if (mainPanel.current) mainPanel.current.inert = !desktop.matches && sidebarOpen;
    };
    sync();
    desktop.addEventListener('change', sync);
    return () => { desktop.removeEventListener('change', sync); if (mainPanel.current) mainPanel.current.inert = false; };
  }, [sidebarCollapsed, sidebarOpen]);
  useEffect(() => {
    if (!sidebarOpen) return;
    const trigger = document.activeElement as HTMLElement | null;
    const panel = mobilePanel.current;
    panel?.querySelector<HTMLElement>('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
      if (e.key === 'Tab' && panel) {
        const items = Array.from(panel.querySelectorAll<HTMLElement>('a, button')).filter(el => el.getClientRects().length > 0);
        if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items[items.length - 1]?.focus(); }
        else if (!e.shiftKey && document.activeElement === items[items.length - 1]) { e.preventDefault(); items[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); trigger?.focus(); };
  }, [sidebarOpen]);

  const confirmLogout = () => { logout(); navigate('/login'); };

  return (
    <div className="flex h-[100dvh] bg-[var(--fp-bg)] overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-slate-900/30 z-[1400] lg:hidden animate-fade-in" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        ref={mobilePanel}
        aria-label="主导航"
        id="main-navigation"
        className={`
          fp-sidebar fp-sidebar-motion fixed lg:static inset-y-0 left-0 z-[1500]
          w-64 border-r border-slate-200/80 flex flex-col shrink-0
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0 invisible lg:visible'}
          ${sidebarCollapsed ? 'lg:opacity-0 lg:w-0 lg:min-w-0 lg:overflow-hidden lg:border-0 lg:pointer-events-none' : ''}
        `}
      >
        {/* Logo + collapse button */}
        <div className="px-5 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--fp-text)] flex items-center justify-center flex-shrink-0">
              <Footprints className="w-[22px] h-[22px] text-white" />
            </div>
            <div>
              <h1 className="font-semibold text-slate-800 text-[17px] leading-tight tracking-tight">履痕</h1>
              <p className="text-[11px] text-slate-400 tracking-wide">TrailMark</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarCollapsed(true)}
            className="hidden lg:flex fp-press p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
            title="收起侧边栏"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 overflow-y-auto">
          {NAV_GROUPS.map(group => {
            const items = group.items.filter(i => !i.adminOnly || user?.is_admin);
            if (items.length === 0) return null;
            return (
              <div key={group.title} className="mb-5">
                <div className="px-4 pb-2 text-[11px] font-medium text-slate-500">
                  {group.title}
                </div>
                <div className="space-y-0.5">
                  {items.map(item => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `fp-nav-link relative flex items-center gap-3 px-4 py-2.5 rounded-lg text-[13px] font-medium ${
                          isActive
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {/* 左侧活动指示条：比纯底色更明确地标出当前页 */}
                          <span
                            className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-indigo-500 transition-all duration-200 ${
                              isActive ? 'h-5 opacity-100' : 'h-0 opacity-0'
                            }`}
                          />
                          <item.icon className="w-[17px] h-[17px]" />
                          {item.label}
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* User */}
        <div className="p-3 border-t border-slate-100">
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-slate-50 transition-colors">
            <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 text-sm font-semibold flex-shrink-0">
              {user?.username?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-700 truncate leading-tight">{user?.username}</p>
              <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="fp-press flex items-center gap-2 w-full px-4 py-2 mt-1 text-sm text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl"
          >
            <LogOut className="w-4 h-4" />
            退出登录
          </button>
        </div>
      </aside>

      {/* Main content - 无顶栏，全屏 */}
      <main ref={mainPanel} className="flex-1 relative min-w-0 overflow-hidden">
        {/* Page content */}
        <div className="absolute inset-0">
          <Suspense fallback={<div className="h-full flex items-center justify-center text-sm text-slate-500" role="status">正在加载页面…</div>}><Outlet /></Suspense>
        </div>

        {/* 停靠列首槽位：移动端汉堡 / 桌面端菜单展开按钮，二者互斥，位置恒定 (16,16) 40×40。
            它必须与工具栏在同一个坐标系里（都相对 main 定位），否则工具栏展开时
            无法把这一槽位算进自己的纵向起点。 */}
        <button
          aria-controls="main-navigation"
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen(true)}
          data-dock="menu-mobile"
          className="lg:hidden fp-press absolute z-[1000] w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-lg flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-700"
          style={{ left: DOCK_X, top: DOCK_X }}
          title="展开菜单"
        >
          <Menu className="w-5 h-5" />
        </button>
        {sidebarCollapsed && (
          <button
            onClick={() => setSidebarCollapsed(false)}
            data-dock="menu"
            className="hidden lg:flex fp-press absolute z-[1000] w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-sm items-center justify-center text-indigo-600 hover:bg-indigo-50"
            style={{ left: DOCK_X, top: DOCK_X }}
            title="展开菜单"
          >
            <PanelLeftOpen className="w-5 h-5" />
          </button>
        )}
      </main>

      {/* 退出登录确认 */}
      <ConfirmDialog
        open={showLogoutConfirm}
        title="退出登录"
        message="确定要退出当前账号吗？"
        confirmLabel="退出"
        variant="warning"
        onConfirm={confirmLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </div>
  );
}
