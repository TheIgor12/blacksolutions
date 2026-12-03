# OS 010 §3 — trilha de homologação de cobrança

A suíte chamada por `node scripts/auditar-release.mjs` usa os handlers do
BlackFlow, banco em memória e um domínio fictício. Não movimenta dinheiro,
não usa Asaas Sandbox e não envia mensagens. Cada linha registra UTC.

## Evidência e próximos critérios

| Estado | Evidência atual | Aceite com serviços reais |
| --- | --- | --- |
| 1 Assina | Só Agenda selecionado na ação de Assinante simulada | Abrir pela interface autenticada de uma clínica isolada, nunca pelo painel de uma clínica cliente. |
| 2 Cobra | Criação simulada, persistência do vínculo e QR retornado | Confirmar cobrança Sandbox paga/pendente identificável no BlackFlow sem sair do app. |
| 3 Paga | Simulação `PENDING → RECEIVED` | Confirmar primeiro no Sandbox; teste separado em produção, feito por Igor, apenas depois dos demais gates. |
| 4 Confirma | Handler no mock busca o pagamento canônico | Confirmar recebimento de webhook Sandbox e no teste real, com carimbo UTC e sem gravar cartão ou código. |
| 5 Libera | Só Agenda no cadastro sintético; reenvio sequencial não amplia a validade | A conta deve mostrar a Agenda e não liberar Financeiro, e o painel mestre deve mostrar a assinatura real. |
| 6 Atrasa | Grava `EM_ATRASO`, sem mexer nos registros ou na validade | Antecipar vencimento só no Sandbox; registrar horário e estado recebido. |
| 7 Avisa | Não homologado | Entrega comprovada ao admin fictício antes do corte, com prazo auditável. |
| 8 Bloqueia | Interface existente chega à tela de vencimento; sem opção de exportação nessa tela | Na conta fictícia vencida, bloquear operações normais, exportar e comparar contagem e conteúdo com a referência sintética; acesso por outra clínica ou colaborador não administrador deve ser negado. |
| 9 Cancela | `DELETE` foi simulado; não solicita estorno | Verificar recorrência encerrada, pedido de estorno elegível e confirmação do provedor, não apenas status local. |

## Proposta: aviso e exportação sem relaxar as regras atuais

- Aviso: gravar a cobrança confirmada pelo prestador, vencimento/prazo exibido,
  tentativa de entrega e recibo. Usar tarefa agendada anterior ao vencimento,
  de modo que um webhook de atraso não seja a primeira notificação; conciliar
  nova confirmação ou cancelamento antes do envio. A chave de deduplicação é
  clínica + cobrança + tipo de aviso. Uma tentativa não equivale a entrega.
  Antes de ativar, casar a antecedência com o prazo comercial vigente e verificar
  fuso, falha, reenvio, atraso e desistência. Se o corte automático existente não
  respeitar esse prazo em caso de falha do canal, não liberar vendas.
- Exportação: endpoint separado, somente leitura, disponível na tela de vencimento
  para o administrador autenticado daquela clínica. Validar sessão e vínculo no
  servidor com cada solicitação e emissão final, escopo exclusivamente daquela
  clínica e trilha de auditoria. Usar entrega privada com validade curta, sem
  URL pública e sem anexar prontuários a mensagens. Não altera policies de
  `registros`, `clinica_liberada`, nem libera novamente o app. Testar comparação
  integral dos dados sintéticos, rejeição de clínica diferente, papel de equipe,
  sessão expirada e tentativa de operação de escrita/bloqueio.
- Cancelamento e estorno são independentes. O Asaas registra a remoção da
  assinatura sem estornar pagamentos já recebidos. Para qualquer devolução,
  validar a cobrança exata e sua elegibilidade pela política aprovada; persistir
  pedido único em trilha e só marcar devolução após o prestador confirmar. Testar
  falha, processamento, confirmação e reenvio fora da produção. Não emitir estorno
  automático até haver política aprovada e homologação.

## Requisitos do teste Sandbox e do teste real

A aplicação de homologação usa banco sem clientes reais, conta e chave Asaas
Sandbox próprias, URL `https://api-sandbox.asaas.com/v3` e webhook/segredo
exclusivos. Nenhuma chave de produção é reutilizada. Conferir Pix/cartão conforme
o plano; confirmação de pagamento pelo endpoint Sandbox movimenta zero reais.

Depois de resolvidos aviso, bloqueio, exportação e estorno, a primeira cobrança
real usa checkout interno e cadastro isolado, com o próprio titular digitando e
aprovando o cartão. O valor deve ser o exibido e revisado antes de pagar; não
alterar os planos para simular valor mínimo. O ensaio não comprova regras de
limites ou elegibilidade financeira em produção.

Referências oficiais do provedor:
[confirmação Sandbox](https://docs.asaas.com/reference/confirmar-pagamento),
[remoção de assinatura](https://docs.asaas.com/reference/remover-assinatura),
[estorno](https://docs.asaas.com/reference/estornar-cobranca),
[eventos](https://docs.asaas.com/docs/webhook-para-cobrancas).
