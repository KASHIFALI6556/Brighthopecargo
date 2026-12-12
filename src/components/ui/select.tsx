import { forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> { label?: string; error?: string }
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, error, className, id, children, ...props }, ref) {
  const auto = useId(); const sid = id ?? auto;
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={sid} className="block text-sm font-medium text-navy-800">{label}</label>}
      <select ref={ref} id={sid} aria-invalid={!!error} aria-describedby={error ? `${sid}-err` : undefined}
        className={cn('h-10 w-full rounded-lg border border-navy-100 bg-white px-3 text-sm text-navy-900 focus:border-royal-500 focus:outline-none focus:ring-2 focus:ring-royal-400/40', error && 'border-red-500', className)} {...props}>
        {children}
      </select>
      {error && <p id={`${sid}-err`} className="text-xs text-red-600">{error}</p>}
    </div>
  );
});
