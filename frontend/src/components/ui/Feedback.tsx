import type { ReactNode } from 'react';
import { AlertCircle, MapPin, RefreshCw } from 'lucide-react';
import Button from './Button';

export function EmptyState({ title, description, icon = <MapPin className="w-5 h-5" />, action }: {
  title: string; description: string; icon?: ReactNode; action?: ReactNode;
}) {
  return <div className="fp-state fp-page-in">
    <div className="fp-state-icon" aria-hidden="true">{icon}</div>
    <div><h2 className="text-sm font-semibold">{title}</h2><p className="fp-hint max-w-sm">{description}</p></div>{action}
  </div>;
}
export function ErrorState({ title = '暂时无法加载', description = '请检查网络连接后重试。', onRetry }: {
  title?: string; description?: string; onRetry: () => void;
}) {
  return <div className="fp-state" role="alert">
    <div className="fp-state-icon !text-[var(--fp-danger)]" aria-hidden="true"><AlertCircle className="w-5 h-5" /></div>
    <div><h2 className="text-sm font-semibold">{title}</h2><p className="fp-hint max-w-sm">{description}</p></div>
    <Button onClick={onRetry} icon={<RefreshCw className="w-3.5 h-3.5" />} size="sm">重新加载</Button>
  </div>;
}
export function PageSkeleton({ cards = 4 }: { cards?: number }) {
  return <div role="status" aria-label="正在加载数据" aria-busy="true">
    <span className="sr-only">正在加载数据…</span>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6" aria-hidden="true">
      {Array.from({ length: cards }, (_, i) => <div key={i} className="fp-card p-5 h-[120px]"><div className="fp-skeleton h-3 w-16 mb-5" /><div className="fp-skeleton h-7 w-12" /></div>)}
    </div>
    <div className="fp-card p-6 h-[330px]" aria-hidden="true"><div className="fp-skeleton h-4 w-24 mb-8" /><div className="fp-skeleton h-[220px]" /></div>
  </div>;
}
