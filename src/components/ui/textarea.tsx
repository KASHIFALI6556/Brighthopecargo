import { forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> { label?: string; error?: string }
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ label, error, className, id, ...props }, ref) {
  const auto = useId(); const tid = id ?? auto;
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={tid} className="block text-sm font-medium text-navy-800">{label}</label>}
      <textarea ref={ref} id={tid} aria-invalid={!!error} aria-describedby={error ? `${tid}-err` : undefined}
        className={cn('min-h-[88px] w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm text-navy-900 focus:border-royal-500 focus:outline-none focus:ring-2 focus:ring-royal-400/40', error && 'border-red-500', className)} {...props} />
      {error && <p id={`${tid}-err`} className="text-xs text-red-600">{error}</p>}
    </div>
  );
});
