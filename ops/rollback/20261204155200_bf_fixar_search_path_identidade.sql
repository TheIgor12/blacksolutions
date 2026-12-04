-- Reverte apenas a configuração que esta migração alterou.
begin;
alter function public.bs_so_dig(text) reset search_path;
alter function public.bs_so_alnum(text) reset search_path;
alter function public.bs_cpf_valido(text) reset search_path;
alter function public.bs_cnpj_valido(text) reset search_path;
commit;
