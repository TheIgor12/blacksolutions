-- OS 005: defensive observation; no blocking, edits, or revocations on application rows.
begin;
create schema bf_vigia;
revoke all on schema bf_vigia from public,anon,authenticated,service_role;
create table bf_vigia.diario (
  id bigint generated always as identity primary key, visto timestamptz not null default now(),
  sinal text not null, nivel text not null check(nivel in ('urgente','atencao','informativo')),
  alvo text, ator uuid, antigo jsonb, novo jsonb, amostra bigint
);
create table bf_vigia.base (id boolean primary key default true check(id), conteudo jsonb not null, selo text not null);
create table bf_vigia.estado (id boolean primary key default true check(id), ultima timestamptz, clinicas jsonb not null, admins jsonb not null, mestres jsonb not null);
create table bf_vigia.envios (evento bigint primary key, sinal text not null, alvo text not null, instante timestamptz not null default now(), pedido bigint not null);
create table bf_vigia.amostras (pedido bigint primary key, envio timestamptz not null default now(), concluido boolean not null default false);
create index vigia_envios_descanso on bf_vigia.envios(sinal,alvo,instante desc);
create index vigia_diario_tipo_data on bf_vigia.diario(sinal,visto desc);
alter table bf_vigia.diario enable row level security;
alter table bf_vigia.base enable row level security;
alter table bf_vigia.estado enable row level security;
alter table bf_vigia.envios enable row level security;
alter table bf_vigia.amostras enable row level security;
revoke all on all tables in schema bf_vigia from public,anon,authenticated,service_role;

create function bf_vigia.registrar(s text,n text,a text default null, u uuid default null, antes jsonb default null,depois jsonb default null,k bigint default null)
returns bigint language sql security definer set search_path='' as $$
  insert into bf_vigia.diario(sinal,nivel,alvo,ator,antigo,novo,amostra)
  values(s,n,a,u,antes,depois,k) returning id
$$;
create function bf_vigia.catalogo() returns jsonb language sql stable set search_path='' as $$
 with f as (
   select p.oid, n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' as k,
     p.prosecdef,has_function_privilege('anon',p.oid,'EXECUTE') as anon_exec,
     has_function_privilege('authenticated',p.oid,'EXECUTE') as auth_exec,
     exists(select from unnest(p.proconfig) x where x like 'search_path=%') as path_fixed,
     case when p.prosecdef then md5(pg_get_functiondef(p.oid)) end as digest
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','bf_privado') and p.prokind in ('f','p','w')
 ), t as (
   select n.nspname||'.'||c.relname as k,c.relrowsecurity as rls,
    coalesce((select jsonb_object_agg(p.polname, md5(jsonb_build_array(p.polcmd,p.polroles,p.polpermissive,
              pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))::text))
          from pg_policy p where p.polrelid=c.oid),'{}'::jsonb) as policies
   from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname in ('public','storage','bf_privado') and c.relkind in ('r','p')
 )
 select jsonb_build_object(
  'func',coalesce((select jsonb_object_agg(k,jsonb_build_object('anon',anon_exec,'auth',auth_exec,'definer',prosecdef,'path',path_fixed,'hash',digest)) from f),'{}'::jsonb),
  'tables',coalesce((select jsonb_object_agg(k,jsonb_build_object('rls',rls,'policies',policies)) from t),'{}'::jsonb),
  'anon_definer',(select count(*) from f where k like 'public.%' and anon_exec and prosecdef))
$$;
create function bf_vigia.instantaneo(out clinicas jsonb,out admins jsonb,out mestres jsonb)
language sql stable set search_path='' as $$
 select
   (select coalesce(jsonb_object_agg(id,jsonb_build_object('plano',plano,'valido_ate',valido_ate,'ativa',ativa)),'{}') from public.clinicas),
   (select coalesce(jsonb_object_agg(clinica_id::text||'/'||user_id::text,to_jsonb(user_id)),'{}') from public.membros where lower(papel) in ('admin','administrador','owner')),
   (select coalesce(jsonb_object_agg(user_id,jsonb_build_object('concedido',concedido_em,'expira',expira_em,'revogado',revogado_em)),'{}') from bf_privado.mestres)
$$;
insert into bf_vigia.base(conteudo,selo) select c,md5(c::text) from (select bf_vigia.catalogo() c) s;
insert into bf_vigia.estado(clinicas,admins,mestres) select * from bf_vigia.instantaneo();

