import { company } from '@/config/company';
import { waFor, trackingUrl, type WaKind, type WaLocale, type Ctx } from './whatsapp';

export const waCo = { name: company.name, vatNumber: company.vatNumber, supportE164: company.whatsapp[0].e164 };

/** Link builder bound to the company profile. */
export function waLinkFor(kind: WaKind, locale: WaLocale, phone: string | null | undefined, c: Omit<Ctx, 'co'>) {
  return waFor(kind, locale, phone, { ...c, co: waCo });
}
export { trackingUrl };
