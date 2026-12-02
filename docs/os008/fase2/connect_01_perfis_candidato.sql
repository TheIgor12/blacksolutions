-- OS 008: vitrine, homologação isolada. Nenhum acesso direto à tabela.
begin;
create table if not exists public.connect_perfis (
  clinica_id uuid primary key references public.clinicas(id),
  titulo text not null check (length(btrim(titulo)) between 2 and 100),
  cidade text not null check (length(btrim(cidade)) between 2 and 60),
  uf text not null default 'SC' check (uf='SC'),
  bairro text not null default '' check (length(bairro)<=80),
  descricao text not null default '' check (length(descricao)<=450),
  foto_capa text not null default '' check (foto_capa='' or foto_capa ~ '^[a-z0-9-]{36}/[a-z0-9_-]{1,72}\.(png|jpg|webp)$'),
  publicado boolean not null default false,
  atualizado_em timestamptz not null default statement_timestamp()
);
alter table public.connect_perfis enable row level security;
revoke all on public.connect_perfis from public,anon,authenticated;

create or replace function public.connect_editar_perfil_v1(p_clinica uuid,p_dados jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare r public.connect_perfis; foto text; publicar boolean;
begin
 if auth.uid() is null or not exists(
   select 1 from public.membros m where m.clinica_id=p_clinica and m.user_id=auth.uid() and m.papel='admin'
 ) then raise exception using errcode='42501',message='Apenas o administrador da clínica pode editar o perfil.'; end if;
 if jsonb_typeof(p_dados) is distinct from 'object' or pg_column_size(p_dados)>8192
   or p_dados - array['titulo','cidade','bairro','descricao','foto_capa','publicado']::text[] <> '{}'::jsonb
   or jsonb_typeof(p_dados->'titulo') is distinct from 'string'
   or jsonb_typeof(p_dados->'cidade') is distinct from 'string'
   or (p_dados?'bairro' and jsonb_typeof(p_dados->'bairro')<>'string')
   or (p_dados?'descricao' and jsonb_typeof(p_dados->'descricao')<>'string')
   or (p_dados?'foto_capa' and jsonb_typeof(p_dados->'foto_capa')<>'string')
   or jsonb_typeof(p_dados->'publicado') is distinct from 'boolean'
 then raise exception using errcode='22023',message='Confira os dados comerciais do perfil.';end if;
 foto:=coalesce(btrim(p_dados->>'foto_capa'),'');
 publicar:=(p_dados->>'publicado')::boolean;
 if foto<>'' and (split_part(foto,'/',1)<>p_clinica::text or not exists(
  select 1 from storage.objects o where o.bucket_id='connect-fotos' and o.name=foto
 )) then raise exception using errcode='22023',message='Escolha uma imagem comercial desta clínica.';end if;
 if publicar and (foto='' or not public.clinica_liberada(p_clinica) or not exists(
  select 1 from public.agenda_online a where a.clinica_id=p_clinica and a.ativo
    and case when jsonb_typeof(a.config->'servicos')='array' then jsonb_array_length(a.config->'servicos')>0 else false end
    and case when jsonb_typeof(a.config->'profissionais')='array' then jsonb_array_length(a.config->'profissionais')>0 else false end
    and case when jsonb_typeof(a.config->'horarios')='object' then a.config->'horarios'<>'{}'::jsonb else false end
 )) then raise exception using errcode='22023',message='Ative a agenda e informe uma foto, profissional, serviço e horário antes de publicar.';end if;
 insert into public.connect_perfis(clinica_id,titulo,cidade,bairro,descricao,foto_capa,publicado)
 values(p_clinica,btrim(p_dados->>'titulo'),btrim(p_dados->>'cidade'),coalesce(btrim(p_dados->>'bairro'),''),coalesce(btrim(p_dados->>'descricao'),''),foto,publicar)
 on conflict(clinica_id) do update set titulo=excluded.titulo,cidade=excluded.cidade,bairro=excluded.bairro,
  descricao=excluded.descricao,foto_capa=excluded.foto_capa,publicado=excluded.publicado,atualizado_em=statement_timestamp()
 returning * into r;
 return to_jsonb(r)-'clinica_id';
end $$;
revoke all on function public.connect_editar_perfil_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.connect_editar_perfil_v1(uuid,jsonb) to authenticated;

create or replace function public.connect_ler_perfil_v1(p_clinica uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog
as $$
begin
 if auth.uid() is null or not exists(
   select 1 from public.membros m where m.clinica_id=p_clinica and m.user_id=auth.uid() and m.papel='admin'
 ) then raise exception using errcode='42501',message='Apenas o administrador da clínica pode consultar o perfil.';end if;
 return (select to_jsonb(c)-'clinica_id' from public.connect_perfis c where c.clinica_id=p_clinica);
end $$;
revoke all on function public.connect_ler_perfil_v1(uuid) from public,anon,authenticated;
grant execute on function public.connect_ler_perfil_v1(uuid) to authenticated;

-- Forma de leitura em homologação. A fase pública precisa de limite de tráfego antes de um grant anon.
create or replace function public.connect_vitrine_exportar_v1(p_cidade text default null,p_segmento text default null,p_termo text default null,p_limite integer default 40)
returns jsonb language sql stable security definer set search_path=pg_catalog
as $$
 with ins as (
 select translate(lower(btrim(left(coalesce(p_cidade,''),60))),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc') cidade,
        lower(btrim(left(coalesce(p_segmento,''),30))) segmento,
        translate(lower(btrim(left(coalesce(p_termo,''),100))),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc') termo
 ), linha as (
 select c.titulo,c.cidade,c.uf,c.bairro,c.descricao,c.foto_capa,a.slug,
        cl.segmento,
   (select jsonb_agg(left(x->>'nome',90)) from
     (select value x from jsonb_array_elements(case when jsonb_typeof(a.config->'servicos')='array' then a.config->'servicos' else '[]'::jsonb end) where jsonb_typeof(value->'nome')='string' and btrim(value->>'nome')<>'' limit 48) s) servicos,
   (select jsonb_agg(left(x#>>'{}',90)) from
     (select value x from jsonb_array_elements(case when jsonb_typeof(a.config->'profissionais')='array' then a.config->'profissionais' else '[]'::jsonb end) where jsonb_typeof(value)='string' and btrim(value#>>'{}')<>'' limit 32) p) profissionais,
   (select jsonb_agg(jsonb_build_object('dia',k::integer,'abre',v->>0,'fecha',v->>1)) from
     (select j.key k,w.value v from jsonb_each(case when jsonb_typeof(a.config->'horarios')='object' then a.config->'horarios' else '{}'::jsonb end) j
      cross join lateral jsonb_array_elements(case when jsonb_typeof(j.value)='array' then j.value else '[]'::jsonb end) w
      where j.key ~ '^[0-6]$' and jsonb_typeof(w.value)='array'
      and (w.value->>0) ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and (w.value->>1) ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and (w.value->>0)<(w.value->>1) limit 35) h) horarios
 from public.connect_perfis c
 join public.clinicas cl on cl.id=c.clinica_id
 join public.agenda_online a on a.clinica_id=c.clinica_id and a.ativo
 join storage.objects o on o.bucket_id='connect-fotos' and o.name=c.foto_capa
 cross join ins i
 where c.publicado and public.clinica_liberada(c.clinica_id)
 and a.slug ~ '^[a-z0-9][a-z0-9-]{1,39}[a-z0-9]$'
 and (i.cidade='' or translate(lower(c.cidade),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc')=i.cidade)
 and (i.segmento='' or cl.segmento=i.segmento)
 )
 select coalesce(jsonb_agg(jsonb_build_object('slug',slug,'titulo',titulo,'cidade',cidade,'uf',uf,
 'bairro',bairro,'descricao',descricao,'segmento',segmento,'foto_capa',foto_capa,'servicos',servicos,
 'profissionais',profissionais,'horarios',horarios,'publicado',true,'agenda_ativa',true) order by titulo,slug),'[]'::jsonb)
 from (select l.* from linha l cross join ins i where servicos is not null and profissionais is not null and horarios is not null
  and (i.termo='' or strpos(translate(lower(concat_ws(' ',l.titulo,l.descricao,l.servicos::text)), 'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'),i.termo)>0)
  order by titulo,slug limit least(greatest(coalesce(p_limite,40),1),100)) elegiveis
$$;
revoke all on function public.connect_vitrine_exportar_v1(text,text,text,integer) from public,anon,authenticated;
grant execute on function public.connect_vitrine_exportar_v1(text,text,text,integer) to service_role;
commit;
