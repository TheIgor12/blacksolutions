-- BlackFlow 1.74.0: Clínica Integrada na nuvem.
-- A nuvem passa a entregar a cada pessoa só a agenda e o dinheiro que o perfil
-- dela permite. Vale SOMENTE para clínicas do segmento Clínica Integrada
-- (segmento beleza). Nos outros segmentos a política devolve verdadeiro sem
-- olhar o registro: nada muda na leitura, na gravação ou no financeiro deles.

create or replace function bf_guard.nome_norm(t text)
 returns text language sql immutable parallel safe set search_path to ''
as $function$
 select btrim(regexp_replace(translate(lower(coalesce(t,'')),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),'[^a-z0-9]+',' ','g'))
$function$;

-- Mesma regra do aplicativo: vale o ramo da tabela de clínicas; só quando ele
-- está vazio vale o ramo guardado na configuração.
create or replace function bf_guard.e_integrada(c uuid)
 returns boolean language sql stable security definer set search_path to ''
as $function$
 select exists(select 1 from public.clinicas k where k.id=c and (k.segmento='beleza' or (coalesce(k.segmento,'')='' and exists(
  select 1 from public.registros r where r.clinica_id=c and r.colecao='config' and r.id='config' and not r.excluido and r.dados->>'segmento'='beleza'))))
$function$;

-- Uma linha por clínica Integrada em que a pessoa NÃO administra. Vazio para
-- quem administra e para quem é de outro segmento. É calculado uma vez por
-- consulta, e não uma vez por registro.
create or replace function bf_guard.integrada_escopo()
 returns jsonb language sql stable security definer set search_path to ''
as $function$
 select coalesce(jsonb_object_agg(x.clinica_id::text, jsonb_build_object(
   'perfil', x.p is not null,
   'propria', coalesce(x.p->'extras'->'soMinhaAgenda'='true'::jsonb,false) or x.nome<>'',
   'nome', x.nome,
   'valores', coalesce(x.p->'extras'->'valores'='true'::jsonb,false) or coalesce(x.p->'extras'->'fichaFin'='true'::jsonb,false),
   'gerencia', coalesce(x.p->'extras'->'valores'='true'::jsonb,false) and (coalesce(x.p->'telas','[]'::jsonb) ?| array['financeiro','comissoes'])
 )),'{}'::jsonb)
 from (
  select m.clinica_id,
   (select j from jsonb_array_elements(case when jsonb_typeof(cfg.dados->'perfis')='array' then cfg.dados->'perfis' else '[]'::jsonb end) j
     where j->>'id'=case when jsonb_typeof(ac.v)='object' then ac.v->>'perfil' else ac.v#>>'{}' end limit 1) p,
   bf_guard.nome_norm(case when jsonb_typeof(ac.v)='object' then coalesce(
     (select pr.dados->>'nome' from public.registros pr where pr.clinica_id=m.clinica_id and pr.colecao='profissionais'
       and pr.id=ac.v->>'profissionalId' and not pr.excluido), ac.v->>'profissional') end) nome
  from public.membros m
  join auth.users a on a.id=m.user_id
  left join public.registros cfg on cfg.clinica_id=m.clinica_id and cfg.colecao='config' and cfg.id='config' and not cfg.excluido
  left join lateral (select cfg.dados->'acessos'->lower(a.email) v) ac on true
  where m.user_id=(select auth.uid()) and m.papel is distinct from 'admin' and bf_guard.e_integrada(m.clinica_id)
 ) x
$function$;

create or replace function bf_guard.integrada_ve(e jsonb, colecao text, d jsonb)
 returns boolean language sql immutable parallel safe set search_path to ''
as $function$
 select case
  when not coalesce((e->>'perfil')::boolean,false) then false
  when (e->>'propria')::boolean then coalesce(e->>'nome','')<>'' and (
    bf_guard.nome_norm(d->>'profissional')=e->>'nome' or bf_guard.nome_norm(d->>'bfPor')=e->>'nome'
    or (colecao='comandas' and (bf_guard.nome_norm(d->>'abertaPorProf')=e->>'nome' or exists(
      select 1 from jsonb_array_elements(case when jsonb_typeof(d->'itens')='array' then d->'itens' else '[]'::jsonb end) i
      where bf_guard.nome_norm(i->>'profissional')=e->>'nome'))))
  when colecao='agendamentos' then true
  when colecao in ('contasPagar','repasses') then (e->>'gerencia')::boolean
  else (e->>'valores')::boolean end
$function$;

revoke all on function bf_guard.nome_norm(text), bf_guard.e_integrada(uuid), bf_guard.integrada_escopo(), bf_guard.integrada_ve(jsonb,text,jsonb) from public;
grant execute on function bf_guard.nome_norm(text), bf_guard.e_integrada(uuid), bf_guard.integrada_escopo(), bf_guard.integrada_ve(jsonb,text,jsonb) to authenticated, service_role;

drop policy if exists bf_registros_integrada_perfil on public.registros;
create policy bf_registros_integrada_perfil on public.registros as restrictive for all to authenticated
 using (colecao not in ('lancamentos','comandas','contasPagar','agendamentos','repasses')
   or not ((select bf_guard.integrada_escopo()) ? clinica_id::text)
   or bf_guard.integrada_ve((select bf_guard.integrada_escopo())->clinica_id::text, colecao, dados))
 with check (colecao not in ('lancamentos','comandas','contasPagar','agendamentos','repasses')
   or not ((select bf_guard.integrada_escopo()) ? clinica_id::text)
   or bf_guard.integrada_ve((select bf_guard.integrada_escopo())->clinica_id::text, colecao, dados));

-- Número da comanda confirmado pelo servidor. Pedir de novo para a mesma
-- comanda devolve o mesmo número.
create table if not exists bf_guard.comanda_numeros(
 clinica_id uuid not null, comanda_id text not null, numero integer not null, criado_em timestamptz not null default now(),
 primary key(clinica_id,comanda_id), unique(clinica_id,numero));
alter table bf_guard.comanda_numeros enable row level security;
revoke all on bf_guard.comanda_numeros from public, anon, authenticated;

create or replace function public.bf_integrada_comanda_numero(p_clinica uuid, p_comanda text)
 returns integer language plpgsql security definer set search_path to ''
as $function$
declare n integer;
begin
 if (select auth.uid()) is null or p_clinica not in (select public.minhas_clinicas()) or not public.clinica_liberada(p_clinica)
  or not bf_guard.e_integrada(p_clinica)
  or coalesce(length(p_comanda),0) not between 1 and 80 then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('comanda:'||p_clinica::text,0));
 select numero into n from bf_guard.comanda_numeros where clinica_id=p_clinica and comanda_id=p_comanda;
 if found then return n; end if;
 select greatest(
  coalesce((select max(numero) from bf_guard.comanda_numeros where clinica_id=p_clinica),0),
  coalesce((select max((dados->>'numero')::integer) from public.registros where clinica_id=p_clinica and colecao='comandas' and id<>p_comanda
    and dados->>'numero' ~ '^[0-9]{1,8}$' and not coalesce(dados->'numeroProvisorio'='true'::jsonb,false)),0))+1 into n;
 insert into bf_guard.comanda_numeros(clinica_id,comanda_id,numero) values(p_clinica,p_comanda,n);
 return n;
