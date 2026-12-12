import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';
import { Logo } from './logo';
import { company } from '@/config/company';
import type { Locale } from '@/lib/i18n/config';
import { getT } from '@/lib/i18n/get-dictionary';
import { getCompanyLive } from '@/lib/data/public';

export async function Footer({ locale }: { locale: Locale }) {
  const t = await getT(locale); const live = await getCompanyLive(company);
  const quick = [['/track', 'nav.track'], ['/book', 'nav.book'], ['/services', 'nav.services'], ['/destinations', 'nav.destinations'], ['/payment', 'nav.payment'], ['/about', 'nav.about'], ['/faq', 'nav.faq'], ['/terms', 'nav.terms'], ['/contact', 'nav.contact']];
  return (
    <footer className="bg-navy-900 text-sky-100">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-3">
        <div className="space-y-3">
          <Logo tone="light" showTagline size="md" src={live.logoUrl} />
          <p className="text-sm text-sky-200">{t('brand.established', { year: company.established })}</p>
          <p className="text-sm font-semibold text-sky-100">{t('intro.trust')}</p>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-sky-300">{t('footer.quickLinks')}</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
            {quick.map(([href, key]) => <li key={href}><Link href={`/${locale}${href}`} className="hover:underline">{t(key)}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-sky-300">{t('footer.contact')}</h2>
          <ul className="space-y-2 text-sm" dir="ltr">
            <li className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0 text-sky-300" /><a href={`mailto:${live.email}`} className="break-all hover:underline">{live.email}</a></li>
            {live.whatsapp.map((n, i) => <li key={n.e164} className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-sky-300" /><a href={n.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{t('whatsapp.cs', { n: i + 1 })} (WhatsApp)</a></li>)}
            <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" /><span>{live.address}</span></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 pb-24 pt-4 text-center text-xs text-sky-300 sm:pb-4">
        <span>© {new Date().getFullYear()} {company.name} · {t('about.vatLabel')} {company.vatNumber}</span>
        <span className="mx-2">·</span>
        <Link href={`/${locale}/login`} className="hover:underline">{t('nav.staffLogin')}</Link>
      </div>
    </footer>
  );
}
