-- OS 007. A trilha registra metadados, nunca nota clínica, foto ou conteúdo do documento.
-- Alvos legados usam paciente_ref de registros; fichas relacionais conservam o UUID.
begin;
set local lock_timeout='5s';
alter table public.bf_acessos_prontuario
 alter column prontuario_id drop not null,
 add column if not exists acao text not null default 'ficha_aberta',
 add column if not exists origem text not null default 'navegador';
alter table public.bf_acessos_prontuario
 drop constraint if exists bf_acessos_prontuario_tela_check,
 add constraint bf_acessos_prontuario_tela_check check(tela in
 ('bfclinico','odontomapa','estetmapa','paciente','anamnese','evolucoes','anexos','registrofacial','documentos')),
 add constraint bf_acessos_prontuario_origem_os007 check(origem in ('navegador','aplicativo','robo')),
 add constraint bf_acessos_prontuario_acao_os007 check(acao in
 ('ficha_aberta','evolucao_lida','odontograma_lido','mapa_lido','anexo_aberto','documento_exportado',
 'ficha_gravada','anamnese_gravada','evolucao_gravada','odontograma_gravado','mapa_gravado',
 'anexo_gravado','facial_lido','facial_gravado','facial_excluido','documento_gravado','procedimento_gravado','clinico_excluido'));
create index if not exists bf_acessos_clinica_id_os007 on public.bf_acessos_prontuario(clinica_id,id desc);
revoke insert,update,delete,truncate on public.bf_acessos_prontuario from public,anon,authenticated,service_role;
drop policy if exists bf_acessos_prontuario_consulta on public.bf_acessos_prontuario;
create policy bf_acessos_prontuario_consulta on public.bf_acessos_prontuario
 for select to authenticated using (exists(select 1 from public.membros m
 where m.clinica_id=bf_acessos_prontuario.clinica_id and m.user_id=(select auth.uid()) and m.papel='admin'));
create or replace function bf_auditoria_interna.proteger_trilha_os007()
 returns trigger language plpgsql security invoker set search_path='' as $$
begin
 raise exception 'A trilha de prontuário não pode ser alterada ou removida.' using errcode='55000';
end $$;
revoke all on function bf_auditoria_interna.proteger_trilha_os007() from public,anon,authenticated,service_role;
create trigger bf_acessos_inalteravel_os007 before update or delete or truncate
 on public.bf_acessos_prontuario for each statement execute function bf_auditoria_interna.proteger_trilha_os007();

-- Autorização do paciente legado usa o mesmo vínculo e o perfil da pessoa autenticada.
create or replace function bf_auditoria_interna.perfil_legacy_os007(c uuid,u uuid,clinico boolean)
 returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.membros m join auth.users a on a.id=m.user_id and a.deleted_at is null
 where m.clinica_id=c and m.user_id=u and (m.papel='admin' or (not clinico) or exists(
  select 1 from public.registros cfg
  cross join lateral jsonb_array_elements(case when jsonb_typeof(cfg.dados->'perfis')='array'
   then cfg.dados->'perfis' else '[]'::jsonb end) fp(j)
  where cfg.clinica_id=c and cfg.colecao='config' and cfg.id='config' and not cfg.excluido
   and fp.j->>'id'=cfg.dados->'acessos'->>lower(a.email)
   and fp.j->'extras'->'clinico'='true'::jsonb and coalesce(fp.j->'telas','[]'::jsonb)?'pacientes'
 )))
$$;
revoke all on function bf_auditoria_interna.perfil_legacy_os007(uuid,uuid,boolean) from public,anon,authenticated,service_role;

create or replace function bf_auditoria_interna.leitura_os007(c uuid, p text, f uuid, ac text, fonte text)
 returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); seg text; pt text; tela text;
