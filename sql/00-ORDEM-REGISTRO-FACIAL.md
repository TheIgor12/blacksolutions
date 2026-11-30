# Ordem de aplicação dos scripts do Registro Facial

Os arquivos abaixo redefinem a mesma função `public.bf_rf_operar`, com a mesma
assinatura. Quem rodar fora desta ordem fica com a versão errada ativa e **não
recebe aviso nenhum**: o banco aceita a redefinição em silêncio.

Esta ordem foi registrada na auditoria de 30 de novembro de 2026.

| Ordem | Arquivo | O que faz |
|---|---|---|
| 1 | `bf_registro_facial_os003.sql` | Cria o esquema `bf_rf`, as tabelas, o bucket privado, as políticas de linha e a primeira versão da função. |
| 2 | `bf_registro_facial_adendo_151.sql` | Completa consentimentos e ângulos. Depende do passo 1. |
| 3 | `bf_registro_facial_medidas_151.sql` | Acrescenta as medidas protegidas. Começa com `alter table bf_rf.angulos`, portanto **depende dos passos 1 e 2**. |
| 4 | `bf_registro_facial_pareamento_1511.sql` | Pareamento por QR Code. Additivo: cria `bf_rf.pareamentos` e a função separada `public.bf_rf_par_operar`, e **não toca** em `bf_rf_operar`. |

## Como conferir, a qualquer momento, qual versão está viva

```sql
select pg_get_function_identity_arguments(p.oid) as assinatura,
       length(pg_get_functiondef(p.oid))         as tamanho,
       p.prosecdef                               as security_definer,
       coalesce(array_to_string(p.proacl::text[],' | '),'SEM ACL') as permissoes
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('bf_rf_operar','bf_rf_par_operar');
```

## Estado conferido em produção, 30 de novembro de 2026

Projeto `blszdbjpxgtloblxlusr`, conferido diretamente no banco:

- esquema `bf_rf`: existe
- tabelas: 4, **todas com política de linha ligada**
- `public.bf_rf_operar`: existe, assinatura completa com `medidas jsonb`,
  grava os quatro eventos de auditoria (consentimento, gravação, leitura e exclusão)
- bucket `bf-registro-facial`: existe, **`public = false`**
- permissões da função: `postgres=X` e `service_role=X`.
  `authenticated` e `anon` **não executam**. A concessão padrão do Postgres,
  que dá EXECUTE a todos, foi revogada.
- função de borda `bf-registro-facial`: publicada, atendendo requisições sem erro

Observação de redação, para não repetir o susto: os cabeçalhos dos arquivos 1 e 3
dizem "candidato de homologação" e "aplicar só por trilha autorizada de
homologação". Isso levou a auditoria a abrir um achado bloqueante que, na
verificação direta no banco, não existia. Quando um script já estiver aplicado em
produção, registre isso no próprio cabeçalho dele.

## Pareamento por QR Code: estado conferido em 30 de novembro de 2026

- `bf_rf.pareamentos`: existe, com política de linha ligada
- `public.bf_rf_par_operar`: existe. `authenticated` e `anon` **não executam**;
  só `service_role`
- função de borda `bf-registro-facial-par`: **publicada**, com três arquivos
  (`index.ts`, `handler.mjs`, `arquivo.mjs`) e com **"Verify JWT with legacy
  secret" DESLIGADO**, porque o projeto usa chave publicável, que não é um JWT
  do segredo antigo. A autorização está dentro da função. Os detalhes, a
  diferença de uma linha entre o repositório e a cópia publicada e a conferência
  feita no ar estão em `supabase/functions/bf-registro-facial-par/PUBLICACAO.md`
- a função original `bf-registro-facial` **não foi alterada**: o pareamento é
  aditivo e a captura pelo computador continua pelo caminho de sempre
