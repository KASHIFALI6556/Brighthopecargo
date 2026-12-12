'use client';
import { Check, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCart } from '@/lib/cart/provider';
import { useI18n } from '@/lib/i18n/provider';
import type { CartLine } from '@/lib/cart/cart';

export function AddToCartButton({ line, disabled, labelKey = 'shop.addToCart' }: { line: CartLine; disabled?: boolean; labelKey?: string }) {
  const { t } = useI18n();
  const cart = useCart();
  const inCart = cart.lines.find((l) => l.key === line.key);
  return (
    <Button size="sm" variant={inCart ? 'secondary' : 'primary'} disabled={disabled} onClick={() => cart.add({ ...line, quantity: 1 })} className="w-full">
      {inCart ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
      {inCart ? `${t('cart.inCart')} (${inCart.quantity}) +1` : t(labelKey)}
    </Button>
  );
}
