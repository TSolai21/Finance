-- Run once on RAM Finance. Existing bucket and files outside ram-v2/ stay untouched.
begin;
do $$
begin
  if not exists (select 1 from storage.buckets where id='Ram files' and public is false)
  then raise exception 'Ram files must exist and be private before enabling uploads'; end if;
end $$;

-- Do not trust a client-writable profile alone. Enrol current confirmed staff only.
create schema if not exists ram_private;
revoke all on schema ram_private from public;
grant usage on schema ram_private to authenticated;
create table ram_private.upload_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
revoke all on ram_private.upload_members from public, anon, authenticated;
insert into ram_private.upload_members
select p.id from public.profiles p join auth.users u on u.id=p.id
where u.email_confirmed_at is not null and p.role in
('Admin','Manager','Staff','Branch Manager','Regional Manager','HO');
-- To enrol future staff, insert the verified auth UUID into ram_private.upload_members.
create function public.ram_upload_ready() returns boolean language sql stable
security definer set search_path='' as $$
  select exists (
    select 1 from ram_private.upload_members m join public.profiles p on p.id=m.user_id
    where m.user_id=auth.uid() and p.role in
      ('Admin','Manager','Staff','Branch Manager','Regional Manager','HO')
  ) and exists(select 1 from storage.buckets where id='Ram files' and public is false)
$$;
revoke all on function public.ram_upload_ready() from public, anon;
grant execute on function public.ram_upload_ready() to authenticated;

-- Invoker rights apply the customer's or loan's own read policies.
create function ram_private.linked(path text) returns boolean language sql stable
security invoker set search_path='' as $$
  select exists(select 1 from public.customers c where
    ('supabase://Ram%20files/' || path) in (c.photo_url,c.kyc_doc_url))
  or exists(select 1 from public.loans l where
    ('supabase://Ram%20files/' || path) in
    (l.client_photo_url,l.co_applicant_photo_url,l.disbursement_photo_url,l.property_photo_url))
$$;
-- Cleanup checks all rows even when an insert response was lost.
create function ram_private.unused(path text) returns boolean language sql stable
security definer set search_path='' as $$
  select path like ('ram-v2/' || auth.uid()::text || '/%') and not ram_private.linked(path)
$$;
revoke all on function ram_private.unused(text), ram_private.linked(text) from public;
grant execute on function ram_private.unused(text), ram_private.linked(text) to authenticated;

-- Restrictive policies also protect this folder if another permissive policy exists.
create policy ram_v2_anon_guard on storage.objects as restrictive for all to anon
  using (bucket_id <> 'Ram files' or name not like 'ram-v2/%')
  with check (bucket_id <> 'Ram files' or name not like 'ram-v2/%');
create policy ram_v2_no_overwrite on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'Ram files' or name not like 'ram-v2/%')
  with check (bucket_id <> 'Ram files' or name not like 'ram-v2/%');
create policy ram_v2_write on storage.objects for insert to authenticated
  with check (bucket_id='Ram files' and name like 'ram-v2/%');
create policy ram_v2_write_guard on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'Ram files' or name not like 'ram-v2/%' or (
    (select public.ram_upload_ready()) and
    name ~ ('^ram-v2/' || auth.uid()::text || '/[a-f0-9-]{36}[.](webp|png|pdf)$')
    and (metadata->>'size' is null or (metadata->>'size')::bigint between 1 and 5242880)
    and (metadata->>'mimetype' is null or metadata->>'mimetype' = case split_part(name,'.',2)
      when 'webp' then 'image/webp' when 'png' then 'image/png' when 'pdf' then 'application/pdf' end)
  ));
create policy ram_v2_read on storage.objects for select to authenticated
  using (bucket_id='Ram files' and name like 'ram-v2/%');
create policy ram_v2_read_guard on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'Ram files' or name not like 'ram-v2/%' or (
    (select public.ram_upload_ready()) and
    (name like ('ram-v2/' || auth.uid()::text || '/%') or ram_private.linked(name))
  ));
create policy ram_v2_cleanup on storage.objects for delete to authenticated
  using (bucket_id='Ram files' and name like 'ram-v2/%');
create policy ram_v2_cleanup_guard on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'Ram files' or name not like 'ram-v2/%' or
    ((select public.ram_upload_ready()) and ram_private.unused(name)));
commit;
