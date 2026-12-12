import { company } from '@/config/company';
import { money } from '@/lib/admin/calc';
import type { BookingDoc } from '@/lib/admin/booking-doc';

const dt = (iso: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bahrain' }).format(new Date(iso));
const d = (iso: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Bahrain' }).format(new Date(iso));
const METHOD: Record<string, string> = { cash: 'Cash', bank_transfer: 'Bank Transfer', online: 'Online Payment', card: 'Card', cheque: 'Cheque', other: 'Other' };

export function Stamp() {
  return (
    <div className="inline-flex h-24 w-24 -rotate-12 flex-col items-center justify-center rounded-full border-[3px] border-double border-royal-700 text-center text-royal-700" style={{ borderColor: '#1d4ed8', color: '#1d4ed8' }}>
      <span className="text-[9px] font-extrabold leading-tight">BRIGHT HOPE<br />CARGO</span><span className="my-0.5 text-[8px]">★ ★ ★</span><span className="text-[7px] leading-tight">MANAMA · BAHRAIN<br />EST. 2016</span>
    </div>
  );
}

/** Professional A4 receipt. Pure markup so it prints, exports to PDF and renders in tests identically. */
export function ReceiptA4({ b, qr }: { b: BookingDoc; qr: string }) {
  const cell = 'border border-slate-300 px-2 py-1.5 align-top';
  const th = `${cell} bg-slate-100 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700`;
  return (
    <div id="receipt-sheet" className="mx-auto w-[794px] max-w-full bg-white p-8 text-[12px] leading-snug text-slate-900 shadow print:w-full print:p-0 print:shadow-none" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }} data-testid="receipt-a4">
      <div className="flex items-start justify-between border-b-4 pb-3" style={{ borderColor: '#0f2a5c' }}>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-circle.png" alt="Bright Hope Cargo" width={72} height={72} className="h-[72px] w-[72px] rounded-full" />
          <div><h1 className="text-xl font-extrabold tracking-wide" style={{ color: '#0f2a5c' }}>{company.name}</h1>
            <p className="text-[11px] font-semibold" style={{ color: '#1d4ed8' }}>{company.tagline}</p>
            <p className="text-[10px] text-slate-600">{company.address}</p>
            <p className="text-[10px] text-slate-600">{company.email} · {company.whatsapp.map((w) => w.display).join(' / ')}</p>
            <p className="text-[10px] font-semibold text-slate-700">VAT No: {company.vatNumber}</p></div>
        </div>
        <div className="text-right"><div className="rounded px-3 py-1 text-sm font-extrabold tracking-widest text-white" style={{ background: '#0f2a5c' }}>CARGO RECEIPT</div>
          <table className="ml-auto mt-2 text-[11px]"><tbody>
            <tr><td className="pr-2 text-slate-500">S.No</td><td className="font-bold" dir="ltr">{b.sno}</td></tr>
            <tr><td className="pr-2 text-slate-500">Receipt No</td><td className="font-bold" dir="ltr">{b.bookingReceipt?.receipt_number ?? '—'}</td></tr>
            <tr><td className="pr-2 text-slate-500">Tracking</td><td className="font-bold" dir="ltr">{b.tracking}</td></tr>
            <tr><td className="pr-2 text-slate-500">Date</td><td className="font-bold">{dt(b.createdAt)}</td></tr></tbody></table></div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <table className="w-full border-collapse"><thead><tr><th className={th} colSpan={2}>Sender Details</th></tr></thead><tbody>
          <tr><td className={`${cell} w-24 text-slate-500`}>Name</td><td className={`${cell} font-semibold`}>{b.sender.name}</td></tr>
          <tr><td className={`${cell} text-slate-500`}>Mobile</td><td className={cell} dir="ltr">{b.sender.phone}</td></tr>
          <tr><td className={`${cell} text-slate-500`}>CPR</td><td className={cell} dir="ltr">{b.sender.cpr ?? '—'}</td></tr>
          <tr><td className={`${cell} text-slate-500`}>Address</td><td className={cell}>{b.sender.address ?? '—'}</td></tr></tbody></table>
        <table className="w-full border-collapse"><thead><tr><th className={th} colSpan={2}>Receiver Details</th></tr></thead><tbody>
          <tr><td className={`${cell} w-24 text-slate-500`}>Name</td><td className={`${cell} font-semibold`}>{b.receiver.name}</td></tr>
          <tr><td className={`${cell} text-slate-500`}>Mobile</td><td className={cell} dir="ltr">{b.receiver.phone}</td></tr>
          <tr><td className={`${cell} text-slate-500`}>Location</td><td className={cell}>{[b.receiver.village, b.receiver.city, b.receiver.district].filter(Boolean).join(', ') || '—'}{b.receiver.police ? ` · P.S. ${b.receiver.police}` : ''}</td></tr>
          <tr><td className={`${cell} text-slate-500`}>Address</td><td className={cell}>{b.receiver.address ?? '—'}{b.receiver.landmark ? ` (near ${b.receiver.landmark})` : ''}</td></tr></tbody></table>
      </div>

      <table className="mt-3 w-full border-collapse"><thead><tr>{['Destination', 'Shipping Mode', 'Boxes', 'Weight (kg)', 'Rate / KG', 'Hub'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody><tr><td className={cell}>{b.country}{b.city ? ` — ${b.city}` : ''}</td><td className={cell}>{b.mode ?? '—'}</td><td className={cell} dir="ltr">{b.boxes}</td><td className={cell} dir="ltr">{b.weight.toFixed(3)}</td><td className={cell} dir="ltr">{money(b.rate, b.currency)}</td><td className={cell}>{b.hub}</td></tr></tbody></table>

      <div className="mt-3 grid grid-cols-5 gap-3">
        <table className="col-span-3 w-full border-collapse self-start"><thead><tr><th className={th}>Items</th><th className={`${th} w-16 text-right`}>Qty</th></tr></thead><tbody>
          {b.items.length === 0 && <tr><td className={cell} colSpan={2}>—</td></tr>}
          {b.items.map((i) => <tr key={i.id}><td className={cell}>{i.description}</td><td className={`${cell} text-right`} dir="ltr">{i.quantity}</td></tr>)}</tbody></table>
        <table className="col-span-2 w-full border-collapse self-start"><thead><tr><th className={th} colSpan={2}>Charges ({b.currency})</th></tr></thead><tbody>
          {([['Weight × Rate', b.weight * b.rate], ['Insurance', b.insurance], ['Packing', b.packing], ['Additional Charges', b.additional], ['Discount', -b.discount]] as [string, number][]).map(([k, v]) =>
            <tr key={k}><td className={cell}>{k}</td><td className={`${cell} text-right`} dir="ltr">{v < 0 ? '−' : ''}{Math.abs(v).toFixed(3)}</td></tr>)}
          <tr><td className={cell}>VAT ({b.vatPercent}%)</td><td className={`${cell} text-right`} dir="ltr">{b.vat.toFixed(3)}</td></tr>
          <tr className="bg-slate-100 font-bold"><td className={cell}>GRAND TOTAL</td><td className={`${cell} text-right`} dir="ltr">{b.total.toFixed(3)}</td></tr>
          <tr><td className={cell}>Paid Amount</td><td className={`${cell} text-right`} dir="ltr">{b.paid.toFixed(3)}</td></tr>
          <tr className="font-bold" style={{ color: b.balance > 0 ? '#b91c1c' : '#047857' }}><td className={cell}>Remaining Balance</td><td className={`${cell} text-right`} dir="ltr">{b.balance.toFixed(3)}</td></tr>
          <tr><td className={cell}>Payment Method</td><td className={`${cell} text-right`}>{b.lastMethod ? METHOD[b.lastMethod] ?? b.lastMethod : '—'}</td></tr></tbody></table>
      </div>

      {(b.instructions || b.notes) && <p className="mt-2 text-[11px] text-slate-600"><b>Notes:</b> {[b.instructions, b.notes].filter(Boolean).join(' · ')}</p>}

      <div className="mt-6 grid grid-cols-3 items-end gap-4 text-center text-[11px]">
        <div><div className="mb-1 h-14 border-b border-slate-500" /><p className="font-semibold">Customer Signature</p></div>
        <div className="flex flex-col items-center"><Stamp /><p className="mt-1 font-semibold">Company Stamp</p></div>
        <div><div className="mb-1 h-14 border-b border-slate-500" /><p className="font-semibold">Authorized Signature</p></div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-slate-300 pt-2 text-[10px] text-slate-600">
        <p className="max-w-[560px]">Goods are accepted subject to the company&apos;s terms and conditions. Keep this receipt for tracking: {company.email}. Thank you for choosing {company.name}.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="Tracking QR" width={64} height={64} className="h-16 w-16" />
      </div>
    </div>
  );
}

/** 80 mm thermal roll receipt. */
export function ReceiptThermal({ b, qr }: { b: BookingDoc; qr: string }) {
  const row = (k: string, v: React.ReactNode, bold = false) => <div className={`flex justify-between gap-2 ${bold ? 'font-bold' : ''}`}><span>{k}</span><span dir="ltr">{v}</span></div>;
  return (
    <div id="receipt-sheet" className="mx-auto w-[302px] bg-white p-3 text-[11px] leading-tight text-black shadow print:shadow-none" style={{ fontFamily: '"Courier New", monospace' }} data-testid="receipt-thermal">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-circle.png" alt="" width={56} height={56} className="mx-auto h-14 w-14 rounded-full" />
        <p className="mt-1 text-sm font-extrabold">{company.name}</p><p>{company.tagline}</p><p>{company.address}</p><p>{company.whatsapp[0].display}</p><p>VAT: {company.vatNumber}</p></div>
      <hr className="my-2 border-dashed border-black" />
      {row('S.No', b.sno, true)}{row('Tracking', b.tracking)}{row('Receipt', b.bookingReceipt?.receipt_number ?? '—')}{row('Date', d(b.createdAt))}
      <hr className="my-2 border-dashed border-black" />
      <p><b>From:</b> {b.sender.name} <span dir="ltr">{b.sender.phone}</span></p>
      <p><b>To:</b> {b.receiver.name} <span dir="ltr">{b.receiver.phone}</span></p>
      <p><b>Dest:</b> {b.country}{b.city ? `, ${b.city}` : ''}</p><p><b>Mode:</b> {b.mode ?? '—'}</p>
      {row('Boxes', b.boxes)}{row('Weight kg', b.weight.toFixed(3))}{row('Rate/KG', b.rate.toFixed(3))}
      <hr className="my-2 border-dashed border-black" />
      {b.items.map((i) => <div key={i.id} className="flex justify-between"><span>{i.description}</span><span dir="ltr">x{i.quantity}</span></div>)}
      <hr className="my-2 border-dashed border-black" />
      {row('Insurance', b.insurance.toFixed(3))}{row('Packing', b.packing.toFixed(3))}{row('Additional', b.additional.toFixed(3))}{row('Discount', `-${b.discount.toFixed(3)}`)}
      {row(`VAT ${b.vatPercent}%`, b.vat.toFixed(3))}{row(`TOTAL ${b.currency}`, b.total.toFixed(3), true)}{row('Paid', b.paid.toFixed(3))}{row('Balance', b.balance.toFixed(3), true)}
      {row('Method', b.lastMethod ? METHOD[b.lastMethod] ?? b.lastMethod : '—')}
      <hr className="my-2 border-dashed border-black" />
      <div className="mt-6 flex justify-between text-[10px]"><span className="border-t border-black pt-1">Customer</span><span className="border-t border-black pt-1">Authorized</span></div>
      <div className="mt-2 text-center">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={qr} alt="" width={80} height={80} className="mx-auto h-20 w-20" /><p className="mt-1">Thank you!</p></div>
    </div>
  );
}

/** Receipt for a single payment or refund. */
export function PaymentReceiptDoc({ r }: { r: { number: string; kind: string; date: string; amount: number; method: string; reference: string | null; note: string | null; paymentNumber: string; sno: string | null; customer: string; total: number | null; paid: number | null; currency: string; receivedBy: string | null } }) {
  const refund = r.kind === 'refund';
  return (
    <div id="receipt-sheet" className="mx-auto w-[794px] max-w-full bg-white p-8 text-[13px] text-slate-900 shadow print:shadow-none" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }} data-testid="payment-receipt">
      <div className="flex items-start justify-between border-b-4 pb-3" style={{ borderColor: '#0f2a5c' }}>
        <div className="flex items-center gap-3">{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/brand/logo-circle.png" alt="" width={64} height={64} className="h-16 w-16 rounded-full" />
          <div><h1 className="text-xl font-extrabold" style={{ color: '#0f2a5c' }}>{company.name}</h1><p className="text-[11px] text-slate-600">{company.address}</p><p className="text-[11px] text-slate-600">VAT No: {company.vatNumber} · {company.email}</p></div></div>
        <div className="text-right"><div className="rounded px-3 py-1 text-sm font-extrabold tracking-widest text-white" style={{ background: refund ? '#b91c1c' : '#0f2a5c' }}>{refund ? 'REFUND RECEIPT' : 'PAYMENT RECEIPT'}</div>
          <p className="mt-2 text-[11px]">Receipt No: <b dir="ltr">{r.number}</b></p><p className="text-[11px]">Date: <b>{dt(r.date)}</b></p></div>
      </div>
      <table className="mt-5 w-full border-collapse text-[13px]"><tbody>
        {([['Customer', r.customer], ['Booking S.No', r.sno ?? '—'], ['Payment No', r.paymentNumber], ['Payment Method', METHOD[r.method] ?? r.method], ['Reference', r.reference ?? '—'], ['Note', r.note ?? '—'], ['Received by', r.receivedBy ?? '—']] as [string, string][]).map(([k, v]) =>
          <tr key={k}><td className="w-48 border border-slate-300 bg-slate-50 px-3 py-2 text-slate-600">{k}</td><td className="border border-slate-300 px-3 py-2 font-medium">{v}</td></tr>)}
        <tr><td className="border border-slate-300 bg-slate-100 px-3 py-3 font-bold">{refund ? 'AMOUNT REFUNDED' : 'AMOUNT RECEIVED'}</td><td className="border border-slate-300 px-3 py-3 text-lg font-extrabold" dir="ltr" style={{ color: refund ? '#b91c1c' : '#047857' }}>{money(r.amount, r.currency)}</td></tr>
        {r.total !== null && <><tr><td className="border border-slate-300 px-3 py-2 text-slate-600">Booking Total</td><td className="border border-slate-300 px-3 py-2" dir="ltr">{money(r.total, r.currency)}</td></tr>
          <tr><td className="border border-slate-300 px-3 py-2 text-slate-600">Total Paid To Date</td><td className="border border-slate-300 px-3 py-2" dir="ltr">{money(r.paid, r.currency)}</td></tr>
          <tr><td className="border border-slate-300 px-3 py-2 font-bold text-slate-600">Remaining Balance</td><td className="border border-slate-300 px-3 py-2 font-bold" dir="ltr">{money((r.total ?? 0) - (r.paid ?? 0), r.currency)}</td></tr></>}
      </tbody></table>
      <div className="mt-8 grid grid-cols-3 items-end gap-4 text-center text-[11px]">
        <div><div className="mb-1 h-14 border-b border-slate-500" /><p className="font-semibold">Customer Signature</p></div>
        <div className="flex flex-col items-center"><Stamp /><p className="mt-1 font-semibold">Company Stamp</p></div>
        <div><div className="mb-1 h-14 border-b border-slate-500" /><p className="font-semibold">Authorized Signature</p></div></div>
    </div>
  );
}
