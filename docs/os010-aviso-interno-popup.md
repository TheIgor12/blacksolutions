# OS 010: pop-up de atraso dentro do BlackFlow

Candidato para homologação, sem publicação ou execução hospedada. O pop-up aparece no app após o login do administrador vinculado à clínica, apenas se houver um aviso para a cobrança vencida atual. Não usa WhatsApp, e-mail ou notificações externas. “Fechar”, Escape e “Confirmar leitura” registram a hora do servidor uma única vez. Mera abertura não conta, e fechar a aba ou sair do sistema não simula um clique. A tela esclarece isso antes da ação. “Confirmar leitura” também mostra a data-limite. Se a conexão falhar, não fecha silenciosamente; a pessoa pode tentar outra vez. Depois, “Abrir Assinante” abre a área interna, sem pagar ou abrir um link externo.

A consulta do aviso é separada do registro de leitura. O comprovante distingue fechar de confirmar. A função SQL verifica a sessão ativa, papel, clínica, vínculo, cobrança e estado; sem acesso direto às tabelas. A conciliação posterior deve consultar a cobrança canônica no Asaas antes de preparar o aviso. O prazo é exigido, não é escolhido pelo navegador e não tem valor padrão. Os cinco dias do teste são fictícios, não política comercial. Um pagamento reconhecido ou cancelamento torna o aviso inacessível; reentrega não altera a primeira confirmação. Nada neste candidato suspende acesso, altera validade, cria cobrança, muda regras de acesso a prontuários ou exclui dados.

Verificar em homologação hospedada a sessão Auth, atualização do estado a partir do Asaas e confirmação de leitura em duas sessões. Aprovar prazo e revisar o texto dos termos antes de criar avisos reais ou conectar a política de bloqueio. A falta de confirmação nunca deve acionar suspensão automática.

## Reproduzir

Node 24, PGlite 0.3.14, Playwright e Chromium:

```sh
BF_OS010_PGLITE=/caminho/pglite/dist/index.js \
PLAYWRIGHT_MODULE=/caminho/playwright/index.mjs CHROMIUM=/caminho/chromium \
node scripts/test-aviso-popup-os010.mjs
```

A prova usa dados fictícios: confirma isolamento lógico e idempotência no banco e testa a interface em Chromium a 390 e 1280 px, com qualquer saída de rede bloqueada.
