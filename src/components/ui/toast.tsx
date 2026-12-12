'use client';
import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem { id: number; kind: ToastKind; message: string }
const ToastContext = createContext<{ toast: (message: string, kind?: ToastKind) => void } | null>(null);
const icon = { success: CheckCircle2, error: AlertCircle, info: Info } as const;
const tone = { success: 'border-emerald-300', error: 'border-red-300', info: 'border-sky-300' } as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = (id: number) => setItems((l) => l.filter((i) => i.id !== id));
  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l, { id, kind, message }]);
    setTimeout(() => dismiss(id), 5000);
  }, []);
  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed end-4 top-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {items.map((i) => { const Icon = icon[i.kind]; return (
          <div key={i.id} className={cn('pointer-events-auto flex items-start gap-2 rounded-lg border bg-white p-3 text-sm shadow-lg', tone[i.kind])}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0" /><p className="flex-1 text-navy-900">{i.message}</p>
            <button onClick={() => dismiss(i.id)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>); })}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => { const c = useContext(ToastContext); if (!c) throw new Error('useToast needs <ToastProvider>'); return c.toast; };
