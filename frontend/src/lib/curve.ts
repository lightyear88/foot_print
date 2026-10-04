export interface CurvePoint {
  x: number;
  y: number;
}

const f = (n: number) => Math.round(n * 100) / 100;

/**
 * 生成贯穿一串锚点的连续蛇形曲线（SVG path 的 d）。
 *
 * 每段用三次贝塞尔，两个控制点固定在锚点的**垂直方向**上。
 * 这是关键：直接套 Catmull-Rom 时，相邻控制点若同侧会算出水平切线，
 * 曲线在锚点处变成折角；把切线锁成垂直后，曲线在每个锚点都是「竖直进出、
 * 中途横移」，连起来就是一条顺滑的 S 形流水线。
 */
export function serpentinePath(points: CurvePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${f(points[0].x)} ${f(points[0].y)}`;

  let d = `M ${f(points[0].x)} ${f(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const half = (b.y - a.y) * 0.5;
    d += ` C ${f(a.x)} ${f(a.y + half)}, ${f(b.x)} ${f(b.y - half)}, ${f(b.x)} ${f(b.y)}`;
  }
  return d;
}

export const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
