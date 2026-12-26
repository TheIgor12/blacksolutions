-- BlackFlow, depois da 1.75.0: Clínica Integrada, fechar o dia pela nuvem.
-- A nuvem passa a seguir a mesma regra da tela: quem tem o perfil "somente a
-- própria agenda" fecha e abre só a própria. Quem está sem perfil não grava.
-- Não muda: quem administra, os outros perfis, os outros cinco segmentos, a
-- leitura dos dias fechados e nenhum registro já gravado.
--
-- Para voltar atrás, sem perder dado nenhum:
--   drop policy bf_registros_dia_fechado_ins on public.registros;
--   drop policy bf_registros_dia_fechado_alt on public.registros;
--   drop function bf_guard.integrada_fecha_dia(uuid,jsonb);
begin;
set local lock_timeout='5s';
create or replace function bf_guard.integrada_fecha_dia(c uuid, d jsonb)
 returns boolean language sql stable security definer set search_path to ''
as $function$
 select case
  when e.v is null then true
  when not coalesce((e.v->>'perfil')::boolean,false) then false
  when not exists(
    select 1 from auth.users a
    join public.registros cfg on cfg.clinica_id=c and cfg.colecao='config' and cfg.id='config' and not cfg.excluido
    cross join lateral (select cfg.dados->'acessos'->lower(a.email) v) ac
    cross join lateral jsonb_array_elements(case when jsonb_typeof(cfg.dados->'perfis')='array' then cfg.dados->'perfis' else '[]'::jsonb end) j
    where a.id=(select auth.uid()) and j->'extras'->'soMinhaAgenda'='true'::jsonb
      and j->>'id'=case when jsonb_typeof(ac.v)='object' then ac.v->>'perfil' else ac.v#>>'{}' end) then true
  else coalesce(e.v->>'nome','')<>'' and bf_guard.nome_norm(d->>'profissional')=e.v->>'nome' end
 from (select bf_guard.integrada_escopo()->c::text v) e
$function$;
revoke all on function bf_guard.integrada_fecha_dia(uuid,jsonb) from public;
grant execute on function bf_guard.integrada_fecha_dia(uuid,jsonb) to authenticated, service_role;

drop policy if exists bf_registros_dia_fechado_ins on public.registros;
create policy bf_registros_dia_fechado_ins on public.registros as restrictive for insert to authenticated
 with check (colecao<>'agendaFechada' or bf_guard.integrada_fecha_dia(clinica_id,dados));
drop policy if exists bf_registros_dia_fechado_alt on public.registros;
create policy bf_registros_dia_fechado_alt on public.registros as restrictive for update to authenticated
 using (colecao<>'agendaFechada' or bf_guard.integrada_fecha_dia(clinica_id,dados))
 with check (colecao<>'agendaFechada' or bf_guard.integrada_fecha_dia(clinica_id,dados));
commit;