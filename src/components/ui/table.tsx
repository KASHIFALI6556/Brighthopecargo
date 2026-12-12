import { cn } from '@/lib/utils';

export const TableWrap = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('overflow-x-auto rounded-xl border border-navy-100 bg-white', className)} {...p} />;
export const Table = ({ className, ...p }: React.TableHTMLAttributes<HTMLTableElement>) => <table className={cn('w-full text-sm', className)} {...p} />;
export const THead = ({ className, ...p }: React.HTMLAttributes<HTMLTableSectionElement>) => <thead className={cn('bg-navy-50 text-navy-800', className)} {...p} />;
export const TH = ({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) => <th className={cn('px-4 py-3 text-start font-semibold', className)} {...p} />;
export const TR = ({ className, ...p }: React.HTMLAttributes<HTMLTableRowElement>) => <tr className={cn('border-t border-navy-100 hover:bg-sky-50/60', className)} {...p} />;
export const TD = ({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => <td className={cn('px-4 py-3 text-navy-900', className)} {...p} />;
