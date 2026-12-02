-- OS 008 / Fase 0: definicoes existentes, registradas sem dados.
-- Aplique primeiro em homologacao descartavel; isto nao e uma alteracao de producao.
begin;
CREATE OR REPLACE FUNCTION public.agenda_ocupados(p_clinica uuid, p_de date, p_ate date)
 RETURNS TABLE(data date, ini integer, fim integer, profissional text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;
REVOKE ALL ON FUNCTION public.agenda_ocupados(p_clinica uuid, p_de date, p_ate date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.agenda_ocupados(p_clinica uuid, p_de date, p_ate date) TO service_role;
CREATE OR REPLACE FUNCTION public.agenda_publica(p_slug text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a public.agenda_online; c public.clinicas; hoje date := (now() at time zone 'America/Sao_Paulo')::date; dias int;
begin
  select * into a from public.agenda_online where slug = lower(trim(p_slug)) and ativo;
  if not found then return null; end if;
  select * into c from public.clinicas where id = a.clinica_id;
  if not public.clinica_liberada(a.clinica_id) then return null; end if;
  dias := least(greatest(coalesce((a.config->>'diasMax')::int, 30), 1), 90);
  return json_build_object(
    'clinica', coalesce(a.config->>'titulo', c.nome),
    'config', a.config - 'interno',
    'hoje', hoje,
    'agora', to_char(now() at time zone 'America/Sao_Paulo', 'HH24:MI'),
    'ocupados', coalesce((select json_agg(json_build_object('d', o.data, 'i', o.ini, 'f', o.fim, 'p', o.profissional))
                            from public.agenda_ocupados(a.clinica_id, hoje, hoje + dias) o), '[]'::json));
end $function$;
REVOKE ALL ON FUNCTION public.agenda_publica(p_slug text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.agenda_publica(p_slug text) TO anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.agendar_online(p_slug text, p_nome text, p_telefone text, p_servico text, p_profissional text, p_data date, p_hora text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a public.agenda_online; cfg jsonb; agora timestamp := now() at time zone 'America/Sao_Paulo';
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  tel text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_nome text := left(btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')), 120);
  serv jsonb; dur int; v_ini int; v_fim int; dow text; ok_hor boolean := false; per jsonb;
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

  if (select count(*) from public.agenda_online_pedidos
       where clinica_id = a.clinica_id and telefone = tel and criado_em > now() - interval '1 day') >= 3 then
    raise exception 'Este telefone já fez vários agendamentos hoje. Fale com a clínica pelo WhatsApp.';
  end if;

  select s into serv from jsonb_array_elements(coalesce(cfg->'servicos', '[]'::jsonb)) s where s->>'nome' = p_servico limit 1;
  if serv is null then raise exception 'Escolha um serviço da lista.'; end if;
  dur := greatest(coalesce(nullif(serv->>'duracao', '')::int, 30), 5);
  v_ini := split_part(p_hora, ':', 1)::int * 60 + split_part(p_hora, ':', 2)::int;
  v_fim := v_ini + dur;

  if p_data < hoje or p_data > hoje + least(greatest(coalesce((cfg->>'diasMax')::int, 30), 1), 90) then
    raise exception 'Escolha uma data dentro do período disponível.';
  end if;
  minimo := coalesce((cfg->>'antecedenciaHoras')::int, 2);
  if (p_data + make_interval(mins => v_ini)) < agora + make_interval(hours => minimo) then
    raise exception 'Este horário já passou ou está muito próximo. Escolha outro.';
  end if;
  if coalesce(cfg->'bloqueios', '[]'::jsonb) ? p_data::text then raise exception 'A clínica não atende neste dia.'; end if;

  dow := extract(dow from p_data)::int::text;
  for per in select * from jsonb_array_elements(coalesce(cfg->'horarios'->dow, '[]'::jsonb)) loop
    if v_ini >= split_part(per->>0, ':', 1)::int * 60 + split_part(per->>0, ':', 2)::int
       and v_fim <= split_part(per->>1, ':', 1)::int * 60 + split_part(per->>1, ':', 2)::int then ok_hor := true; end if;
  end loop;
  if not ok_hor then raise exception 'Este horário está fora do atendimento da clínica.'; end if;

  select coalesce(array_agg(x), '{}') into profs from jsonb_array_elements_text(coalesce(cfg->'profissionais', '[]'::jsonb)) x;
  if array_length(profs, 1) is null then
    if exists (select 1 from public.agenda_ocupados(a.clinica_id, p_data, p_data) o where o.ini < v_fim and o.fim > v_ini) then
      raise exception 'Este horário acabou de ser ocupado. Escolha outro.';
    end if;
    escolhido := '';
  else
    if prof <> '' and not (prof = any(profs)) then raise exception 'Escolha um profissional da lista.'; end if;
    foreach cand in array profs loop
      if (prof = '' or cand = prof) and not exists (
           select 1 from public.agenda_ocupados(a.clinica_id, p_data, p_data) o
            where o.ini < v_fim and o.fim > v_ini and (o.profissional = cand or o.profissional = '')) then
        escolhido := cand; exit;
      end if;
    end loop;
    if escolhido is null then raise exception 'Este horário acabou de ser ocupado. Escolha outro.'; end if;
  end if;

  novo := 'on' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  insert into public.registros (clinica_id, colecao, id, dados, excluido)
  values (a.clinica_id, 'agendamentos', novo, jsonb_build_object(
    'pacienteId', '', 'data', p_data::text, 'hora', p_hora, 'duracao', dur, 'profissional', escolhido,
    'procedimento', p_servico, 'status', 'Agendado', 'origem', 'online',
    'nomeOnline', v_nome, 'telefoneOnline', tel,
    'obs', 'Agendado pelo próprio paciente no link online em ' || to_char(agora, 'DD/MM/YYYY HH24:MI') || '. WhatsApp: ' || tel), false);
  insert into public.agenda_online_pedidos (clinica_id, telefone) values (a.clinica_id, tel);

  return json_build_object('ok', true, 'data', p_data, 'hora', p_hora, 'servico', p_servico, 'profissional', escolhido,
                           'clinica', coalesce(cfg->>'titulo', (select nome from public.clinicas where id = a.clinica_id)),
                           'whatsapp', cfg->>'whatsapp', 'endereco', cfg->>'endereco');
end $function$;
REVOKE ALL ON FUNCTION public.agendar_online(p_slug text, p_nome text, p_telefone text, p_servico text, p_profissional text, p_data date, p_hora text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.agendar_online(p_slug text, p_nome text, p_telefone text, p_servico text, p_profissional text, p_data date, p_hora text) TO anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.agendar_online_multi(p_slug text, p_nome text, p_telefone text, p_servicos jsonb, p_profissional text, p_data date, p_hora text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_item     jsonb;
  v_minutos  int := 0;
  v_hora     time;
  v_r        json;
  v_primeiro json;
  v_feitos   jsonb := '[]'::jsonb;
  v_n        int;
begin
  if p_servicos is null or jsonb_typeof(p_servicos) <> 'array' then
    raise exception 'Informe os servicos.';
  end if;

  v_n := jsonb_array_length(p_servicos);
  if v_n = 0 then
    raise exception 'Escolha pelo menos um servico.';
  end if;
  -- Trava simples contra abuso: ninguem marca doze servicos de uma vez.
  if v_n > 6 then
    raise exception 'Escolha no maximo seis servicos de uma vez.';
  end if;

  v_hora := p_hora::time;

  for v_item in select * from jsonb_array_elements(p_servicos)
  loop
    v_r := public.agendar_online(
      p_slug,
      p_nome,
      p_telefone,
      coalesce(v_item->>'servico', ''),
      coalesce(p_profissional, ''),
      p_data,
      to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI')
    );

    if v_primeiro is null then
      v_primeiro := v_r;
    end if;

    v_feitos := v_feitos || jsonb_build_object(
      'servico', coalesce(v_item->>'servico', ''),
      'hora',    to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI')
    );

    v_minutos := v_minutos + greatest(5, coalesce((v_item->>'duracao')::int, 30));
  end loop;

  return (v_primeiro::jsonb
          || jsonb_build_object(
               'itens',    v_feitos,
               'hora',     p_hora,
               'duracao',  v_minutos,
               'termina',  to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI')
             ))::json;
end $function$;
REVOKE ALL ON FUNCTION public.agendar_online_multi(p_slug text, p_nome text, p_telefone text, p_servicos jsonb, p_profissional text, p_data date, p_hora text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.agendar_online_multi(p_slug text, p_nome text, p_telefone text, p_servicos jsonb, p_profissional text, p_data date, p_hora text) TO anon, authenticated, service_role;
commit;
