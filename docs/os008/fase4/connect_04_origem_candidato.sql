-- OS 008, atribuição de origem: candidato isolado, não publicado.
-- Depende de Fase 0 e Fase 2. Não altera as políticas de public.registros.
begin;
create table if not exists public.connect_origem (
 clinica_id uuid not null references public.clinicas(id), agendamento text not null,
 origem text not null check(origem in ('connect','link')), criado_em timestamptz not null default statement_timestamp(),
 primary key(clinica_id,agendamento)
);
alter table public.connect_origem enable row level security;
revoke all on public.connect_origem from public,anon,authenticated;
create index if not exists connect_origem_por_periodo on public.connect_origem(clinica_id,criado_em);
CREATE OR REPLACE FUNCTION bf_connect_interno.reservar_uma(p_slug text, p_nome text, p_telefone text, p_servico text, p_profissional text, p_data date, p_hora text, p_origem text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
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
  if p_origem not in ('link','connect') then raise exception 'Origem inválida.';end if;
  if p_origem='connect' and not exists(select 1 from public.connect_perfis where clinica_id=a.clinica_id and publicado)
    then raise exception 'Agenda indisponível no momento.';end if;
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
  insert into public.connect_origem(clinica_id,agendamento,origem) values(a.clinica_id,novo,p_origem);
  insert into public.agenda_online_pedidos (clinica_id, telefone) values (a.clinica_id, tel);

  return json_build_object('ok', true, 'data', p_data, 'hora', p_hora, 'servico', p_servico, 'profissional', escolhido,
                           'clinica', coalesce(cfg->>'titulo', (select nome from public.clinicas where id = a.clinica_id)),
                           'whatsapp', cfg->>'whatsapp', 'endereco', cfg->>'endereco');
end $function$;
revoke all on function bf_connect_interno.reservar_uma(text,text,text,text,text,date,text,text) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION bf_connect_interno.reservar_varias(p_slug text, p_nome text, p_telefone text, p_servicos jsonb, p_profissional text, p_data date, p_hora text, p_origem text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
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
    v_r := bf_connect_interno.reservar_uma(
      p_slug,
      p_nome,
      p_telefone,
      coalesce(v_item->>'servico', ''),
      coalesce(p_profissional, ''),
      p_data,
      to_char(v_hora + make_interval(mins => v_minutos), 'HH24:MI'), p_origem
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
revoke all on function bf_connect_interno.reservar_varias(text,text,text,jsonb,text,date,text,text) from public,anon,authenticated,service_role;
-- Mantém a assinatura e URL antigas. Não há parâmetro de origem manipulável pelo cliente.
create or replace function public.agendar_online(p_slug text,p_nome text,p_telefone text,p_servico text,p_profissional text,p_data date,p_hora text)
returns json language sql volatile security definer set search_path=pg_catalog
as $$ select bf_connect_interno.reservar_uma(p_slug,p_nome,p_telefone,p_servico,p_profissional,p_data,p_hora,'link') $$;
revoke all on function public.agendar_online(text,text,text,text,text,date,text) from public,anon,authenticated;
grant execute on function public.agendar_online(text,text,text,text,text,date,text) to anon,authenticated,service_role;
create or replace function public.agendar_online_multi(p_slug text,p_nome text,p_telefone text,p_servicos jsonb,p_profissional text,p_data date,p_hora text)
returns json language sql volatile security definer set search_path=pg_catalog
as $$ select bf_connect_interno.reservar_varias(p_slug,p_nome,p_telefone,p_servicos,p_profissional,p_data,p_hora,'link') $$;
revoke all on function public.agendar_online_multi(text,text,text,jsonb,text,date,text) from public,anon,authenticated;
grant execute on function public.agendar_online_multi(text,text,text,jsonb,text,date,text) to anon,authenticated,service_role;
create or replace function public.connect_reservar_v1(
  p_chave uuid,p_slug text,p_nome text,p_telefone text,p_servicos jsonb,
  p_profissional text,p_data date,p_hora text
) returns json language plpgsql volatile security definer
set search_path=pg_catalog
as $$
declare c uuid; cfg jsonb; itens jsonb; item jsonb; d integer; h bytea; resposta json; armazenado bf_connect_interno.reserva_replay%rowtype;
begin
  if p_chave is null or p_slug is null or length(p_slug)>100 or
     coalesce(length(p_nome),0) not between 3 and 240 or
     coalesce(length(p_telefone),0) not between 10 and 48 or
     coalesce(length(p_profissional),0)>120 or
     p_data is null or coalesce(p_hora,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or
     jsonb_typeof(p_servicos) is distinct from 'array' or
     pg_column_size(p_servicos)>4096 then
    raise exception 'Confira os dados da reserva.';
  end if;
  -- Multi legado contabiliza um pedido por serviço. O contrato provisório
  -- respeita o limite total existente de três por telefone e clínica.
  if jsonb_array_length(p_servicos) not between 1 and 3 then
    raise exception 'Selecione de um a três serviços.';
  end if;
  select a.clinica_id,a.config into c,cfg from public.agenda_online a where a.slug=lower(btrim(p_slug)) and a.ativo;
  if c is null or not public.clinica_liberada(c) then raise exception 'Agenda indisponível no momento.'; end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode='40001', message='Atualize a agenda e tente novamente.';
  end if;
  perform pg_advisory_xact_lock(hashtext(c::text));
  if not exists(select 1 from public.connect_perfis where clinica_id=c and publicado) then raise exception 'Agenda indisponível no momento.';end if;
  h:=sha256(convert_to(jsonb_build_array(p_chave,lower(btrim(p_slug)),btrim(p_nome),
           regexp_replace(p_telefone,'[^0-9]','','g'),p_servicos,coalesce(p_profissional,''),p_data,p_hora)::text,'UTF8'));
  select * into armazenado from bf_connect_interno.reserva_replay r where r.clinica_id=c and r.chave=p_chave;
  if found then
    if armazenado.pedido_hash <> h then raise exception 'Atualize a página para iniciar uma nova reserva.'; end if;
    return armazenado.resposta;
  end if;
  itens:='[]'::jsonb;
  for item in select value from jsonb_array_elements(p_servicos) loop
    if jsonb_typeof(item) <> 'string' or length(item#>>'{}') not between 1 and 180 then
      raise exception 'Selecione um serviço da lista.';
    end if;
    select greatest(coalesce(nullif(s->>'duracao','')::int,30),5) into d
      from jsonb_array_elements(coalesce(cfg->'servicos','[]'::jsonb)) s where s->>'nome'=item#>>'{}' limit 1;
    if d is null then raise exception 'Selecione um serviço da lista.'; end if;
    itens:=itens||jsonb_build_array(jsonb_build_object('servico',item#>>'{}','duracao',d));
  end loop;
  if (split_part(p_hora,':',1)::int*60+split_part(p_hora,':',2)::int) +
      (select sum((x->>'duracao')::int) from jsonb_array_elements(itens) x) >= 1440 then
    raise exception 'Escolha outro horário.';
  end if;
  if jsonb_array_length(itens)=1 then
    resposta:=bf_connect_interno.reservar_uma(p_slug,p_nome,p_telefone,itens->0->>'servico',p_profissional,p_data,p_hora,'connect');
  else
    resposta:=bf_connect_interno.reservar_varias(p_slug,p_nome,p_telefone,itens,p_profissional,p_data,p_hora,'connect');
  end if;
  insert into bf_connect_interno.reserva_replay(clinica_id,chave,pedido_hash,resposta)
    values(c,p_chave,h,resposta);
  return resposta;
end;
$$;
revoke all on function public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text) from public,anon,authenticated;
-- Antes do portal real, o endpoint de escrita permanece fechado para o público. O limitador é requisito de ativação.
grant execute on function public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text) to service_role;
create or replace function public.connect_captacao_v1(p_clinica uuid,p_dias integer default 30)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog
as $$
begin
 if auth.uid() is null or not exists(select 1 from public.membros where user_id=auth.uid() and clinica_id=p_clinica and papel='admin')
 then raise exception using errcode='42501',message='Apenas o administrador desta clínica pode consultar a captação.';end if;
 return (select jsonb_build_object(
   'connect',count(*) filter(where origem='connect'),'link',count(*) filter(where origem='link'),
   'dias',least(greatest(coalesce(p_dias,30),1),90))
   from public.connect_origem
   where clinica_id=p_clinica and criado_em>=now()-make_interval(days=>least(greatest(coalesce(p_dias,30),1),90)));
end $$;
revoke all on function public.connect_captacao_v1(uuid,integer) from public,anon,authenticated;
grant execute on function public.connect_captacao_v1(uuid,integer) to authenticated;
commit;
