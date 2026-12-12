'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardBody } from '@/components/ui/card';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { useCart } from '@/lib/cart/provider';
import { useI18n } from '@/lib/i18n/provider';

export function CustomItemForm() {
  const { t } = useI18n();
  const { add } = useCart();
  const [name, setName] = useState(''); const [qty, setQty] = useState(1); const [err, setErr] = useState('');
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) { setErr(t('v.required')); return; }
    add({ key: `custom:${crypto.randomUUID()}`, type: 'custom', names: { en: n.slice(0, 100) }, quantity: Math.max(1, qty) });
    setName(''); setQty(1); setErr('');
  }
  return (
    <Card>
      <CardBody>
        <h2 className="mb-3 font-semibold text-navy-900">{t('items.customTitle')}</h2>
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1"><Input label={t('items.customName')} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} error={err} /></div>
          <QtyStepper value={qty} onChange={(n) => setQty(Math.max(1, n))} decLabel={t('items.decrease')} incLabel={t('items.increase')} />
          <Button type="submit" variant="secondary"><Plus className="h-4 w-4" />{t('items.customAdd')}</Button>
        </form>
      </CardBody>
    </Card>
  );
}
