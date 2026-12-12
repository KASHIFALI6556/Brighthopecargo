import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Spinner = ({ className }: { className?: string }) => <Loader2 aria-hidden className={cn('animate-spin', className)} />;
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-md bg-navy-100', className)} />;
export const PageLoader = ({ label }: { label?: string }) => (
  <div role="status" className="flex min-h-[40vh] items-center justify-center gap-3 text-navy-700">
    <Spinner className="h-6 w-6" /><span>{label ?? ''}</span>
  </div>
);
