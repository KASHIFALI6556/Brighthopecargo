'use client';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

export function CopyButton({ value, label, copiedLabel, className }: { value: string; label: string; copiedLabel: string; className?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); }
    catch {                                              // clipboard API blocked (http / old browser): legacy fallback
      const ta = document.createElement('textarea'); ta.value = value; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } finally { ta.remove(); }
    }
    setDone(true); setTimeout(() => setDone(false), 2000);
  }
  return (
    <button type="button" onClick={copy} aria-live="polite"
      className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-royal-500/30 bg-sky-50 px-3 text-sm font-medium text-royal-700 hover:bg-sky-100', className)}>
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{done ? copiedLabel : label}
    </button>
  );
}
