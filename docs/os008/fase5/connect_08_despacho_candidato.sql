-- Homologação: prepara os avisos de reserva, sem provedor, cron ou tráfego externo.
-- Convites de avaliação têm contrato separado; não entram neste despachante.
begin;
alter table public.connect_fila add column if not exists lease uuid, add column if not exists lease_ate timestamptz, add column if not exists ultimo_resultado text;
create or replace function public.connect_reivindicar_aviso_v1(p_lease uuid)
returns table (id bigint, tentativa integer)
language plpgsql volatile security definer set search_path=pg_catalog as $$
begin
 if p_lease is null then raise exception using errcode='22023',message='Lease inválido.';end if;
 -- A queda de um despachante pode ter ocorrido depois da entrega. Não retome o envio.
 update public.connect_fila set status='falha',ultimo_resultado='lease_expirada',lease=null,lease_ate=null
 where status='processando' and lease_ate<=now();
 return query
 with alvo as (
  select f.id from public.connect_fila f
  where f.tipo in ('confirmacao','lembrete') and f.status='pendente' and f.enviar_em<=now() and f.tentativas<6
  order by f.enviar_em,f.id limit 1 for update skip locked
 )
 update public.connect_fila f set status='processando',lease=p_lease,lease_ate=now()+interval '90 seconds',tentativas=f.tentativas+1
 from alvo where f.id=alvo.id returning f.id,f.tentativas;
end $$;
create or replace function public.connect_preparar_aviso_v1(p_id bigint,p_lease uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare f public.connect_fila; p jsonb;
begin
 select * into f from public.connect_fila where id=p_id and lease=p_lease and status='processando' and lease_ate>now();
 if not found then return null;end if;
 select jsonb_build_object('tipo',f.tipo,'telefone',r.dados->>'telefoneOnline','data',r.dados->>'data','hora',r.dados->>'hora')
 into p from public.registros r join public.connect_origem o on o.clinica_id=r.clinica_id and o.agendamento=r.id
 where r.clinica_id=f.clinica_id and r.id=f.agendamento and r.colecao='agendamentos' and not r.excluido
 and o.origem='connect' and r.dados->>'status' in ('Agendado','Confirmado')
 and coalesce(r.dados->>'telefoneOnline','') ~ '^[0-9]{10,13}$'
 and coalesce(r.dados->>'data','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 and coalesce(r.dados->>'hora','') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';
 if p is null then update public.connect_fila set status='cancelada',ultimo_resultado='reserva_invalida',lease=null,lease_ate=null where id=p_id and lease=p_lease and status='processando';end if;
 return p;
end $$;
create or replace function public.connect_concluir_aviso_v1(p_id bigint,p_lease uuid,p_resultado text)
returns boolean language plpgsql volatile security definer set search_path=pg_catalog as $$
begin
 if p_resultado is null or p_resultado not in ('aceito','recusado','temporario_sem_envio','incerto') then
   raise exception using errcode='22023',message='Resultado inválido.';
 end if;
 -- Só tentar de novo se houve confirmação de que o provedor NÃO enviou.
 -- Resposta incerta é encaminhada a conciliação, nunca a reenvio automático.
 update public.connect_fila set
  status=case when p_resultado='aceito' then 'enviada' when p_resultado='temporario_sem_envio' and tentativas<6 then 'pendente' else 'falha' end,
  enviar_em=case when p_resultado='temporario_sem_envio' and tentativas<6 then now()+make_interval(mins=>5*tentativas) else enviar_em end,
  ultimo_resultado=p_resultado,lease=null,lease_ate=null
 where id=p_id and lease=p_lease and status='processando' and lease_ate>now();
 return found;
end $$;
revoke all on function public.connect_reivindicar_aviso_v1(uuid), public.connect_preparar_aviso_v1(bigint,uuid), public.connect_concluir_aviso_v1(bigint,uuid,text) from public,anon,authenticated;
grant execute on function public.connect_reivindicar_aviso_v1(uuid), public.connect_preparar_aviso_v1(bigint,uuid), public.connect_concluir_aviso_v1(bigint,uuid,text) to service_role;
commit;
