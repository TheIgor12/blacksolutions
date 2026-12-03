# OS010 — ensaio integrado cartão, aviso, corte e exportação

Roda os handlers candidatos do #51 com provedor e requisições Supabase de
teste, mas executa a confirmação candidata de cartão num PostgreSQL/PGlite
isolado. Do pagamento sai a validade que o cenário leva ao #50 (e sua fila
SQLite do #48). O exportador #47 recebe a condição de bloqueio produzida
por esse fluxo, não um sinal fixado no mock.

## Evidência

- Uma assinatura no prestador simulado, um ciclo escrito em PostgreSQL,
  webhook repetido sem nova vigência.
- Na renovação vencida sem recibo, acesso preservado e exportação pós-corte
  recusada. Recibo de outro destinatário foi recusado.
- Com recibo no prazo e vencimento confirmado, houve um corte financeiro
  sintético sem apagar dados nem suspender a conta por motivo de segurança.
- A clínica bloqueada gerou um ZIP privado. Equipe e outra clínica não
  puderam emitir; entre duas tentativas simultâneas o admin consumiu o
  ticket uma vez. Manifesto, conjunto e anexo foram conferidos por SHA-256.

## Reproduzir

Trazer os commits dos branches `os010/piloto-cartao-seguro`,
`os010/vigencia-financeira-qa` e `os010/exportacao-integral-ensaio` a um
clone isolado. O runner usa `git show` locais e verifica SHA dos blobs
exatos, sem exigir o conteúdo mais recente nos branches. PGlite 0.3.14
e Node 24 foram usados. Com o caminho do módulo PGlite já instalado em
ambiente de testes, executar:

```sh
BF_OS010_PGLITE=/caminho/qa/@electric-sql/pglite/dist/index.js \
  BF_OS010_PRAZO_QA_HORAS=12 BF_OS010_CANAL_QA=simulado \
  node scripts/test-homologar-ciclo-cartao-os010.mjs
```

O relógio, o prazo e o canal são **fixtures de QA**, não decisões de política.
Nenhum cartão, clínica, API externa ou destino real é utilizado. O ensaio
não homologa entrega real, janela comercial, armazenamento de produção
ou pagamento real e não autoriza lançamento. Os commits publicados antes
deste ensaio não foram modificados.
