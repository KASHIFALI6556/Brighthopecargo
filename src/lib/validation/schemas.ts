import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

export const emailSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export const passwordSchema = z
  .string()
  .min(8).max(128)
  .regex(/[A-Za-z]/, 'letter')
  .regex(/[0-9]/, 'number');

export const changePasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'mismatch' });
