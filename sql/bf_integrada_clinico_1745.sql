-- BlackFlow 1.74.5 (OS 020, item 5): prontuário por profissional na nuvem.
-- Até aqui a separação dos registros clínicos era feita na tela. Agora o banco
-- só entrega a cada profissional o que é dela, com três exceções:
--   1. o que a colega liberou para ela, cliente por cliente (bfLiberado);
--   2. os alertas de alergia, que chegam por bf_integrada_resumo_clinico;
--   3. registro antigo sem autora, porque não dá para adivinhar de quem é.
-- Vale SOMENTE para clínicas do segmento Clínica Integrada. Quem administra
-- continua vendo tudo. Nos outros segmentos a regra devolve verdadeiro sem
-- olhar o registro.
-- Voltar atrás:
--   drop policy bf_registros_integrada_clinico on public.registros;
--   drop policy bf_fotos_integrada_ler on storage.objects;
--   drop policy bf_fotos_integrada_alterar on storage.objects;
--   drop policy bf_fotos_integrada_excluir on storage.objects;
--   drop trigger bf_integrada_protege_ins on public.registros;
--   drop trigger bf_integrada_protege_alt on public.registros;

create or replace function bf_guard.lista_clinica_integrada(k text)
 returns boolean language sql immutable parallel safe set search_path to ''
as $function$
 select k in ('evolucoes','anamneses','documentos','avaliacoes','fotos','termos','fichas','pesMapas','receitasDocs',
  'bioExames','bioMetricas','bioAvaliacoes','bioReceitas','bioAplicacoes','orcamentos','contratos','tratamentos')
$function$;

-- O alcance de quem está logado mais o que as colegas liberaram para ela:
-- {clinica:{perfil,propria,nome,...,lib:{cliente:[nomes]}}}. Calculado uma vez
-- por consulta. Vazio para quem administra e para os outros segmentos.
create or replace function bf_guard.integrada_escopo_clinico()
 returns jsonb language sql stable security definer set search_path to ''
as $function$
 select coalesce(jsonb_object_agg(e.key, e.value||jsonb_build_object('lib',
  case when (e.value->>'propria')::boolean and e.value->>'nome'<>'' then coalesce((
   select jsonb_object_agg(p.id,p.nomes) from (
    select r.id, jsonb_agg(distinct bf_guard.nome_norm(l->>'de')) nomes
    from public.registros r
    cross join lateral jsonb_array_elements(case when jsonb_typeof(r.dados->'bfLiberado')='array' then r.dados->'bfLiberado' else '[]'::jsonb end) l
    where r.clinica_id=e.key::uuid and r.colecao='pacientes' and r.dados ? 'bfLiberado'
     and (l->>'para'='todas' or bf_guard.nome_norm(l->>'para')=e.value->>'nome')
     and bf_guard.nome_norm(l->>'de')<>''
    group by r.id) p),'{}'::jsonb) else '{}'::jsonb end)),'{}'::jsonb)
 from jsonb_each((select bf_guard.integrada_escopo())) e
$function$;

create or replace function bf_guard.integrada_ve_clinico(e jsonb, d jsonb)
 returns boolean language plpgsql immutable parallel safe set search_path to ''
as $function$
declare a text; quem text;
begin
 if e is null then return true; end if;
 if not coalesce((e->>'perfil')::boolean,false) then return false; end if;
 if not coalesce((e->>'propria')::boolean,false) then return true; end if;
 a:=coalesce(nullif(btrim(d->>'bfAutor'),''),d->>'profissional');
 if a is null or a='' then return true; end if;
 a:=bf_guard.nome_norm(a); if a='' then return true; end if;
 quem:=e->>'nome'; if coalesce(quem,'')='' then return false; end if;
 if a=quem then return true; end if;
 if d ? 'bfPor' and bf_guard.nome_norm(d->>'bfPor')=quem then return true; end if;
 return coalesce((e->'lib'->(d->>'pacienteId')) ? a,false);
end $function$;

revoke all on function bf_guard.lista_clinica_integrada(text) from public,anon;
revoke all on function bf_guard.integrada_escopo_clinico() from public,anon;
revoke all on function bf_guard.integrada_ve_clinico(jsonb,jsonb) from public,anon;
grant execute on function bf_guard.lista_clinica_integrada(text), bf_guard.integrada_escopo_clinico(), bf_guard.integrada_ve_clinico(jsonb,jsonb) to authenticated,service_role;

