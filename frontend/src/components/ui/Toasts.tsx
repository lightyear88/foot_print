import toast, { Toaster, resolveValue } from 'react-hot-toast';
import { X, CheckCircle2, AlertCircle, Loader2, Info } from 'lucide-react';

export default function Toasts() {
  return <Toaster position="top-right" gutter={8} containerStyle={{ top: 20, right: 20 }}
    toastOptions={{ duration: 3500, success: { duration: 2800 }, error: { duration: 5000 } }}>
    {t => <div className="fp-toast" data-visible={t.visible}>
      {t.type === 'success' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" /> : t.type === 'error' ? <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600" /> : t.type === 'loading' ? <Loader2 className="w-4 h-4 flex-shrink-0 text-indigo-600 animate-spin" /> : <Info className="w-4 h-4 flex-shrink-0 text-slate-500" />}
      <div className="min-w-0 flex-1" {...t.ariaProps}>{resolveValue(t.message, t)}</div>
      {t.type !== 'loading' && <button type="button" aria-label="关闭通知" onClick={() => toast.dismiss(t.id)} className="fp-press p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>}
    </div>}
  </Toaster>;
}
