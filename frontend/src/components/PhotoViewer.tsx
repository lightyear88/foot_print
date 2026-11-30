import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, ImageOff } from 'lucide-react';
import Dialog from './ui/Dialog';
import Button from './ui/Button';
interface Photo { id: number; url: string; original_name: string; }
interface Props { photos: Photo[]; index: number; onClose: () => void; }
export default function PhotoViewer({ photos, index, onClose }: Props) {
  const [currentIdx, setCurrentIdx] = useState(Math.min(index, Math.max(0, photos.length - 1)));
  const [imageState, setImageState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const current = photos[currentIdx];
  const select = (i: number) => { if (i === currentIdx) return; setImageState('loading'); setCurrentIdx(i); };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (photos.length < 2) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setImageState('loading'); setCurrentIdx(i => (i + (e.key === 'ArrowRight' ? 1 : photos.length - 1)) % photos.length); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [photos.length]);
  return <Dialog open title={`照片 · ${photos.length ? currentIdx + 1 : 0} / ${photos.length}`} onClose={onClose} fullscreen>
    <div className="relative flex items-center justify-center h-[calc(100dvh-190px)] min-h-[160px]">
      {imageState === 'loading' && current && <div role="status" className="absolute flex gap-2 items-center text-slate-300 text-xs"><Loader2 className="w-4 h-4 animate-spin" />正在加载照片…</div>}
      {current && imageState !== 'error' && <img key={`${current.id}-${retry}`} src={current.url} alt={current.original_name} onLoad={() => setImageState('ready')} onError={() => setImageState('error')} className={`max-w-full max-h-full object-contain rounded-lg ${imageState === 'loading' ? 'opacity-0' : 'opacity-100 animate-fade-in'}`} />}
      {(!current || imageState === 'error') && <div className="text-center text-slate-300"><ImageOff className="w-6 h-6 mx-auto mb-3" /><p className="text-sm mb-3">照片暂时无法显示</p>{current && <Button size="sm" onClick={() => { setImageState('loading'); setRetry(v => v + 1); }}>重新加载</Button>}</div>}
      {photos.length > 1 && <><Button size="icon" variant="ghost" className="absolute left-0 sm:left-2 !bg-slate-800/80 !text-white hover:!bg-slate-700" onClick={() => select((currentIdx + photos.length - 1) % photos.length)} aria-label="上一张照片" icon={<ChevronLeft className="w-5 h-5" />} /><Button size="icon" variant="ghost" className="absolute right-0 sm:right-2 !bg-slate-800/80 !text-white hover:!bg-slate-700" onClick={() => select((currentIdx + 1) % photos.length)} aria-label="下一张照片" icon={<ChevronRight className="w-5 h-5" />} /></>}
    </div>
    <div className="mt-4 flex flex-col items-center gap-3"><p className="text-xs text-slate-300 max-w-full truncate">{current?.original_name}</p>{photos.length > 1 && <div className="flex gap-2 overflow-x-auto max-w-full px-1 py-1">{photos.map((p, i) => <button type="button" key={p.id} onClick={() => select(i)} aria-label={`查看第 ${i + 1} 张照片`} aria-pressed={i === currentIdx} className={`fp-press flex-shrink-0 rounded-md overflow-hidden border-2 ${i === currentIdx ? 'border-white' : 'border-transparent opacity-50 hover:opacity-100'}`}><img src={p.url} alt="" className="w-10 h-10 object-cover" loading="lazy" /></button>)}</div>}</div>
  </Dialog>;
}
