'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, ShoppingCart, StickyNote, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { Card, CardBody } from '@/components/ui/card';
import { useCart } from '@/lib/cart/provider';
import { useI18n } from '@/lib/i18n/provider';
import { pick } from '@/lib/i18n/localized';
import { cn } from '@/lib/utils';
import type { CargoCategory } from '@/lib/data/public';
import { CustomItemForm } from './custom-item-form';

export function ItemsCatalog({ categories }: { categories: CargoCategory[] }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const [q, setQ] = useState('');
  const [active, setActive] = useState('all');
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const line = (key: string) => cart.lines.find((l) => l.key === key);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return categories
      .filter((c) => active === 'all' || c.slug === active)
      .map((c) => ({ ...c, items: c.items.filter((i) => !needle || `${i.name_en} ${i.name_ar ?? ''} ${i.name_ur ?? ''}`.toLowerCase().includes(needle)) }))
      .filter((c) => c.items.length > 0);
  }, [categories, q, active]);

  if (categories.length === 0) return <p role="status" className="rounded-lg bg-sky-50 p-4 text-navy-800">{t('items.unavailable')}</p>;

  return (
    <div className="space-y-6 pb-24">
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-700/50" aria-hidden />
          <Input type="search" aria-label={t('items.search')} placeholder={t('items.search')} value={q} onChange={(e) => setQ(e.target.value)} className="ps-9" />
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('items.title')}>
          {[{ slug: 'all', label: t('items.all') }, ...categories.map((c) => ({ slug: c.slug, label: pick(c as never, 'name', locale) }))].map((c) => (
            <button key={c.slug} role="tab" aria-selected={active === c.slug} onClick={() => setActive(c.slug)}
              className={cn('rounded-full border px-4 py-1.5 text-sm font-medium transition', active === c.slug ? 'border-royal-600 bg-royal-600 text-white' : 'border-navy-100 bg-white text-navy-800 hover:bg-sky-50')}>{c.label}</button>
          ))}
        </div>
      </div>

      {filtered.length === 0 && <p role="status" className="py-8 text-center text-navy-700/70">{t('items.noResults')}</p>}

      {filtered.map((cat) => (
        <section key={cat.id} aria-labelledby={`cat-${cat.slug}`}>
          <h2 id={`cat-${cat.slug}`} className="mb-3 text-lg font-bold text-navy-900">{pick(cat as never, 'name', locale)}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cat.items.map((item) => {
              const key = `cargo:${item.id}`; const l = line(key); const name = pick(item as never, 'name', locale);
              return (
                <Card key={item.id} className={cn(l && 'border-royal-500 ring-1 ring-royal-500/30')}>
                  <CardBody className="space-y-2 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-navy-900">{name}</span>
                      {l ? (
                        <QtyStepper value={l.quantity} onChange={(n) => cart.setQty(key, n)} decLabel={t('items.decrease')} incLabel={t('items.increase')} />
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => cart.add({ key, type: 'cargo', refId: item.id, quantity: 1,
                          names: { en: item.name_en, ar: item.name_ar, ur: item.name_ur }, category: { en: cat.name_en, ar: cat.name_ar, ur: cat.name_ur } })}>
                          <Plus className="h-4 w-4" />{t('items.add')}
                        </Button>
                      )}
                    </div>
                    {l && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-3 text-xs">
                          <button type="button" onClick={() => setNoteOpen(noteOpen === key ? null : key)} className="inline-flex items-center gap-1 text-royal-700 hover:underline"><StickyNote className="h-3.5 w-3.5" />{t('items.note')}</button>
                          <button type="button" onClick={() => cart.remove(key)} className="inline-flex items-center gap-1 text-red-600 hover:underline"><Trash2 className="h-3.5 w-3.5" />{t('items.remove')}</button>
                        </div>
                        {(noteOpen === key || l.notes) && <Input aria-label={t('items.note')} placeholder={t('items.note')} maxLength={300} value={l.notes ?? ''} onChange={(e) => cart.setNote(key, e.target.value)} />}
                      </div>
                    )}
                  </CardBody>
                </Card>
              );
            })}
          </div>
        </section>
      ))}

      <CustomItemForm />

      {cart.count > 0 && (
        <Link href={`/${locale}/cart`} className="fixed bottom-4 end-4 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-royal-600 px-5 text-sm font-semibold text-white shadow-xl ring-2 ring-white hover:bg-royal-700">
          <ShoppingCart className="h-4 w-4" />{t('items.viewCart')} <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs" dir="ltr">{cart.count}</span>
        </Link>
      )}
    </div>
  );
}
