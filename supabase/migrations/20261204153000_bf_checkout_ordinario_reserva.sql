-- Reserva por clínica e trava durável para pedidos cuja resposta pode se perder.
-- Não contém documento, cartão, segredo, nem dados do paciente.
begin;
create table if not exists public.bf_checkout_ordinario_reservas (
  clinica_id uuid primary key references public.clinicas(id) on delete cascade,
  token uuid not null,
  expira timestamptz not null,
  pendencia jsonb
);
alter table public.bf_checkout_ordinario_reservas enable row level security;
revoke all on public.bf_checkout_ordinario_reservas from public, anon, authenticated;
grant select, insert, update, delete on public.bf_checkout_ordinario_reservas to service_role;

create or replace function public.bf_checkout_ordinario_reservar(p_clinica uuid, p_segmento text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  insert into public.bf_checkout_ordinario_reservas as r (clinica_id, token, expira)
  select c.id, gen_random_uuid(), clock_timestamp() + interval '15 minutes'
  from public.clinicas c where c.id = p_clinica and c.segmento = p_segmento
    and c.segmento in ('podologia', 'barbearia', 'estetica', 'beleza')
  on conflict (clinica_id) do update set token = excluded.token, expira = excluded.expira
    where r.expira <= clock_timestamp()
  returning jsonb_build_object('token', r.token, 'pendencia', r.pendencia);
$$;

create or replace function public.bf_checkout_ordinario_marcar(p_clinica uuid, p_token uuid, p_pendencia jsonb)
returns boolean language sql volatile security invoker set search_path = '' as $$
  with marcados as (
    update public.bf_checkout_ordinario_reservas
    set pendencia = p_pendencia, expira = clock_timestamp() + interval '15 minutes'
    where clinica_id = p_clinica and token = p_token and expira > clock_timestamp()
      and (p_pendencia is null or (pendencia is null
        and jsonb_typeof(p_pendencia) = 'object'
        and octet_length(p_pendencia::text) <= 1024
        and p_pendencia->>'tipo' in ('cliente', 'assinatura')))
    returning 1
  ) select exists (select 1 from marcados);
$$;

create or replace function public.bf_checkout_ordinario_sair(p_clinica uuid, p_token uuid)
returns boolean language sql volatile security invoker set search_path = '' as $$
  with soltos as (
    update public.bf_checkout_ordinario_reservas set expira = clock_timestamp()
    where clinica_id = p_clinica and token = p_token
    returning 1
  ) select exists (select 1 from soltos);
$$;

revoke all on function public.bf_checkout_ordinario_reservar(uuid,text) from public, anon, authenticated;
revoke all on function public.bf_checkout_ordinario_marcar(uuid,uuid,jsonb) from public, anon, authenticated;
revoke all on function public.bf_checkout_ordinario_sair(uuid,uuid) from public, anon, authenticated;
grant execute on function public.bf_checkout_ordinario_reservar(uuid,text) to service_role;
grant execute on function public.bf_checkout_ordinario_marcar(uuid,uuid,jsonb) to service_role;
grant execute on function public.bf_checkout_ordinario_sair(uuid,uuid) to service_role;
commit;
