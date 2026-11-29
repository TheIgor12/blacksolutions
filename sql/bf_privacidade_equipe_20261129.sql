-- BlackFlow: separação da agenda administrativa e registros clínicos legados.
-- O perfil vem do cadastro da conta e da configuração gravada pelo administrador.
-- A migração não altera registros, não muda o plano e não adiciona política permissiva.
begin;
create schema if not exists bf_guard;
revoke all on schema bf_guard from public, anon, authenticated;
grant usage on schema bf_guard to authenticated;

create or replace function bf_guard.perfil_clinico(c uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.membros m
    join auth.users a on a.id = m.user_id
    where m.user_id = (select auth.uid())
      and m.clinica_id = c
      and (
        m.papel = 'admin'
        or exists (
          select 1
          from public.registros cfg
          cross join lateral jsonb_array_elements(
            case when jsonb_typeof(cfg.dados->'perfis')='array' then cfg.dados->'perfis' else '[]'::jsonb end
          ) p(j)
          where cfg.clinica_id = c
            and cfg.colecao = 'config' and cfg.id = 'config' and not cfg.excluido
            and p.j->>'id' = cfg.dados->'acessos'->>lower(a.email)
            and p.j->'extras'->'clinico' = 'true'::jsonb
        )
      )
  );
$$;
revoke all on function bf_guard.perfil_clinico(uuid) from public, anon, authenticated;
grant execute on function bf_guard.perfil_clinico(uuid) to authenticated;

create or replace function bf_guard.colecao_clinica(k text)
returns boolean language sql immutable set search_path = ''
as $$ select k in ('anamneses','evolucoes','documentos','avaliacoes','fotos','termos','fichas','pesMapas','receitasDocs'); $$;
revoke all on function bf_guard.colecao_clinica(text) from public, anon, authenticated;
grant execute on function bf_guard.colecao_clinica(text) to authenticated;

drop policy if exists bf_registros_equipe_clinico on public.registros;
create policy bf_registros_equipe_clinico on public.registros
as restrictive for all to authenticated
using (not bf_guard.colecao_clinica(colecao) or bf_guard.perfil_clinico(clinica_id))
with check (not bf_guard.colecao_clinica(colecao) or bf_guard.perfil_clinico(clinica_id));

-- O perfil não pode ser alterado pelo próprio membro via configuração sincronizada.
drop policy if exists bf_registros_config_insert_admin on public.registros;
create policy bf_registros_config_insert_admin on public.registros
as restrictive for insert to authenticated with check (colecao <> 'config' or public.bf_e_admin(clinica_id));
drop policy if exists bf_registros_config_update_admin on public.registros;
create policy bf_registros_config_update_admin on public.registros
as restrictive for update to authenticated
using (colecao <> 'config' or public.bf_e_admin(clinica_id))
with check (colecao <> 'config' or public.bf_e_admin(clinica_id));