begin
 if u is null or not coalesce(public.clinica_liberada(c),false) or ac is null or ac not in
  ('ficha_aberta','evolucao_lida','odontograma_lido','mapa_lido','anexo_aberto','documento_exportado')
  or fonte is null or fonte not in ('navegador','aplicativo') then raise exception using errcode='42501';end if;
 if f is null then
  if p is null or not bf_auditoria_interna.perfil_legacy_os007(c,u,ac not in ('ficha_aberta','documento_exportado'))
     or ac in ('odontograma_lido','mapa_lido') then raise exception using errcode='42501';end if;
  select x.id into pt from public.registros x where x.clinica_id=c and x.colecao='pacientes' and x.id=p and not x.excluido;
 else
  if not public.bf_e_clinico(c) then raise exception using errcode='42501';end if;
  select x.paciente_ref,x.segmento into pt,seg from public.bf_prontuarios x where x.clinica_id=c and x.id=f
   and exists(select 1 from public.bf_profissionais pr where pr.clinica_id=c and pr.user_id=u and pr.ativo and pr.segmento=x.segmento);
  if (ac='odontograma_lido' and seg is distinct from 'odontologia') or (ac='mapa_lido' and seg is distinct from 'biomedicina') then raise exception using errcode='42501';end if;
 end if;
 if pt is null then
  -- Paciente novo pode estar aguardando a primeira sincronização. Nunca inventa a associação.
  return false;
 end if;
 tela:=case ac when 'odontograma_lido' then 'odontomapa' when 'mapa_lido' then 'estetmapa'
  when 'evolucao_lida' then 'evolucoes' when 'anexo_aberto' then 'anexos'
  when 'documento_exportado' then 'documentos' else case when f is null then 'paciente' else 'bfclinico' end end;
 insert into public.bf_acessos_prontuario(clinica_id,prontuario_id,paciente_ref,usuario_id,tela,acao,origem)
  values(c,f,pt,u,tela,ac,fonte);
 return true;
