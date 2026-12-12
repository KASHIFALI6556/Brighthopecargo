/**
 * WhatsApp click-to-chat (wa.me) helpers. No Business API is used: every link only OPENS WhatsApp with a
 * pre-filled text and a person must press Send. The app therefore never records a message as "sent" or
 * "delivered" — it cannot know. To automate delivery the WhatsApp Business Cloud API (credentials + approved
 * templates) would be required; see docs/DEPLOYMENT.md.
 */

export type WaLocale = 'en' | 'ar' | 'ur';

/** Digits only, international format, no '+' / '00'. Returns null when the number cannot be a valid mobile (8-15 digits). */
export function waPhone(raw: string | null | undefined): string | null {
  let d = (raw ?? '').replace(/[^0-9+]/g, '');
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2);
  d = d.replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** wa.me link; `phone` null opens WhatsApp's own contact chooser (used for "share"). */
export function waLink(phone: string | null | undefined, text: string): string | null {
  const q = `?text=${encodeURIComponent(text)}`;
  if (phone === null) return `https://wa.me/${q}`;
  const p = waPhone(phone);
  return p ? `https://wa.me/${p}${q}` : null;
}

export const trackingUrl = (site: string, locale: WaLocale, tracking: string) =>
  `${site.replace(/\/$/, '')}/${locale}/track?q=${encodeURIComponent(tracking)}`;

export interface WaCompany { name: string; vatNumber: string; supportE164: string }
export interface Ctx { co: WaCompany; name?: string | null; sno: string; tracking?: string | null; trackUrl?: string; total?: string; paid?: string; balance?: string; receiptNo?: string | null; receiver?: string | null }

const T: Record<WaLocale, Record<'confirm' | 'receipt' | 'track' | 'delivered' | 'reminder' | 'support', (c: Ctx) => string>> = {
  en: {
    confirm: (c) => `Hello ${c.name ?? ''},\nYour booking with ${c.co.name} is confirmed.\nS.No: ${c.sno}\nTracking: ${c.tracking ?? '-'}\nTotal: ${c.total}\nTrack: ${c.trackUrl}\nThank you!`,
    receipt: (c) => `${c.co.name} — Receipt ${c.receiptNo ?? ''}\nS.No: ${c.sno}\nTotal: ${c.total}\nPaid: ${c.paid}\nBalance: ${c.balance}\nVAT No: ${c.co.vatNumber}`,
    track: (c) => `Track your shipment with ${c.co.name}:\nS.No: ${c.sno}\nTracking: ${c.tracking ?? '-'}\n${c.trackUrl}`,
    delivered: (c) => `Hello ${c.name ?? ''},\nYour shipment ${c.sno} has been delivered${c.receiver ? ` to ${c.receiver}` : ''}.\nThank you for choosing ${c.co.name}.`,
    reminder: (c) => `Hello ${c.name ?? ''},\nFriendly reminder: balance of ${c.balance} is due on booking ${c.sno} (total ${c.total}, paid ${c.paid}).\nPlease send your bank transfer proof by reply. Thank you — ${c.co.name}`,
    support: (c) => `Hello ${c.co.name}, I need help with my shipment ${c.sno}${c.tracking ? ` (${c.tracking})` : ''}.`,
  },
  ar: {
    confirm: (c) => `مرحباً ${c.name ?? ''}،\nتم تأكيد حجزك لدى ${c.co.name}.\nرقم الشحنة: ${c.sno}\nرقم التتبع: ${c.tracking ?? '-'}\nالإجمالي: ${c.total}\nتتبع: ${c.trackUrl}\nشكراً لك!`,
    receipt: (c) => `${c.co.name} — إيصال ${c.receiptNo ?? ''}\nرقم الشحنة: ${c.sno}\nالإجمالي: ${c.total}\nالمدفوع: ${c.paid}\nالمتبقي: ${c.balance}\nالرقم الضريبي: ${c.co.vatNumber}`,
    track: (c) => `تتبع شحنتك مع ${c.co.name}:\nرقم الشحنة: ${c.sno}\nرقم التتبع: ${c.tracking ?? '-'}\n${c.trackUrl}`,
    delivered: (c) => `مرحباً ${c.name ?? ''}،\nتم تسليم شحنتك ${c.sno}${c.receiver ? ` إلى ${c.receiver}` : ''}.\nشكراً لاختيارك ${c.co.name}.`,
    reminder: (c) => `مرحباً ${c.name ?? ''}،\nتذكير ودّي: المبلغ المتبقي ${c.balance} على الحجز ${c.sno} (الإجمالي ${c.total}، المدفوع ${c.paid}).\nيرجى إرسال إثبات التحويل البنكي. شكراً — ${c.co.name}`,
    support: (c) => `مرحباً ${c.co.name}، أحتاج مساعدة بخصوص شحنتي ${c.sno}${c.tracking ? ` (${c.tracking})` : ''}.`,
  },
  ur: {
    confirm: (c) => `السلام علیکم ${c.name ?? ''}،\n${c.co.name} کے ساتھ آپ کی بکنگ کنفرم ہو گئی ہے۔\nایس نمبر: ${c.sno}\nٹریکنگ: ${c.tracking ?? '-'}\nکل رقم: ${c.total}\nٹریک کریں: ${c.trackUrl}\nشکریہ!`,
    receipt: (c) => `${c.co.name} — رسید ${c.receiptNo ?? ''}\nایس نمبر: ${c.sno}\nکل رقم: ${c.total}\nادا شدہ: ${c.paid}\nباقی: ${c.balance}\nVAT نمبر: ${c.co.vatNumber}`,
    track: (c) => `${c.co.name} کے ساتھ اپنی شپمنٹ ٹریک کریں:\nایس نمبر: ${c.sno}\nٹریکنگ: ${c.tracking ?? '-'}\n${c.trackUrl}`,
    delivered: (c) => `السلام علیکم ${c.name ?? ''}،\nآپ کی شپمنٹ ${c.sno}${c.receiver ? ` ${c.receiver} کو` : ''} ڈیلیور ہو چکی ہے۔\n${c.co.name} کا انتخاب کرنے کا شکریہ۔`,
    reminder: (c) => `السلام علیکم ${c.name ?? ''}،\nیاد دہانی: بکنگ ${c.sno} پر ${c.balance} باقی ہیں (کل ${c.total}، ادا شدہ ${c.paid})۔\nبراہ کرم بینک ٹرانسفر کا ثبوت بھیج دیں۔ شکریہ — ${c.co.name}`,
    support: (c) => `السلام علیکم ${c.co.name}، مجھے اپنی شپمنٹ ${c.sno}${c.tracking ? ` (${c.tracking})` : ''} کے بارے میں مدد چاہیے۔`,
  },
};

export type WaKind = keyof (typeof T)['en'];
export const WA_KINDS: WaKind[] = ['confirm', 'receipt', 'track', 'delivered', 'reminder', 'support'];

export function waMessage(kind: WaKind, locale: WaLocale, c: Ctx): string { return T[locale][kind](c); }

/** Link for one message kind. `support` goes to the company line; everything else to the customer's own number. */
export function waFor(kind: WaKind, locale: WaLocale, phone: string | null | undefined, c: Ctx): string | null {
  const text = waMessage(kind, locale, c);
  return kind === 'support' ? waLink(c.co.supportE164, text) : waLink(phone, text);
}
