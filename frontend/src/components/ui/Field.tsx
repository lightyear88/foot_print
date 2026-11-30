import { cloneElement, useId, type ReactElement, type InputHTMLAttributes, type ReactNode } from 'react';

interface ControlProps extends InputHTMLAttributes<HTMLInputElement> { id?: string; }
export default function Field({ label, hint, error, children, required }: {
  label: string; hint?: string; error?: string; required?: boolean; children: ReactElement<ControlProps>;
}) {
  const generatedId = useId();
  const id = children.props.id || generatedId;
  return <div>
    <label className="fp-label" htmlFor={id}>{label}{required && <span aria-hidden="true" className="ml-1 text-[var(--fp-danger)]">*</span>}</label>
    {cloneElement(children, { id, 'aria-invalid': !!error || undefined, 'aria-describedby': (hint || error) ? `${id}-hint` : undefined })}
    {(hint || error) && <p id={`${id}-hint`} className={`fp-hint ${error ? 'fp-error' : ''}`} role={error ? 'alert' : undefined}>{error || hint}</p>}
  </div>;
}
export function FormError({ children }: { children: ReactNode }) {
  return children ? <div className="fp-alert" role="alert">{children}</div> : null;
}
