-- A trava existente também serializa cartão e Pix. O estado incerto precede o POST.
begin;
alter table public.bf_cobranca_clinica_leases add column if not exists pendencia jsonb;
create or replace function public.bf_cobranca_clinica_reservar(p_clinica uuid)
returns uuid language sql volatile security invoker set search_path = '' as $$
  insert into public.bf_cobranca_clinica_leases as r (clinica_id,token,expira)
  select c.id, gen_random_uuid(), clock_timestamp()+interval '15 minutes'
  from public.clinicas c where c.id=p_clinica and c.segmento in ('biomedicina','odontologia')
  on conflict (clinica_id) do update set token=excluded.token,expira=excluded.expira
    where r.expira<=clock_timestamp() and r.pendencia is null
  returning token;
$$;
create or replace function public.bf_checkout_clinico_reservar(p_clinica uuid,p_segmento text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  insert into public.bf_cobranca_clinica_leases as r (clinica_id,token,expira)
  select c.id, gen_random_uuid(), clock_timestamp()+interval '15 minutes'
  from public.clinicas c where c.id=p_clinica and c.segmento=p_segmento and c.segmento in ('biomedicina','odontologia')
  on conflict (clinica_id) do update set token=excluded.token,expira=excluded.expira where r.expira<=clock_timestamp()
  returning jsonb_build_object('token',r.token,'pendencia',r.pendencia);
$$;
create or replace function public.bf_checkout_clinico_marcar(p_clinica uuid,p_token uuid,p_pendencia jsonb)
returns boolean language sql volatile security invoker set search_path = '' as $$
  with marcados as (
    update public.bf_cobranca_clinica_leases
    set pendencia=p_pendencia,expira=clock_timestamp()+interval '15 minutes'
    where clinica_id=p_clinica and token=p_token and expira>clock_timestamp()
    and (p_pendencia is null or (pendencia is null and jsonb_typeof(p_pendencia)='object'
      and octet_length(p_pendencia::text)<=1024 and p_pendencia->>'tipo' in ('cliente','assinatura')))
    returning 1
  ) select exists(select 1 from marcados);
$$;
create or replace function public.bf_checkout_clinico_sair(p_clinica uuid,p_token uuid)
returns boolean language sql volatile security invoker set search_path = '' as $$
  with soltos as (
    update public.bf_cobranca_clinica_leases set expira=clock_timestamp()
    where clinica_id=p_clinica and token=p_token returning 1
  ) select exists(select 1 from soltos);
$$;
revoke all on function public.bf_checkout_clinico_reservar(uuid,text) from public,anon,authenticated;
revoke all on function public.bf_checkout_clinico_marcar(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.bf_checkout_clinico_sair(uuid,uuid) from public,anon,authenticated;
grant execute on function public.bf_checkout_clinico_reservar(uuid,text) to service_role;
grant execute on function public.bf_checkout_clinico_marcar(uuid,uuid,jsonb) to service_role;
grant execute on function public.bf_checkout_clinico_sair(uuid,uuid) to service_role;
-- Chamado apenas depois que o Edge confirma pagamento, assinatura e cliente no Asaas.
-- Trava o vínculo local: cancelar primeiro impede o evento tardio de reativar.
create or replace function public.bf_checkout_clinico_confirmar_pix(p_clinica uuid,p_segmento text,p_cliente text,p_assinatura text,p_cobranca text,p_valor numeric,p_fim date)
returns date language plpgsql volatile security invoker set search_path = '' as $$
declare fim date;
begin
  if p_segmento is null or p_valor is null or p_fim is null or p_fim < current_date or
    p_segmento not in ('biomedicina','odontologia') or
    p_valor <> (case p_segmento when 'biomedicina' then 104.90 else 114.90 end) or
    p_cliente is null or p_cliente !~ '^cus_[A-Za-z0-9_-]+$' or
    p_assinatura is null or p_assinatura !~ '^sub_[A-Za-z0-9_-]+$' or
    p_cobranca is null or p_cobranca !~ '^pay_[A-Za-z0-9_-]+$' then
    return null;
  end if;
  perform 1 from public.bs_assinaturas
   where clinica_id=p_clinica and plano=p_segmento and status is distinct from 'CANCELADA'
   and cancelado_em is null and forma='pix' and valor=p_valor
   and asaas_cliente=p_cliente and asaas_assinatura=p_assinatura
   for update;
  if not found then return null; end if;
  select greatest(c.valido_ate,p_fim) into fim from public.clinicas c
    where c.id=p_clinica and c.segmento=p_segmento for update;
  if not found then return null; end if;
  update public.clinicas set valido_ate=fim,plano=p_segmento,ativa=true
   where id=p_clinica and segmento=p_segmento and (valido_ate is distinct from fim or plano is distinct from p_segmento or ativa is distinct from true);
  update public.bs_assinaturas set status='PAGA',proximo_vencimento=fim,atualizado_em=statement_timestamp()
   where clinica_id=p_clinica and asaas_assinatura=p_assinatura
   and (status is distinct from 'PAGA' or proximo_vencimento is distinct from fim);
  return fim;
end;
$$;
revoke all on function public.bf_checkout_clinico_confirmar_pix(uuid,text,text,text,text,numeric,date) from public,anon,authenticated;
grant execute on function public.bf_checkout_clinico_confirmar_pix(uuid,text,text,text,text,numeric,date) to service_role;
commit;
