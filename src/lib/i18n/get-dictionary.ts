import 'server-only';
import type { Locale } from './config';
import { translate, type Dictionary } from './translate';

const loaders: Record<Locale, () => Promise<{ default: Dictionary }>> = {
  en: () => import('./dictionaries/en.json'),
  ur: () => import('./dictionaries/ur.json'),
  ar: () => import('./dictionaries/ar.json'),
};

// Missing keys in ar/ur fall back to English (admin screens may be translated gradually), never to a raw key.
function merge(base: Dictionary, over: Dictionary): Dictionary {
  const out: Dictionary = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === 'object' && base[k] && typeof base[k] === 'object' ? merge(base[k] as Dictionary, v as Dictionary) : v;
  }
  return out;
}

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  const dict = (await loaders[locale]()).default;
  if (locale === 'en') return dict;
  return merge((await loaders.en()).default, dict);
}

/** Server-side helper: const t = await getT(locale); t('auth.signIn') */
export async function getT(locale: Locale) {
  const dict = await getDictionary(locale);
  return (key: string, vars?: Record<string, string | number>) => translate(dict, key, vars);
}
