-- BlackFlow 1.57.0
-- Protecao de dinheiro recebido, por valor e nao por marca.
--
-- A protecao anterior, blackflow_audit.proteger_pagamento_recuperado, so
-- dispara quando o registro ja carrega a chave bfRevisaoFinanceira, colocada
-- a mao. Em 11/12/2026 a clinica HappyFEET tinha 780 lancamentos ativos, 697
-- deles com dinheiro recebido, e apenas 17 com a marca. Os outros 763
-- estavam descobertos, e foi por ali que passaram as 13 gravacoes que
-- devolveram lancamentos de Pago para Em aberto em 23/11 e 29/11/2026.
--
-- Esta protecao nao depende de ninguem lembrar de marcar nada: vale para
-- todo lancamento, agora e no futuro. Desfazer um recebimento de proposito
-- continua possivel, declarando o estorno na propria gravacao.

create or replace function blackflow_audit.num(t text) returns numeric
language sql immutable set search_path to 'pg_catalog' as $$
  select case when t ~ '^-?[0-9]+(\.[0-9]+)?$' then t::numeric else 0 end
$$;

-- Dinheiro efetivamente recebido num lancamento. O cliente mantem valorPago
-- igual a soma das parcelas recebidas (lancRecalc), entao os dois lados sao
-- a mesma quantia representada duas vezes: o maior, nunca a soma.
create or replace function blackflow_audit.recebido(d jsonb) returns numeric
language sql immutable set search_path to 'pg_catalog' as $$
  select greatest(
    blackflow_audit.num(d->>'valorPago'),
    coalesce((select sum(blackflow_audit.num(x->>'valor'))
              from jsonb_array_elements(
                case when jsonb_typeof(d->'parcelas')='array' then d->'parcelas' else '[]'::jsonb end
              ) x where x->>'status'='Recebido'), 0)
  )
$$;

create or replace function blackflow_audit.proteger_valor_recebido() returns trigger
-- security definer: o usuario da clinica nao tem acesso ao schema
-- blackflow_audit; sem isto toda alteracao de lancamento era recusada
-- com "permission denied for schema blackflow_audit".
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare antes numeric; depois numeric; perda numeric;
begin
  if coalesce(old.colecao,'') <> 'lancamentos' or old.excluido then
    return case when tg_op='DELETE' then old else new end;
  end if;

  antes := blackflow_audit.recebido(old.dados);
  if antes <= 0.004 then
    return case when tg_op='DELETE' then old else new end;
  end if;

  -- Apagar a linha, ou marca-la como excluida, apaga o recebimento junto.
  if tg_op='DELETE' then
    depois := 0;
  elsif coalesce(new.excluido,false) then
    depois := 0;
  else
    depois := blackflow_audit.recebido(new.dados);
  end if;

  perda := antes - depois;
  if perda <= 0.004 then
    return case when tg_op='DELETE' then old else new end;
  end if;

  -- Estorno de proposito: a tela confirma com a pessoa e declara o motivo na
  -- propria gravacao. Um aparelho desatualizado repete o estorno que ja esta
  -- na nuvem, e por isso a declaracao tem de ser nova para valer.
  if tg_op <> 'DELETE'
     and coalesce(nullif(new.dados->'bfEstorno'->>'motivo',''),'') <> ''
     and new.dados->'bfEstorno' is distinct from old.dados->'bfEstorno' then
    return new;
  end if;

  raise sqlstate 'PT409' using
    message = 'Esta gravação apagaria ' || to_char(perda,'FM999999990.00') ||
              ' já recebido neste lançamento.',
    detail  = 'registro=' || coalesce(old.id,'?') ||
              ' recebido_antes=' || antes || ' recebido_depois=' || depois ||
              ' operacao=' || tg_op,
    hint    = 'Sincronize a versão atual antes de alterar. Para estornar de propósito, use Excluir pagamento ou Cancelar pagamento na tela do Financeiro.';
end; $$;

drop trigger if exists bf_proteger_valor_recebido on public.registros;
create trigger bf_proteger_valor_recebido
before update or delete on public.registros
for each row execute function blackflow_audit.proteger_valor_recebido();

-- Monitoramento permanente. Enquanto esta visao devolver zero linhas, nenhum
-- lancamento esta com menos dinheiro do que ja teve em algum momento da
-- trilha. Era a conta que precisava ser feita a mao para descobrir o furo.
create or replace view blackflow_audit.financeiro_regressoes as
with pico as (
  select registro_id, clinica_id,
         max(greatest(blackflow_audit.recebido(coalesce(dados_anteriores,'{}'::jsonb)),
                      blackflow_audit.recebido(coalesce(dados_novos,'{}'::jsonb)))) as recebido_maximo
  from blackflow_audit.registros_eventos
  where colecao='lancamentos'
  group by registro_id, clinica_id
)
select r.clinica_id,
       r.id as registro_id,
       r.dados->>'pacienteId' as paciente_id,
       r.dados->>'descricao'  as descricao,
       blackflow_audit.num(r.dados->>'valor') as valor,
       blackflow_audit.recebido(r.dados)      as recebido_hoje,
       k.recebido_maximo,
       k.recebido_maximo - blackflow_audit.recebido(r.dados) as diferenca,
       r.atualizado_em
from public.registros r
join pico k on k.registro_id=r.id and k.clinica_id=r.clinica_id
where r.colecao='lancamentos'
  and not r.excluido
  and k.recebido_maximo > blackflow_audit.recebido(r.dados) + 0.004;

comment on view blackflow_audit.financeiro_regressoes is
  'Lancamentos cujo dinheiro recebido hoje e menor do que ja foi. Zero linhas e o estado correto.';
