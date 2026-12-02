-- Candidato de homologação. Não ativa o envio de qualquer mensagem.
begin;
create or replace function bf_connect_interno.suprimir_avisos_cancelados_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if old.colecao <> 'agendamentos' or
    (tg_op='UPDATE' and not (
      new.excluido or coalesce(new.dados->>'status','') ~* '^ *(desmarc|cancel)'
    )) then
   return null;
 end if;
 update public.connect_fila
    set status='cancelada'
  where clinica_id=old.clinica_id and agendamento=old.id
    and status='pendente';
 return null;
end $$;
revoke all on function bf_connect_interno.suprimir_avisos_cancelados_v1() from public,anon,authenticated;
create or replace trigger bf_connect_suprimir_avisos_cancelados
after update of dados, excluido or delete on public.registros
for each row execute function bf_connect_interno.suprimir_avisos_cancelados_v1();
commit;
