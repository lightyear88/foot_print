import { useCallback, useSyncExternalStore } from 'react';

/**
 * 侧边栏 / 工具栏的折叠状态。
 *
 * 两个状态由 Layout（侧边栏）和 ToolbarPanel（工具栏）分别持有，但
 * **任何一方变化都会影响另一方的位置** —— 工具栏展开要顶掉菜单按钮的位置，
 * 工具栏收起又会把二级面板的落点拉回来。
 *
 * 早先的实现是各存各的 localStorage，谁需要谁去读一次。读出来的是渲染那一刻的
 * 快照，而对方变化时自己并不会重新渲染，于是按钮停在旧坐标上、被展开的面板压住。
 *
 * 这里用一个模块级的 store 把状态收敛到唯一来源，配合 useSyncExternalStore，
 * 任一状态变化都会通知所有订阅者重新渲染，位置自然跟着走。
 */

export type CollapseKey = 'sidebar' | 'toolbar';

const storageKey = (key: CollapseKey) => `tm_${key}_collapsed`;

function readInitial(key: CollapseKey): boolean {
  try {
    return localStorage.getItem(storageKey(key)) === 'true';
  } catch {
    return false;
  }
}

const state: Record<CollapseKey, boolean> = {
  sidebar: readInitial('sidebar'),
  toolbar: readInitial('toolbar'),
};

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function write(key: CollapseKey, value: boolean) {
  if (state[key] === value) return;
  state[key] = value;
  try {
    localStorage.setItem(storageKey(key), String(value));
  } catch {
    /* 隐私模式下写不进去，忽略 */
  }
  listeners.forEach((listener) => listener());
}

/** 返回当前折叠状态与 setter，语义与 useState 一致 */
export function useCollapseState(key: CollapseKey) {
  const collapsed = useSyncExternalStore(
    subscribe,
    () => state[key],
    () => state[key],
  );
  const setCollapsed = useCallback((value: boolean) => write(key, value), [key]);
  return [collapsed, setCollapsed] as const;
}
