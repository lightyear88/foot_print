import { Clock3, List, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import Button from './ui/Button';

const WIDTH_KEY = 'fp_atlas_overview_width';
const DEFAULT_WIDTH = 486;
const MIN_WIDTH = 220;
const MAX_WIDTH = 680;
const clampWidth = (width: number, max = MAX_WIDTH) => Math.round(Math.min(max, Math.max(Math.min(MIN_WIDTH, max), width)));

interface Props {
  counts: { places: number; provinces: number; cities: number };
  pending: boolean;
  onAdd: () => void;
  onTimeline: () => void;
  onShowJournal: () => void;
}

export default function AtlasHeader({ counts, pending, onAdd, onTimeline, onShowJournal }: Props) {
  const header = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const [maxWidth, setMaxWidth] = useState(MAX_WIDTH);
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(WIDTH_KEY));
      return saved > 0 && Number.isFinite(saved) ? clampWidth(saved) : DEFAULT_WIDTH;
    } catch { return DEFAULT_WIDTH; }
  });
  const [resizing, setResizing] = useState(false);
  const shownWidth = clampWidth(width, maxWidth);

  useEffect(() => {
    const shell = header.current, buttons = actions.current;
    if (!shell || !buttons) return;
    const measure = () => {
      const reserve = getComputedStyle(shell).display === 'block' ? 0 : Math.max(buttons.offsetWidth, 256) + 16;
      setMaxWidth(Math.max(1, Math.min(MAX_WIDTH, shell.clientWidth - reserve)));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(shell);
    observer.observe(buttons);
    measure();
    return () => observer.disconnect();
  }, []);

  const persist = (next: number) => {
    setWidth(next);
    try { localStorage.setItem(WIDTH_KEY, String(next)); } catch { /* preference is optional */ }
  };
  const finishResize = (event: PointerEvent<HTMLButtonElement>) => {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    drag.current = null;
    setResizing(false);
    if (event.type === 'pointerup') persist(clampWidth(active.width + event.clientX - active.x, maxWidth));
    else persist(shownWidth);
  };

  return <header className="fp-atlas-header" ref={header}>
    <div className="fp-atlas-heading fp-atlas-glass" ref={card} data-resizing={resizing}
      style={{ '--atlas-overview-width': shownWidth + 'px' } as CSSProperties}>
      <div className="fp-atlas-overview-content">
      <div className="fp-atlas-title">
        <h1>我的足迹地图<span className="fp-atlas-title-dot">.</span></h1>
        <p className="fp-atlas-description">收藏走过的地方，回看每一段出发。</p>
      </div>
    <div className="fp-atlas-summary" aria-label="足迹概览" aria-busy={pending}>
      {[
        { value: counts.places, label: '记录地点', unit: '个' },
        { value: counts.provinces, label: '到访省份', unit: '个' },
        { value: counts.cities, label: '走过城市', unit: '座' },
      ].map(metric => <div key={metric.label} className="fp-atlas-summary-item">
        <span className="fp-atlas-summary-value fp-num">{pending ? '—' : metric.value}<small>{metric.unit}</small></span>
        <span className="fp-atlas-summary-label">{metric.label}</span>
      </div>)}
    </div>
    </div>
    <button type="button" role="slider" className="fp-atlas-resize"
      aria-label="调整足迹概览宽度" title="拖动调整宽度 · 双击恢复默认"
      aria-valuemin={Math.min(MIN_WIDTH, maxWidth)} aria-valuemax={maxWidth}
      aria-valuenow={shownWidth} aria-valuetext={shownWidth + ' 像素'}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, width: card.current?.offsetWidth ?? shownWidth };
        setResizing(true);
      }}
      onPointerMove={event => {
        const active = drag.current;
        if (active?.id === event.pointerId) setWidth(clampWidth(active.width + event.clientX - active.x, maxWidth));
      }}
      onPointerUp={finishResize} onPointerCancel={finishResize} onLostPointerCapture={finishResize}
      onDoubleClick={() => persist(DEFAULT_WIDTH)}
      onKeyDown={event => {
        const step = event.shiftKey ? 40 : 12;
        const steps: Record<string, number> = { ArrowLeft: shownWidth - step, ArrowDown: shownWidth - step,
          ArrowRight: shownWidth + step, ArrowUp: shownWidth + step,
          Home: MIN_WIDTH, End: maxWidth };
        const next = steps[event.key];
        if (next === undefined) return;
        event.preventDefault();
        persist(clampWidth(next, maxWidth));
      }}><span aria-hidden="true" /></button>
    </div>
    <div className="fp-atlas-actions" ref={actions}>
      <Button className="fp-atlas-journal-trigger" onClick={onShowJournal} icon={<List className="w-4 h-4" />}>最近足迹</Button>
      <Button className="fp-atlas-timeline-link" onClick={onTimeline} icon={<Clock3 className="w-4 h-4" />}>回看时间轴</Button>
      <Button variant="primary" onClick={onAdd} icon={<Plus className="w-4 h-4" />} disabled={pending}>添加标记</Button>
    </div>
  </header>;
}
