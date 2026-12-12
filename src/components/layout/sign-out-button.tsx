'use client';
import { LogOut } from 'lucide-react';
import { useTransition } from 'react';
import { signOutAction } from '@/app/[locale]/login/actions';
import { Button } from '@/components/ui/button';
import type { Locale } from '@/lib/i18n/config';

export function SignOutButton({ locale, label }: { locale: Locale; label: string }) {
  const [pending, start] = useTransition();
  return <Button variant="ghost" size="sm" loading={pending} onClick={() => start(() => signOutAction(locale))}><LogOut className="h-4 w-4" />{label}</Button>;
}
