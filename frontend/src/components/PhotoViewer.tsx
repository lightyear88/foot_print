import { useEffect, useState } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

interface Photo {
  id: number; url: string; original_name: string;
}

interface Props {
  photos: Photo[];
  index: number;
  onClose: () => void;
}

export default function PhotoViewer({ photos, index, onClose }: Props) {
  const [currentIdx, setCurrentIdx] = useState(index);

  const prev = () => setCurrentIdx(i => (i > 0 ? i - 1 : photos.length - 1));
  const next = () => setCurrentIdx(i => (i < photos.length - 1 ? i + 1 : 0));

  // 键盘操作：浏览大图时手不用离开键盘，Esc 直接退出
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, photos.length]);

  const current = photos[currentIdx];

  return (
    <div
      className="fixed inset-0 z-[3000] bg-slate-950/92 backdrop-blur-sm flex items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      {/* 关闭 */}
      <button
        onClick={onClose}
        className="fp-press absolute top-5 right-5 p-2.5 bg-white/10 hover:bg-white/20 rounded-full text-white z-10"
        title="关闭（Esc）"
      >
        <X className="w-5 h-5" />
      </button>

      {/* 计数 */}
      <div className="absolute top-6 left-6 text-white/80 text-xs font-medium fp-num fp-surface rounded-full px-3 py-1.5 !bg-white/10 !border-white/15">
        {currentIdx + 1} / {photos.length}
      </div>

      {/* 上一张 / 下一张 */}
      {photos.length > 1 && (
        <>
          <button
            onClick={e => { e.stopPropagation(); prev(); }}
            className="fp-press absolute left-4 p-2.5 bg-white/10 hover:bg-white/20 rounded-full text-white"
            title="上一张（←）"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            onClick={e => { e.stopPropagation(); next(); }}
            className="fp-press absolute right-4 p-2.5 bg-white/10 hover:bg-white/20 rounded-full text-white"
            title="下一张（→）"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </>
      )}

      {/* 主图 */}
      {current && (
        <img
          key={current.id}
          src={current.url}
          alt={current.original_name}
          className="max-w-[88vw] max-h-[78vh] object-contain rounded-xl shadow-2xl animate-fade-in"
          onClick={e => e.stopPropagation()}
        />
      )}

      {/* 底部：文件名 + 缩略图 */}
      {photos.length > 1 && (
        <div
          className="absolute bottom-5 left-1/2 -translate-x-1/2 max-w-[88vw] flex flex-col items-center gap-2"
          onClick={e => e.stopPropagation()}
        >
          {current?.original_name && (
            <span className="text-[11px] text-white/60 truncate max-w-full px-2">
              {current.original_name}
            </span>
          )}
          <div className="flex gap-1.5 bg-white/10 rounded-2xl px-2.5 py-2 overflow-x-auto max-w-full">
            {photos.map((p, i) => (
              <img
                key={p.id}
                src={p.url}
                alt={p.original_name}
                onClick={() => setCurrentIdx(i)}
                className={`w-11 h-11 object-cover rounded-lg cursor-pointer transition-all flex-shrink-0 ${
                  i === currentIdx
                    ? 'ring-2 ring-white scale-105'
                    : 'opacity-55 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
