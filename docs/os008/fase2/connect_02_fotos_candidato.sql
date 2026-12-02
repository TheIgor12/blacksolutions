-- Área comercial exclusiva. Não usa os buckets clínicos.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('connect-fotos','connect-fotos',true,2097152,array['image/jpeg','image/png','image/webp'])
 on conflict(id) do nothing;
create or replace function public.connect_pode_foto_v1(p_nome text)
returns boolean language sql stable security definer set search_path=pg_catalog
as $$
 select auth.uid() is not null and
   p_nome ~ '^[0-9a-f-]{36}/[a-z0-9_-]{1,72}\.(jpg|png|webp)$' and exists(
   select 1 from public.membros
   where user_id=auth.uid() and papel='admin' and clinica_id::text=split_part(p_nome,'/',1))
$$;
revoke all on function public.connect_pode_foto_v1(text) from public,anon,authenticated;
grant execute on function public.connect_pode_foto_v1(text) to authenticated;
do $$
begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='connect_foto_comercial_inserir') then
  create policy connect_foto_comercial_inserir on storage.objects for insert to authenticated
   with check (bucket_id='connect-fotos' and public.connect_pode_foto_v1(name));
 end if;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='connect_foto_comercial_ler') then
  create policy connect_foto_comercial_ler on storage.objects for select to authenticated
   using (bucket_id='connect-fotos' and public.connect_pode_foto_v1(name));
 end if;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='connect_foto_comercial_apagar') then
  create policy connect_foto_comercial_apagar on storage.objects for delete to authenticated
   using (bucket_id='connect-fotos' and public.connect_pode_foto_v1(name));
 end if;
end $$;
commit;
