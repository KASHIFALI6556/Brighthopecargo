export type Dictionary = Record<string, unknown>;

/** Look up "a.b.c" in a nested dictionary; falls back to the key itself so gaps are visible, never crash. */
export function translate(dict: Dictionary, key: string, vars?: Record<string, string | number>): string {
  const value = key.split('.').reduce<unknown>((acc, part) => (acc && typeof acc === 'object' ? (acc as Dictionary)[part] : undefined), dict);
  if (typeof value !== 'string') return key;
  return vars ? value.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : value;
}