drop policy if exists bf_registros_integrada_clinico on public.registros;
create policy bf_registros_integrada_clinico on public.registros as restrictive for all to authenticated
 using (not bf_guard.lista_clinica_integrada(colecao)
  or not ((select bf_guard.integrada_escopo_clinico()) ? clinica_id::text)
  or bf_guard.integrada_ve_clinico((select bf_guard.integrada_escopo_clinico())->clinica_id::text, dados))
 with check (not bf_guard.lista_clinica_integrada(colecao)
  or not ((select bf_guard.integrada_escopo_clinico()) ? clinica_id::text)
  or bf_guard.integrada_ve_clinico((select bf_guard.integrada_escopo_clinico())->clinica_id::text, dados));

-- O arquivo da foto e do documento segue a mesma regra da ficha dele. Arquivo
-- que ainda não tem ficha (subindo agora) só é alcançado por quem o enviou.
create or replace function bf_guard.integrada_arquivo_ve(b text, o text, dono text)
 returns boolean language plpgsql stable security definer set search_path to ''
as $function$
declare e jsonb; c text; ref text;
begin
 if b is distinct from 'fotos' then return true; end if;
 e:=bf_guard.integrada_escopo_clinico(); if e='{}'::jsonb then return true; end if;
 c:=lower(split_part(o,'/',1)); if not e ? c then return true; end if;
 ref:=regexp_replace(split_part(o,'/',2),'\.[^.]*$','');
 return coalesce((select bool_and(bf_guard.integrada_ve_clinico(e->c, r.dados)) from public.registros r where r.clinica_id=c::uuid
  and r.colecao in ('fotos','documentos','avaliacoes','termos','contratos','bioExames') and r.id=ref),
  dono=(select auth.uid())::text, false);
end $function$;
revoke all on function bf_guard.integrada_arquivo_ve(text,text,text) from public,anon;
grant execute on function bf_guard.integrada_arquivo_ve(text,text,text) to authenticated,service_role;
drop policy if exists bf_fotos_integrada_ler on storage.objects;
drop policy if exists bf_fotos_integrada_alterar on storage.objects;
drop policy if exists bf_fotos_integrada_excluir on storage.objects;
create policy bf_fotos_integrada_ler on storage.objects as restrictive for select to authenticated using (bucket_id<>'fotos' or (select bf_guard.integrada_escopo())='{}'::jsonb or bf_guard.integrada_arquivo_ve(bucket_id,name,owner_id));
create policy bf_fotos_integrada_alterar on storage.objects as restrictive for update to authenticated using (bucket_id<>'fotos' or (select bf_guard.integrada_escopo())='{}'::jsonb or bf_guard.integrada_arquivo_ve(bucket_id,name,owner_id));
create policy bf_fotos_integrada_excluir on storage.objects as restrictive for delete to authenticated using (bucket_id<>'fotos' or (select bf_guard.integrada_escopo())='{}'::jsonb or bf_guard.integrada_arquivo_ve(bucket_id,name,owner_id));

-- Ninguém libera para si o registro da colega, nem troca o próprio nome de
-- profissional pelo dela. O resto da gravação passa normalmente.
create or replace function bf_guard.integrada_protege()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
declare e jsonb; antes jsonb:='[]'; depois jsonb:='[]'; lista jsonb;
begin
 if (select auth.uid()) is null then return new; end if;
 e:=bf_guard.integrada_escopo()->new.clinica_id::text;
 if e is null then return new; end if;
 if new.colecao='profissionais' then
  if tg_op='UPDATE' and new.dados->>'nome' is distinct from old.dados->>'nome' then
   new.dados:=jsonb_set(new.dados,'{nome}',coalesce(old.dados->'nome','""'::jsonb)); end if;
  return new;
 end if;
 if tg_op='UPDATE' and jsonb_typeof(old.dados->'bfLiberado')='array' then antes:=old.dados->'bfLiberado'; end if;
 if jsonb_typeof(new.dados->'bfLiberado')='array' then depois:=new.dados->'bfLiberado'; end if;
 if antes=depois then return new; end if;
 select coalesce(jsonb_agg(x.l),'[]'::jsonb) into lista from (
  select l from jsonb_array_elements(antes) l where e->>'nome'='' or bf_guard.nome_norm(l->>'de')<>e->>'nome'
  union all
  select l from jsonb_array_elements(depois) l where e->>'nome'<>'' and bf_guard.nome_norm(l->>'de')=e->>'nome') x;
 if lista='[]'::jsonb and not new.dados ? 'bfLiberado' then return new; end if;
 new.dados:=new.dados||jsonb_build_object('bfLiberado',lista);
 return new;
