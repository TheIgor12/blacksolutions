-- Apply after staged verification and secret setup; all job commands are fixed.
begin;
do $$
begin
 if to_regprocedure('bf_vigia.verificar()') is null then raise exception 'Instale a migração OS005 primeiro'; end if;
 if not exists(select from vault.secrets where name='bf_vigia_dispatch_secret') or
    not exists(select from vault.secrets where name='bf_vigia_edge_url') then
    raise exception 'Configure primeiro os segredos do despacho no Vault';
 end if;
end $$;
select cron.schedule('bf-vigia-verificar','*/5 * * * *','select bf_vigia.verificar(); select bf_vigia.telemetria(); select bf_vigia.despachar();');
-- 08:00 BRT today maps to 11:00 UTC; the hosted database cron schedule is UTC.
select cron.schedule('bf-vigia-batida','0 11 * * *','select bf_vigia.batida(); select bf_vigia.despachar();');
select cron.schedule('bf-vigia-retencao','30 5 * * *','select bf_vigia.reter();');
commit;
