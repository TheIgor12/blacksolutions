-- OS 008 Fase 5, homologação isolada. Não ativa cron nem provedor de mensagens.
begin;
create table if not exists public.connect_fila (
 id bigint generated always as identity primary key,
 clinica_id uuid not null, agendamento text not null,
 tipo text not null check(tipo in ('confirmacao','lembrete','avaliacao')),
 enviar_em timestamptz not null, status text not null default 'pendente'
   check(status in ('pendente','processando','enviada','falha','cancelada')),
 tentativas int not null default 0 check(tentativas between 0 and 8),
 unique(clinica_id,agendamento,tipo),
 foreign key(clinica_id,agendamento) references public.connect_origem(clinica_id,agendamento)
);
alter table public.connect_fila enable row level security;
revoke all on public.connect_fila from public,anon,authenticated;
create index if not exists connect_fila_pendentes on public.connect_fila(enviar_em,id) where status='pendente';

create table if not exists bf_connect_interno.convites_avaliacao(
 clinica_id uuid not null, agendamento text not null, hash bytea primary key,
 expira timestamptz not null, utilizado_em timestamptz,
 unique(clinica_id,agendamento),
 foreign key(clinica_id,agendamento) references public.connect_origem(clinica_id,agendamento)
);
alter table bf_connect_interno.convites_avaliacao enable row level security;
revoke all on bf_connect_interno.convites_avaliacao from public,anon,authenticated;

create table if not exists public.connect_avaliacoes(
 id bigint generated always as identity primary key, clinica_id uuid not null, agendamento text not null,
 nota smallint not null check(nota between 1 and 5), comentario text not null default '' check(length(comentario)<=600),
 situacao text not null default 'moderacao' check(situacao in('moderacao','publicada','recusada')),
 criado_em timestamptz not null default statement_timestamp(),
 unique(clinica_id,agendamento),
 foreign key(clinica_id,agendamento) references public.connect_origem(clinica_id,agendamento)
);
alter table public.connect_avaliacoes enable row level security;
revoke all on public.connect_avaliacoes from public,anon,authenticated;

create or replace function public.connect_enfileirar_v1(p_clinica uuid,p_agendamento text,p_tipo text,p_enviar timestamptz)
returns boolean language plpgsql volatile security definer set search_path=pg_catalog as $$
declare st text;
begin
 if p_tipo not in ('confirmacao','lembrete','avaliacao') or p_enviar is null or p_enviar>now()+interval '45 days' then
   raise exception using errcode='22023',message='Aviso inválido.';
 end if;
 select r.dados->>'status' into st from public.connect_origem o
 join public.registros r on r.clinica_id=o.clinica_id and r.id=o.agendamento and r.colecao='agendamentos' and not r.excluido
 where o.clinica_id=p_clinica and o.agendamento=p_agendamento and o.origem='connect';
 if st is null or (p_tipo='avaliacao' and st<>'Atendido') or (p_tipo<>'avaliacao' and st not in ('Agendado','Confirmado')) then return false;end if;
 insert into public.connect_fila(clinica_id,agendamento,tipo,enviar_em)
 values(p_clinica,p_agendamento,p_tipo,greatest(p_enviar,now())) on conflict(clinica_id,agendamento,tipo) do nothing;
 return found;
end $$;
revoke all on function public.connect_enfileirar_v1(uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.connect_enfileirar_v1(uuid,text,text,timestamptz) to service_role;

create or replace function public.connect_convite_avaliacao_v1(p_clinica uuid,p_agendamento text)
returns text language plpgsql volatile security definer set search_path=pg_catalog as $$
declare token text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 if not exists(select 1 from public.connect_origem o
   join public.registros r on r.clinica_id=o.clinica_id and r.id=o.agendamento and r.colecao='agendamentos' and not r.excluido
   where o.clinica_id=p_clinica and o.agendamento=p_agendamento and o.origem='connect' and r.dados->>'status'='Atendido') then return null;end if;
 insert into bf_connect_interno.convites_avaliacao(clinica_id,agendamento,hash,expira)
 values(p_clinica,p_agendamento,sha256(convert_to(token,'UTF8')),now()+interval '7 days') on conflict(clinica_id,agendamento) do nothing;
 if not found then return null;end if;
 return token;
end $$;
revoke all on function public.connect_convite_avaliacao_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.connect_convite_avaliacao_v1(uuid,text) to service_role;

create or replace function public.connect_receber_avaliacao_v1(p_token text,p_nota integer,p_comentario text,p_consente boolean)
returns boolean language plpgsql volatile security definer set search_path=pg_catalog as $$
declare alvo bf_connect_interno.convites_avaliacao;
begin
 if p_consente is distinct from true or p_token is null or p_token !~ '^[a-f0-9]{64}$'
  or p_nota is null or p_nota not between 1 and 5 or length(coalesce(p_comentario,''))>600
 then raise exception using errcode='22023',message='Confira o convite e a avaliação.';end if;
 select * into alvo from bf_connect_interno.convites_avaliacao
 where hash=sha256(convert_to(p_token,'UTF8')) and expira>now() and utilizado_em is null for update;
 if not found or not exists(select 1 from public.registros r where r.clinica_id=alvo.clinica_id and r.id=alvo.agendamento
  and r.colecao='agendamentos' and not r.excluido and r.dados->>'status'='Atendido')
 then raise exception using errcode='22023',message='Convite inválido ou já utilizado.';end if;
 insert into public.connect_avaliacoes(clinica_id,agendamento,nota,comentario)
 values(alvo.clinica_id,alvo.agendamento,p_nota,btrim(coalesce(p_comentario,'')));
 update bf_connect_interno.convites_avaliacao set utilizado_em=statement_timestamp() where hash=alvo.hash;
 return true;
end $$;
revoke all on function public.connect_receber_avaliacao_v1(text,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.connect_receber_avaliacao_v1(text,integer,text,boolean) to service_role;

create or replace function public.connect_moderar_v1(p_id bigint,p_decisao text)
returns boolean language plpgsql volatile security definer set search_path=pg_catalog as $$
begin
 if auth.uid() is null or not coalesce(public.bf_mestre_acesso_confirmado(),false)
 then raise exception using errcode='42501',message='Acesso de moderação não autorizado.';end if;
 if p_decisao is null or p_decisao not in ('publicada','recusada') then raise exception using errcode='22023',message='Decisão inválida.';end if;
 update public.connect_avaliacoes set situacao=p_decisao where id=p_id and situacao='moderacao';
 return found;
end $$;
revoke all on function public.connect_moderar_v1(bigint,text) from public,anon,authenticated;
grant execute on function public.connect_moderar_v1(bigint,text) to authenticated;
commit;
