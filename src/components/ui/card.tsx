import { cn } from '@/lib/utils';

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-xl border border-navy-100 bg-white shadow-sm', className)} {...p} />
);
export const CardHeader = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('border-b border-navy-100 px-5 py-4', className)} {...p} />;
export const CardTitle = ({ className, ...p }: React.HTMLAttributes<HTMLHeadingElement>) => <h3 className={cn('text-base font-semibold text-navy-900', className)} {...p} />;
export const CardBody = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('p-5', className)} {...p} />;

export function StatCard({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <Card><CardBody className="flex items-center justify-between gap-4">
      <div><p className="text-sm text-navy-700/70">{label}</p><p className="mt-1 text-2xl font-bold text-navy-900">{value}</p></div>
      {icon && <div className="rounded-lg bg-sky-100 p-3 text-royal-600">{icon}</div>}
    </CardBody></Card>
  );
}
