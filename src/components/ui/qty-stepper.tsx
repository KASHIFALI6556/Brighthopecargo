'use client';
import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Quantity control. The text box keeps its own draft so you can clear it and type a new number
 * without the value snapping (or the item being removed) mid-edit. − at 1 reports 0 (callers treat that as "remove").
 */
export function QtyStepper({ value, onChange, decLabel, incLabel, className }: { value: number; onChange: (n: number) => void; decLabel: string; incLabel: string; className?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  const btn = 'flex h-9 w-9 items-center justify-center rounded-lg border border-navy-100 bg-white text-navy-800 hover:bg-sky-50 focus-visible:ring-2';
  return (
    <div className={cn('inline-flex items-center gap-1.5', className)} dir="ltr">
      <button type="button" className={btn} onClick={() => onChange(value - 1)} aria-label={decLabel}><Minus className="h-4 w-4" /></button>
      <input inputMode="numeric" aria-label="Quantity" value={text}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
          setText(digits);
          const n = parseInt(digits, 10);
          if (!Number.isNaN(n) && n >= 1) onChange(n);          // empty / 0 while typing: wait, don't act
        }}
        onBlur={() => setText(String(value))}                    // leaving the box empty restores the last valid quantity
        className="h-9 w-12 rounded-lg border border-navy-100 text-center text-sm font-semibold" />
      <button type="button" className={btn} onClick={() => onChange(value + 1)} aria-label={incLabel}><Plus className="h-4 w-4" /></button>
    </div>
  );
}
