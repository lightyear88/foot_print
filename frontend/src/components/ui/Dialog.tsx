import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import Button from './Button';

export default function Dialog({ open, title, description, children, onClose, busy = false, wide = false, alert = false, fullscreen = false, drawer = false, compact = false }: {
  open: boolean; title: string; description?: string; children: ReactNode;
  onClose: () => void; busy?: boolean; wide?: boolean; alert?: boolean; fullscreen?: boolean; drawer?: boolean; compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    const initial = dialog.querySelector<HTMLElement>('[data-autofocus]') || dialog.querySelector<HTMLElement>('input:not([type="hidden"]), textarea, select');
    initial?.focus({ preventScroll: true });
    return () => { dialog.close(); if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, [open]);
  if (!open) return null;
  return createPortal(<dialog ref={ref} className={`fp-dialog ${wide ? 'fp-dialog-wide' : ''} ${compact ? 'fp-dialog-compact' : ''} ${fullscreen ? 'fp-dialog-photo' : ''} ${drawer ? 'fp-dialog-drawer' : ''}`}
    role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={titleId}
    aria-describedby={description ? descId : undefined} aria-busy={busy || undefined}
    onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
    onClick={e => { if (e.target === e.currentTarget && !busy) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose(); } }}>
    <div className="fp-dialog-header">
      <div><h2 id={titleId} className="text-base font-semibold">{title}</h2>
        {description && <p id={descId} className="fp-hint">{description}</p>}</div>
      <Button variant="ghost" size="icon" aria-label="关闭弹窗" disabled={busy} onClick={onClose} className="!-mt-2 !-mr-2" icon={<X className="w-4 h-4" />} />
    </div>
    <div className="fp-dialog-body">{children}</div>
  </dialog>, document.body);
}
