'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, ShoppingCart, X } from 'lucide-react';
import { LanguageSwitcher } from './language-switcher';
import { useCart } from '@/lib/cart/provider';
import { cn } from '@/lib/utils';

export interface NavLink { href: string; label: string }

export function HeaderNav({ locale, links, labels }: { locale: string; links: NavLink[]; labels: { menu: string; cart: string; close: string } }) {
  const pathname = usePathname();
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => pathname === `/${locale}${href}` || pathname.startsWith(`/${locale}${href}/`);
  const linkCls = (a: boolean) => cn('whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition', a ? 'bg-royal-600 text-white' : 'text-navy-800 hover:bg-sky-100');
  return (
    <>
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="hidden sm:block"><Suspense fallback={null}><LanguageSwitcher /></Suspense></div>
        <Link href={`/${locale}/cart`} aria-label={`${labels.cart} (${count})`}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-navy-100 text-navy-800 hover:bg-sky-100">
          <ShoppingCart className="h-5 w-5" />
          {count > 0 && <span className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-royal-600 px-1 text-[11px] font-bold text-white" dir="ltr">{count > 99 ? '99+' : count}</span>}
        </Link>
        <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-navy-100 lg:hidden"
          aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? labels.close : labels.menu} onClick={() => setOpen((o) => !o)}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      <nav aria-label="Main" className="col-span-full hidden border-t border-navy-100 py-1.5 lg:block">
        <ul className="flex flex-wrap items-center justify-center gap-1">
          {links.map((l) => <li key={l.href}><Link href={`/${locale}${l.href}`} aria-current={isActive(l.href) ? 'page' : undefined} className={linkCls(isActive(l.href))}>{l.label}</Link></li>)}
        </ul>
      </nav>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="col-span-full border-t border-navy-100 pb-3 pt-2 lg:hidden">
          <ul className="grid grid-cols-2 gap-1.5">
            {links.map((l) => <li key={l.href}><Link href={`/${locale}${l.href}`} onClick={() => setOpen(false)} aria-current={isActive(l.href) ? 'page' : undefined} className={cn(linkCls(isActive(l.href)), 'block')}>{l.label}</Link></li>)}
          </ul>
          <div className="mt-3 sm:hidden"><Suspense fallback={null}><LanguageSwitcher /></Suspense></div>
        </nav>
      )}
    </>
  );
}