create function bf_vigia.verificar() returns void language plpgsql set search_path='' as $$
declare v record; e record; b jsonb; atual jsonb; seal text; n bigint;
begin
 if not pg_try_advisory_xact_lock(5005,1) then return; end if;
 select conteudo,selo into b,seal from bf_vigia.base where id;
 if b is null or md5(b::text) is distinct from seal then
   perform bf_vigia.registrar('base_inconsistente','urgente');
   return;
 end if;
 atual:=bf_vigia.catalogo();
 -- A linha de base é fixa; somente eventos idênticos são compactados por 30 min.
 for v in
  select a.k,a.val from jsonb_each(atual->'func') as a(k,val)
  where (coalesce((a.val->>'anon')::boolean,false) and not coalesce((b->'func'->a.k->>'anon')::boolean,false))
     or (coalesce((a.val->>'auth')::boolean,false) and not coalesce((b->'func'->a.k->>'auth')::boolean,false))
     or (coalesce((a.val->>'definer')::boolean,false) and a.val is distinct from b->'func'->a.k)
 loop
  if not exists(select from bf_vigia.diario where sinal='permissao_funcao' and alvo=v.k and novo=v.val and visto>now()-interval '30 minutes') then
   perform bf_vigia.registrar('permissao_funcao','urgente',v.k,null,b->'func'->v.k,v.val);
  end if;
 end loop;
 for v in
  select a.k,a.val from jsonb_each(atual->'tables') a(k,val)
  where a.val->>'rls'='false' or (b->'tables' ? a.k and a.val is distinct from b->'tables'->a.k)
 loop
  if not exists(select from bf_vigia.diario where sinal='permissao_tabela' and alvo=v.k and novo=v.val and visto>now()-interval '30 minutes') then
   perform bf_vigia.registrar('permissao_tabela','urgente',v.k,null,b->'tables'->v.k,v.val);
  end if;
 end loop;
 if (atual->>'anon_definer')::bigint>62 and not exists(select from bf_vigia.diario where sinal='definer_anon' and novo=atual->'anon_definer' and visto>now()-interval '30 minutes') then
   perform bf_vigia.registrar('definer_anon','urgente',null,null,to_jsonb(62),atual->'anon_definer');
 end if;
 select * into e from bf_vigia.estado where id;
 select * into v from bf_vigia.instantaneo();
 perform bf_vigia.registrar('mestre_novo','urgente',x.k,null,null,x.valor) from jsonb_each(v.mestres) x(k,valor) where not e.mestres ? x.k;
 perform bf_vigia.registrar('admin_novo','informativo',x.k,null,null,x.valor) from jsonb_each(v.admins) x(k,valor) where not e.admins ? x.k;
 perform bf_vigia.registrar('assinatura_alterada','informativo',x.k,null,e.clinicas->x.k,x.valor) from jsonb_each(v.clinicas) x(k,valor)
 where e.clinicas ? x.k and x.valor is distinct from e.clinicas->x.k;
 -- Política inicial conservadora (não afirma ser uma linha de base histórica).
 select count(*) into n from public.registros where excluido is true and atualizado_em>now()-interval '1 hour';
 if n>=25 and not exists(select from bf_vigia.diario where sinal='exclusoes_hora' and visto>now()-interval '30 minutes') then
  perform bf_vigia.registrar('exclusoes_hora','atencao',null,null,to_jsonb(25),null,n);
 end if;
 update bf_vigia.estado set ultima=now(),clinicas=v.clinicas,admins=v.admins,mestres=v.mestres where id;
 perform bf_vigia.registrar('verificacao','informativo');
end $$;

create function bf_vigia.batida() returns bigint language sql set search_path='' as $$
 select bf_vigia.registrar('batida_diaria','informativo',null,null,null,null,
  (select count(*) from bf_vigia.diario where sinal='verificacao' and visto>now()-interval '24 hours'))
$$;
create function bf_vigia.teste() returns bigint language sql set search_path='' as $$
 select bf_vigia.registrar('teste','urgente')
