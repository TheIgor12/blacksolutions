-- Resolução previsível para funções de normalização e validação de CPF/CNPJ.
-- As chamadas entre elas já são qualificadas como public.bs_*. Os demais
-- nomes usados nas quatro funções são nativos de PostgreSQL.
-- Não muda código, grants, políticas nem os dados.
begin;
alter function public.bs_so_dig(text) set search_path = pg_catalog, pg_temp;
alter function public.bs_so_alnum(text) set search_path = pg_catalog, pg_temp;
alter function public.bs_cpf_valido(text) set search_path = pg_catalog, pg_temp;
alter function public.bs_cnpj_valido(text) set search_path = pg_catalog, pg_temp;
commit;
