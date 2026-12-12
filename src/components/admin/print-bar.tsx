'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Download, MessageCircle, Printer } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { cn } from '@/lib/utils';

/** Print / PDF / WhatsApp / format switch. Hidden when printing. `targetId` is the element rendered to PDF. */
export function PrintBar({ targetId, fileName, waHref, baseHref, format, formats }: { targetId: string; fileName: string; waHref?: string; baseHref: string; format: string; formats?: { key: string; label: string }[] }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const pdf = async () => {
    setBusy(true);
    try {
      const el = document.getElementById(targetId); if (!el) return;
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      const img = canvas.toDataURL('image/png');
      const thermal = format === 'thermal';
      const wMm = thermal ? 80 : 210; const hMm = (canvas.height * wMm) / canvas.width;
      const doc = new jsPDF({ unit: 'mm', format: thermal ? [wMm, Math.max(hMm, 60)] : 'a4', orientation: 'portrait' });
      const pageH = doc.internal.pageSize.getHeight();
      if (thermal || hMm <= pageH) doc.addImage(img, 'PNG', 0, 0, wMm, hMm);
      else { let y = 0; while (y < hMm) { doc.addImage(img, 'PNG', 0, -y, wMm, hMm); y += pageH; if (y < hMm) doc.addPage(); } }
      doc.save(`${fileName}.pdf`);
    } finally { setBusy(false); }
  };
  const b = 'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium';
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden" data-testid="print-bar">
      <button onClick={() => window.print()} className={cn(b, 'bg-royal-600 text-white')}><Printer className="h-4 w-4" />{t('a.rc.print')}</button>
      <button onClick={pdf} disabled={busy} className={cn(b, 'bg-sky-100 text-navy-800 disabled:opacity-60')}><Download className="h-4 w-4" />{busy ? '…' : t('a.rc.pdf')}</button>
      {waHref && <a href={waHref} target="_blank" rel="noopener noreferrer" className={cn(b, 'bg-emerald-600 text-white')}><MessageCircle className="h-4 w-4" />{t('a.bk.whatsapp')}</a>}
      {formats?.map((f) => <Link key={f.key} href={`${baseHref}?fmt=${f.key}`} className={cn(b, f.key === format ? 'bg-navy-900 text-white' : 'bg-white text-navy-800 ring-1 ring-navy-100')}>{f.label}</Link>)}
    </div>
  );
}
