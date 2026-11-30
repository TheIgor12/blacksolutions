-- Candidato de homologação da OS 003. Nenhum dado já existente é reescrito.
begin;
create schema if not exists bf_rf;
revoke all on schema bf_rf from public, anon, authenticated;
grant usage on schema bf_rf to service_role;
create table bf_rf.registros(
 id uuid primary key,
 clinica uuid not null,
 ficha uuid not null,
 paciente text not null,
 operador uuid not null,
 consentimento text not null check(consentimento='rf-v1'),
 sha text check(sha ~ '^[0-9a-f]{64}$'),
 estado text not null check(estado in ('reservado','pronto','excluindo','excluido')),
 criado timestamptz not null default clock_timestamp(),
 atualizado timestamptz not null default clock_timestamp()
);
create index on bf_rf.registros(clinica,ficha,criado desc) where estado='pronto';
create table if not exists bf_rf.consentimentos(
 clinica uuid not null, ficha uuid not null, paciente text not null,
 operador uuid not null, versao text not null check(versao='rf-v1'),
 registrado timestamptz not null default clock_timestamp(), revogado timestamptz
);
create index if not exists bf_rf_consentimento_ativo on bf_rf.consentimentos(clinica,ficha,paciente) where revogado is null;
alter table bf_rf.consentimentos enable row level security;
grant select,insert on bf_rf.consentimentos to service_role;
create table bf_rf.auditoria(
 id bigint generated always as identity primary key,
 registro uuid not null,
 operador uuid not null,
 evento text not null check(evento in ('consentimento','leitura','gravacao','exclusao')),
 em timestamptz not null default clock_timestamp()
);
alter table bf_rf.registros enable row level security;
alter table bf_rf.auditoria enable row level security;
grant select,insert,update on bf_rf.registros to service_role;
grant insert on bf_rf.auditoria to service_role;
grant usage on sequence bf_rf.auditoria_id_seq to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('bf-registro-facial','bf-registro-facial',false,2440000,array['application/octet-stream']);
create policy bf_registro_facial_apenas_servico on storage.objects as restrictive
 for all to anon,authenticated using(bucket_id<>'bf-registro-facial') with check(bucket_id<>'bf-registro-facial');

-- O marcador existe em defaultState/COLS para registro do módulo, mas não é
-- uma segunda via para gravar dados clínicos pelo sincronizador legado.
create policy bf_rf_sem_payload_legado on public.registros as restrictive
 for all to anon,authenticated using(colecao<>'registrosFaciais') with check(colecao<>'registrosFaciais');

create table if not exists bf_rf.angulos (
 registro uuid not null references bf_rf.registros(id) on delete cascade,
 indice smallint not null check(indice between 0 and 10),
 largura smallint not null default 720 check(largura=720),
 altura smallint not null default 720 check(altura=720),
 bruto boolean not null,
 guinada_dg smallint check(guinada_dg between -1800 and 1800),
 inclinacao_dg smallint check(inclinacao_dg between -1800 and 1800),
 rolagem_dg smallint check(rolagem_dg between -1800 and 1800),
 primary key(registro,indice)
);
alter table bf_rf.angulos enable row level security;
grant select,insert,delete on bf_rf.angulos to service_role;

create or replace function public.bf_rf_operar(op text,c uuid,p uuid,u uuid,r text,i uuid,sha text,brutos integer,medidas jsonb)
 returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 x bf_rf.registros%rowtype;
 path text := c::text||'/'||p::text||'/'||i::text||'.bfrf';
