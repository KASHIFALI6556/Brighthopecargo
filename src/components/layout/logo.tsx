import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const sizes = { sm: 40, md: 52, lg: 96, xl: 192 } as const;

/** Official logo, shown as a circle (public/brand/logo-circle.png). */
export function Logo({ href, tone = 'dark', showTagline = false, showText = true, size = 'md', className, priority, src }: {
  href?: string; tone?: 'dark' | 'light'; showTagline?: boolean; showText?: boolean; size?: keyof typeof sizes; className?: string; priority?: boolean; src?: string | null;
}) {
  const px = sizes[size];
  const body = (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <Image src={src ?? '/brand/logo-circle.png'} alt="Bright Hope Cargo logo" width={px} height={px} priority={priority} unoptimized={!!src}
        className="shrink-0 rounded-full object-cover shadow-md" style={{ width: px, height: px }} />
      {showText && (
        <span className="leading-tight" dir="ltr">
          <span className={cn('block font-extrabold tracking-wide', size === 'sm' ? 'text-sm' : 'text-base', tone === 'dark' ? 'text-navy-900' : 'text-white')}>BRIGHT HOPE CARGO</span>
          {showTagline && <span className={cn('block text-[11px]', tone === 'dark' ? 'text-royal-600' : 'text-sky-200')}>Providing Complete Logistic Solutions</span>}
        </span>
      )}
    </span>
  );
  return href ? <Link href={href} aria-label="Bright Hope Cargo — home">{body}</Link> : body;
}
