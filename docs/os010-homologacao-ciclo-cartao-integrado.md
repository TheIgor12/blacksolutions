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
- Etapa 09 independente: outra clínica, assinatura e cobrança sintéticas.
  O handler cancelou uma vez. O conciliador #46 reservou uma solicitação;
  o status REFUNDED sem recibo não encerrou o caso, e o recibo integral
  DONE confirmou o estorno simulado com uma única trilha.

## Reproduzir

Trazer os commits dos branches `os010/piloto-cartao-seguro`,
`os010/vigencia-financeira-qa` e `os010/exportacao-integral-ensaio`, mais `os010/estorno-conciliado`, a um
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


## Para passar do ensaio à homologação hospedada

**Já implementado como candidato, falta configurar/implantar exclusivamente
em QA:** handlers, transações de cartão do #51, chave e segredo webhook
exclusivos do Asaas Sandbox, projeto de homologação separado e lista de
clínicas fictícias autorizadas. A aprovação de uma compra real não faz
parte desse passo.

**Ainda falta implementar adaptadores reais antes de ligar a homologação:**

- Aviso: origem canônica da cobrança, fila durável com UNIQUE/CAS e
  agendador. Canal com recibo autenticável, reconsulta e validação do mesmo
  destino, não apenas resposta de aceitação; nenhum contato real.
- Corte: ligar prova/prazo ao controle financeiro real, observando todos
  os escritores de vigência, suspensão, cancelamento e renovação. O
  modelo com janela de revisão no #50 é somente QA: em produção, não ligar
  mecanismo que corte só porque ela expirou sem recibo, inclusive com robô
  fora do ar. Preservar clinica_liberada e RLS. Se essa garantia não
  puder ser demonstrada, manter o novo corte desligado e resolver a
  arquitetura antes do piloto; não preencher prazo por suposição.
- Exportação: Auth e motivo explícito do bloqueio; snapshot consistente por
  clínica com inventário completo das tabelas/mídias; mídia privada,
  emissão/consumo de ticket com trilha transacional e expiração/purga.
  ZIP e regra de autorização são candidatos; não há rota publicada.
- Estorno: vincular adaptador ao provedor, autorização/elegibilidade
  conforme política aprovada, reserva persistente e conciliação das falhas.
  Cancelar a recorrência e devolver pagamento são operações separadas.

**Ordem segura:** (1) isolar QA, autorizar só fixtures e aplicar esquema
do cartão; (2) validar webhook de cartão e repetição no Sandbox; (3)
instalar fila e canal com recibo de QA; (4) provar que falha do canal,
do robô e virada do prazo sem prova não cortam, e depois verificar corte
financeiro com recibo/prazo, suspensão manual e renovação; (5) provar
exportação privada e isolamento em clínica QA efetivamente bloqueada;
(6) cancelar/estornar outra fixture e auditar conciliação. Só depois
apreciar compra real separada, sem usar dados ou cartão em chat.