$$;
create function bf_vigia.despachar() returns integer language plpgsql set search_path='' as $$
declare url text; segredo text; d record; req bigint; enviados int:=0;
begin
 if not pg_try_advisory_xact_lock(5005,2) then return 0; end if;
 select decrypted_secret into url from vault.decrypted_secrets where name='bf_vigia_edge_url';
 select decrypted_secret into segredo from vault.decrypted_secrets where name='bf_vigia_dispatch_secret';
 if url is null or url !~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/bf-vigia-telegram$' or length(coalesce(segredo,''))<32 then return 0; end if;
 for d in
  select x.id,x.sinal,x.nivel,x.visto,x.amostra,coalesce(x.alvo,'') as alvo from bf_vigia.diario x
  where x.sinal not in ('verificacao','limpeza')
    and x.visto>now()-interval '24 hours'
    and not exists(select from bf_vigia.envios z where z.evento=x.id)
    and not exists(select from bf_vigia.envios z where z.sinal=x.sinal and z.alvo=coalesce(x.alvo,'') and z.instante>now()-interval '30 minutes')
  order by case x.nivel when 'urgente' then 0 when 'atencao' then 1 else 2 end,x.id limit 20
 loop
  if exists(select from bf_vigia.envios z where z.sinal=d.sinal and z.alvo=d.alvo and z.instante>now()-interval '30 minutes') then continue; end if;
  req:=net.http_post(url:=url,headers:=jsonb_build_object('Content-Type','application/json','X-BF-Vigia',segredo),
   body:=jsonb_build_object('id',d.id,'sinal',d.sinal,'nivel',d.nivel,'quando',d.visto,'quantidade',d.amostra),timeout_milliseconds:=8000);
  insert into bf_vigia.envios(evento,sinal,alvo,pedido) values(d.id,d.sinal,d.alvo,req);
  enviados:=enviados+1;
 end loop;
 return enviados;
end $$;
create function bf_vigia.telemetria() returns bigint language plpgsql set search_path='' as $$
declare u text; segredo text; a record; met record; j jsonb; n numeric; req bigint; l int;
begin
 if not pg_try_advisory_xact_lock(5005,3) then return 0; end if;
 for a in select a0.pedido,a0.envio,r.status_code,r.content
   from bf_vigia.amostras a0 left join net._http_response r on r.id=a0.pedido
   where not a0.concluido and (r.id is not null or a0.envio<now()-interval '10 minutes')
 loop
  update bf_vigia.amostras set concluido=true where pedido=a.pedido;
  if a.status_code=200 then
   begin j:=a.content::jsonb; exception when data_exception then j:=null; end;
   if j is null or not coalesce(j->>'leituras' ~ '^[0-9]{1,12}$' and j->>'login_falhas' ~ '^[0-9]{1,12}$' and j->>'fotos' ~ '^[0-9]{1,12}$',false) then a.status_code:=null; end if;
  end if;
  if a.status_code is distinct from 200 then
   if not exists(select from bf_vigia.diario where sinal='telemetria_indisponivel' and visto>now()-interval '30 minutes') then
    perform bf_vigia.registrar('telemetria_indisponivel','atencao',null,null,null,null,a.status_code);
   end if;
   continue;
  end if;
  -- Limites iniciais explícitos. Leituras = requisições bem-sucedidas, não pessoas ou linhas.
  l:=case when extract(hour from (a.envio at time zone 'America/Sao_Paulo')) between 8 and 19
               and extract(isodow from (a.envio at time zone 'America/Sao_Paulo')) between 1 and 6 then 150 else 60 end;
  for met in select * from (values ('leituras_volume','leituras',l),('login_rajada','login_falhas',15),('fotos_volume','fotos',80)) as x(sinal,chave,limite)
  loop
   n:=(j->>met.chave)::numeric;
   if n>=met.limite and not exists(select from bf_vigia.diario where sinal=met.sinal and visto>now()-interval '30 minutes') then
    perform bf_vigia.registrar(met.sinal,'atencao',null,null,to_jsonb(met.limite),null,n::bigint);
   end if;
  end loop;
 end loop;
 select decrypted_secret into u from vault.decrypted_secrets where name='bf_vigia_edge_url';
 select decrypted_secret into segredo from vault.decrypted_secrets where name='bf_vigia_dispatch_secret';
 if u is null or u !~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/bf-vigia-telegram$' or length(coalesce(segredo,''))<32 then return 0; end if;
 req:=net.http_post(url:=u||'?modo=telemetria',headers:=jsonb_build_object('Content-Type','application/json','X-BF-Vigia',segredo),body:='{}',timeout_milliseconds:=8000);
 insert into bf_vigia.amostras(pedido) values(req);
 return req;
end $$;
create function bf_vigia.reter() returns bigint language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 delete from bf_vigia.amostras where envio<now()-interval '7 days';
 delete from bf_vigia.envios where instante<now()-interval '90 days';
 delete from bf_vigia.diario where visto<now()-interval '90 days';
 get diagnostics n=row_count;
 perform bf_vigia.registrar('limpeza','informativo',null,null,null,null,n);
 return n;
end $$;
revoke all on all functions in schema bf_vigia from public,anon,authenticated,service_role;
-- Activation is a separately authenticated deployment step after validating the
-- named destination and its Edge secrets. No hard-coded endpoint or token here.
commit;