-- Preserva as outras regras de Storage, inclusive as do prontuário nativo e cofre.
create or replace function bf_guard.fotos_legadas_permitidas(b text, o text)
returns boolean language sql stable set search_path = ''
as $$
  select case
    when b <> 'fotos' then true
    when split_part(o,'/',1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then bf_guard.perfil_clinico(split_part(o,'/',1)::uuid)
    else false end;
$$;
revoke all on function bf_guard.fotos_legadas_permitidas(text,text) from public, anon, authenticated;
grant execute on function bf_guard.fotos_legadas_permitidas(text,text) to authenticated;

drop policy if exists bf_storage_fotos_legadas_equipe on storage.objects;
create policy bf_storage_fotos_legadas_equipe on storage.objects
as restrictive for all to authenticated
using (bf_guard.fotos_legadas_permitidas(bucket_id,name))
with check (bf_guard.fotos_legadas_permitidas(bucket_id,name));

-- O cadastro legado também guarda campos clínicos (alta, fotos e observações).
-- Recepção lê e atualiza apenas campos administrativos. O documento antigo fica intacto.
create or replace function bf_guard.cadastro_agenda(j jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb)
    from jsonb_each(case when jsonb_typeof(j)='object' then j else '{}'::jsonb end) e
    where e.key = any(array['id','nome','codigo','status','ativo','celular','telefone','email',
      'cpf','nascimento','sexo','rg','estadoCivil','endereco','complemento','numero','cep','bairro',
      'cidade','uf','profissao','empresa','comoConheceu','responsavel','plano','criadoPorImportacao',
      'indicadoPor','indicadoPorId','clinicorpId']::text[]);
$$;
revoke all on function bf_guard.cadastro_agenda(jsonb) from public, anon, authenticated;

create or replace function bf_guard.cadastros_agenda_para(c uuid, cursor_seq bigint)
returns table(colecao text,id text,dados jsonb,excluido boolean,seq bigint)
language sql stable security definer set search_path = '' as $$
  select r.colecao,r.id,bf_guard.cadastro_agenda(r.dados),r.excluido,r.seq
  from public.registros r
  where r.clinica_id=c and r.colecao='pacientes' and r.seq > cursor_seq
    and (select auth.uid()) is not null
    and c in (select public.minhas_clinicas()) and public.clinica_liberada(c)
    and not bf_guard.perfil_clinico(c)
  order by r.seq limit 250;
$$;
revoke all on function bf_guard.cadastros_agenda_para(uuid,bigint) from public,anon,authenticated;
grant execute on function bf_guard.cadastros_agenda_para(uuid,bigint) to authenticated;

drop policy if exists bf_registros_cadastro_clinico on public.registros;
create policy bf_registros_cadastro_clinico on public.registros as restrictive for all to authenticated
using (colecao <> 'pacientes' or bf_guard.perfil_clinico(clinica_id))
with check (colecao <> 'pacientes' or bf_guard.perfil_clinico(clinica_id));

create or replace function public.bf_equipe_registros(p_clinica uuid,p_cursor bigint)
returns table(colecao text,id text,dados jsonb,excluido boolean,seq bigint)
language sql stable security invoker set search_path = '' as $$
  select v.colecao,v.id,v.dados,v.excluido,v.seq
  from (
    (select r.colecao,r.id,r.dados,r.excluido,r.seq from public.registros r
      where r.clinica_id=p_clinica and r.seq>p_cursor order by r.seq limit 250)
    union all
    select c.colecao,c.id,c.dados,c.excluido,c.seq from bf_guard.cadastros_agenda_para(p_clinica,p_cursor) c
  ) v order by v.seq limit 250;
$$;
revoke all on function public.bf_equipe_registros(uuid,bigint) from public,anon,authenticated;
grant execute on function public.bf_equipe_registros(uuid,bigint) to authenticated;

create or replace function bf_guard.gravar_cadastro_agenda(c uuid, ref text, base jsonb, novo jsonb)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare bruto jsonb; removido boolean; atual jsonb; filtrado jsonb;
begin
  if (select auth.uid()) is null or c is null or not public.clinica_liberada(c)
    or not exists (select 1 from public.minhas_clinicas() x where x=c)
    or bf_guard.perfil_clinico(c) then return 'negado'; end if;
  if ref is null or length(ref) not between 1 and 120 or jsonb_typeof(novo) is distinct from 'object'
    or octet_length(novo::text)>32000 then return 'negado'; end if;
  filtrado:=bf_guard.cadastro_agenda(novo)||jsonb_build_object('id',ref);
  if btrim(coalesce(filtrado->>'nome',''))='' then return 'negado'; end if;
  select dados,excluido into bruto,removido from public.registros
    where clinica_id=c and colecao='pacientes' and id=ref for update;
  if not found then
    if base is not null then return 'conflito'; end if;
    insert into public.registros(clinica_id,colecao,id,dados,excluido)
      values(c,'pacientes',ref,filtrado,false) on conflict do nothing;
    if not found then return 'conflito'; end if;
    return 'ok';
  end if;
  if removido then return 'conflito'; end if;
  atual:=bf_guard.cadastro_agenda(bruto)||jsonb_build_object('id',ref);
  if atual=filtrado then return 'ok'; end if;
  if base is null or atual<>base then return 'conflito'; end if;
  update public.registros set dados=(bruto - array(select jsonb_object_keys(atual)))||filtrado
    where clinica_id=c and colecao='pacientes' and id=ref;
  return 'ok';
end $$;
revoke all on function bf_guard.gravar_cadastro_agenda(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function bf_guard.gravar_cadastro_agenda(uuid,text,jsonb,jsonb) to authenticated;

create or replace function public.bf_equipe_cadastro_salvar(p_clinica uuid,p_id text,p_base jsonb,p_dados jsonb)
returns text language sql volatile security invoker set search_path = '' as $$
  select bf_guard.gravar_cadastro_agenda(p_clinica,p_id,p_base,p_dados);
$$;
revoke all on function public.bf_equipe_cadastro_salvar(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.bf_equipe_cadastro_salvar(uuid,text,jsonb,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
