-- OS 008, Fase 0. Candidato privado; primeiro homologar com registros fictícios.
-- Não muda as assinaturas antigas, RLS de registros ou clinica_liberada.
begin;
create schema if not exists bf_connect_interno;
revoke all on schema bf_connect_interno from public, anon, authenticated;
create table if not exists bf_connect_interno.reserva_replay (
  clinica_id uuid not null,
  chave uuid not null,
  pedido_hash bytea not null,
  resposta json not null,
  criado_em timestamptz not null default clock_timestamp(),
  primary key (clinica_id,chave)
);
alter table bf_connect_interno.reserva_replay enable row level security;
revoke all on bf_connect_interno.reserva_replay from public, anon, authenticated;

-- Emprega a mesma trava transacional usada por agendar_online. Uma decisão
-- com instantâneo anterior (REPEATABLE READ ou SERIALIZABLE) falha fechada.
create or replace function bf_connect_interno.guardar_horario()
returns trigger language plpgsql volatile security definer
set search_path = pg_catalog
as $$
declare inicio_min integer; duracao_min integer; profissional text;
begin
  if new.colecao <> 'agendamentos' or new.excluido
     or coalesce(new.dados->>'status','') ~* '(desmarc|cancel|remarc|falt|ausen|compareceu)' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if not old.excluido and old.clinica_id = new.clinica_id and old.colecao = new.colecao
       and row(old.dados->>'data',old.dados->>'hora',old.dados->>'duracao',old.dados->>'profissional') is not distinct from
           row(new.dados->>'data',new.dados->>'hora',new.dados->>'duracao',new.dados->>'profissional')
       and coalesce(old.dados->>'status','') !~* '(desmarc|cancel|remarc|falt|ausen|compareceu)' then
      return new;
    end if;
  end if;
  -- Preserva rascunhos sem horário; datas/horas confirmadas usam o formato da agenda.
  if coalesce(new.dados->>'data','') !~ '^\d{4}-\d{2}-\d{2}$'
     or coalesce(new.dados->>'hora','') !~ '^([01]?\d|2[0-3]):[0-5]\d$' then
    if new.dados->>'origem' = 'online' then raise exception 'Horário inválido.'; end if;
    return new;
  end if;
  -- Clínicas que não oferecem reserva pública mantêm o fluxo interno existente.
  if not exists (select 1 from public.agenda_online a where a.clinica_id=new.clinica_id and a.ativo) then
    return new;
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode='40001', message='Não foi possível confirmar o horário. Atualize a agenda e tente novamente.';
  end if;
  perform pg_advisory_xact_lock(hashtext(new.clinica_id::text));
  inicio_min := split_part(new.dados->>'hora',':',1)::int*60+split_part(new.dados->>'hora',':',2)::int;
  duracao_min := greatest(coalesce(nullif(new.dados->>'duracao','')::numeric,30),5)::int;
  profissional := lower(btrim(coalesce(new.dados->>'profissional','')));
  -- AFTER evita rejeitar o INSERT preliminar de um UPSERT de um registro já existente.
  if exists (
    select 1 from public.registros r
    cross join lateral (
      select case when r.dados->>'hora' ~ '^([01]?\d|2[0-3]):[0-5]\d$'
             then split_part(r.dados->>'hora',':',1)::int*60+split_part(r.dados->>'hora',':',2)::int end as ini,
             case when r.dados->>'duracao' ~ '^[0-9]{1,4}(\.[0-9]{1,3})?$'
             then greatest(5,(r.dados->>'duracao')::numeric::int) else 30 end as dur
    ) v
    where r.clinica_id = new.clinica_id and r.colecao = 'agendamentos'
      and r.id <> new.id and not r.excluido
      and r.dados->>'data' = new.dados->>'data'
      and coalesce(r.dados->>'status','') !~* '(desmarc|cancel|remarc|falt|ausen|compareceu)'
      and (profissional = '' or lower(btrim(coalesce(r.dados->>'profissional',''))) in ('',profissional))
      and v.ini < inicio_min+duracao_min and v.ini+v.dur > inicio_min
  ) then
    raise exception using errcode='PT409', message='Este horário acabou de ser ocupado. Escolha outro.', detail='BF_CONNECT_HORARIO_OCUPADO';
  end if;
  return new;
end;
$$;
revoke all on function bf_connect_interno.guardar_horario() from public, anon, authenticated;
create or replace trigger bf_connect_guardar_horario
after insert or update of clinica_id, colecao, dados, excluido on public.registros
for each row execute function bf_connect_interno.guardar_horario();

-- RPC adicional, sem sobrecarga dos endpoints atuais. Replay de UUID conserva
-- o resultado e não volta a consumir a cota legada. Uso fora do Connect é opcional.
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
    resposta:=public.agendar_online(p_slug,p_nome,p_telefone,itens->0->>'servico',p_profissional,p_data,p_hora);
  else
    resposta:=public.agendar_online_multi(p_slug,p_nome,p_telefone,itens,p_profissional,p_data,p_hora);
  end if;
  insert into bf_connect_interno.reserva_replay(clinica_id,chave,pedido_hash,resposta)
    values(c,p_chave,h,resposta);
  return resposta;
end;
$$;
revoke all on function public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text) from public, anon, authenticated;
grant execute on function public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text) to anon, authenticated, service_role;
commit;
