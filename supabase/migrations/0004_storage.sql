-- =====================================================================
-- Storage buckets and policies (Supabase only: requires the `storage` schema)
-- Path convention for private buckets: <owner-uid>/<file>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images',  'product-images',  true,  5242880,  array['image/jpeg','image/png','image/webp']),
  ('payment-proofs',  'payment-proofs',  false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('receipts',        'receipts',        false, 10485760, array['application/pdf']),
  ('documents',       'documents',       false, 20971520, array['application/pdf','image/jpeg','image/png']),
  ('avatars',         'avatars',         false, 2097152,  array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- product-images: public read, product managers write
create policy "product images public read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-images');
create policy "product images managed" on storage.objects for all to authenticated
  using (bucket_id = 'product-images' and public.has_permission('products.manage'))
  with check (bucket_id = 'product-images' and public.has_permission('products.manage'));

-- payment-proofs: owner uploads/reads own folder; staff reads all
create policy "proofs owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "proofs owner read" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

-- receipts / documents: staff manage; owner reads own folder
create policy "receipts staff write" on storage.objects for all to authenticated
  using (bucket_id in ('receipts','documents') and public.is_staff())
  with check (bucket_id in ('receipts','documents') and public.is_staff());
create policy "receipts owner read" on storage.objects for select to authenticated
  using (bucket_id in ('receipts','documents') and (storage.foldername(name))[1] = auth.uid()::text);

-- avatars: owner only
create policy "avatars owner" on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
