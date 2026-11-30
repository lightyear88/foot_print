import { AlertTriangle } from 'lucide-react';
import Dialog from './ui/Dialog';
import Button from './ui/Button';
import { FormError } from './ui/Field';

interface Props {
  open: boolean; title: string; message: string; confirmLabel?: string;
  cancelLabel?: string; variant?: 'danger' | 'warning'; loading?: boolean;
  onConfirm: () => void; onCancel: () => void; error?: string;
}
export default function ConfirmDialog({ open, title, message, confirmLabel = '确认', cancelLabel = '取消',
  variant = 'danger', loading = false, onConfirm, onCancel, error }: Props) {
  return <Dialog open={open} title={title} onClose={onCancel} busy={loading} alert>
    <div className="flex items-start gap-3">
      <div className={`p-2 rounded-lg ${variant === 'danger' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}><AlertTriangle className="w-5 h-5" /></div>
      <p className="text-[13px] text-[var(--fp-muted)] leading-relaxed pt-1">{message}</p>
    </div>
    {error && <div className="mt-4"><FormError>{error}</FormError></div>}
    <div className="fp-dialog-footer">
      <Button onClick={onCancel} disabled={loading} autoFocus>{cancelLabel}</Button>
      <Button onClick={onConfirm} loading={loading} variant={variant === 'danger' ? 'danger' : 'primary'}>{confirmLabel}</Button>
    </div>
  </Dialog>;
}
