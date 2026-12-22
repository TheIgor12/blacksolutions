# Auditoria 1.74.0: Clínica Integrada

Data: 22/12/2026. Pedido: ordem de serviço "Clínica Integrada", 21 itens.
Escopo dado pelo Igor: mexer só no financeiro da Clínica Integrada; os outros segmentos não mudam.

## O que mudou
- Seis módulos novos, que só agem quando o segmento é Clínica Integrada: `bf-integrada-acesso-174.js`, `bf-integrada-caixa-174.js`, `bf-integrada-prontuario-174.js`, `bf-integrada-repasse-174.js`, `bf-integrada-aluguel-174.js`, `bf-integrada-nuvem-174.js`.
- `index.html` e `bf-workflow-124.js`: as funções de preço e de serviço aceitam a profissional como informação extra. Coleção nova `repasses` em `defaultState()` e `COLS`.
- `a/index.html`: mostra quem faz cada serviço e envia o combo, só quando a agenda publicada traz a lista `quem`. Só a Clínica Integrada publica essa lista.
- Banco: `sql/bf_acesso_com_profissional_174.sql`, `sql/bf_integrada_perfil_174.sql`, `sql/bf_agenda_quem_faz_174.sql`.

## Regras adotadas (sugestões da própria ordem de serviço)
- A comanda é dividida pelo valor de cada serviço, com o desconto proporcional. O centavo que sobra vai para o último item.
- Item sem profissional fica com a casa. O cashback sai da parte da casa.
- Produto é do dono do estoque; quem vendeu recebe a comissão.
- Comissão só depois que a cliente paga.
- Cada profissional vê os próprios registros. Alergias e alertas aparecem para todas. Quem administra vê tudo. Registro antigo sem autora continua visível.
- Aluguel fixo mensal.

## Teste antigo atualizado
`scripts/test-preco-prof-1512.mjs`: só a parte da Clínica Integrada. O item 9 da ordem manda a gaveta somar tudo o que passou por ela, e o item 5 divide a comanda por dona. Estética e barbearia continuam com os mesmos números de antes.

## Evidência
- Leitura no banco por perfil: a podologia recebe os mesmos registros para as oito pessoas do ensaio. Em produção, a maior clínica lê os mesmos 7.031 registros antes e depois da regra (240 ms e 247 ms).
- Agenda pública antiga contra nova, sem a lista `quem`: 3.000 pedidos sorteados, 636 horários gravados idênticos. Quando o pedido tem dois erros juntos (profissional inexistente e hora fechada), muda qual dos dois avisos aparece; os dois recusam.
- `scripts/test-integrada-caixa-174.mjs`: reabrir a comanda três vezes mantém R$ 100,00; 300 comandas sorteadas somam certo; podologia, biomedicina, estética, barbearia e odontologia com o financeiro de antes.
- `scripts/test-integrada-equipe-174.mjs`: repasse, aluguel único por mês, prontuário separado, aparelho limpo sem perder o que não subiu, número da comanda, combo com valor e página pública.
- Bateria completa: 81 de 81 testes passaram na versão final.
- Telas novas sem rolagem lateral em 390 px e sem erro de página.

## Limites conhecidos
- A regra do banco cobre agenda e dinheiro. A separação do prontuário entre colegas é feita pelo aplicativo.
- A homologação recebeu as regras de perfil, mas não tem a agenda pública; essa parte foi ensaiada em banco local e em produção com transação desfeita.
