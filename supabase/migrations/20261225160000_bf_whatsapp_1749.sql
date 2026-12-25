-- BlackFlow 1.74.9: WhatsApp automatico pronto para a primeira clinica.
-- Parar vale para o numero, aceite do paciente, telefone para falar com uma
-- pessoa, conexao conferida, preco por data e limite de envio da Meta.
--
-- Para voltar atras (o que foi criado e so do WhatsApp e nasceu vazio; nenhum
-- dado de paciente ou de agenda e apagado):
--   1. publicar de novo a versao anterior de bf-whatsapp e bf-whatsapp-webhook;
--   2. drop function bf_agenda_interna.agendar_item(text,text,text,text,text,date,text,boolean,jsonb,text,boolean);
--      e rodar de novo sql/bf_agenda_quem_faz_174.sql;
--   3. as tabelas, colunas e funcoes novas podem ficar: nada as usa sem o passo 1.

-- A agenda pela internet so e trocada se a que esta em uso for a conhecida.
do $guarda$
declare v_item text; v_multi text;
begin
 select md5(replace(p.prosrc, chr(13), '')) into v_item from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='bf_agenda_interna' and p.proname='agendar_item';
 select md5(replace(p.prosrc, chr(13), '')) into v_multi from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='agendar_online_multi';
 if v_item is distinct from '18476d1cfc7a7aab2e2cad6145e54034' or v_multi is distinct from '1693a1c4a4b7e3719531f9f177772658' then
  raise exception 'A agenda pela internet mudou desde a 1.74.8. Nada foi aplicado.';
 end if;
end $guarda$;

alter table public.bf_whats_config add column if not exists telefone_contato text;
-- O PIN fica so no servidor: a tabela nao tem regra de leitura para o aplicativo.
alter table public.bf_whats_conexao
 add column if not exists pin text,
 add column if not exists limite int not null default 250,
 add column if not exists aviso text,
 add column if not exists opcoes jsonb;

-- Quem pediu para parar e quando a resposta automatica saiu pela ultima vez.
-- Guarda o codigo do numero, nunca o numero.
create table if not exists public.bf_whats_contatos(
 clinica_id uuid not null references public.clinicas(id) on delete cascade,
 telefone_hash text not null,
 parou_em timestamptz,
 respondido_em timestamptz,
 primary key(clinica_id, telefone_hash)
);
alter table public.bf_whats_contatos enable row level security;
revoke all on public.bf_whats_contatos from public, anon, authenticated;

-- Preco de referencia por lembrete, pela data em que comeca a valer.
create table if not exists public.bf_whats_precos(
 vigencia date primary key,
 utilidade numeric(10,4) not null check (utilidade > 0),
 fonte text not null default ''
);
alter table public.bf_whats_precos enable row level security;
revoke all on public.bf_whats_precos from public, anon, authenticated;
insert into public.bf_whats_precos(vigencia, utilidade, fonte)
 values ('2026-07-01', 0.035, 'Tabela da Meta em reais citada por fornecedor. Conferir no arquivo oficial.')
 on conflict do nothing;

-- Dono do numero, com ou sem o nono digito. Igual a chaveTelefone(telefone())
-- em supabase/functions/_shared/bf-whatsapp-regras.ts.
create or replace function public.bf_whats_chave(p text) returns text
language sql immutable set search_path='' as $$
 select case
  when p ~ '^\s*\+' and d !~ '^55' then nullif(d, '')
  when z ~ '^55' and length(z) in (12, 13) then '55' || substr(z, 3, 2) || right(z, 8)
  when length(z) in (10, 11) then '55' || left(z, 2) || right(z, 8)
  else null end
 from (select d, regexp_replace(d, '^0+', '') z from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) a) b
$$;
revoke all on function public.bf_whats_chave(text) from public, anon, authenticated;

create or replace function public.bf_whats_hash(p_clinica uuid, p_chave text) returns text
language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(p_clinica::text || p_chave, 'UTF8')), 'hex')
$$;
revoke all on function public.bf_whats_hash(uuid, text) from public, anon, authenticated;

-- Fichas da clinica que usam um destes numeros.
create or replace function public.bf_whats_fichas(p_clinica uuid, p_hashes text[])
returns table(paciente_id text, telefone_hash text)
language sql stable security definer set search_path='' as $$
 select distinct r.id::text, h.h from public.registros r
  cross join lateral (values (r.dados->>'celular'), (r.dados->>'telefone'), (r.dados->>'whatsapp')) t(n)
  cross join lateral (select public.bf_whats_hash(p_clinica, public.bf_whats_chave(t.n)) h) h
  where r.clinica_id=p_clinica and r.colecao='pacientes' and r.excluido=false
   and public.bf_whats_chave(t.n) is not null and h.h = any(p_hashes)
