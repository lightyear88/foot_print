import type { ReactNode } from 'react';

interface Props {
  icon: ReactNode;
  title: string;
  description?: string;
  /** 头部右侧操作区 */
  actions?: ReactNode;
  children: ReactNode;
  /** 内容最大宽度，地图类全屏页面传 'none' */
  width?: 'md' | 'lg' | 'xl' | 'none';
}

const WIDTH_CLASS: Record<NonNullable<Props['width']>, string> = {
  md: 'max-w-3xl',
  lg: 'max-w-5xl',
  xl: 'max-w-6xl',
  none: '',
};

/**
 * 页面外壳：统一的页头（图标 + 标题 + 描述 + 操作区）与滚动容器。
 *
 * 页面之间之前各写各的 <div className="p-6 max-w-5xl mx-auto">，
 * 标题字号、间距、滚动行为都不一致。收敛成一个组件后，
 * 新增页面只要填内容，也不用再关心侧边栏折叠带来的宽度变化。
 */
export default function PageShell({
  icon,
  title,
  description,
  actions,
  children,
  width = 'lg',
}: Props) {
  return (
    <div className="h-full overflow-y-auto" data-scroll-root="">
      <div className={`px-6 pt-6 pb-10 mx-auto ${WIDTH_CLASS[width]}`}>
        <header className="fp-item-in flex items-start justify-between gap-4 mb-6">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center flex-shrink-0 shadow-lg shadow-indigo-200">
              {icon}
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-gray-800 leading-tight">{title}</h1>
              {description && (
                <p className="text-xs text-gray-400 mt-1 leading-relaxed">{description}</p>
              )}
            </div>
          </div>
          {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
        </header>
        <div className="fp-page-in">{children}</div>
      </div>
    </div>
  );
}

/** 页头里的小型次要按钮 */
export function GhostButton({
  children,
  onClick,
  icon,
}: {
  children: ReactNode;
  onClick?: () => void;
  icon?: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="fp-press inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 hover:text-gray-800"
    >
      {icon}
      {children}
    </button>
  );
}
