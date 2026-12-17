# Auditoria da 1.69.1, 17/12/2026

Sem dados de pacientes. Todos os testes com dados inventados.

## O defeito
Na auditoria geral de 17/12/2026, um aparelho da clínica tinha 129 contas a pagar contra 100 na nuvem. As 29 a mais tinham o mesmo código e o mesmo conteúdo de outras 29. Reprodução: `importarClinicorp` com duas partes do arquivo trazendo a mesma linha gravava a conta duas vezes (3 linhas viraram 5). O mesmo acontecia com agendamentos (1 virou 2) e evoluções. A sincronização não limpa cópia local com o mesmo código, então o total de despesas daquele aparelho ficava maior.

## A correção
1. `importarClinicorp`: cada código entra uma vez por importação, em contas a pagar, agendamentos, evoluções e lançamentos (função `jaImportado`, que substitui `lancImportado` por dentro, sem copiar bloco).
2. `bfSemCopiasIdenticas`, chamada em `carregarCache`: ao abrir, retira só a cópia com o mesmo código e o mesmo conteúdo. Cópia com conteúdo diferente fica. Nada sobe nem é apagado na nuvem.
3. BlackPay: no celular a página ficava com 569 pixels numa tela de 390. A coluna do layout passou a `minmax(0,1fr)`.

## Evidências
- Importação: duas partes com a mesma linha, 3 contas e 3 códigos; importar de novo, 3 e 3; agendamento 1; evolução 1; lançamento 1.
- Abertura com cache de 3 contas (2 idênticas, 1 diferente): ficam 2; cursor mantido.
- Telas do sistema: 24 telas em 1440 e em 390 pixels, nenhum erro de console, nenhuma rolagem lateral.
- BlackPay: 9 telas em 390 pixels, largura máxima 390; em 1440, largura 1440 e colunas 230px e 1210px.
- Versão 1.69.1 igual no index.html, sw.js, versao.json e NOVIDADES; nenhuma 1.69.0 restante; app/index.html e app/sw.js idênticos aos da raiz.
- Teste novo registrado: scripts/test-importacao-sem-dobro-1691.mjs.