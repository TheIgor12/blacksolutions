-- BlackFlow 1.69.0
-- O aplicativo passou a mandar p_falhas e a tela "Aparelhos da clinica" passou a
-- ler a coluna falhas, mas o banco nao conhecia nenhuma das duas. Desde 15/12/2026
-- toda chamada de bf_dispositivo_ping voltava 404 e a tela nao abria.
-- Nao remove nada: aparelho em versao antiga continua usando a assinatura antiga.
-- Aplicada em producao em 16/12/2026 (hora de Brasilia), depois de ensaio desfeito.
-- Substitui a 013_ping_com_falhas.sql, que nunca foi aplicada. Use uma ou outra, nunca as duas.
do $TRAVA$ begin
  if to_regprocedure('public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer,integer)') is not null then
    raise exception 'O banco ja tem bf_dispositivo_ping com falhas. Nada foi alterado.';
  end if;
end $TRAVA$;
alter table public.bf_dispositivos add column if not exists falhas integer not null default 0;

create or replace function public.bf_dispositivo_ping(
  p_clinica uuid, p_dispositivo text, p_apelido text, p_versao text, p_cursor bigint,
  p_contagens jsonb, p_divergencias integer, p_conferencias integer, p_falhas integer
) returns void language plpgsql security definer set search_path to '' as $BF$
begin
  perform public.bf_dispositivo_ping(p_clinica, p_dispositivo, p_apelido, p_versao, p_cursor,
    p_contagens, p_divergencias, p_conferencias);
  update public.bf_dispositivos set falhas = greatest(coalesce(p_falhas,0),0)
   where clinica_id = p_clinica and dispositivo = p_dispositivo;
end;
$BF$;
revoke all on function public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer,integer) from public, anon;
grant execute on function public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer,integer) to authenticated;

create or replace view public.bf_dispositivos_situacao as
select d.clinica_id, d.apelido, d.versao, d.cursor_lido,
  (select max(r.seq) from public.registros r where r.clinica_id = d.clinica_id) as seq_da_nuvem,
  (select max(r.seq) from public.registros r where r.clinica_id = d.clinica_id) - d.cursor_lido as atraso,
  d.contagens, d.divergencias, d.conferencias, d.visto_em, d.falhas
from public.bf_dispositivos d;
notify pgrst, 'reload schema';