end $$;
revoke all on function bf_auditoria_interna.leitura_os007(uuid,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function bf_auditoria_interna.leitura_os007(uuid,text,uuid,text,text) to authenticated;
create or replace function public.bf_auditar_leitura_prontuario(c uuid,p text,f uuid,ac text,fonte text)
 returns boolean language sql security invoker set search_path='' as $$
 select bf_auditoria_interna.leitura_os007(c,p,f,ac,fonte)
$$;
revoke all on function public.bf_auditar_leitura_prontuario(uuid,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.bf_auditar_leitura_prontuario(uuid,text,uuid,text,text) to authenticated;

-- As gravações clínicas entram na mesma transação da alteração, sem depender do navegador.
-- Não atribui alteração sem ator autenticado (incluindo restauração/migração administrativa).
create or replace function bf_auditoria_interna.gravacao_os007()
 returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c uuid; f uuid; p text; tela text; ac text;
 j jsonb; anterior jsonb;
begin
 if u is null then return null;end if;
 if tg_op='DELETE' then j:=to_jsonb(old);else j:=to_jsonb(new);end if;
 if tg_op='UPDATE' then anterior:=to_jsonb(old);end if;
 c:=(j->>'clinica_id')::uuid;
 if tg_table_name='registros' then
  if tg_op='UPDATE' and j->'dados' is not distinct from anterior->'dados' and j->'excluido' is not distinct from anterior->'excluido' then return null;end if;
  case j->>'colecao'
   when 'pacientes' then ac:='ficha_gravada';tela:='paciente';p:=j->>'id';
   when 'anamneses' then ac:='anamnese_gravada';tela:='anamnese';
   when 'evolucoes' then ac:='evolucao_gravada';tela:='evolucoes';
   when 'fotos' then ac:='anexo_gravado';tela:='anexos';
   when 'documentos' then ac:='anexo_gravado';tela:='anexos';
   when 'receitasDocs' then ac:='documento_gravado';tela:='documentos';
   else return null;
  end case;
  p:=coalesce(p,j->'dados'->>'pacienteId',j->'dados'->>'pacId',j->'dados'->>'pid',anterior->'dados'->>'pacienteId',anterior->'dados'->>'pacId');
  if coalesce((j->>'excluido')::boolean,false) then ac:='clinico_excluido';end if;
 else
  f:=case when tg_table_name='bf_prontuarios' then (j->>'id')::uuid else (j->>'prontuario_id')::uuid end;
  select x.paciente_ref into p from public.bf_prontuarios x where x.id=f and x.clinica_id=c;
  p:=coalesce(p,j->>'paciente_ref');
  case tg_table_name
   when 'bf_prontuarios' then ac:=case when tg_op='UPDATE' then 'anamnese_gravada' else 'ficha_gravada' end;tela:='bfclinico';
   when 'bf_evolucoes' then ac:='evolucao_gravada';tela:='evolucoes';
   when 'bf_odontogramas' then ac:='odontograma_gravado';tela:='odontomapa';
   when 'bf_estetmapa_registros' then ac:='mapa_gravado';tela:='estetmapa';
   when 'bf_anexos_clinicos' then ac:='anexo_gravado';tela:='anexos';
   when 'bf_procedimentos_realizados' then ac:='procedimento_gravado';tela:='bfclinico';
   else ac:='documento_gravado';tela:='documentos';
  end case;
 end if;
 if tg_op='DELETE' then ac:='clinico_excluido';end if;
 if p is not null and p<>'' then
  insert into public.bf_acessos_prontuario(clinica_id,prontuario_id,paciente_ref,usuario_id,tela,acao,origem)
  values(c,f,p,u,tela,ac,'navegador');
 end if;
 return null;
end $$;
revoke all on function bf_auditoria_interna.gravacao_os007() from public,anon,authenticated,service_role;
do $$
declare t text;
begin
 foreach t in array array['registros','bf_prontuarios','bf_evolucoes','bf_odontogramas','bf_estetmapa_registros',
 'bf_anexos_clinicos','bf_documentos_clinicos','bf_procedimentos_realizados','bf_receituario_documentos'] loop
  if to_regclass('public.'||t) is not null then execute format(
   'create trigger bf_auditar_gravacao_os007 after insert or update or delete on public.%I for each row execute function bf_auditoria_interna.gravacao_os007()',t);
  end if;
 end loop;
end $$;

-- O registro facial já valida acesso e ator antes de criar recibo privado.
create or replace function bf_auditoria_interna.facial_os007() returns trigger language plpgsql
 security definer set search_path='' as $$
begin
 if new.evento in ('leitura','gravacao','exclusao') then
  insert into public.bf_acessos_prontuario(clinica_id,prontuario_id,paciente_ref,usuario_id,tela,acao,origem)
  select r.clinica,r.ficha,r.paciente,new.operador,'registrofacial',
   case new.evento when 'leitura' then 'facial_lido' when 'gravacao' then 'facial_gravado' else 'facial_excluido' end,'navegador'
  from bf_rf.registros r where r.id=new.registro;
 end if;
 return null;
end $$;
revoke all on function bf_auditoria_interna.facial_os007() from public,anon,authenticated,service_role;
create trigger bf_auditar_facial_os007 after insert on bf_rf.auditoria for each row execute function bf_auditoria_interna.facial_os007();

insert into public.bs_config(chave,valor) values('prontuario_auditoria_dias','365') on conflict(chave) do nothing;
create or replace function bf_auditoria_interna.consultar_os007(c uuid,de date,ate date,p text,u uuid,anterior bigint)
 returns table(id bigint,paciente_ref text,paciente_nome text,usuario_id uuid,usuario_nome text,acao text,origem text,aberto_em timestamptz)
 language plpgsql stable security definer set search_path='' as $$
declare ret integer;
begin
 if auth.uid() is null or not exists(select 1 from public.membros m where m.clinica_id=c and m.user_id=auth.uid() and m.papel='admin')
 then raise exception using errcode='42501';end if;
 select case when valor ~ '^[0-9]{1,4}$' then greatest(30,least(valor::int,730)) else 365 end into ret
 from public.bs_config where chave='prontuario_auditoria_dias';
 return query select l.id,l.paciente_ref,coalesce(nullif(r.dados->>'nome',''),l.paciente_ref),l.usuario_id,
  coalesce(nullif(m.nome,''),nullif(m.email,''),l.usuario_id::text),l.acao,l.origem,l.aberto_em
 from public.bf_acessos_prontuario l
 left join public.registros r on r.clinica_id=c and r.colecao='pacientes' and r.id=l.paciente_ref
 left join public.membros m on m.clinica_id=c and m.user_id=l.usuario_id
 where l.clinica_id=c and l.aberto_em>=greatest(coalesce(de,current_date-30),current_date-coalesce(ret,365))::timestamp at time zone 'America/Sao_Paulo'
 and l.aberto_em<(least(coalesce(ate,current_date),current_date)+1)::timestamp at time zone 'America/Sao_Paulo'
 and (p is null or l.paciente_ref=p) and (u is null or l.usuario_id=u) and (anterior is null or l.id<anterior)
 order by l.id desc limit 500;
end $$;
revoke all on function bf_auditoria_interna.consultar_os007(uuid,date,date,text,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function bf_auditoria_interna.consultar_os007(uuid,date,date,text,uuid,bigint) to authenticated;
create or replace function public.bf_consultar_trilha_prontuario(c uuid,de date,ate date,p text,u uuid,anterior bigint)
 returns table(id bigint,paciente_ref text,paciente_nome text,usuario_id uuid,usuario_nome text,acao text,origem text,aberto_em timestamptz)
 language sql stable security invoker set search_path='' as $$
 select * from bf_auditoria_interna.consultar_os007(c,de,ate,p,u,anterior)
$$;
revoke all on function public.bf_consultar_trilha_prontuario(uuid,date,date,text,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.bf_consultar_trilha_prontuario(uuid,date,date,text,uuid,bigint) to authenticated;
commit;
