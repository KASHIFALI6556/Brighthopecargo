import { MessageCircle } from 'lucide-react';
import { company } from '@/config/company';

/** Floating WhatsApp buttons (customer service 1 and 2). The phone numbers are deliberately not shown as text. Plain links: work without JavaScript. */
export function WhatsAppFloat({ label, names }: { label: string; names: string[] }) {
  return (
    <div className="fixed bottom-3 start-3 z-40 flex flex-col gap-2 sm:bottom-4 sm:start-4" dir="ltr">
      {company.whatsapp.map((n, i) => (
        <a key={n.e164} href={n.url} target="_blank" rel="noopener noreferrer" aria-label={`${label} - ${names[i] ?? ''}`}
          className="group flex items-center gap-2 rounded-full bg-[#25D366] p-2.5 text-white shadow-lg ring-2 ring-white transition hover:scale-105 hover:bg-[#1ebe5a] sm:px-4 sm:py-2.5">
          <MessageCircle className="h-6 w-6 shrink-0" aria-hidden />
          <span className="hidden text-sm font-semibold sm:inline">{names[i]}</span>
          <span className="sr-only sm:hidden">{i + 1}</span>
        </a>
      ))}
    </div>
  );
}
