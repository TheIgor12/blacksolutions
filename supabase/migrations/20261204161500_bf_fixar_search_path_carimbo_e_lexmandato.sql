-- Defesa em profundidade sem trocar lógica ou papéis de execução:
-- os dois corpos atualmente usam só nativos e referências já qualificadas.
begin;
do $guard$
begin
  if exists (
    select 1
    from (values
      ('public.registros_carimbo()'::regprocedure, '49d9bc13dca1b89a1f74d1f41962681e'),
      ('public.lm_esc_do_caminho(text)'::regprocedure, '0fb515be2f0d7ed262b26f992a6e533f')
    ) v(p, expected)
    join pg_catalog.pg_proc p on p.oid = v.p
    where p.prosecdef
       or pg_catalog.md5(pg_catalog.btrim(pg_catalog.regexp_replace(p.prosrc, '[[:space:]]+', ' ', 'g'))) <> v.expected
       or (p.proconfig is not null and p.proconfig <> array['search_path=pg_catalog, pg_temp'])
  ) then
    raise exception 'Definição diferente da versão conferida; migração não aplicada.';
  end if;
end
$guard$;
alter function public.registros_carimbo() set search_path = pg_catalog, pg_temp;
alter function public.lm_esc_do_caminho(text) set search_path = pg_catalog, pg_temp;
commit;
