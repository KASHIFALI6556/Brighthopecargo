import 'server-only';
import QRCode from 'qrcode';

/** PNG data-URL QR code that opens the public tracking page for `tracking`. */
export async function trackingQr(tracking: string | null, locale: string): Promise<string> {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  return QRCode.toDataURL(`${site}/${locale}/track?q=${encodeURIComponent(tracking ?? '')}`, { margin: 1, width: 160, errorCorrectionLevel: 'M' });
}
