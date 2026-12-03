# OS 010 | Evidência do provedor Asaas Sandbox

02/12/2026, horário de Brasília. Testes com cliente sintético sem notificações, chave exclusiva de Sandbox protegida no Windows e cartão oficial fictício do Asaas. Nenhum dado de produção ou segredo está neste registro.

- A assinatura com cartão de teste no valor de R$ 29,90 ficou ativa e a leitura da cobrança retornou `CREDIT_CARD:CONFIRMED` às 23h15. A assinatura de teste foi cancelada.
- O primeiro pedido de estorno desse cartão com o campo `value` recebeu HTTP 400. Para um estorno integral do cartão, o pedido `POST /payments/{id}/refund` com objeto vazio foi aceito. Antes de solicitar, verificar valor, cliente, assinatura, referência, situação e autorização. Em caso inconclusivo, reconciliar, não reenviar.
- A leitura independente da mesma cobrança retornou `REFUNDED` e um único lançamento `refunds[].status = DONE`, total de R$ 29,90. Incorpore a evidência ao adaptador da biblioteca; HTTP 2xx sozinho não comprova devolução.
- No teste de Pix recorrente, o Asaas retornou boleto sem disponibilizar QR Pix. A única chave Pix do Sandbox estava em `AWAITING_ACTIVATION`. Nesse boleto foi possível forçar `OVERDUE` e depois simular recebimento `RECEIVED`. Isso não homologa Pix.
- Nenhum webhook foi apontado para o BlackFlow de produção. Ainda é necessário conectar e homologar o retorno automático, o aviso prévio, a exportação pós-bloqueio e o corte no ambiente isolado antes de abrir vendas.

Referências: [Estornar cobrança](https://docs.asaas.com/reference/estornar-cobranca) e [Formato dos IDs de cobrança](https://docs.asaas.com/changelog/altera%C3%A7%C3%A3o-no-formato-dos-identificadores-de-cobran%C3%A7as).
