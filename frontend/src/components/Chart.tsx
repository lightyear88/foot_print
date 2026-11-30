import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { MOTION, useReducedMotion } from '../lib/motion';

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export default function Chart({ option, style, label }: {
  option: Record<string, unknown>; style: { height: number }; label: string;
}) {
  const reduced = useReducedMotion();
  // PieChart has its own 1000ms series default; override both levels.
  const animation = { animation: !reduced, animationDuration: reduced ? 0 : MOTION.transition,
    animationDurationUpdate: reduced ? 0 : MOTION.transition, animationEasing: 'cubicOut', animationEasingUpdate: 'cubicOut',
    stateAnimation: { duration: reduced ? 0 : MOTION.hover, easing: 'cubicOut' },
  };
  const series = Array.isArray(option.series) ? option.series.map(s => ({ ...s, ...animation })) : option.series ? { ...(option.series as object), ...animation } : undefined;
  return <div role="img" aria-label={label} className="min-w-0" data-chart="">
    <ReactEChartsCore echarts={echarts} option={{ ...option, ...animation, series }} style={style} notMerge />
  </div>;
}
