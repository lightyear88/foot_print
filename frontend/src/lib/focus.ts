/**
 * 跨页面的「定位到某个地点」请求。
 *
 * 时间轴、统计等页面抽成独立路由后，点击一个地点需要回到地图页并聚焦它。
 * 这些页面与地图页不存在父子关系，react-router 的 location.state 在刷新后
 * 会丢失，用 sessionStorage 又要处理序列化和清理。这里用一个模块级的一次性
 * 信箱：写入方只写 id，地图页挂载时取走，取过即清空，不会重复触发。
 */

let pendingMarkerId: number | null = null;

export function requestFocusMarker(id: number) {
  pendingMarkerId = id;
}

/** 取出并清空待处理的定位请求；没有请求时返回 null */
export function consumeFocusMarker(): number | null {
  const id = pendingMarkerId;
  pendingMarkerId = null;
  return id;
}
