/** Config for the generic admin CRUD pages (/admin/manage/[resource]). Every write goes through RLS (permission checked in the DB) after requireOffice(). */
export type FieldType = 'text' | 'textarea' | 'number' | 'bool' | 'date' | 'datetime' | 'select' | 'image';
export interface Field {
  name: string; type: FieldType; required?: boolean; list?: boolean; ltr?: boolean; step?: string;
  options?: { table: string; value: string; label: string };
  choices?: string[];
}
export interface Resource {
  slug: string; table: string; manage: string; view?: string[]; order: string; ascending?: boolean;
  bucket?: string; fields: Field[]; canDelete: boolean; nav?: string;
}

const tri = (b: string, req = false): Field[] => [
  { name: `${b}_en`, type: 'text', required: req, list: true }, { name: `${b}_ar`, type: 'text' }, { name: `${b}_ur`, type: 'text' },
];
const triArea = (b: string, req = false): Field[] => [
  { name: `${b}_en`, type: 'textarea', required: req, list: true }, { name: `${b}_ar`, type: 'textarea' }, { name: `${b}_ur`, type: 'textarea' },
];

export const RESOURCES: Record<string, Resource> = {
  services: {
    slug: 'services', table: 'services', manage: 'website.manage', order: 'sort_order', canDelete: false,
    fields: [{ name: 'code', type: 'text', required: true, list: true, ltr: true }, ...tri('name', true), ...triArea('description'),
      { name: 'kind', type: 'select', required: true, choices: ['service', 'packing'], list: true }, { name: 'price', type: 'number', step: '0.001', list: true }, { name: 'show_in_cart', type: 'bool' }, { name: 'sort_order', type: 'number' }, { name: 'is_active', type: 'bool', list: true }],
  },
  destinations: {
    slug: 'destinations', table: 'destinations', manage: 'website.manage', order: 'sort_order', canDelete: false,
    fields: [{ name: 'code', type: 'text', required: true, list: true, ltr: true }, ...tri('name', true), { name: 'currency_code', type: 'text', ltr: true }, { name: 'sort_order', type: 'number', list: true }, { name: 'is_active', type: 'bool', list: true }],
  },
  'bank-accounts': {
    slug: 'bank-accounts', table: 'bank_accounts', manage: 'website.manage', order: 'sort_order', canDelete: false,
    fields: [{ name: 'bank_name', type: 'text', required: true, list: true }, { name: 'account_name', type: 'text', required: true, list: true }, { name: 'account_number', type: 'text', required: true, list: true, ltr: true },
      { name: 'iban', type: 'text', list: true, ltr: true }, { name: 'swift_code', type: 'text', ltr: true }, { name: 'currency', type: 'text', required: true, ltr: true }, { name: 'sort_order', type: 'number' }, { name: 'is_public', type: 'bool', list: true }, { name: 'is_active', type: 'bool', list: true }],
  },
  categories: {
    slug: 'categories', table: 'product_categories', manage: 'products.manage', view: ['products.view'], order: 'sort_order', canDelete: true,
    fields: [{ name: 'slug', type: 'text', required: true, list: true, ltr: true }, ...tri('name', true), { name: 'sort_order', type: 'number', list: true }, { name: 'is_active', type: 'bool', list: true }],
  },
  hubs: {
    slug: 'hubs', table: 'hubs', manage: 'hubs.manage', view: ['agents.manage'], order: 'code', canDelete: false,
    fields: [{ name: 'code', type: 'text', required: true, list: true, ltr: true }, { name: 'name', type: 'text', required: true, list: true },
      { name: 'destination_id', type: 'select', required: true, options: { table: 'destinations', value: 'id', label: 'name_en' } },
      { name: 'city_id', type: 'select', options: { table: 'cities', value: 'id', label: 'name_en' } },
      { name: 'address', type: 'text' }, { name: 'phone', type: 'text', ltr: true, list: true }, { name: 'email', type: 'text', ltr: true },
      { name: 'is_origin', type: 'bool' }, { name: 'is_active', type: 'bool', list: true }],
  },
  'expense-categories': {
    slug: 'expense-categories', table: 'expense_categories', manage: 'expenses.manage', view: ['expenses.view'], order: 'sort_order', canDelete: false,
    fields: [{ name: 'code', type: 'text', required: true, list: true, ltr: true }, ...tri('name', true), { name: 'sort_order', type: 'number' }, { name: 'is_active', type: 'bool', list: true }],
  },
  banners: {
    slug: 'banners', table: 'banners', manage: 'website.manage', order: 'sort_order', canDelete: true, bucket: 'site-assets',
    fields: [...tri('title', true), ...tri('subtitle'), { name: 'image_path', type: 'image', list: true }, { name: 'link_url', type: 'text', ltr: true }, { name: 'sort_order', type: 'number', list: true }, { name: 'is_active', type: 'bool', list: true }],
  },
  faqs: {
    slug: 'faqs', table: 'faqs', manage: 'website.manage', order: 'sort_order', canDelete: true,
    fields: [...tri('question', true), ...triArea('answer', true), { name: 'sort_order', type: 'number', list: true }, { name: 'is_active', type: 'bool', list: true }],
  },
  announcements: {
    slug: 'announcements', table: 'announcements', manage: 'website.manage', order: 'created_at', ascending: false, canDelete: true,
    fields: [...tri('message', true), { name: 'link_url', type: 'text', ltr: true }, { name: 'starts_at', type: 'datetime', list: true }, { name: 'ends_at', type: 'datetime', list: true }, { name: 'is_active', type: 'bool', list: true }],
  },
};
