/** Keys of company_settings that the admin UI may write, with their audience. Anything not listed here is never written from the UI. */
export interface SettingDef { key: string; type: 'text' | 'longtext' | 'number' | 'bool' | 'email' | 'phone'; public: boolean; perm: 'settings.manage' | 'website.manage' }
const lang = (base: string, type: SettingDef['type'], perm: SettingDef['perm']): SettingDef[] => ['en', 'ar', 'ur'].map((l) => ({ key: `${base}_${l}`, type, public: true, perm }));

export const SETTINGS: SettingDef[] = [
  { key: 'company_name', type: 'text', public: true, perm: 'settings.manage' },
  { key: 'tagline', type: 'text', public: true, perm: 'settings.manage' },
  { key: 'email', type: 'email', public: true, perm: 'settings.manage' },
  { key: 'whatsapp_1', type: 'phone', public: true, perm: 'settings.manage' },
  { key: 'whatsapp_2', type: 'phone', public: true, perm: 'settings.manage' },
  { key: 'address', type: 'text', public: true, perm: 'settings.manage' },
  { key: 'vat_number', type: 'text', public: true, perm: 'settings.manage' },
  { key: 'vat_rate_percent', type: 'number', public: false, perm: 'settings.manage' },
  { key: 'default_currency', type: 'text', public: true, perm: 'settings.manage' },
  { key: 'shop_sales_enabled', type: 'bool', public: false, perm: 'settings.manage' },
  ...lang('home_title', 'text', 'website.manage'), ...lang('home_subtitle', 'text', 'website.manage'), ...lang('terms', 'longtext', 'website.manage'),
];
export const SETTING_KEYS = Object.fromEntries(SETTINGS.map((s) => [s.key, s]));
export const COMPANY_FORM_KEYS = ['company_name', 'tagline', 'email', 'whatsapp_1', 'whatsapp_2', 'address', 'vat_number', 'vat_rate_percent', 'default_currency', 'shop_sales_enabled'];
