-- Somente homologação. Usar dentro da mesma transação da migração, com ROLLBACK no final.
-- A base de ensaio não tem registros_carimbo. Imita somente seq, sem persistir esta função.
create temporary sequence qa_seq_1512;
create function pg_temp.qa_carimbo_1512() returns trigger language plpgsql as $$
begin new.seq:=nextval('pg_temp.qa_seq_1512'); return new; end $$;
do $$
begin
 if not exists(select from pg_trigger where tgrelid='public.registros'::regclass and tgname='registros_carimbo') then
  execute 'create trigger qa_carimbo_1512 before insert or update on public.registros for each row execute function pg_temp.qa_carimbo_1512()';
  grant usage on sequence pg_temp.qa_seq_1512 to authenticated;
 end if;
end $$;
insert into auth.users(id,email,role) values
 ('80001111-0000-4000-8000-000000000001','qa-perfil-admin@example.test','authenticated'),
 ('80001111-0000-4000-8000-000000000002','qa-perfil-recepcao@example.test','authenticated'),
 ('80001111-0000-4000-8000-000000000003','qa-perfil-clinico@example.test','authenticated'),
 ('80001111-0000-4000-8000-000000000004','qa-perfil-outro@example.test','authenticated');
insert into public.clinicas(id,nome,ativa,plano,valido_ate,segmento)
values ('90001111-0000-4000-8000-000000000001','QA Transação de permissões',true,'cortesia',current_date+7,'podologia'),
       ('90001111-0000-4000-8000-000000000002','Outra clínica QA Transação',true,'cortesia',current_date+7,'podologia');
insert into public.membros(clinica_id,user_id,papel)
values ('90001111-0000-4000-8000-000000000001','80001111-0000-4000-8000-000000000001','admin'),
       ('90001111-0000-4000-8000-000000000001','80001111-0000-4000-8000-000000000002','usuario'),
       ('90001111-0000-4000-8000-000000000001','80001111-0000-4000-8000-000000000003','usuario'),
       ('90001111-0000-4000-8000-000000000002','80001111-0000-4000-8000-000000000004','admin');
insert into public.registros(clinica_id,colecao,id,dados)
select '90001111-0000-4000-8000-000000000001',c,i,d from (values
 ('config','config','{"perfis":[{"id":"recepcao","extras":{"clinico":false}},{"id":"cl","extras":{"clinico":true}}],"acessos":{"qa-perfil-recepcao@example.test":"recepcao","qa-perfil-clinico@example.test":"cl"}}'::jsonb),
 ('pacientes','p', '{"nome":"Fictício","alta":{"motivo":"privado"},"foto":"privado","observacoes":"privado"}'), ('agendamentos','ag','{"cliente":"p"}'),
 ('anamneses','a','{}'),('evolucoes','e','{}'),('fotos','f','{}'),('documentos','d','{}')
) as v(c,i,d);
set local role authenticated;
select set_config('request.jwt.claim.sub','80001111-0000-4000-8000-000000000002',true);
do $$
declare c constant uuid := '90001111-0000-4000-8000-000000000001'; proj jsonb;
begin
 if (select count(*) from public.registros where clinica_id=c) <> 2 then
  raise exception 'Recepção recebeu coleção clínica ou perdeu agenda'; end if;
 if (select count(*) from public.bf_equipe_registros(c,0)) <> 3 then raise exception 'Recepção não recebeu cadastro projetado'; end if;
 select dados into proj from public.bf_equipe_registros(c,0) where colecao='pacientes' and id='p';
 if proj is distinct from '{"nome":"Fictício"}'::jsonb then raise exception 'Cadastro projetado recebeu campo clínico'; end if;
 if public.bf_equipe_cadastro_salvar(c,'p',proj||'{"id":"p"}','{"nome":"Nome atualizado","foto":"não autorizado"}') <> 'ok' then raise exception 'Recepção não atualizou cadastro'; end if;
 if public.bf_equipe_cadastro_salvar(c,'p',proj||'{"id":"p"}','{"nome":"Edição antiga"}') <> 'conflito' then raise exception 'Edição concorrente não foi preservada'; end if;
 if public.bf_equipe_cadastro_salvar(c,'novo',null,'{"nome":"Cadastro novo","alta":null}') <> 'ok' then raise exception 'Recepção não cadastrou retorno novo'; end if;
 if bf_guard.fotos_legadas_permitidas('fotos',c::text||'/qa.jpg') then raise exception 'Recepção recebeu acesso a foto'; end if;
 update public.registros set dados='{}' where clinica_id=c and colecao='config' and id='config';
 if found then raise exception 'Recepção alterou configuração'; end if;
 insert into public.registros(clinica_id,colecao,id,dados) values(c,'agendamentos','retorno','{}');
 begin
  insert into public.registros(clinica_id,colecao,id,dados) values(c,'anamneses','outro','{}');
  raise exception 'Recepção gravou prontuário';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','80001111-0000-4000-8000-000000000003',true);
do $$
declare c constant uuid := '90001111-0000-4000-8000-000000000001';
begin
 if (select count(*) from public.registros where clinica_id=c) <> 9 then raise exception 'Profissional perdeu acesso legítimo'; end if;
 if not exists(select from public.bf_equipe_registros(c,0) where colecao='pacientes' and id='p' and dados->>'nome'='Nome atualizado' and dados->>'foto'='privado' and dados->'alta'->>'motivo'='privado') then raise exception 'O cadastro administrativo alterou os dados clínicos'; end if;
 if not bf_guard.fotos_legadas_permitidas('fotos',c::text||'/qa.jpg') then raise exception 'Profissional perdeu acesso a foto'; end if;
 insert into public.registros(clinica_id,colecao,id,dados) values(c,'anamneses','autorizado','{}');
end $$;
select set_config('request.jwt.claim.sub','80001111-0000-4000-8000-000000000004',true);
do $$
begin
 if exists (select from public.registros where clinica_id='90001111-0000-4000-8000-000000000001') then raise exception 'Outra clínica recebeu registros'; end if;
 if bf_guard.fotos_legadas_permitidas('fotos','90001111-0000-4000-8000-000000000001/qa.jpg') then raise exception 'Outra clínica recebeu acesso a foto'; end if;
end $$;
select set_config('request.jwt.claim.sub','80001111-0000-4000-8000-000000000001',true);
do $$
declare c constant uuid := '90001111-0000-4000-8000-000000000001';
begin
 if (select count(*) from public.registros where clinica_id=c) <> 10 then raise exception 'Admin perdeu acesso legítimo'; end if;
 update public.registros set dados=jsonb_set(dados,'{acessos}','{}') where clinica_id=c and colecao='config' and id='config';
 if not found then raise exception 'Admin não conseguiu ajustar perfil'; end if;
end $$;
select set_config('request.jwt.claim.sub','80001111-0000-4000-8000-000000000003',true);
do $$
declare c constant uuid := '90001111-0000-4000-8000-000000000001';
begin
 if (select count(*) from public.registros where clinica_id=c) <> 3 then raise exception 'Revogação não aplicada'; end if;
 if (select count(*) from public.bf_equipe_registros(c,0)) <> 5 then raise exception 'Revogação quebrou a consulta administrativa'; end if;
end $$;
reset role;
