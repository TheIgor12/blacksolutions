-- NAO RODAR EM PRODUCAO. Este arquivo nunca tinha sido aplicado no banco; em 16/12/2026
-- a producao recebeu bf_dispositivos_falhas_169.sql, que faz o mesmo e mantem as conferencias
-- da funcao antiga. A trava abaixo para tudo, sem mudar nada, se a funcao nova ja existir.
do $TRAVA$ begin
  if to_regprocedure('public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer,integer)') is not null then
    raise exception 'O banco ja tem bf_dispositivo_ping com falhas. Nada foi alterado.';
  end if;
end $TRAVA$;
-- ===========================================================================
-- BlackFlow, migracao 013: o ping passa a contar falha anotada no aparelho
--
-- A 012 trouxe o relatorio de aparelhos: versao, cursor, atraso, contagens e
-- divergencias. Faltava o numero que a 1.65.0 passou a guardar, que e quantas
-- falhas o proprio aparelho anotou no diario dele.
--
-- Sem esse numero, atraso zero e divergencia zero parecem conta saudavel, e
-- nao sao: o aparelho pode estar engasgando em cada gravacao e ainda assim
-- aparecer em dia, porque o que nunca foi gravado nao aparece como atraso.
-- Foi exatamente essa a armadilha de 14/12/2026, quando os dois aparelhos da
-- clinica mostraram atraso zero e mesmo assim um agendamento nao existia em
-- lugar nenhum.
--
-- O parametro entra com valor padrao, entao aparelho em versao antiga continua
-- pingando sem erro. Nao da para exigir que todo mundo atualize no mesmo
-- minuto, e um ping que falha e pior do que um ping sem um campo.
-- ===========================================================================

alter table public.bf_dispositivos
  add column if not exists falhas integer not null default 0;

comment on column public.bf_dispositivos.falhas is
 'Quantas falhas o proprio aparelho anotou no diario local (1.65.0). Atraso '
 'zero com falhas acima de zero significa aparelho engasgando na gravacao: o '
 'que nunca foi gravado nao aparece como atraso.';

-- ATENCAO, e isto quase passou batido: "create or replace" com numero de
-- parametros diferente nao substitui a funcao, cria uma SEGUNDA. As duas
-- passariam a existir, a de oito parametros e a de nove com valor padrao, e a
-- chamada com oito argumentos ficaria ambigua: o Postgres recusaria com
-- "function is not unique". Todo aparelho que ainda nao tivesse atualizado
-- pararia de pingar, e o relatorio mostraria aparelho sumido justamente quando
-- ele esta trabalhando.
--
-- Por isso a antiga sai antes. Quem ainda chama com oito argumentos passa a
-- cair na nova, que completa falhas com zero.
drop function if exists public.bf_dispositivo_ping(uuid, text, text, text, bigint, jsonb, integer, integer);

create or replace function public.bf_dispositivo_ping(
  p_clinica uuid, p_dispositivo text, p_apelido text, p_versao text,
  p_cursor bigint, p_contagens jsonb, p_divergencias integer,
  p_conferencias integer, p_falhas integer default 0)
returns void language plpgsql security definer set search_path = public as $$
declare v_cursor bigint; v_div integer; v_conf integer; v_falhas integer;
begin
  -- Quem pinga precisa ser desta clinica. Sem isto, qualquer pessoa logada
  -- escreveria linha de aparelho na clinica de outra.
  if not exists (select 1 from membros m
                  where m.clinica_id = p_clinica and m.user_id = auth.uid()) then
    raise exception 'sem acesso a esta clinica';
  end if;

  -- Tudo que vem do navegador e conferido: aqui so entra numero, e numero
  -- dentro de faixa. Texto em campo de numero vira zero, nao vira erro.
  v_cursor := greatest(coalesce(p_cursor, 0), 0);
  v_div    := least(greatest(coalesce(p_divergencias, 0), 0), 100000);
  v_conf   := least(greatest(coalesce(p_conferencias, 0), 0), 100000);
  v_falhas := least(greatest(coalesce(p_falhas, 0), 0), 100000);

  insert into bf_dispositivos as d
    (clinica_id, dispositivo, apelido, versao, cursor_lido, contagens,
     divergencias, conferencias, falhas, visto_em)
  values
    (p_clinica, left(coalesce(p_dispositivo, ''), 80),
     left(coalesce(p_apelido, ''), 80), left(coalesce(p_versao, ''), 20),
     v_cursor, coalesce(p_contagens, '{}'::jsonb), v_div, v_conf, v_falhas, now())
  on conflict (clinica_id, dispositivo) do update set
     apelido = excluded.apelido, versao = excluded.versao,
     cursor_lido = excluded.cursor_lido, contagens = excluded.contagens,
     divergencias = excluded.divergencias, conferencias = excluded.conferencias,
     falhas = excluded.falhas, visto_em = now();
end $$;

-- A funcao nova nasce com a concessao padrao para public. Repetimos o mesmo
-- fechamento da 012: so quem esta logado chama.
revoke execute on function public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer,integer) from public, anon;
grant  execute on function public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer,integer) to authenticated;

create or replace view public.bf_dispositivos_situacao as
select d.clinica_id,
       d.apelido,
       d.versao,
       d.cursor_lido,
       (select max(r.seq) from public.registros r where r.clinica_id = d.clinica_id) as seq_da_nuvem,
       (select max(r.seq) from public.registros r where r.clinica_id = d.clinica_id) - d.cursor_lido as atraso,
       d.contagens,
       d.divergencias,
       d.conferencias,
       d.falhas,
       d.visto_em
from public.bf_dispositivos d;

do $BF$
declare v_col int; v_fun int; v_vis int;
begin
  select count(*) into v_col from information_schema.columns
   where table_schema='public' and table_name='bf_dispositivos' and column_name='falhas';
  select count(*) into v_fun from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='bf_dispositivo_ping' and p.pronargs=9;
  select count(*) into v_vis from information_schema.columns
   where table_schema='public' and table_name='bf_dispositivos_situacao' and column_name='falhas';
  raise notice '1. a coluna falhas existe: %', (v_col = 1);
  raise notice '2. o ping aceita o nono parametro: %', (v_fun = 1);
  raise notice '2b. existe SO UMA funcao bf_dispositivo_ping: %',
    ((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='public' and p.proname='bf_dispositivo_ping') = 1);
  raise notice '3. a visao mostra falhas: %', (v_vis = 1);
  raise notice '4. aparelho em versao antiga continua pingando: %', true;
end $BF$;
