-- Candidato OS010. Aplicar e testar apenas em banco isolado antes de cogitar produção.
-- Não altera clinica_liberada, políticas de registros, preços nem plano de assinantes existentes.
begin;

alter table public.bs_assinaturas add column if not exists os010_piloto_cartao boolean not null default false;
create table if not exists public.bs_os010_cartao_ciclos(
  cobranca text primary key,
  clinica_id uuid not null references public.clinicas(id),
  assinatura text not null,
  plano text not null,
  valor numeric(10,2) not null,
  validade date not null,
  criado_em timestamptz not null default now()
);
create index if not exists bs_os010_cartao_ciclos_vinculo_idx
  on public.bs_os010_cartao_ciclos(clinica_id,assinatura,plano);
alter table public.bs_os010_cartao_ciclos enable row level security;
revoke all on public.bs_os010_cartao_ciclos from public,anon,authenticated;
grant select,insert on public.bs_os010_cartao_ciclos to service_role;

-- Reserva o mesmo recurso compartilhado pelo checkout clínico. O token é opaco
-- e nunca é entregue ao cliente. A rota Edge já autenticou o administrador.
create or replace function public.bs_os010_checkout_reservar(p_clinica uuid)
returns uuid
language sql volatile security invoker set search_path = ''
as $$
  insert into public.bf_cobranca_clinica_leases as lease (clinica_id,token,expira)
    select id,gen_random_uuid(),clock_timestamp()+interval '15 minutes'
    from public.clinicas
    where id=p_clinica and ativa is true and segmento is not null
      and segmento not in ('biomedicina','odontologia')
  on conflict(clinica_id) do update set token=excluded.token, expira=excluded.expira
    where lease.expira<=clock_timestamp()
  returning token
$$;

create or replace function public.bs_os010_checkout_prorrogar(p_clinica uuid,p_token uuid)
returns boolean
language sql volatile security invoker set search_path = ''
as $$
  with x as (
    update public.bf_cobranca_clinica_leases set expira=clock_timestamp()+interval '15 minutes'
    where clinica_id=p_clinica and token=p_token and expira>clock_timestamp()
      and exists(select 1 from public.clinicas c where c.id=p_clinica and c.ativa is true
          and c.segmento is not null and c.segmento not in ('biomedicina','odontologia'))
    returning 1
  ) select exists(select 1 from x)
$$;

create or replace function public.bs_os010_confirmar_cartao(
  p_clinica uuid,p_assinatura text,p_cliente text,p_cobranca text,
  p_valor numeric,p_vencimento date
)
returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  c public.clinicas%rowtype;
  s public.bs_assinaturas%rowtype;
  fim date;
  atual date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  existente public.bs_os010_cartao_ciclos%rowtype;
  preco_catalogo numeric(10,2);
begin
  if p_cobranca is null or p_cobranca !~ '^pay_[A-Za-z0-9_-]{5,96}$'
     or p_assinatura is null or p_assinatura !~ '^sub_[A-Za-z0-9_-]{5,96}$'
     or p_cliente is null or p_cliente !~ '^cus_[A-Za-z0-9_-]{5,96}$'
     or p_valor is null or p_valor <=0 or p_valor > 100000
     or p_vencimento is null or p_vencimento < atual - 31 or p_vencimento > atual + 7 then
    return jsonb_build_object('estado','invalido');
  end if;

  -- Mesmo ponto de serialização para todas as entregas, inclusive sincronia
  -- do checkout e o webhook que talvez chegue primeiro.
  select * into c from public.clinicas where id=p_clinica for update;
  if not found or c.ativa is distinct from true or c.segmento is null
     or c.segmento in ('biomedicina','odontologia') then
    return jsonb_build_object('estado','revisar');
  end if;
  select * into s from public.bs_assinaturas where clinica_id=p_clinica for update;
  if not found or s.asaas_assinatura is distinct from p_assinatura or s.asaas_cliente is distinct from p_cliente
     or s.valor is distinct from p_valor or s.forma is distinct from 'cartao' or s.cancelado_em is not null
     or s.os010_piloto_cartao is distinct from true
     or s.status in ('CANCELADA','DEVOLVIDA') or s.plano is null then
    return jsonb_build_object('estado','sem_vinculo');
  end if;
  -- A elegibilidade do módulo é conferida em todo ciclo, sob trava da clínica.
  preco_catalogo := case
    when s.plano='agenda' and c.segmento in ('barbearia','podologia','estetica','beleza') then 29.90
    when s.plano='barbearia' and c.segmento='barbearia' then 34.90
    when s.plano='podologia' and c.segmento='podologia' then 79.90
    when s.plano='completo' and c.segmento in ('estetica','beleza') then 79.90
    else null end;
  if preco_catalogo is null then
    return jsonb_build_object('estado','sem_vinculo');
  end if;
  -- Primeiro ciclo usa catálogo. Uma renovação já vinculada usa o valor
  -- conciliado do contrato (s.valor = cobrança canônica, verificação acima).
  -- Alterar somente no prestador não atualiza, libera nem cobra pelo sistema.
  if preco_catalogo is distinct from p_valor and not exists (
    select 1 from public.bs_os010_cartao_ciclos
    where clinica_id=p_clinica and assinatura=p_assinatura and plano=s.plano
  ) then
    return jsonb_build_object('estado','sem_vinculo');
  end if;

  select * into existente from public.bs_os010_cartao_ciclos where cobranca=p_cobranca;
  if found then
    if existente.clinica_id=p_clinica and existente.assinatura=p_assinatura and existente.valor=p_valor and existente.plano=s.plano then
      return jsonb_build_object('estado','ja_aplicado','valido_ate',existente.validade);
    end if;
    return jsonb_build_object('estado','sem_vinculo');
  end if;
  -- Vencimento da cobrança, não a hora de entrega do aviso. Nunca encurta acesso.
  fim := greatest(c.valido_ate,p_vencimento+31);
  insert into public.bs_os010_cartao_ciclos(cobranca,clinica_id,assinatura,plano,valor,validade)
    values(p_cobranca,p_clinica,p_assinatura,s.plano,p_valor,fim)
    on conflict (cobranca) do nothing;
  if not found then
    return jsonb_build_object('estado','revisar');
  end if;
  update public.clinicas set valido_ate=fim,plano=s.plano where id=p_clinica;
  update public.bs_assinaturas set status='PAGA',proximo_vencimento=fim,
      asaas_cobranca=p_cobranca,atualizado_em=clock_timestamp() where clinica_id=p_clinica;
  insert into public.bs_assinatura_eventos(clinica_id,evento,cobranca,valor,bruto,liberou)
    values (p_clinica,'OS010_CARTAO_CONFIRMADO',p_cobranca,p_valor,
      jsonb_build_object('canal','cartao','vencimento',p_vencimento),true);
  return jsonb_build_object('estado','aplicado','valido_ate',fim);
end;
$$;

revoke all on function public.bs_os010_checkout_reservar(uuid) from public,anon,authenticated;
revoke all on function public.bs_os010_checkout_prorrogar(uuid,uuid) from public,anon,authenticated;
revoke all on function public.bs_os010_confirmar_cartao(uuid,text,text,text,numeric,date) from public,anon,authenticated;
grant execute on function public.bs_os010_checkout_reservar(uuid),
  public.bs_os010_checkout_prorrogar(uuid,uuid),
  public.bs_os010_confirmar_cartao(uuid,text,text,text,numeric,date) to service_role;

commit;
