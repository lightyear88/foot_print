import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'icon';
  loading?: boolean;
  icon?: ReactNode;
}
const Button = forwardRef<HTMLButtonElement, Props>(function Button({
  variant = 'secondary', size = 'md', loading = false, icon, children,
  disabled, className = '', type = 'button', autoFocus, ...props
}, ref) {
  return <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined} autoFocus={autoFocus} data-autofocus={autoFocus || undefined}
    className={`fp-btn relative fp-btn-${variant} ${size === 'md' ? '' : `fp-btn-${size}`} ${className}`} {...props}>
    <span className={`inline-flex items-center justify-center gap-2 ${loading ? 'opacity-0' : ''}`}>{icon}{children}</span>
    {loading && <Loader2 className="absolute w-4 h-4 animate-spin" aria-hidden="true" />}
  </button>;
});
export default Button;
