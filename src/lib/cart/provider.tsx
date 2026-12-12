'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { addLine, removeLine, sanitize, setNotes, setQuantity, totals, type CartLine, type CartTotals } from './cart';

const STORAGE_KEY = 'bhc_cart_v1';
interface CartApi {
  lines: CartLine[]; hydrated: boolean; count: number; totals: CartTotals;
  add: (l: CartLine) => void; setQty: (key: string, q: number) => void; remove: (key: string) => void;
  setNote: (key: string, n: string) => void; clear: () => void;
}
const CartContext = createContext<CartApi | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const read = () => { try { setLines(sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'))); } catch { setLines([]); } };
    read(); setHydrated(true);
    const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY) read(); };   // keep tabs in sync
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lines)); } catch { /* storage full/blocked: cart still works in memory */ }
  }, [lines, hydrated]);

  const add = useCallback((l: CartLine) => setLines((c) => addLine(c, l)), []);
  const setQty = useCallback((k: string, q: number) => setLines((c) => setQuantity(c, k, q)), []);
  const remove = useCallback((k: string) => setLines((c) => removeLine(c, k)), []);
  const setNote = useCallback((k: string, n: string) => setLines((c) => setNotes(c, k, n)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartApi>(() => ({
    lines, hydrated, count: lines.reduce((n, l) => n + l.quantity, 0), totals: totals(lines), add, setQty, remove, setNote, clear,
  }), [lines, hydrated, add, setQty, remove, setNote, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => { const c = useContext(CartContext); if (!c) throw new Error('useCart needs <CartProvider>'); return c; };
