begin;
alter table public.bf_evolucoes
  add column tipo_registro text not null default 'evolucao',
  add column autor_anotacao text,
  add constraint bf_evolucao_tipo_registro check (
    (tipo_registro='evolucao' and autor_anotacao is null) or
    (tipo_registro='anotacao' and autor_anotacao is not null and
     profissional_id is not null and char_length(conteudo) between 1 and 4000 and not intercorrencia)
  );
create index bf_evolucoes_anotacoes_paciente
  on public.bf_evolucoes (prontuario_id, criado_em desc, id desc) where tipo_registro='anotacao';
-- Existing clients can keep writing ordinary evolutions. Authenticated clients
-- cannot create the new note type directly or choose someone else's authorship.
create policy bf_evolucoes_anotacao_somente_rpc on public.bf_evolucoes as restrictive
  for insert to authenticated with check (tipo_registro='evolucao');
create policy bf_evolucoes_anotacao_leitura_somente_rpc on public.bf_evolucoes as restrictive
  for select to authenticated using (tipo_registro='evolucao');

create function public.bf_anotacoes_clinicas(
  c uuid, p text, s text, acao text default 'ler',
  texto text default null, requisicao uuid default null,
  antes_de timestamptz default null, antes_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  f uuid;
  rotulo text;
  limpa text:=pg_catalog.btrim(coalesce(texto,''));
  gravada public.bf_evolucoes%rowtype;
  lista jsonb;
begin
  if u is null or c is null or p is null or pg_catalog.char_length(p) not between 1 and 160
    or s is null or s not in ('biomedicina','odontologia')
    or acao is null or acao not in ('ler','salvar')
    or (antes_de is null) <> (antes_id is null)
    or not coalesce(public.clinica_liberada(c),false)
    or not coalesce(public.bf_e_clinico(c),false)
    or not exists(select 1 from public.clinicas a where a.id=c and a.ativa and a.segmento=s)
    or not exists(select 1 from public.registros r where r.clinica_id=c and r.colecao='pacientes'
                  and r.id=p and r.excluido is false) then
    raise exception using errcode='42501',message='Acesso clínico não permitido.';
  end if;
  select coalesce(nullif(pg_catalog.btrim(pr.nome),''),'Profissional clínico') into rotulo
    from public.bf_profissionais pr
    where pr.clinica_id=c and pr.user_id=u and pr.ativo and pr.segmento=s
    order by pr.nome limit 1;
  if rotulo is null then raise exception using errcode='42501',message='Acesso clínico não permitido.'; end if;

  select q.id into f from public.bf_prontuarios q
    where q.clinica_id=c and q.paciente_ref=p and q.segmento=s;
  if acao='salvar' then
    if requisicao is null or pg_catalog.char_length(limpa) not between 1 and 4000
       or limpa !~ '[^[:space:]]' then
      raise exception using errcode='22023',message='Confira o conteúdo da anotação.';
    end if;
    if f is null then
      insert into public.bf_prontuarios(clinica_id,segmento,paciente_ref,anamnese,criado_por)
        values(c,s,p,'{}'::jsonb,u) on conflict (clinica_id,segmento,paciente_ref) do nothing;
      select q.id into f from public.bf_prontuarios q
        where q.clinica_id=c and q.paciente_ref=p and q.segmento=s;
    end if;
    insert into public.bf_evolucoes(id,clinica_id,prontuario_id,conteudo,intercorrencia,profissional_id,tipo_registro,autor_anotacao)
      values(requisicao,c,f,limpa,false,u,'anotacao',pg_catalog.left(rotulo,160))
      on conflict(id) do nothing;
    select e.* into gravada from public.bf_evolucoes e
      where e.id=requisicao and e.clinica_id=c and e.prontuario_id=f
        and e.profissional_id=u and e.tipo_registro='anotacao' and e.conteudo=limpa;
    if not found then raise exception using errcode='22023',message='Não foi possível confirmar esta anotação.';end if;
    return pg_catalog.jsonb_build_object('id',gravada.id,'data',gravada.criado_em);
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',x.id,'texto',x.conteudo,
    'autor',x.autor_anotacao,'data',x.criado_em) order by x.criado_em desc,x.id desc),'[]'::jsonb)
    into lista from (select e.id,e.conteudo,e.autor_anotacao,e.criado_em from public.bf_evolucoes e
      where e.clinica_id=c and e.prontuario_id=f and e.tipo_registro='anotacao'
        and (antes_de is null or (e.criado_em,e.id)<(antes_de,antes_id))
      order by e.criado_em desc,e.id desc limit 51) x;
  return pg_catalog.jsonb_build_object('notas',lista);
end;
$$;
revoke all on function public.bf_anotacoes_clinicas(uuid,text,text,text,text,uuid,timestamptz,uuid) from public, anon, authenticated;
grant execute on function public.bf_anotacoes_clinicas(uuid,text,text,text,text,uuid,timestamptz,uuid) to authenticated;
commit;
