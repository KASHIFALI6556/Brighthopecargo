// Pure cart logic (no React, no browser APIs) so it can be unit-tested.
export type LineType = 'cargo' | 'custom' | 'product' | 'packing';
export interface CartNames { en: string; ar?: string | null; ur?: string | null }
export interface CartLine {
  key: string; type: LineType; refId?: string; category?: CartNames;
  names: CartNames; quantity: number; notes?: string;
  unitPrice?: number | null; currency?: string;
}
export const MAX_QTY = 9999;
export const MAX_LINES = 100;
export const keyOf = (l: Pick<CartLine, 'type' | 'refId'>, uid?: string) => `${l.type}:${l.refId ?? uid ?? ''}`;

const clamp = (n: number) => Math.min(MAX_QTY, Math.max(0, Math.floor(Number.isFinite(n) ? n : 0)));

export function addLine(lines: CartLine[], line: CartLine): CartLine[] {
  const i = lines.findIndex((l) => l.key === line.key);
  if (i >= 0) return lines.map((l, idx) => (idx === i ? { ...l, quantity: clamp(l.quantity + line.quantity) } : l));
  if (lines.length >= MAX_LINES) return lines;
  const q = clamp(line.quantity);
  return q > 0 ? [...lines, { ...line, quantity: q }] : lines;
}
export const setQuantity = (lines: CartLine[], key: string, q: number): CartLine[] =>
  clamp(q) <= 0 ? lines.filter((l) => l.key !== key) : lines.map((l) => (l.key === key ? { ...l, quantity: clamp(q) } : l));
export const removeLine = (lines: CartLine[], key: string) => lines.filter((l) => l.key !== key);
export const setNotes = (lines: CartLine[], key: string, notes: string): CartLine[] =>
  lines.map((l) => (l.key === key ? { ...l, notes: notes.slice(0, 300) } : l));

export interface CartTotals {
  cargoLines: number; cargoUnits: number; productLines: number; packingLines: number;
  pricedSubtotal: number; unpricedProducts: number; currency: string;
}
export function totals(lines: CartLine[]): CartTotals {
  let pricedSubtotal = 0, unpricedProducts = 0, cargoLines = 0, cargoUnits = 0, productLines = 0, packingLines = 0;
  for (const l of lines) {
    if (l.type === 'cargo' || l.type === 'custom') { cargoLines++; cargoUnits += l.quantity; }
    else if (l.type === 'product') {
      productLines++;
      if (typeof l.unitPrice === 'number') pricedSubtotal += Math.round(l.unitPrice * 1000) * l.quantity; else unpricedProducts++;
    } else if (l.type === 'packing') packingLines++;
  }
  return { cargoLines, cargoUnits, productLines, packingLines, pricedSubtotal: pricedSubtotal / 1000, unpricedProducts, currency: 'BHD' };
}

const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
/** Validate untrusted localStorage content. Anything malformed is dropped, never trusted. */
export function sanitize(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  const out: CartLine[] = [];
  for (const r of raw.slice(0, MAX_LINES)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const type = o.type;
    if (type !== 'cargo' && type !== 'custom' && type !== 'product' && type !== 'packing') continue;
    const names = o.names as Record<string, unknown> | undefined;
    if (!names || !isStr(names.en, 100)) continue;
    const refId = typeof o.refId === 'string' && /^[0-9a-f-]{36}$/i.test(o.refId) ? o.refId : undefined;
    if (type !== 'custom' && !refId) continue;
    const q = clamp(Number(o.quantity));
    if (q <= 0 || !isStr(o.key, 80)) continue;
    const opt = (v: unknown) => (typeof v === 'string' && v.length <= 100 ? v : null);
    const cat = o.category as Record<string, unknown> | undefined;
    out.push({
      key: o.key, type, refId, quantity: q,
      names: { en: names.en, ar: opt(names.ar), ur: opt(names.ur) },
      category: cat && isStr(cat.en, 100) ? { en: cat.en, ar: opt(cat.ar), ur: opt(cat.ur) } : undefined,
      notes: typeof o.notes === 'string' ? o.notes.slice(0, 300) : undefined,
      unitPrice: typeof o.unitPrice === 'number' && o.unitPrice >= 0 ? o.unitPrice : null,
      currency: typeof o.currency === 'string' && /^[A-Z]{3}$/.test(o.currency) ? o.currency : undefined,
    });
  }
  return out;
}

/** Items payload for the booking API (server re-reads names/prices from the DB; we send ids only). */
export const toSubmitItems = (lines: CartLine[]) =>
  lines.map((l) => ({
    type: l.type, quantity: l.quantity, ...(l.notes ? { notes: l.notes } : {}),
    ...(l.type === 'custom' ? { name: l.names.en } : { id: l.refId }),
  }));
