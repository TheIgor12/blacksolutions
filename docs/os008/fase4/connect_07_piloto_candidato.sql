-- Homologação apenas. Ativação explícita por clínica; nenhuma vem habilitada.
begin;
create table if not exists bf_connect_interno.pilotos (
 clinica_id uuid primary key references public.clinicas(id),
 ativo boolean not null default false
);
alter table bf_connect_interno.pilotos enable row level security;
revoke all on bf_connect_interno.pilotos from public,anon,authenticated,service_role;
create or replace function public.connect_piloto_ativo_v1(p_slug text)
returns boolean language sql stable security definer set search_path=pg_catalog
as $$
 select exists (
  select 1 from public.agenda_online a
  join public.connect_perfis p on p.clinica_id=a.clinica_id
  join bf_connect_interno.pilotos t on t.clinica_id=a.clinica_id
  where a.slug=lower(btrim(p_slug)) and a.ativo and p.publicado and t.ativo
     and public.clinica_liberada(a.clinica_id)
 )
$$;
revoke all on function public.connect_piloto_ativo_v1(text) from public,anon,authenticated;
grant execute on function public.connect_piloto_ativo_v1(text) to service_role;
alter function public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text) rename to connect_reservar_base_qa;
alter function public.connect_reservar_base_qa(uuid,text,text,text,jsonb,text,date,text) set schema bf_connect_interno;
revoke all on function bf_connect_interno.connect_reservar_base_qa(uuid,text,text,text,jsonb,text,date,text) from public,anon,authenticated,service_role;
create function public.connect_reservar_v1(p_chave uuid,p_slug text,p_nome text,p_telefone text,p_servicos jsonb,p_profissional text,p_data date,p_hora text)
returns json language plpgsql volatile security definer set search_path=pg_catalog
as $$
begin
 -- O bloqueio da linha do piloto serializa a desativação com uma reserva em andamento.
 perform 1 from bf_connect_interno.pilotos t join public.agenda_online a on a.clinica_id=t.clinica_id
 where a.slug=lower(btrim(p_slug)) and t.ativo for share of t;
 if not found or not public.connect_piloto_ativo_v1(p_slug) then raise exception 'Agenda indisponível no momento.'; end if;
 return bf_connect_interno.connect_reservar_base_qa(p_chave,p_slug,p_nome,p_telefone,p_servicos,p_profissional,p_data,p_hora);
end $$;
revoke all on function public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text) from public,anon,authenticated;
grant execute on function public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text) to service_role;
commit;
