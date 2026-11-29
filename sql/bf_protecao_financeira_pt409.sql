-- A proteção de recebimentos não representa uma falha de serialização.
-- PostgREST 14 repete 40001 indefinidamente; PT409 é conflito definitivo.
create or replace function blackflow_audit.proteger_pagamento_recuperado() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if old.colecao='lancamentos' and old.dados ? 'bfRevisaoFinanceira' and not old.excluido
 and coalesce(new.dados->>'bfRevisaoFinanceira','') is distinct from old.dados->>'bfRevisaoFinanceira'
 then
   raise sqlstate 'PT409' using message='Registro financeiro revisado na nuvem. Sincronize a versão atual antes de alterar.';
 end if;
 return new;
end;
$$;
