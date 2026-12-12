import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

const styles = { error: 'border-red-200 bg-red-50 text-red-800', success: 'border-emerald-200 bg-emerald-50 text-emerald-800', info: 'border-sky-200 bg-sky-50 text-navy-800' } as const;
const icons = { error: AlertCircle, success: CheckCircle2, info: Info } as const;

export function Alert({ variant = 'info', className, children }: { variant?: keyof typeof styles; className?: string; children: React.ReactNode }) {
  const Icon = icons[variant];
  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-sm', styles[variant], className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><div>{children}</div>
    </div>
  );
}
