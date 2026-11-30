-- Passo 4 da ordem. Ver sql/00-ORDEM-REGISTRO-FACIAL.md.
-- Pareamento por QR Code para a captura no celular.
-- APLICADO EM PRODUCAO em 30/11/2026, projeto blszdbjpxgtloblxlusr.
-- Conferencia no proprio banco apos aplicar: tabela_com_rls=1, funcao=1,
-- authenticated_executa=false, service_role_executa=true.
--
-- Additivo por decisao de auditoria: NAO altera public.bf_rf_operar, que esta
-- viva e atendendo. A autorizacao nao e reescrita aqui; esta funcao chama
-- bf_rf_operar('autorizar') e deixa a regra existente decidir. Assim nao ha
-- duas copias da regra de acesso para divergir com o tempo.
begin;

create table if not exists bf_rf.pareamentos(
 id            uuid primary key default gen_random_uuid(),
 codigo_hash   text not null unique,
 clinica       uuid not null,
 ficha         uuid not null,
 paciente      text not null,
 operador      uuid not null,
 registro      uuid,
 ticket_hash   text unique,
 criado        timestamptz not null default now(),
 expira        timestamptz not null,
 resgatado     timestamptz,
 ticket_expira timestamptz,
 encerrado     timestamptz
);
alter table bf_rf.pareamentos enable row level security;
grant select,insert,update,delete on bf_rf.pareamentos to service_role;
create index if not exists ix_bf_rf_par_ficha on bf_rf.pareamentos(clinica,ficha,criado desc);

-- sha256, encode e convert_to vivem em pg_catalog; gen_random_uuid existe em
-- pg_catalog E em extensions neste banco. Como a funcao roda com search_path
-- vazio, tudo aqui vai qualificado: conferido no proprio banco em 30/11/2026.
-- Guardamos so o resumo: vazamento da tabela nao entrega credencial viva.
create or replace function bf_rf.resumo(t text) returns text
 language sql immutable set search_path='' as $$
  select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t,'UTF8')),'hex')
$$;

create or replace function public.bf_rf_par_operar(op text,c uuid,p uuid,u uuid,r text,cod text)
 returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 y bf_rf.pareamentos%rowtype;
 novo text;
 tick text;
begin
 if op is null or op not in ('parear','cancelar','resgatar','conferir','encerrar') then
  raise exception using errcode='42501';
 end if;

 -- Limpeza oportunista. Pareamento vencido nao fica guardado.
 delete from bf_rf.pareamentos
  where coalesce(ticket_expira,expira) < now() - interval '1 hour';

 if op in ('parear','cancelar') then
  -- A regra de acesso NAO e reescrita aqui. Quem decide e a funcao ja viva:
  -- ela exige clinica liberada, ficha da clinica no segmento biomedicina,
  -- vinculo do profissional, perfil clinico e consentimento registrado.
  perform public.bf_rf_operar('autorizar',c,p,u,r,null,null,null,null);

  -- Um pareamento aberto por ficha. Abrir outro encerra o anterior.
  update bf_rf.pareamentos set encerrado=now()
   where clinica=c and ficha=p and paciente=r and encerrado is null;
  if op='cancelar' then return jsonb_build_object('cancelado',true);end if;

  novo := pg_catalog.gen_random_uuid()::text;
  insert into bf_rf.pareamentos(codigo_hash,clinica,ficha,paciente,operador,expira)
   values(bf_rf.resumo(novo),c,p,r,u,now()+interval '3 minutes');
  return jsonb_build_object('codigo',novo,'segundos',180);
 end if;

 if cod is null or length(cod) < 20 then raise exception using errcode='42501';end if;

 if op='resgatar' then
  -- Uso unico: so resgata o que ainda nao foi resgatado nem encerrado nem venceu.
  update bf_rf.pareamentos set resgatado=now(),
         ticket_expira=now()+interval '20 minutes'
   where codigo_hash=bf_rf.resumo(cod) and resgatado is null
     and encerrado is null and expira > now()
   returning * into y;
  if not found then raise exception using errcode='P0002';end if;
  tick := pg_catalog.gen_random_uuid()::text;
  update bf_rf.pareamentos set ticket_hash=bf_rf.resumo(tick) where id=y.id;
  return jsonb_build_object('ticket',tick,'paciente_ref',y.paciente,'segundos',1200);
 end if;

 -- 'conferir' devolve o contexto do bilhete para a funcao de borda gravar as
 -- fotos pelo caminho ja existente, no nome do profissional que pareou.
 -- Nao devolve nada que sirva para LER registro antigo.
 if op='conferir' then
  select * into y from bf_rf.pareamentos
   where ticket_hash=bf_rf.resumo(cod) and encerrado is null and ticket_expira > now();
  if not found then raise exception using errcode='P0002';end if;
  return jsonb_build_object('clinica',y.clinica,'ficha',y.ficha,
   'paciente',y.paciente,'operador',y.operador,'registro',y.registro);
 end if;

 if op='encerrar' then
  update bf_rf.pareamentos set encerrado=now()
   where ticket_hash=bf_rf.resumo(cod) and encerrado is null;
  return jsonb_build_object('encerrado',true);
 end if;

 raise exception using errcode='42501';
end;
$$;

-- Mesma trava da funcao original: so o papel de servico executa.
-- A concessao padrao do Postgres, que da EXECUTE a todos, e revogada.
revoke all on function public.bf_rf_par_operar(text,uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.bf_rf_par_operar(text,uuid,uuid,uuid,text,text) to service_role;
revoke all on function bf_rf.resumo(text) from public, anon, authenticated;

commit;

-- Conferencia. Esperado: a tabela com politica de linha ligada, a funcao
-- existindo, e authenticated e anon SEM execucao.
select 'CONFERENCIA=' as marca,
 (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='bf_rf' and c.relname='pareamentos' and c.relrowsecurity) as tabela_com_rls,
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='bf_rf_par_operar') as funcao,
 (select has_function_privilege('authenticated',p.oid,'EXECUTE') from pg_proc p
   join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='bf_rf_par_operar') as authenticated_executa,
 (select has_function_privilege('service_role',p.oid,'EXECUTE') from pg_proc p
   join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='bf_rf_par_operar') as service_role_executa;