end $function$;

-- Só o saldo da cliente, sem mostrar as comandas das outras profissionais.
create or replace function public.bf_integrada_cashback(p_clinica uuid, p_cliente text)
 returns numeric language plpgsql stable security definer set search_path to ''
as $function$
declare hoje text := ((now() at time zone 'America/Sao_Paulo')::date)::text; v numeric;
begin
 if (select auth.uid()) is null or p_clinica not in (select public.minhas_clinicas()) or not public.clinica_liberada(p_clinica)
  or not bf_guard.e_integrada(p_clinica)
  or not (coalesce(((select bf_guard.integrada_escopo())->p_clinica::text->>'valores')::boolean,true)) then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;
 select coalesce(sum(
   case when jsonb_typeof(r.dados->'cashbackGerado')='number' and (coalesce(r.dados->>'cashbackValidade','')='' or r.dados->>'cashbackValidade'>=hoje) then (r.dados->>'cashbackGerado')::numeric else 0 end
   - coalesce((select sum((p->>'valor')::numeric) from jsonb_array_elements(case when jsonb_typeof(r.dados->'pagamentos')='array' then r.dados->'pagamentos' else '[]'::jsonb end) p
      where p->>'forma'='Cashback' and jsonb_typeof(p->'valor')='number'),0)),0) into v
 from public.registros r where r.clinica_id=p_clinica and r.colecao='comandas' and not r.excluido
  and r.dados->>'clienteId'=p_cliente and r.dados->>'status'='Fechada';
 return greatest(0,round(v,2));
end $function$;
revoke all on function public.bf_integrada_comanda_numero(uuid,text), public.bf_integrada_cashback(uuid,text) from public, anon;
grant execute on function public.bf_integrada_comanda_numero(uuid,text), public.bf_integrada_cashback(uuid,text) to authenticated;
