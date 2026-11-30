import { Children, cloneElement, useId, type ReactElement, type InputHTMLAttributes, type ReactNode } from 'react';
import { Footprints, Map, Camera, Clock, ArrowUpRight } from 'lucide-react';

const FEATURES = [
  { icon: Map, title: '在地图上，收藏走过的地方', desc: '地点标记与行政区着色，连起你的探索版图。' },
  { icon: Camera, title: '给每一站，留一份记忆', desc: '把照片和故事放回它们发生的地方。' },
  { icon: Clock, title: '沿着时间，重新出发', desc: '回看旅行时间线，发现自己的出行节奏。' },
];
interface Props { title: string; subtitle: string; children: ReactNode; footer: ReactNode; }
export default function AuthShell({ title, subtitle, children, footer }: Props) {
  return <div className="min-h-screen flex bg-white">
    <div className="fp-auth-panel hidden lg:flex lg:w-[46%] p-12 xl:p-16 flex-col justify-between gap-12">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--fp-text)] text-white flex items-center justify-center"><Footprints className="w-5 h-5" /></div>
        <div><div className="font-semibold text-base">履痕 <span className="ml-1 text-xs font-normal text-slate-500">TrailMark</span></div><div className="text-[11px] text-slate-500">你的个人旅行档案</div></div>
      </div>
      <div className="max-w-md">
        <div className="fp-badge mb-5"><span className="w-1.5 h-1.5 rounded-full bg-indigo-500" /> 每一步，都值得记住</div>
        <h2 className="text-[32px] xl:text-[38px] font-semibold leading-[1.4] tracking-tight">记录每一步履痕<br /><span className="text-slate-500">让走过的路看得见</span></h2>
        <div className="fp-auth-map mt-8 mb-8" aria-hidden="true">
          <svg viewBox="0 0 420 190" fill="none"><path d="M-20 145C60 145 50 55 140 65S210 158 280 112 340 50 450 40" stroke="#d6d9e6" strokeWidth="2" strokeDasharray="4 6" /><path d="M45 130C85 122 83 60 140 65S210 158 280 112" stroke="#6366f1" strokeWidth="2" />
            {[[45,130],[140,65],[280,112]].map(([x,y]) => <g key={x}><circle cx={x} cy={y} r="12" fill="#eef0ff" stroke="#d5d7fa" /><circle cx={x} cy={y} r="4" fill="#4f46e5" /></g>)}
          </svg>
          <span className="absolute bottom-4 left-4 text-[11px] text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded-md">每段旅程，都有迹可循 <ArrowUpRight className="inline w-3 h-3 ml-1" /></span>
        </div>
        <div className="space-y-5">{FEATURES.map(f => <div key={f.title} className="flex gap-3">
          <f.icon className="w-4 h-4 text-slate-500 mt-1 flex-shrink-0" />
          <div><p className="text-[13px] font-medium">{f.title}</p><p className="text-xs text-slate-500 mt-1">{f.desc}</p></div>
        </div>)}</div>
      </div>
      <div className="text-[11px] text-slate-500">地图数据 © 高德地图 · 行政区划 © DataV.GeoAtlas</div>
    </div>
    <div className="flex-1 flex items-center justify-center px-6 py-10 sm:p-12">
      <div className="w-full max-w-[360px] fp-page-in">
        <div className="lg:hidden flex items-center gap-2.5 mb-10"><div className="w-9 h-9 bg-[var(--fp-text)] text-white rounded-lg flex items-center justify-center"><Footprints className="w-5 h-5" /></div><div className="font-semibold">履痕 <span className="text-xs font-normal text-slate-500 ml-1">TrailMark</span></div></div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-[13px] text-slate-500 mt-2">{subtitle}</p>
        <div className="mt-8">{children}</div>
        <div className="mt-7 pt-6 border-t border-slate-100 text-center text-xs text-slate-500">{footer}</div>
      </div>
    </div>
  </div>;
}

export function AuthField({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode; }) {
  const id = useId();
  const controls = Children.toArray(children);
  return <div><label className="fp-label" htmlFor={id}>{label}</label><div className="relative">
    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden="true">{icon}</span>
    {controls.map(child => {
      const element = child as ReactElement<InputHTMLAttributes<HTMLInputElement>>;
      return element?.type === 'input' ? cloneElement(element, { id, key: 'input' }) : child;
    })}
  </div></div>;
}
export const authInputClass = 'fp-input !pl-11 !pr-11';
export const authSubmitClass = 'fp-btn fp-btn-primary w-full !min-h-[42px]';
