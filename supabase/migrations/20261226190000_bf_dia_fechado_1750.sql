-- BlackFlow 1.75.0: o dia fechado na agenda vale tambem no agendamento pela internet.
-- A lista agendaFechada guarda {data, profissional, fechado}. Profissional vazio
-- fecha a clinica inteira. Aqui o dia entra como ocupado das 0h as 24h.
-- O monitor de integracoes passa a contar os mesmos dias, para nao dar alarme falso.
--
-- Para voltar atras, sem perder dado nenhum:
--   1. rodar de novo so a parte de agendamentos de public.agenda_ocupados
--      (o trecho antes do "union all" abaixo);
--   2. em bf_integracao_monitor.inspecionar, tirar o select marcado "dia fechado 1750".
begin;
do $guarda$
declare f regprocedure:=to_regprocedure('public.agenda_ocupados(uuid,date,date)'); t text;
begin
  if f is null then raise exception 'agenda_ocupados nao existe. Nada foi aplicado.'; end if;
  select replace(prosrc,E'\r','') into t from pg_proc where oid=f;
  if position('agendaFechada' in t)=0 and md5(regexp_replace(t,'\s+','','g'))<>'8aadf358fd35cae0b46f3a795f6ab7e8' then
    raise exception 'agenda_ocupados esta diferente da conhecida. Nada foi aplicado.';
  end if;
end $guarda$;

create or replace function public.agenda_ocupados(p_clinica uuid, p_de date, p_ate date)
 returns table(data date, ini integer, fim integer, profissional text)
 language sql stable security definer set search_path to 'public'
as $function$
  select (r.dados->>'data')::date,
         split_part(r.dados->>'hora', ':', 1)::int * 60 + split_part(r.dados->>'hora', ':', 2)::int,
         split_part(r.dados->>'hora', ':', 1)::int * 60 + split_part(r.dados->>'hora', ':', 2)::int
           + greatest(coalesce(nullif(r.dados->>'duracao', '')::numeric, 30), 5)::int,
         coalesce(r.dados->>'profissional', '')
    from public.registros r
   where r.clinica_id = p_clinica and r.colecao = 'agendamentos' and not r.excluido
     and r.dados->>'data' ~ '^\d{4}-\d{2}-\d{2}$' and r.dados->>'hora' ~ '^\d{1,2}:\d{2}'
     and (r.dados->>'data')::date between p_de and p_ate
     and coalesce(r.dados->>'status', '') !~* '(desmarc|cancel|remarc|falt|ausen|compareceu)'
  union all
  select (r.dados->>'data')::date, 0, 1440, coalesce(r.dados->>'profissional', '')
    from public.registros r
   where r.clinica_id = p_clinica and r.colecao = 'agendaFechada' and not r.excluido
     and r.dados->>'fechado' = 'true'
     and r.dados->>'data' ~ '^\d{4}-\d{2}-\d{2}$'
     and r.dados->>'data' between p_de::text and p_ate::text
     and pg_input_is_valid(r.dados->>'data', 'date')
$function$;
revoke all on function public.agenda_ocupados(uuid,date,date) from public, anon, authenticated;
grant execute on function public.agenda_ocupados(uuid,date,date) to service_role;

do $monitor$
declare f regprocedure:=to_regprocedure('bf_integracao_monitor.inspecionar()'); d text;
  a constant text:='into v_esperado,v_invalidos from dados;';
begin
  if f is null then return; end if;
  d:=pg_get_functiondef(f);
  if position('dia fechado 1750' in d)>0 then return; end if;
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then
    raise exception 'O monitor esta diferente do conhecido. Nada foi aplicado.';
  end if;
  execute replace(d,a,a||$t$
            -- dia fechado 1750
            select v_esperado+count(*) into v_esperado from public.registros r
             where r.clinica_id=rr.clinica_id and r.colecao='agendaFechada' and not r.excluido
               and r.dados->>'fechado'='true' and r.dados->>'data' ~ '^\d{4}-\d{2}-\d{2}$'
               and r.dados->>'data' between v_hoje::text and (v_hoje+v_dias)::text
               and pg_input_is_valid(r.dados->>'data','date');$t$);
end $monitor$;
commit;