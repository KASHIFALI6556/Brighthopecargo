import { cn } from '@/lib/utils';

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-lg bg-navy-100/70', className)} />;

/** Generic portal page placeholder: heading, KPI row, table. Shown by loading.tsx while a server page streams. */
export function PortalSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-5">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      <div className="space-y-2 rounded-xl border border-navy-100 bg-white p-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-9" />)}</div>
    </div>
  );
}
