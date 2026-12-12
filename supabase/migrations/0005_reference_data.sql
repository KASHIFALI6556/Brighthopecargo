-- =====================================================================
-- Reference data (safe for production). No users, no credentials.
-- =====================================================================
insert into public.roles (code, name, portal, description) values
  ('super_admin','Super Admin','admin','Full access to everything'),
  ('manager','Manager','admin','Operations management'),
  ('staff','Staff','admin','Day-to-day operations'),
  ('agent','Agent','agent','Hub-scoped agent access'),
  ('customer','Customer','public','Public customer')
on conflict (code) do nothing;

insert into public.permissions (code, module, description) values
  ('bookings.view','bookings','View bookings'), ('bookings.manage','bookings','Create/edit bookings'),
  ('shipments.view','shipments','View shipments'), ('shipments.update','shipments','Update shipment status'),
  ('manifests.manage','manifests','Create/dispatch manifests'),
  ('customers.manage','customers','Manage customers'),
  ('products.manage','shop','Manage products and categories'),
  ('orders.manage','shop','Manage orders'),
  ('payments.view','payments','View payments'), ('payments.verify','payments','Verify payment proofs'),
  ('receipts.issue','payments','Issue receipts'),
  ('reports.view','reports','View reports'),
  ('staff.manage','admin','Manage staff accounts'), ('agents.manage','admin','Manage agents and hub access'),
  ('settings.manage','admin','Manage company settings'), ('audit.view','admin','View audit logs')
on conflict (code) do nothing;

-- Super Admin receives everything implicitly (has_permission). Explicit grants for the others:
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on (
  (r.code = 'manager' and p.code in ('bookings.view','bookings.manage','shipments.view','shipments.update','manifests.manage',
     'customers.manage','products.manage','orders.manage','payments.view','payments.verify','receipts.issue','reports.view'))
  or (r.code = 'staff' and p.code in ('bookings.view','bookings.manage','shipments.view','shipments.update','customers.manage',
     'orders.manage','payments.view','receipts.issue'))
  or (r.code = 'agent' and p.code in ('bookings.view','bookings.manage','shipments.view','shipments.update','payments.view'))
)
on conflict do nothing;

insert into public.destinations (code, name_en, name_ar, name_ur, currency_code, sort_order) values
  ('BH','Bahrain','البحرين','بحرین','BHD',1),
  ('PK','Pakistan','باكستان','پاکستان','PKR',2),
  ('IN','India','الهند','بھارت','INR',3),
  ('BD','Bangladesh','بنغلاديش','بنگلہ دیش','BDT',4)
on conflict (code) do nothing;

-- PLACEHOLDER services: replace with the exact list from the company brochure.
insert into public.services (code, name_en, name_ar, name_ur, sort_order) values
  ('air_cargo','Air Cargo','شحن جوي','فضائی کارگو',1),
  ('sea_cargo','Sea Cargo','شحن بحري','سمندری کارگو',2),
  ('door_to_door','Door to Door','من الباب إلى الباب','ڈور ٹو ڈور',3),
  ('packing','Packing Services','خدمات التغليف','پیکنگ سروسز',4)
on conflict (code) do nothing;

insert into public.company_settings (key, value, is_public) values
  ('company_name', '"BRIGHT HOPE CARGO"', true),
  ('tagline', '"Providing Complete Logistic Solutions"', true),
  ('established_year', '2016', true),
  ('vat_number', '"2200145274000002"', true),
  ('email', '"Brighthopecargo@gmail.com"', true),
  ('whatsapp', '["+97333690224","+97333834625"]', true),
  ('address', '"Manama, Gudaiibiya, Behind American Mission Hospital, Bahrain"', true),
  ('default_currency', '"BHD"', true),
  ('vat_rate_percent', '10', false)      -- confirmed by owner
on conflict (key) do nothing;

-- IBAN confirmed by owner (22-character Bahrain IBAN, mod-97 valid).
insert into public.bank_accounts (bank_name, account_name, account_number, iban, currency)
select 'ITHMAR Bank','Bright Hope Cargo','503301642160010','BH91FIBH03301642160010','BHD'
where not exists (select 1 from public.bank_accounts where account_number = '503301642160010');
