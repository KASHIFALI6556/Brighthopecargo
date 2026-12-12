// TypeScript mirror of the SQL function public.calc_receipt(). Integer "fils" (1/1000 BHD) arithmetic,
// half-up rounding — identical results to PostgreSQL numeric. Keep the two in sync.
export interface ReceiptInput {
  weightKg: number; ratePerKg: number; insurance: number; packing: number;
  additional: number; discount: number; vatPercent: number; paid: number;
}
export interface ReceiptCalc {
  base: number; subtotal: number; taxable: number; vat: number; grand: number; paid: number; balance: number; error?: 'discount_exceeds_total';
}
const fils = (x: number) => Math.round((Number.isFinite(x) ? x : 0) * 1000);
const out = (f: number) => f / 1000;

export function calcReceipt(i: ReceiptInput): ReceiptCalc {
  const wMilli = fils(i.weightKg);
  const rateF = fils(i.ratePerKg);
  const baseF = Math.floor((wMilli * rateF + 500) / 1000);
  const subF = baseF + fils(i.insurance) + fils(i.packing);
  const taxF = subF + fils(i.additional) - fils(i.discount);
  const paidF = fils(i.paid);
  if (taxF < 0) return { base: out(baseF), subtotal: out(subF), taxable: out(taxF), vat: 0, grand: out(taxF), paid: out(paidF), balance: out(taxF - paidF), error: 'discount_exceeds_total' };
  const pctH = Math.round((Number.isFinite(i.vatPercent) ? i.vatPercent : 0) * 100);
  const vatF = Math.floor((taxF * pctH + 5000) / 10000);
  const grandF = taxF + vatF;
  return { base: out(baseF), subtotal: out(subF), taxable: out(taxF), vat: out(vatF), grand: out(grandF), paid: out(paidF), balance: out(grandF - paidF) };
}

export const money = (n: number | string | null | undefined, currency = 'BHD') =>
  `${Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${currency}`;
