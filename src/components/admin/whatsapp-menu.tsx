import { MessageCircle } from 'lucide-react';
import { waLinkFor, trackingUrl } from '@/lib/whatsapp-company';
import { WA_KINDS, type WaKind, type WaLocale } from '@/lib/whatsapp';
import { cn } from '@/lib/utils';

interface Props {
  locale: WaLocale; phone: string | null; label: string; note: string; noPhone: string; kindLabels: Record<WaKind, string>;
  sno: string; name?: string | null; tracking?: string | null; total: string; paid: string; balance: string; receiptNo?: string | null; receiver?: string | null;
  className?: string; align?: 'start' | 'end';
}

/** Click-to-chat menu: opens WhatsApp with a ready, localized message. It never claims the message was sent. */
export function WhatsAppMenu(p: Props) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  const ctx = { name: p.name, sno: p.sno, tracking: p.tracking, trackUrl: p.tracking ? trackingUrl(site, p.locale, p.tracking) : '', total: p.total, paid: p.paid, balance: p.balance, receiptNo: p.receiptNo, receiver: p.receiver };
  return (
    <details className={cn('relative', p.className)}>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white"><MessageCircle className="h-4 w-4" />{p.label}</summary>
      <div className={cn('absolute z-20 mt-1 w-64 rounded-xl border border-navy-100 bg-white p-2 shadow-lg', p.align === 'end' ? 'end-0' : 'start-0')}>
        {WA_KINDS.map((k) => {
          const href = waLinkFor(k, p.locale, p.phone, ctx);
          return href
            ? <a key={k} href={href} target="_blank" rel="noopener noreferrer" className="block rounded-lg px-3 py-2 text-sm hover:bg-sky-50">{p.kindLabels[k]}</a>
            : <span key={k} className="block cursor-not-allowed rounded-lg px-3 py-2 text-sm text-navy-700/40" title={p.noPhone}>{p.kindLabels[k]}</span>;
        })}
        <p className="mt-1 border-t border-navy-100 px-3 pt-2 text-xs text-navy-700/70">{p.note}</p>
      </div>
    </details>
  );
}
