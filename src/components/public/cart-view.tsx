'use client';
import Link from 'next/link';
import { ArrowRight, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { Alert } from '@/components/ui/alert';
import { useCart } from '@/lib/cart/provider';
import { useI18n } from '@/lib/i18n/provider';
import { formatMoney, pick } from '@/lib/i18n/localized';
import type { CartLine } from '@/lib/cart/cart';
import type { Service } from '@/lib/data/public';
import { CustomItemForm } from './custom-item-form';

function Row({ line }: { line: CartLine }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const name = (line.names[locale] as string | null | undefined) || line.names.en;
  const cat = line.category ? ((line.category[locale] as string | null | undefined) || line.category.en) : null;
  const priced = typeof line.unitPrice === 'number';
  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-navy-900">{name}</p>
          {cat && <p className="text-xs text-navy-700/70">{cat}</p>}
          {line.type === 'product' && <p className="text-xs text-navy-700/70" dir="ltr">{priced ? `${t('cart.unitPrice')}: ${formatMoney(line.unitPrice as number, line.currency ?? 'BHD', locale)}` : t('cart.priceOnRequest')}</p>}
        </div>
        <div className="flex items-center gap-3">
          <QtyStepper value={line.quantity} onChange={(n) => cart.setQty(line.key, n)} decLabel={t('items.decrease')} incLabel={t('items.increase')} />
          {line.type === 'product' && priced && <span className="w-24 text-end text-sm font-semibold" dir="ltr">{formatMoney((line.unitPrice as number) * line.quantity, line.currency ?? 'BHD', locale)}</span>}
          <button type="button" onClick={() => cart.remove(line.key)} aria-label={`${t('items.remove')}: ${name}`} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
      <Input aria-label={t('items.note')} placeholder={t('items.note')} maxLength={300} value={line.notes ?? ''} onChange={(e) => cart.setNote(line.key, e.target.value)} className="h-9" />
    </li>
  );
}

function Section({ title, help, lines }: { title: string; help: string; lines: CartLine[] }) {
  if (lines.length === 0) return null;
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle><p className="mt-0.5 text-sm text-navy-700/70">{help}</p></CardHeader>
      <CardBody className="py-1"><ul className="divide-y divide-navy-100">{lines.map((l) => <Row key={l.key} line={l} />)}</ul></CardBody>
    </Card>
  );
}

export function CartView({ packingOptions }: { packingOptions: Service[] }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  if (!cart.hydrated) return <div className="h-40 animate-pulse rounded-xl bg-navy-50" aria-hidden />;

  const cargo = cart.lines.filter((l) => l.type === 'cargo' || l.type === 'custom');
  const products = cart.lines.filter((l) => l.type === 'product');
  const packing = cart.lines.filter((l) => l.type === 'packing');
  const tot = cart.totals;

  if (cart.lines.length === 0) {
    return (
      <div className="space-y-6">
        <Card><CardBody className="space-y-4 py-10 text-center">
          <p className="text-lg font-semibold text-navy-900">{t('cart.empty')}</p><p className="text-navy-700/70">{t('cart.emptyHelp')}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={`/${locale}/items`} className="rounded-lg bg-royal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-royal-700">{t('cart.browseItems')}</Link>
            <Link href={`/${locale}/shop`} className="rounded-lg bg-sky-100 px-5 py-2.5 text-sm font-semibold text-navy-800 hover:bg-sky-200">{t('cart.browseShop')}</Link>
          </div>
        </CardBody></Card>
        <CustomItemForm />
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <Section title={t('cart.cargoSection')} help={t('cart.cargoHelp')} lines={cargo} />
        <Section title={t('cart.productsSection')} help={t('cart.productsHelp')} lines={products} />
        <Section title={t('cart.packingSection')} help={t('cart.packingHelp')} lines={packing} />
        <CustomItemForm />
        {packingOptions.length > 0 && (
          <Card><CardBody className="space-y-3">
            <h2 className="font-semibold text-navy-900">{t('cart.packingAdd')}</h2>
            <div className="flex flex-wrap gap-2">
              {packingOptions.map((p) => {
                const key = `packing:${p.id}`; const has = cart.lines.some((l) => l.key === key);
                return <Button key={p.id} size="sm" variant={has ? 'ghost' : 'secondary'} disabled={has}
                  onClick={() => cart.add({ key, type: 'packing', refId: p.id, quantity: 1, names: { en: p.name_en, ar: p.name_ar, ur: p.name_ur }, unitPrice: p.price, currency: 'BHD' })}>
                  {pick(p as never, 'name', locale)}{has ? ` · ${t('cart.inCart')}` : ''}</Button>;
              })}
            </div>
          </CardBody></Card>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-40 lg:self-start">
        <Card><CardBody className="space-y-3">
          <p className="text-sm text-navy-700/70">{t('cart.lines', { n: cart.lines.length })} · <span dir="ltr">{cart.count}</span></p>
          {tot.productLines > 0 && (
            <div className="flex items-center justify-between text-sm"><span>{t('cart.subtotal')}</span><strong dir="ltr">{formatMoney(tot.pricedSubtotal, 'BHD', locale)}</strong></div>
          )}
          <p className="text-xs text-navy-700/70">{t('cart.pricingNote')}</p>
          {tot.cargoLines === 0 && <Alert variant="info">{t('cart.needCargo')}</Alert>}
          <Link href={tot.cargoLines === 0 ? `/${locale}/items` : `/${locale}/book`}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-royal-600 font-semibold text-white hover:bg-royal-700">
            {tot.cargoLines === 0 ? t('cart.browseItems') : t('cart.proceed')}<ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </Link>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => { if (window.confirm(t('cart.clear') + '?')) cart.clear(); }}>{t('cart.clear')}</Button>
        </CardBody></Card>
      </aside>
    </div>
  );
}
