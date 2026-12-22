-- BlackFlow 1.74.0: agendamento online confere quem faz cada serviço, usa o
-- tempo da profissional e leva o combo e o valor até o agendamento.
-- Página pública /a/. Sem "quem", "ajustes" ou combo na agenda publicada, o
-- resultado é o mesmo de antes.
drop function if exists bf_agenda_interna.agendar_item(text,text,text,text,text,date,text,boolean);
create or replace function bf_agenda_interna.agendar_item(p_slug text, p_nome text, p_telefone text, p_servico text, p_profissional text, p_data date, p_hora text, p_contar_pedido boolean, p_combo jsonb default null, p_grupo text default null)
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
    || case when jsonb_typeof(p_combo->'valor') = 'number' then jsonb_build_object('valor', p_combo->'valor') else '{}'::jsonb end, false);
  if p_contar_pedido then
    insert into public.agenda_online_pedidos (clinica_id, telefone) values (a.clinica_id, tel);
  end if;

  return json_build_object('ok', true, 'data', p_data, 'hora', p_hora, 'servico', p_servico, 'profissional', escolhido, 'duracao', dur,
                           'clinica', coalesce(cfg->>'titulo', (select nome from public.clinicas where id = a.clinica_id)),
                           'whatsapp', cfg->>'whatsapp', 'endereco', cfg->>'endereco');
end $function$;
revoke all on function bf_agenda_interna.agendar_item(text,text,text,text,text,date,text,boolean,jsonb,text) from public;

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
      to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI'), v_primeiro is null, v_parte, v_grupo);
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
