/**
 * 左侧悬浮控件的统一布局约定。
 *
 * 地图左上角是一条纵向停靠列，所有可折叠的浮层控件都挂在同一条列上，
 * 自上而下依次是：菜单展开按钮 → 工具栏 → 二级面板（搜索 / 筛选）。
 *
 * 位置只由「侧边栏是否收起」「工具栏是否收起」两个状态决定，四种组合都不重叠：
 *
 * | 侧边栏 | 工具栏 | 布局                                              |
 * |--------|--------|---------------------------------------------------|
 * | 展开   | 展开   | 工具栏 (16,16)，w=224；二级面板 x=256             |
 * | 展开   | 收起   | 工具栏按钮 (16,16)，40×40；二级面板 x=72          |
 * | 收起   | 展开   | 菜单按钮 (16,16)；工具栏 (16,64)，w=224；面板 x=256 |
 * | 收起   | 收起   | 菜单按钮 (16,16)；工具栏按钮 (16,64)；面板 x=72    |
 *
 * 移动端左上角恒有汉堡按钮（抽屉式侧边栏），因此工具栏一律从 64px 开始。
 */

export const DOCK_X = 16;         // 停靠列左边距
export const TOGGLE_SIZE = 40;    // 收起态按钮尺寸（w-10）
export const PANEL_W = 224;       // 工具栏展开宽度（w-56）
export const PANEL_GAP = 16;      // 工具栏与二级面板的横向间距
export const STACK_GAP = 8;       // 同列相邻元素的纵向间距

/** 停靠列上第一个元素的高度 + 间距，即第二个元素的起始 y */
const SECOND_SLOT_Y = DOCK_X + TOGGLE_SIZE + STACK_GAP; // 64

/**
 * 工具栏与二级面板统一的顶部定位类。
 * 桌面端侧边栏展开时回到 16px，其余情况一律让出第一个槽位（64px）。
 */
export function dockTopClass(sidebarCollapsed: boolean): string {
  return sidebarCollapsed ? 'top-[64px]' : 'top-[64px] lg:top-4';
}

/** 工具栏面板的最大高度：撑满停靠列剩余空间，不越过视口底部 */
export function dockMaxHeightClass(sidebarCollapsed: boolean): string {
  return sidebarCollapsed
    ? 'max-h-[calc(100vh-80px)]'
    : 'max-h-[calc(100vh-80px)] lg:max-h-[calc(100vh-32px)]';
}

/** 二级面板（搜索 / 筛选）的左边距：紧贴工具栏右缘 */
export function secondaryPanelLeft(toolbarCollapsed: boolean): number {
  return DOCK_X + (toolbarCollapsed ? TOGGLE_SIZE : PANEL_W) + PANEL_GAP;
}

export { SECOND_SLOT_Y };
