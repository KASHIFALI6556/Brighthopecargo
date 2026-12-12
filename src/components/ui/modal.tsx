'use client';
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';

/** Accessible modal built on the native <dialog> element (focus trap + Esc handled by the browser). */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useI18n();
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal(); else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="w-full max-w-lg rounded-xl p-0 shadow-xl backdrop:bg-navy-950/60">
      <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
        <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
        <button onClick={onClose} aria-label={t('common.close')} className="rounded-md p-1 hover:bg-navy-50"><X className="h-5 w-5" /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
