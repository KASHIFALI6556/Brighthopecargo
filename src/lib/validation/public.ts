import { z } from 'zod';

// Error "messages" are i18n keys (v.*) so the same schema serves the browser form and the API.
const text = (max: number) => z.string().trim().min(1, 'v.required').max(max, 'v.tooLong');
const optText = (max: number) => z.string().trim().max(max, 'v.tooLong').optional().default('');
const phone = z.string().trim()
  .refine((s) => /^\+?[0-9\s\-()]{7,20}$/.test(s) && s.replace(/\D/g, '').length >= 7 && s.replace(/\D/g, '').length <= 15, 'v.phone')
  .transform((s) => s.replace(/[\s\-()]/g, ''));      // store as +97333111222 regardless of how it was typed
const optEmail = z.union([z.literal(''), z.string().trim().toLowerCase().email('v.email').max(254, 'v.tooLong')]).optional().default('');
const qty = z.coerce.number().int().min(1, 'v.qty').max(9999, 'v.qty');
const notes = z.string().trim().max(300, 'v.tooLong').optional();

export const itemSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('cargo'), id: z.string().uuid(), quantity: qty, notes }),
  z.object({ type: z.literal('custom'), name: text(100), quantity: qty, notes }),
  z.object({ type: z.literal('product'), id: z.string().uuid(), quantity: qty, notes }),
  z.object({ type: z.literal('packing'), id: z.string().uuid(), quantity: qty, notes }),
]);

export const bookingSchema = z.object({
  idempotency_key: z.string().uuid(),
  language: z.enum(['en', 'ur', 'ar']),
  hp_check: z.string().max(200).optional(),                    // honeypot: humans never see/fill it; the route drops these silently
  sender: z.object({
    name: text(100), phone, cpr: z.string().trim().regex(/^\d{9}$/, 'v.cpr'),
    address: text(300), country: text(60), email: optEmail,
  }),
  receiver: z.object({
    name: text(100), phone, address: text(300), city: text(80), district: text(80),
    village: optText(80), landmark: optText(150), police_station: optText(100),
  }),
  shipment: z.object({
    destination_code: z.string().regex(/^[A-Z]{2}$/, 'v.required'),
    destination_city_id: z.union([z.string().uuid(), z.literal('')]).optional().default(''),
    destination_city_text: optText(80),
    box_count: z.coerce.number({ invalid_type_error: 'v.boxes' }).int('v.boxes').min(1, 'v.boxes').max(500, 'v.boxes'),
    total_weight_kg: z.coerce.number({ invalid_type_error: 'v.weight' }).positive('v.weight').max(5000, 'v.weight'),
    box_size: z.string().regex(/^[a-z_]+$/, 'v.required'),
    shipping_mode: z.string().regex(/^[a-z_]+$/, 'v.required'),
    special_instructions: optText(500),
  }).refine((s) => s.destination_city_id !== '' || s.destination_city_text !== '', { path: ['destination_city_id'], message: 'v.city' }),
  items: z.array(itemSchema).min(1, 'v.noItems').max(100, 'v.tooLong')
    .refine((items) => items.some((i) => i.type === 'cargo' || i.type === 'custom'), 'v.noItems'),
});
export type BookingInput = z.infer<typeof bookingSchema>;

export const paymentProofSchema = z.object({
  idempotency_key: z.string().uuid(),
  hp_check: z.string().max(200).optional(),
  booking_ref: text(40),
  customer_name: text(100),
  amount: z.coerce.number({ invalid_type_error: 'v.amount' }).positive('v.amount').max(1_000_000, 'v.amount'),
  transaction_reference: optText(80),
  notes: optText(1000),
});

export const contactSchema = z.object({
  hp_check: z.string().max(200).optional(),
  name: text(100), email: optEmail, phone: z.union([z.literal(''), phone]).optional().default(''),
  subject: optText(150), message: z.string().trim().min(5, 'v.required').max(4000, 'v.tooLong'), language: z.enum(['en', 'ur', 'ar']).optional(),
}).refine((v) => v.email !== '' || v.phone !== '', { path: ['email'], message: 'v.contactMethod' });

export const trackQuerySchema = z.string().trim().min(4).max(40).regex(/^[A-Za-z0-9\- ]+$/);

/** Flatten zod issues to { "sender.name": "v.required" } */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) { const k = i.path.join('.') || '_'; if (!out[k]) out[k] = i.message.startsWith('v.') ? i.message : 'v.required'; }
  return out;
}