begin
 if op is null or op not in ('autorizar','consentir','ultimo','ler','reservar','enviar','confirmar','excluir','excluido') then
  raise exception using errcode='42501';
 end if;
 -- A função de borda informa exclusivamente o usuário do token validado em Auth.
 -- Seguem juntos o papel autenticado, o cadastro profissional ativo, o perfil e a ficha.
 if not coalesce(public.clinica_liberada(c),false) or not exists(
  select 1 from public.bf_prontuarios f
   join public.membros m on m.clinica_id=f.clinica_id and m.user_id=u
   join auth.users au on au.id=m.user_id
   join public.bf_profissionais pr on pr.clinica_id=m.clinica_id and pr.user_id=m.user_id and pr.ativo and pr.segmento='biomedicina'
   where f.id=p and f.clinica_id=c and f.segmento='biomedicina' and f.paciente_ref=r
    and (
     m.papel='admin' or exists(
      select 1 from public.registros cfg
      cross join lateral jsonb_array_elements(case when jsonb_typeof(cfg.dados->'perfis')='array' then cfg.dados->'perfis' else '[]'::jsonb end) fp(j)
      where cfg.clinica_id=c and cfg.colecao='config' and cfg.id='config' and not cfg.excluido
       and fp.j->>'id'=cfg.dados->'acessos'->>lower(au.email)
       and fp.j->'extras'->'clinico'='true'::jsonb
       and (coalesce(fp.j->'telas','[]'::jsonb) ? 'pacientes')
     )
    )
 ) then raise exception using errcode='42501';end if;
 if op='consentir' then
  insert into bf_rf.consentimentos(clinica,ficha,paciente,operador,versao) values(c,p,r,u,'rf-v1');
  return jsonb_build_object('consentiu',true);
 end if;
 if op in ('autorizar','reservar','enviar','confirmar') and not exists(
  select 1 from bf_rf.consentimentos cc where cc.clinica=c and cc.ficha=p and cc.paciente=r and cc.versao='rf-v1' and cc.revogado is null
 ) then raise exception using errcode='42501';end if;
 if op='autorizar' then return '{}'::jsonb;end if;
 if op='ultimo' then
  select rr.* into x from bf_rf.registros rr where rr.clinica=c and rr.ficha=p and rr.paciente=r and rr.estado in ('pronto','excluindo')
   order by rr.criado desc,rr.id desc limit 1;
  return jsonb_build_object('registro',case when found then jsonb_build_object('id',x.id,'data',x.criado,'excluindo',x.estado='excluindo') else null end);
 end if;
 if i is null then raise exception using errcode='42501';end if;
 if op='reservar' then
  if sha is null or sha !~ '^[a-f0-9]{64}$' then raise exception using errcode='42501';end if;
  insert into bf_rf.registros(id,clinica,ficha,paciente,operador,consentimento,sha,estado) values(i,c,p,r,u,'rf-v1',sha,'reservado') on conflict do nothing;
  if found then insert into bf_rf.auditoria(registro,operador,evento) values(i,u,'consentimento');end if;
 end if;
 select rr.* into x from bf_rf.registros rr where rr.id=i and rr.clinica=c and rr.ficha=p and rr.paciente=r for update;
 if not found then raise exception using errcode='P0002';end if;
 if op in ('reservar','enviar','confirmar') then
  if x.operador<>u or x.sha is distinct from sha or x.estado not in ('reservado','pronto') then raise exception using errcode='42501';end if;
  if op='enviar' and x.estado='reservado' then
   update bf_rf.registros rr set atualizado=clock_timestamp() where rr.id=i;
  end if;
  if op='confirmar' and x.estado='reservado' then
   if not exists(select 1 from storage.objects o where o.bucket_id='bf-registro-facial' and o.name=path) then raise exception using errcode='55000';end if;
   if brutos is null or brutos<0 or brutos>2047 then raise exception using errcode='55000';end if;
   if jsonb_typeof(medidas) is distinct from 'array' or jsonb_array_length(medidas)<>11 then raise exception using errcode='55000';end if;
   if exists(select 1 from jsonb_array_elements(medidas) as m(v) where case when jsonb_typeof(v)<>'array' then true
     else jsonb_array_length(v)<>3 or exists(select 1 from jsonb_array_elements(v) a(v1) where jsonb_typeof(v1)<>'number' or v1::text !~ '^-?[0-9]{1,4}$') end)
    then raise exception using errcode='55000';end if;
   insert into bf_rf.angulos(registro,indice,bruto,guinada_dg,inclinacao_dg,rolagem_dg)
    select i,n,(brutos & (1 << n))<>0,(medidas->n->>0)::smallint,(medidas->n->>1)::smallint,(medidas->n->>2)::smallint from generate_series(0,10) as n;
   update bf_rf.registros rr set estado='pronto',atualizado=clock_timestamp() where rr.id=i;
   insert into bf_rf.auditoria(registro,operador,evento) values(i,u,'gravacao');
  end if;
  return jsonb_build_object('pronto',x.estado='pronto' or op='confirmar');
 end if;
 if op='ler' then
  if x.estado<>'pronto' then raise exception using errcode='P0002';end if;
  insert into bf_rf.auditoria(registro,operador,evento) values(i,u,'leitura');
 elsif op='excluir' then
  if x.estado='excluido' then return '{}'::jsonb;end if;
  if x.estado='reservado' and (x.operador<>u or x.atualizado>clock_timestamp()-interval '5 minutes') then raise exception using errcode='55000';end if;
  update bf_rf.registros rr set estado='excluindo',atualizado=clock_timestamp() where rr.id=i;
 elsif op='excluido' then
  if x.estado='excluido' then return '{}'::jsonb;end if;
  if x.estado<>'excluindo' or exists(select 1 from storage.objects o where o.bucket_id='bf-registro-facial' and o.name=path)
   then raise exception using errcode='55000';end if;
  -- Retém apenas recibo mínimo de exclusão para repetição e auditoria, sem hash.
  delete from bf_rf.angulos aa where aa.registro=i;
  update bf_rf.registros rr set estado='excluido',sha=null,atualizado=clock_timestamp() where rr.id=i;
  insert into bf_rf.auditoria(registro,operador,evento) values(i,u,'exclusao');
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.bf_rf_operar(text,uuid,uuid,uuid,text,uuid,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.bf_rf_operar(text,uuid,uuid,uuid,text,uuid,text,integer,jsonb) to service_role;
commit;
