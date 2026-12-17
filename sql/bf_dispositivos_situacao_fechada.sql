-- BlackFlow 1.69.0
-- A visao bf_dispositivos_situacao passa a obedecer a politica de bf_dispositivos:
-- so quem entrou no sistema le, e so os aparelhos das clinicas de que participa.
-- Rodar depois da bf_dispositivos_falhas_169.sql.
-- Aplicada em producao em 16/12/2026 (hora de Brasilia), com autorizacao do Igor,
-- depois de ensaio desfeito com os administradores de cada clinica.
alter view public.bf_dispositivos_situacao set (security_invoker=true);
revoke all on public.bf_dispositivos_situacao from anon, public;
revoke insert, update, delete on public.bf_dispositivos_situacao from authenticated;
grant select on public.bf_dispositivos_situacao to authenticated;
