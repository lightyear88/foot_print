import type { ReactNode } from 'react';
import { Footprints, Map, Camera, BarChart3 } from 'lucide-react';

const FEATURES = [
  { icon: Map, title: '地图足迹', desc: '省 / 市 / 区县三级着色，去过的每个地方都亮起来' },
  { icon: Camera, title: '照片归档', desc: '给每个地点挂上照片，行程与影像一起留档' },
  { icon: BarChart3, title: '时间轴与统计', desc: '按月回溯行程，看清自己的出行节奏' },
];

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * 登录 / 注册的共用外壳：左侧品牌栏 + 右侧表单。
 *
 * 原先两个页面都是一张居中的白卡，第一眼就是「课程作业」的观感。
 * 拆成分栏后，品牌栏承担产品说明的职责，表单区只专注输入，
 * 小屏（lg 以下）自动只保留表单，不做无谓的装饰。
 */
export default function AuthShell({ title, subtitle, children, footer }: Props) {
  return (
    <div className="min-h-screen flex bg-white">
      {/* 品牌栏 */}
      <div className="hidden lg:flex lg:w-[46%] relative overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700">
        {/* 装饰层：柔光斑 + 网格，避免大面积纯色显得空 */}
        <div className="absolute -top-24 -left-16 w-96 h-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute bottom-[-6rem] right-[-4rem] w-[28rem] h-[28rem] rounded-full bg-white/10 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.9) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />

        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 text-white w-full">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center border border-white/20">
              <Footprints className="w-6 h-6" />
            </div>
            <div>
              <div className="font-semibold text-lg leading-tight tracking-tight">履痕</div>
              <div className="text-[11px] text-white/60 tracking-[0.18em] uppercase">TrailMark</div>
            </div>
          </div>

          <div>
            <h2 className="text-[32px] xl:text-[38px] font-bold leading-[1.25] tracking-tight">
              记录每一步履痕
              <br />
              <span className="text-white/70">让走过的路看得见</span>
            </h2>
            <div className="mt-10 space-y-5">
              {FEATURES.map((f, i) => (
                <div
                  key={f.title}
                  className="flex items-start gap-3.5 fp-item-in"
                  style={{ ['--i' as string]: i + 2 }}
                >
                  <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center flex-shrink-0 border border-white/15">
                    <f.icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{f.title}</div>
                    <div className="text-xs text-white/60 mt-0.5 leading-relaxed">{f.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-white/40">
            地图数据 © 高德地图 · 行政区划 © DataV.GeoAtlas
          </div>
        </div>
      </div>

      {/* 表单栏 */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[380px] fp-page-in">
          {/* 小屏的品牌标识 */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-200">
              <Footprints className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-semibold text-slate-800 leading-tight">履痕</div>
              <div className="text-[11px] text-slate-400 tracking-wide">TrailMark</div>
            </div>
          </div>

          <h1 className="text-[22px] font-semibold text-slate-800 tracking-tight">{title}</h1>
          <p className="text-sm text-slate-400 mt-1.5">{subtitle}</p>

          <div className="mt-8">{children}</div>

          <div className="mt-6 text-center text-sm text-slate-500">{footer}</div>
        </div>
      </div>
    </div>
  );
}

/** 表单里的输入行，统一图标与样式 */
export function AuthField({
  label,
  icon,
  children,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1.5">{label}</label>
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
          {icon}
        </span>
        {children}
      </div>
    </div>
  );
}

export const authInputClass =
  'w-full pl-11 pr-11 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl ' +
  'focus:bg-white focus:ring-2 focus:ring-indigo-500/70 focus:border-indigo-400 ' +
  'outline-none transition-all text-sm placeholder:text-slate-300';

export const authSubmitClass =
  'fp-press w-full py-3 bg-gradient-to-r from-indigo-500 to-violet-600 text-white ' +
  'rounded-xl font-semibold text-sm shadow-lg shadow-indigo-200 hover:shadow-xl ' +
  'disabled:opacity-55 disabled:shadow-none';