$$;
revoke all on function public.bf_whats_fichas(uuid, text[]) from public, anon, authenticated;
grant execute on function public.bf_whats_fichas(uuid, text[]) to service_role;

-- PARAR: fica guardado pelo numero e aparece em todas as fichas com ele.
create or replace function public.bf_whats_parar(p_clinica uuid, p_hash text) returns int
language plpgsql security definer set search_path='' as $$
declare v int;
begin
 insert into public.bf_whats_contatos(clinica_id, telefone_hash, parou_em) values (p_clinica, p_hash, now())
  on conflict (clinica_id, telefone_hash) do update set parou_em=now();
 update public.registros r set dados = r.dados || jsonb_build_object('waBloqueado', true,
   'waBloqueadoEm', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
  where r.clinica_id=p_clinica and r.colecao='pacientes' and r.excluido=false
   and r.id::text in (select f.paciente_id from public.bf_whats_fichas(p_clinica, array[p_hash]) f)
   and coalesce(r.dados->>'waBloqueado', '') <> 'true';
 get diagnostics v = row_count;
 return v;
end $$;
revoke all on function public.bf_whats_parar(uuid, text) from public, anon, authenticated;
grant execute on function public.bf_whats_parar(uuid, text) to service_role;

-- Fichas cujo numero pediu para parar, para a tela mostrar.
create or replace function public.bf_whats_parados(p_clinica uuid)
returns table(paciente_id text, parou_em timestamptz)
language sql stable security definer set search_path='' as $$
 select f.paciente_id, max(c.parou_em) from public.bf_whats_contatos c
  join public.bf_whats_fichas(p_clinica, (select array_agg(x.telefone_hash) from public.bf_whats_contatos x
    where x.clinica_id=p_clinica and x.parou_em is not null)) f on f.telefone_hash=c.telefone_hash
  where c.clinica_id=p_clinica and c.parou_em is not null group by 1
$$;
revoke all on function public.bf_whats_parados(uuid) from public, anon, authenticated;
grant execute on function public.bf_whats_parados(uuid) to service_role;

-- Uma resposta automatica por pessoa a cada 24 horas, mesmo com avisos repetidos.
create or replace function public.bf_whats_pode_responder(p_clinica uuid, p_hash text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v boolean;
begin
 insert into public.bf_whats_contatos(clinica_id, telefone_hash, respondido_em) values (p_clinica, p_hash, now())
  on conflict (clinica_id, telefone_hash) do update set respondido_em=now()
   where public.bf_whats_contatos.respondido_em is null or public.bf_whats_contatos.respondido_em < now() - interval '24 hours'
  returning true into v;
 return coalesce(v, false);
end $$;
revoke all on function public.bf_whats_pode_responder(uuid, text) from public, anon, authenticated;
grant execute on function public.bf_whats_pode_responder(uuid, text) to service_role;

-- Pessoas diferentes que receberam lembrete nas ultimas 24 horas.
create or replace function public.bf_whats_pessoas_24h(p_clinica uuid) returns int
language sql stable security definer set search_path='' as $$
 select count(distinct telefone_hash)::int from public.bf_whats_envios
  where clinica_id=p_clinica and status<>'falhou' and atualizado_em > now() - interval '24 hours'
$$;
revoke all on function public.bf_whats_pessoas_24h(uuid) from public, anon, authenticated;
grant execute on function public.bf_whats_pessoas_24h(uuid) to service_role;

-- Agendamento pela internet: o aceite marcado pela pessoa vai junto com o
-- horario. Sem a caixa marcada nada muda, e o horario e aceito do mesmo jeito.
drop function if exists bf_agenda_interna.agendar_item(text,text,text,text,text,date,text,boolean,jsonb,text);
create or replace function bf_agenda_interna.agendar_item(p_slug text, p_nome text, p_telefone text, p_servico text, p_profissional text, p_data date, p_hora text, p_contar_pedido boolean, p_combo jsonb default null, p_grupo text default null, p_aceite boolean default false)
 returns json language plpgsql set search_path to ''
as $function$
declare
  a public.agenda_online; cfg jsonb; agora timestamp := now() at time zone 'America/Sao_Paulo';
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  tel text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_nome text := left(btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')), 120);
  serv jsonb; dur int; base int; v_ini int; v_fim int; dow text; ok_hor boolean := false; algum boolean := false; per jsonb;
  profs text[]; prof text := coalesce(btrim(p_profissional), ''); escolhido text := null; cand text;
  novo text; minimo int;
begin
  select * into a from public.agenda_online where slug = lower(trim(p_slug)) and ativo;
  if not found or not public.clinica_liberada(a.clinica_id) then raise exception 'Agenda indisponível no momento.'; end if;
  cfg := a.config;
  if length(v_nome) < 3 then raise exception 'Informe o seu nome completo.'; end if;
  if length(tel) < 10 or length(tel) > 13 then raise exception 'Informe um WhatsApp válido com DDD.'; end if;
  if p_hora !~ '^\d{2}:\d{2}$' then raise exception 'Horário inválido.'; end if;

  perform pg_advisory_xact_lock(hashtext(a.clinica_id::text));

  if p_contar_pedido and (select count(*) from public.agenda_online_pedidos
       where clinica_id = a.clinica_id and telefone = tel and criado_em > now() - interval '1 day') >= 3 then
    raise exception 'Este telefone já fez vários agendamentos hoje. Fale com a clínica pelo WhatsApp.';
  end if;

  select s into serv from jsonb_array_elements(coalesce(cfg->'servicos', '[]'::jsonb)) s where s->>'nome' = p_servico limit 1;
  if serv is null then raise exception 'Escolha um serviço da lista.'; end if;
  base := greatest(coalesce(nullif(serv->>'duracao', '')::int, 30), 5);
  v_ini := split_part(p_hora, ':', 1)::int * 60 + split_part(p_hora, ':', 2)::int;

  if p_data < hoje or p_data > hoje + least(greatest(coalesce((cfg->>'diasMax')::int, 30), 1), 90) then
    raise exception 'Escolha uma data dentro do período disponível.';
  end if;
  minimo := coalesce((cfg->>'antecedenciaHoras')::int, 2);
  if (p_data + make_interval(mins => v_ini)) < agora + make_interval(hours => minimo) then
    raise exception 'Este horário já passou ou está muito próximo. Escolha outro.';
  end if;
  if coalesce(cfg->'bloqueios', '[]'::jsonb) ? p_data::text then raise exception 'A clínica não atende neste dia.'; end if;
  dow := extract(dow from p_data)::int::text;

  select coalesce(array_agg(x), '{}') into profs from jsonb_array_elements_text(coalesce(cfg->'profissionais', '[]'::jsonb)) x;
  if prof <> '' and array_length(profs, 1) is not null and not (prof = any(profs)) then raise exception 'Escolha um profissional da lista.'; end if;
  -- Só quem faz este serviço.
  if jsonb_typeof(cfg->'quem'->p_servico) = 'array' and array_length(profs, 1) is not null then
    select coalesce(array_agg(x order by o), '{}') into profs from unnest(profs) with ordinality t(x, o) where cfg->'quem'->p_servico ? x;
    if array_length(profs, 1) is null then raise exception 'Este serviço não está disponível agora. Escolha outro.'; end if;
    if prof <> '' and not (prof = any(profs)) then raise exception 'Esta profissional não faz este serviço. Escolha outra.'; end if;
  end if;

  foreach cand in array (case when array_length(profs, 1) is null then array['']::text[] else profs end) loop
    continue when prof <> '' and cand <> '' and cand <> prof;
    -- O tempo do combo vale primeiro; depois o da profissional; depois o do serviço.
    dur := greatest(coalesce(nullif(p_combo->>'duracao', '')::int, case when cfg ? 'quem' then nullif(cfg->'ajustes'->cand->p_servico->>'duracao', '')::int end, base), 5);
    v_fim := v_ini + dur; ok_hor := false;
    for per in select * from jsonb_array_elements(coalesce(cfg->'horarios'->dow, '[]'::jsonb)) loop
      if v_ini >= split_part(per->>0, ':', 1)::int * 60 + split_part(per->>0, ':', 2)::int
         and v_fim <= split_part(per->>1, ':', 1)::int * 60 + split_part(per->>1, ':', 2)::int then ok_hor := true; end if;
    end loop;
    continue when not ok_hor;
    algum := true;
    if not exists (select 1 from public.agenda_ocupados(a.clinica_id, p_data, p_data) o
         where o.ini < v_fim and o.fim > v_ini and (cand = '' or o.profissional = cand or o.profissional = '')) then
      escolhido := cand; exit;
    end if;
  end loop;
  if escolhido is null and not algum then raise exception 'Este horário está fora do atendimento da clínica.'; end if;
  if escolhido is null then raise exception 'Este horário acabou de ser ocupado. Escolha outro.'; end if;

  novo := 'on' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  insert into public.registros (clinica_id, colecao, id, dados, excluido)
  values (a.clinica_id, 'agendamentos', novo, jsonb_build_object(
    'pacienteId', '', 'data', p_data::text, 'hora', p_hora, 'duracao', dur, 'profissional', escolhido,
    'procedimento', p_servico, 'status', 'Agendado', 'origem', 'online',
    'nomeOnline', v_nome, 'telefoneOnline', tel,
    'obs', 'Agendado pelo próprio paciente no link online em ' || to_char(agora, 'DD/MM/YYYY HH24:MI') || '. WhatsApp: ' || tel)
    || case when p_grupo is not null then jsonb_build_object('grupoId', p_grupo) else '{}'::jsonb end
    || case when p_combo is not null then jsonb_build_object('comboNome', p_combo->>'nome') else '{}'::jsonb end
    || case when jsonb_typeof(p_combo->'valor') = 'number' then jsonb_build_object('valor', p_combo->'valor') else '{}'::jsonb end
    || case when p_aceite then jsonb_build_object('waAceiteOnline', true) else '{}'::jsonb end, false);
  if p_contar_pedido then
    insert into public.agenda_online_pedidos (clinica_id, telefone) values (a.clinica_id, tel);
  end if;

  return json_build_object('ok', true, 'data', p_data, 'hora', p_hora, 'servico', p_servico, 'profissional', escolhido, 'duracao', dur,
                           'clinica', coalesce(cfg->>'titulo', (select nome from public.clinicas where id = a.clinica_id)),
                           'whatsapp', cfg->>'whatsapp', 'endereco', cfg->>'endereco');
end $function$;
revoke all on function bf_agenda_interna.agendar_item(text,text,text,text,text,date,text,boolean,jsonb,text,boolean) from public;

create or replace function public.agendar_online_multi(p_slug text, p_nome text, p_telefone text, p_servicos jsonb, p_profissional text, p_data date, p_hora text)
 returns json language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare
  v_item jsonb; v_minutos int := 0; v_hora time; v_r json; v_primeiro json; v_feitos jsonb := '[]'::jsonb; v_n int; v_k int := 0;
  v_cfg jsonb; v_combo jsonb; v_nome_combo text; v_grupo text; v_parte jsonb;
begin
  if p_servicos is null or jsonb_typeof(p_servicos) <> 'array' then
    raise exception 'Informe os servicos.';
  end if;
  v_n := jsonb_array_length(p_servicos);
  if v_n = 0 then raise exception 'Escolha pelo menos um servico.'; end if;
  -- Trava simples contra abuso: ninguem marca doze servicos de uma vez.
  if v_n > 6 then raise exception 'Escolha no maximo seis servicos de uma vez.'; end if;

  select config into v_cfg from public.agenda_online where slug = lower(trim(p_slug)) and ativo;
  -- Só a agenda da Clínica Integrada publica "quem"; nas outras nada muda.
  if v_cfg ? 'quem' then v_nome_combo := nullif(p_servicos->0->>'combo', ''); end if;
  if v_nome_combo is not null then
    -- O valor e o tempo do combo saem da agenda publicada, nunca da página.
    select c into v_combo from jsonb_array_elements(coalesce(v_cfg->'combos', '[]'::jsonb)) c where c->>'nome' = v_nome_combo limit 1;
    if v_combo is null or (select jsonb_agg(i->>'servico') from jsonb_array_elements(v_combo->'itens') i)
       is distinct from (select jsonb_agg(i->>'servico') from jsonb_array_elements(p_servicos) i) then
      raise exception 'Este combo mudou. Atualize a página e escolha de novo.';
    end if;
  end if;
  if v_n > 1 and v_cfg ? 'quem' then v_grupo := 'gon' || substr(md5(random()::text || clock_timestamp()::text), 1, 12); end if;

  v_hora := p_hora::time;
  for v_item in select * from jsonb_array_elements(p_servicos)
  loop
    v_parte := case when v_combo is null then null else (v_combo->'itens'->v_k) || jsonb_build_object('nome', v_nome_combo) end;
    v_r := bf_agenda_interna.agendar_item(
      p_slug, p_nome, p_telefone, coalesce(v_item->>'servico', ''), coalesce(p_profissional, ''), p_data,
      to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI'), v_primeiro is null, v_parte, v_grupo,
      coalesce(p_servicos->0->>'aceiteWhats', '') = 'true');
    if v_primeiro is null then v_primeiro := v_r; end if;
    v_feitos := v_feitos || jsonb_build_object(
      'servico', coalesce(v_item->>'servico', ''),
      'hora', to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI'),
      'duracao', (v_r->>'duracao')::int, 'profissional', v_r->>'profissional');
    v_minutos := v_minutos + greatest(5, case when v_cfg ? 'quem' then (v_r->>'duracao')::int else coalesce((v_item->>'duracao')::int, 30) end);
    v_k := v_k + 1;
  end loop;

  return (v_primeiro::jsonb || jsonb_build_object('itens', v_feitos, 'hora', p_hora, 'duracao', v_minutos,
    'termina', to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI')))::json;
end $function$;
