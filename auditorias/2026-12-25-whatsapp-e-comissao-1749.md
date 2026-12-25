# Auditoria da 1.74.9: WhatsApp automático e comissão do pacote

25/12/2026. Escrito antes de publicar.

## O que muda
- Funções `bf-whatsapp` e `bf-whatsapp-webhook`, com regras comuns em `_shared/bf-whatsapp-regras.ts`.
- Migração `20261225160000_bf_whatsapp_1749.sql`: tabelas `bf_whats_contatos` e `bf_whats_precos`, colunas novas e as funções de agendamento com o aceite.
- Tela: `bf-whatsapp-173.js`, `a/index.html`, `whatsapp-conectar.html`.
- Clínica Integrada: `bf-integrada-pacotes-174.js`, `bf-integrada-caixa-174.js` e `bf-integrada-repasse-174.js`.

## Riscos olhados
- Agenda pela internet: a migração troca duas funções em uso. Ela confere antes se as funções do banco são as mesmas do repositório e para sem mudar nada se forem outras.
- Acesso: as tabelas e funções novas só respondem ao servidor. Testado que uma pessoa com login não lê nem grava nelas.
- Envio sem aceite: conferido no servidor, não só na tela.
- `index.html` mantém a política de segurança. O componente da Meta fica só na página de conexão, com política própria.
- Comissão em dobro: a sessão é contada pelo atendimento, não pela comanda. Reabrir e fechar a comanda não muda o valor.
- Comissão de período já fechado: o valor fechado não muda. Correção vai para o repasse seguinte, como já era.
- Comissão sem cobrança achada: fica fora da conta, com aviso, em vez de um valor adivinhado.
- Privacidade entre colegas: quem atende não recebe o valor do pacote da colega. Vê que o valor aparece em Meus repasses.

## Não testado
- Conexão, modelo e envio reais na Meta.
- Aplicativo publicado com login real.

## Como voltar atrás
- Aplicativo: reverter a junção em `main` e publicar com número de versão novo.
- Funções: publicar de novo o código da 1.74.8.
- Banco: comandos no começo da migração. As tabelas novas podem ficar, porque a 1.74.8 não as usa.
- Comissão: com o código anterior, as marcas gravadas nas sessões ficam sem uso.
