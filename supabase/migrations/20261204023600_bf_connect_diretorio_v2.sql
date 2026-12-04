-- The original RPC remains available for older versions of Connect.
-- v2 projects only the display titles that the public booking page receives.
create function public.bf_connect_diretorio_v2()
returns table (
  nome text, cidade text, uf text, endereco text, segmento text,
  agenda text, disponivel boolean, servicos text[]
)
language sql stable security definer set search_path = ''
as $$
  select d.nome, d.cidade, d.uf, d.endereco, d.segmento, d.agenda, d.disponivel,
    array(
      select distinct pg_catalog.btrim(item->>'nome')
      from pg_catalog.jsonb_array_elements(
        (case when pg_catalog.jsonb_typeof(a.config->'servicos') = 'array'
              then a.config->'servicos' else '[]'::jsonb end) ||
        (case when pg_catalog.jsonb_typeof(a.config->'combos') = 'array'
              then a.config->'combos' else '[]'::jsonb end)
      ) element(item)
      where pg_catalog.jsonb_typeof(item->'nome') = 'string'
        and pg_catalog.char_length(pg_catalog.btrim(item->>'nome')) between 1 and 160
        and (item->>'nome') !~ '[[:cntrl:]]'
      order by 1
      limit 500
    )
  from public.bf_connect_diretorio() d
  join public.agenda_online a on a.slug = d.agenda and a.ativo
  order by d.nome, d.agenda;
$$;
revoke all on function public.bf_connect_diretorio_v2() from public, anon, authenticated;
grant execute on function public.bf_connect_diretorio_v2() to anon, authenticated;
