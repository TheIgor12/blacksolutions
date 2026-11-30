-- Exclusão mútua temporária de checkout clínico. Não registra dados do pagador.
-- Execute no Sandbox e valide antes de implantar os Edge Functions correspondentes.
begin;
create table if not exists public.bf_cobranca_clinica_leases (
  clinica_id uuid primary key references public.clinicas(id) on delete cascade,
  token uuid not null,
  expira timestamptz not null
);
alter table public.bf_cobranca_clinica_leases enable row level security;
revoke all on public.bf_cobranca_clinica_leases from public, anon, authenticated;
grant select,insert,update,delete on public.bf_cobranca_clinica_leases to service_role;

create or replace function public.bf_cobranca_clinica_reservar(p_clinica uuid)
returns uuid
language sql volatile security invoker set search_path = ''
as $$
  insert into public.bf_cobranca_clinica_leases as lease (clinica_id,token,expira)
  select c.id,gen_random_uuid(),clock_timestamp()+interval '15 minutes'
    from public.clinicas c where c.id=p_clinica and c.segmento in ('biomedicina','odontologia')
  on conflict (clinica_id) do update set token=excluded.token,expira=clock_timestamp()+interval '15 minutes'
    where lease.expira<=clock_timestamp()
  returning token
$$;

create or replace function public.bf_cobranca_clinica_prorrogar(p_clinica uuid,p_token uuid,p_segmento text)
returns boolean
language sql volatile security invoker set search_path = ''
as $$
  with renovado as (
    update public.bf_cobranca_clinica_leases set expira=clock_timestamp()+interval '15 minutes'
    where clinica_id=p_clinica and token=p_token and expira>clock_timestamp()
      and p_segmento in ('biomedicina','odontologia')
      and exists (select 1 from public.clinicas c where c.id=p_clinica and c.segmento=p_segmento)
    returning 1
  ) select exists (select 1 from renovado)
$$;

create or replace function public.bf_cobranca_clinica_liberar(p_clinica uuid,p_token uuid)
returns boolean
language sql volatile security invoker set search_path = ''
as $$
  with removido as (
    delete from public.bf_cobranca_clinica_leases where clinica_id=p_clinica and token=p_token
    returning 1
  ) select exists (select 1 from removido)
$$;
revoke all on function public.bf_cobranca_clinica_reservar(uuid) from public,anon,authenticated;
revoke all on function public.bf_cobranca_clinica_prorrogar(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.bf_cobranca_clinica_liberar(uuid,uuid) from public,anon,authenticated;
grant execute on function public.bf_cobranca_clinica_reservar(uuid) to service_role;
grant execute on function public.bf_cobranca_clinica_prorrogar(uuid,uuid,text) to service_role;
grant execute on function public.bf_cobranca_clinica_liberar(uuid,uuid) to service_role;
commit;

-- Desativação segura: tire Pix/cartão clínico do ar antes de remover estas funções.
-- Sem as funções, o Edge não chama o prestador (falha fechada). Não remova uma
-- reserva ativa ou incerta para forçar pagamento; confira o Asaas primeiro.