end $function$;
revoke all on function bf_guard.integrada_protege() from public,anon,authenticated;
drop trigger if exists bf_integrada_protege_ins on public.registros;
drop trigger if exists bf_integrada_protege_alt on public.registros;
create trigger bf_integrada_protege_ins before insert on public.registros for each row
 when (new.colecao='pacientes' and new.dados ? 'bfLiberado') execute function bf_guard.integrada_protege();
create trigger bf_integrada_protege_alt before update on public.registros for each row
 when ((new.colecao='pacientes' and (new.dados ? 'bfLiberado' or old.dados ? 'bfLiberado'))
  or (new.colecao='profissionais' and new.dados->>'nome' is distinct from old.dados->>'nome')) execute function bf_guard.integrada_protege();

-- O que a profissional precisa saber do que não vê: os alertas da anamnese mais
-- recente de cada colega e quantos registros existem. Sem nome e sem conteúdo.
create or replace function public.bf_integrada_resumo_clinico(p_clinica uuid)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare e jsonb; al jsonb; fo jsonb;
begin
 if (select auth.uid()) is null or p_clinica not in (select public.minhas_clinicas()) or not public.clinica_liberada(p_clinica)
  or not bf_guard.e_integrada(p_clinica) or not bf_guard.perfil_clinico(p_clinica) then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;
 e:=bf_guard.integrada_escopo_clinico()->p_clinica::text;
 if e is null then return jsonb_build_object('alertas','{}'::jsonb,'fora','{}'::jsonb); end if;
 select coalesce(jsonb_object_agg(t.pid,t.n),'{}'::jsonb) into fo from (
  select r.dados->>'pacienteId' pid, count(*) n from public.registros r
  where r.clinica_id=p_clinica and bf_guard.lista_clinica_integrada(r.colecao) and not r.excluido
   and coalesce(r.dados->>'pacienteId','')<>'' and not bf_guard.integrada_ve_clinico(e,r.dados) group by 1) t;
 select coalesce(jsonb_object_agg(t.pid,t.l),'{}'::jsonb) into al from (
  select u.pid, jsonb_agg(distinct jsonb_build_object('q',coalesce(x->>'q',''),'a',coalesce(x->>'a',''),
    'det',btrim(coalesce(nullif(btrim(x->>'det2'),''),x->>'obs','')))) l
  from (select distinct on (r.dados->>'pacienteId', bf_guard.nome_norm(coalesce(nullif(btrim(r.dados->>'bfAutor'),''),r.dados->>'profissional')))
     r.dados->>'pacienteId' pid, r.dados d
    from public.registros r where r.clinica_id=p_clinica and r.colecao='anamneses' and not r.excluido and coalesce(r.dados->>'pacienteId','')<>''
    order by r.dados->>'pacienteId', bf_guard.nome_norm(coalesce(nullif(btrim(r.dados->>'bfAutor'),''),r.dados->>'profissional')),
     coalesce(r.dados->>'data','') desc, coalesce(r.dados->>'criadoEm','') desc) u
  cross join lateral jsonb_array_elements(case when jsonb_typeof(u.d->'respostas')='array' then u.d->'respostas' else '[]'::jsonb end) x
  where not bf_guard.integrada_ve_clinico(e,u.d) and coalesce(x->'alerta','false'::jsonb) not in ('false'::jsonb,'null'::jsonb,'0'::jsonb,'""'::jsonb)
   and case when x->>'tipo'='texto' then btrim(coalesce(x->>'a',''))<>'' else bf_guard.nome_norm(x->>'a')='sim' end
  group by 1) t;
 return jsonb_build_object('alertas',al,'fora',fo);
end $function$;
revoke all on function public.bf_integrada_resumo_clinico(uuid) from public,anon;
grant execute on function public.bf_integrada_resumo_clinico(uuid) to authenticated,service_role;