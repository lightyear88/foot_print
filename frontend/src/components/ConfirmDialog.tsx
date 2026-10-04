import { AlertTriangle, Loader2 } from 'lucide-react';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open, title, message,
  confirmLabel = '确认', cancelLabel = '取消',
  variant = 'danger', loading = false,
  onConfirm, onCancel,
}: Props) {
  if (!open) return null;

  const isDanger = variant === 'danger';

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4">
      {/* 遮罩 */}
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm animate-fade-in"
        onClick={() => !loading && onCancel()}
      />
      {/* 弹窗 */}
      <div className="relative bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full animate-fade-in-up">
        {/* 图标 */}
        <div className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-4 ${
          isDanger ? 'bg-red-50' : 'bg-amber-50'
        }`}>
          <AlertTriangle className={`w-6 h-6 ${
            isDanger ? 'text-red-500' : 'text-amber-500'
          }`} />
        </div>

        {/* 标题 */}
        <h3 className="text-lg font-semibold text-gray-900 text-center mb-1.5">
          {title}
        </h3>

        {/* 描述 */}
        <p className="text-sm text-gray-500 text-center mb-6">
          {message}
        </p>

        {/* 按钮 */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-2.5 px-4 text-sm font-medium text-gray-700 bg-gray-100
                       rounded-xl hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 py-2.5 px-4 text-sm font-medium text-white rounded-xl
                       transition-all disabled:opacity-50 flex items-center justify-center gap-2
                       ${isDanger
                         ? 'bg-red-500 hover:bg-red-600 shadow-lg shadow-red-200'
                         : 'bg-amber-500 hover:bg-amber-600 shadow-lg shadow-amber-200'
                       }`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
