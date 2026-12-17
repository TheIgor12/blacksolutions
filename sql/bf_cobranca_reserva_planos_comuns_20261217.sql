-- Estende aos planos comuns a reserva que impede duas assinaturas para a mesma
-- clínica (toque duplo, duas abas, demora do prestador). Antes só existia para
-- Biomedicina e Odontologia. Nenhum dado é alterado; permissões continuam só
-- para o servidor. Aplicar antes de publicar a função bf-assinatura correspondente.
create or replace function public.bf_cobranca_clinica_reservar(p_clinica uuid)
returns uuid
language sql volatile security invoker set search_path = ''
as $$
  insert into public.bf_cobranca_clinica_leases as lease (clinica_id,token,expira)
  select c.id,gen_random_uuid(),clock_timestamp()+interval '15 minutes'
    from public.clinicas c where c.id=p_clinica
      and c.segmento in ('biomedicina','odontologia','podologia','barbearia','estetica','beleza')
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
      and p_segmento in ('biomedicina','odontologia','podologia','barbearia','estetica','beleza')
      and exists (select 1 from public.clinicas c where c.id=p_clinica and c.segmento=p_segmento)
    returning 1
  ) select exists (select 1 from renovado)
$$;

revoke all on function public.bf_cobranca_clinica_reservar(uuid) from public,anon,authenticated;
revoke all on function public.bf_cobranca_clinica_prorrogar(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.bf_cobranca_clinica_reservar(uuid) to service_role;
grant execute on function public.bf_cobranca_clinica_prorrogar(uuid,uuid,text) to service_role;
