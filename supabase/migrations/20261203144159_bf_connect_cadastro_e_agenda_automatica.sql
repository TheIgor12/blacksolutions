
create table public.bf_connect_perfis (
  clinica_id uuid primary key references public.clinicas(id) on delete cascade,
  municipio text not null check (char_length(trim(municipio)) between 2 and 100),
  uf text not null check (uf in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  endereco text not null check (char_length(trim(endereco)) between 5 and 240),
  segmento text not null check (segmento in ('podologia','estetica','beleza','barbearia','biomedicina','odontologia'))
);
alter table public.bf_connect_perfis enable row level security;
revoke all on public.bf_connect_perfis from public, anon, authenticated;

create function public.bf_criar_clinica_connect(
  p_nome text, p_cpf text, p_cnpj text, p_razao text, p_verif jsonb,
  p_celular text, p_municipio text, p_uf text, p_endereco text, p_segmento text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_slug text;
begin
  if p_municipio is null or char_length(trim(p_municipio)) not between 2 and 100
     or p_endereco is null or char_length(trim(p_endereco)) not between 5 and 240
     or p_uf is null or upper(trim(p_uf)) not in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')
     or p_segmento is null or p_segmento not in ('podologia','estetica','beleza','barbearia','biomedicina','odontologia') then
    raise exception 'Confira endereço comercial, município, UF e segmento.';
  end if;
  v_id := public.criar_clinica(p_nome, p_cpf, p_cnpj, p_razao, p_verif, p_celular);
  v_slug := 'bf-' || replace(v_id::text, '-', '');
  insert into public.bf_connect_perfis values (v_id, trim(p_municipio), upper(trim(p_uf)), trim(p_endereco), p_segmento);
  insert into public.agenda_online (clinica_id, slug, ativo, config, atualizado_em)
  values (v_id, v_slug, true, jsonb_build_object(
    'titulo', trim(p_nome), 'endereco', trim(p_endereco), 'segmento', p_segmento,
    'horarios', '{}'::jsonb, 'servicos', '[]'::jsonb, 'profissionais', '[]'::jsonb,
    'intervalo', 30, 'antecedenciaHoras', 2, 'diasMax', 30, 'bloqueios', '[]'::jsonb
  ), now());
  return v_id;
end;
$$;
revoke all on function public.bf_criar_clinica_connect(text,text,text,text,jsonb,text,text,text,text,text) from public, anon;
grant execute on function public.bf_criar_clinica_connect(text,text,text,text,jsonb,text,text,text,text,text) to authenticated;

create function public.bf_connect_diretorio()
returns table (nome text, cidade text, uf text, endereco text, segmento text, agenda text, disponivel boolean)
language sql stable security definer set search_path = ''
as $$
  select coalesce(nullif(a.config->>'titulo',''), c.nome), p.municipio, p.uf,
         coalesce(nullif(a.config->>'endereco',''), p.endereco),
         coalesce(nullif(c.segmento,''), p.segmento), a.slug,
         coalesce(jsonb_typeof(a.config->'servicos') = 'array' and a.config->'servicos' <> '[]'::jsonb
           and jsonb_typeof(a.config->'horarios') = 'object' and a.config->'horarios' <> '{}'::jsonb, false)
  from public.bf_connect_perfis p
  join public.clinicas c on c.id = p.clinica_id
  join public.agenda_online a on a.clinica_id = p.clinica_id
  where a.ativo and a.slug ~ '^[a-z0-9][a-z0-9-]{1,39}[a-z0-9]$'
    and public.clinica_liberada(c.id)
  order by c.nome, a.slug;
$$;
revoke all on function public.bf_connect_diretorio() from public;
grant execute on function public.bf_connect_diretorio() to anon, authenticated;

insert into public.bf_connect_perfis (clinica_id, municipio, uf, endereco, segmento)
select a.clinica_id, 'Jaraguá do Sul', 'SC', a.config->>'endereco', 'podologia'
from public.agenda_online a where a.slug = 'clinica-de-podologia-happyfeet'
and a.ativo and char_length(trim(a.config->>'endereco')) between 5 and 240;
