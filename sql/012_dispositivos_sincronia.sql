-- BlackFlow 1.61.0
-- Cada aparelho passa a dizer onde ele esta: versao, ate onde leu, quantos
-- registros tem de cada tipo e quantas divergencias estao paradas. Sem nome de
-- paciente, sem valor, sem nada clinico: so contagem. Serve para achar o
-- aparelho que ficou para tras sem precisar abrir o aparelho.

create table if not exists public.bf_dispositivos (
  clinica_id   uuid        not null references public.clinicas(id) on delete cascade,
  dispositivo  text        not null,
  apelido      text        not null default '',
  versao       text        not null default '',
  cursor_lido  bigint      not null default 0,
  contagens    jsonb       not null default '{}'::jsonb,
  divergencias integer     not null default 0,
  conferencias integer     not null default 0,
  visto_em     timestamptz not null default now(),
  primary key (clinica_id, dispositivo)
);

create index if not exists bf_dispositivos_visto
  on public.bf_dispositivos (clinica_id, visto_em desc);

alter table public.bf_dispositivos enable row level security;

drop policy if exists bf_dispositivos_leitura on public.bf_dispositivos;
create policy bf_dispositivos_leitura on public.bf_dispositivos
  for select to authenticated
  using (clinica_id in (select public.minhas_clinicas()));

-- Gravacao so pela funcao abaixo. Nada de escrita direta pelo cliente.
revoke insert, update, delete on public.bf_dispositivos from authenticated;

create or replace function public.bf_dispositivo_ping(
  p_clinica      uuid,
  p_dispositivo  text,
  p_apelido      text,
  p_versao       text,
  p_cursor       bigint,
  p_contagens    jsonb,
  p_divergencias integer,
  p_conferencias integer
) returns void
language plpgsql
security definer
set search_path to ''
as $BF$
begin
  if (select auth.uid()) is null then
    raise exception 'sem sessao' using errcode = 'PT401';
  end if;
  if p_clinica is null or p_clinica not in (select public.minhas_clinicas()) then
    raise exception 'clinica fora do alcance desta sessao' using errcode = 'PT403';
  end if;
  if coalesce(p_dispositivo,'') = '' or length(p_dispositivo) > 64 then
    raise exception 'identificacao de aparelho invalida' using errcode = 'PT400';
  end if;
  -- Guarda apenas contagem. Qualquer valor que nao seja numero e recusado,
  -- para que nenhum dado de paciente entre aqui por engano.
  if p_contagens is null or jsonb_typeof(p_contagens) <> 'object' then
    raise exception 'contagens invalidas' using errcode = 'PT400';
  end if;
  if exists (
    select 1 from jsonb_each(p_contagens) e
    where jsonb_typeof(e.value) <> 'number'
  ) then
    raise exception 'contagens so aceitam numero' using errcode = 'PT400';
  end if;

  insert into public.bf_dispositivos as d
    (clinica_id, dispositivo, apelido, versao, cursor_lido, contagens,
     divergencias, conferencias, visto_em)
  values
    (p_clinica, p_dispositivo, left(coalesce(p_apelido,''),60),
     left(coalesce(p_versao,''),20), greatest(coalesce(p_cursor,0),0),
     p_contagens, greatest(coalesce(p_divergencias,0),0),
     greatest(coalesce(p_conferencias,0),0), now())
  on conflict (clinica_id, dispositivo) do update set
    apelido      = excluded.apelido,
    versao       = excluded.versao,
    cursor_lido  = excluded.cursor_lido,
    contagens    = excluded.contagens,
    divergencias = excluded.divergencias,
    conferencias = excluded.conferencias,
    visto_em     = now();
end;
$BF$;

revoke all on function public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer) from public;
grant execute on function public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer) to authenticated;

-- Visao de apoio: compara cada aparelho com o estado real da clinica.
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
       d.visto_em
from public.bf_dispositivos d;
