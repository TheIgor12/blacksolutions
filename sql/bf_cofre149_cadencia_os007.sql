-- O ponto de 15 minutos já dispara a primeira cópia. O segundo job apenas
-- verifica ou tenta novamente quando há pendência. A cada cinco minutos
-- mantém até 20 min numa rodada normal, abaixo do alerta de 30 min.
-- Não suspende o cofre, não apaga pontos e não altera o trabalho de captura.
do $$
declare j bigint;
begin
 select jobid into j from cron.job where jobname='bf149-verifica-arquivos'
  and command ~ 'bf_cofre149\.tentar_arquivos\(' and active and schedule='* * * * *';
 if j is null then
  raise exception 'Não foi localizado o verificador ativo na cadência esperada.';
 end if;
 if not exists (select 1 from cron.job where jobname='bf149-ponto-a-cada-15min'
  and active and schedule='*/15 * * * *' and command ~ 'bf_cofre149\.capturar\('
  and command ~ 'bf_cofre149\.tentar_arquivos\(')
 then raise exception 'O ponto não está disparando a primeira cópia.';end if;
 if exists(select 1 from bf_cofre149.rotina where pronto_em is null and falha is null
   and corte>clock_timestamp()-interval '1 hour')
 then raise exception 'Ainda há cópia pendente; preservar a cadência até resolver.';end if;
 perform cron.alter_job(j,schedule=>'*/5 * * * *');
end $$;
