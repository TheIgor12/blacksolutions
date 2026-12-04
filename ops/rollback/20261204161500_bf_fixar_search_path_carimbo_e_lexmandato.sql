begin;
alter function public.registros_carimbo() reset search_path;
alter function public.lm_esc_do_caminho(text) reset search_path;
commit;
