-- Website management: users holding website.manage may edit the public-facing reference tables
-- (in addition to the existing manager/admin policies; permissive policies are OR-ed).
create policy services_website on public.services for all to authenticated using (public.has_permission('website.manage')) with check (public.has_permission('website.manage'));
create policy destinations_website on public.destinations for all to authenticated using (public.has_permission('website.manage')) with check (public.has_permission('website.manage'));
create policy bank_accounts_website on public.bank_accounts for all to authenticated using (public.has_permission('website.manage')) with check (public.has_permission('website.manage'));
create policy bank_accounts_website_read on public.bank_accounts for select to authenticated using (public.has_permission('website.manage'));

do $$ declare t text; begin
  foreach t in array array['services','destinations','bank_accounts','company_settings'] loop
    if not exists (select 1 from pg_trigger where tgrelid = ('public.' || t)::regclass and tgname = 'audit_row_change') then
      execute format('create trigger audit_row_change after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t);
    end if;
  end loop;
end $$;
