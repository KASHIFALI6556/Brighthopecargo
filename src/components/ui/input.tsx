import { forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: string; error?: string; hint?: string }

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, className, id, ...props }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={inputId} className="block text-sm font-medium text-navy-800">{label}</label>}
      <input ref={ref} id={inputId} aria-invalid={!!error} aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
        className={cn('h-10 w-full rounded-lg border border-navy-100 bg-white px-3 text-sm text-navy-900 placeholder:text-navy-700/40 focus:border-royal-500 focus:outline-none focus:ring-2 focus:ring-royal-400/40', error && 'border-red-500', className)}
        {...props} />
      {error ? <p id={`${inputId}-err`} className="text-xs text-red-600">{error}</p> : hint ? <p id={`${inputId}-hint`} className="text-xs text-navy-700/70">{hint}</p> : null}
    </div>
  );
});
