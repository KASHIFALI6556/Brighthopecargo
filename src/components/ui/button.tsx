import { forwardRef } from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';
const variants: Record<Variant, string> = {
  primary: 'bg-royal-600 text-white hover:bg-royal-700 focus-visible:ring-royal-400',
  secondary: 'bg-sky-100 text-navy-800 hover:bg-sky-200 focus-visible:ring-sky-400',
  ghost: 'bg-transparent text-navy-800 hover:bg-navy-50 focus-visible:ring-navy-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-300',
};
const sizes: Record<Size, string> = { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-base' };

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: Size; loading?: boolean }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', loading, disabled, children, ...props }, ref) {
  return (
    <button ref={ref} disabled={disabled || loading}
      className={cn('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60', variants[variant], sizes[size], className)}
      {...props}>
      {loading && <Spinner className="h-4 w-4" />}{children}
    </button>
  );
});
