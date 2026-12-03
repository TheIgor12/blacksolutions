# OS 010 — instalação futura para homologar cobrança e aviso

## Autenticação que falta

No notebook IgorNot, o site oficial https://sandbox.asaas.com/ abriu e o botão
"Acessar minha conta" levou à tela de login do Asaas. Não há sessão Sandbox
autenticada nessa janela. O titular entra nela e resolve eventual verificação
diretamente no site. Não colar senha, token ou código em conversas.

## Isolamento obrigatório

No Asaas **Sandbox**, menu **Integrações > Chaves de API**, gerar chave exclusiva
para homologação. Chaves atuais do Sandbox começam com `$aact_hmlg_`; confirmar
também o domínio da API, sem fallback para produção. No projeto Supabase dedicado
a esta homologação (não o de produção e não o QA compartilhado com o cofre),
instalar no gerenciador de segredos da função:

- `ASAAS_CHAVE`: token exclusivo de Sandbox, sem copiar para código/log.
- `ASAAS_BASE`: `https://api-sandbox.asaas.com/v3`, com bloqueio de qualquer outro host.
- `ASAAS_WEBHOOK_TOKEN`: segredo diferente da chave da API e exclusivo do webhook
  QA; configurar o mesmo segredo no painel Sandbox. Endpoint só do projeto
  isolado, nunca o URL da produção.
- Credenciais do canal de alertas igualmente exclusivas do QA, com destino
  de teste verificado e prova de entrega consultável. Aceitação de uma
  solicitação pelo canal não basta para dizer que chegou.

O QA compartilhado existente possui código fixado em Sandbox, mas sua antiga
função de ensaios retorna 410 e a assinatura antiga usa configuração de banco.
Não reativá-la nem gravar novas credenciais ali. Um adaptador novo deve falhar
fechado sem os segredos de QA e sem ambiente de teste confirmado.

## Roteiro

1. Usar conta clínica e contatos fictícios/opt-in de QA. Não usar cadastros
   clínicos, cartão real ou clientes do Asaas de produção. Nunca misturar as
   chaves, webhooks ou destinos entre ambientes.
2. Fazer a assinatura pelo app de homologação. Confirmar pagamento na
   [API Sandbox do Asaas](https://docs.asaas.com/reference/confirmar-pagamento),
   confrontar o evento canônico e ver direito de uso resultante.
3. Preparar vencimento sintético antecipado. O agendador chama o worker antes
   do corte; a fila idempotente exige UNIQUE por clínica+cobrança e CAS nas
   transições. Ao repetir o agendamento, confirmar uma única entrega ao
   destino QA e verificar prova do canal, pedido e prazo.
4. Provocar falha/atraso do recibo e conciliar. Falha não equivale a aviso
   e o worker candidato nunca atualiza a validade. A regra de validade
   existente pode cortar por data sem consultar prova. Não liberar o corte
   em produção até ter solução aprovada que preserve a regra comercial e não
   altere `registros` RLS nem `clinica_liberada`.
5. Cancelar recorrência e, quando a condição de teste for elegível, verificar
   estorno em separado, inclusive recusa/timeout. Usar
   [confirmação de estorno somente Sandbox](https://docs.asaas.com/reference/confirmar-estorno)
   se o Pix estiver pendente; só classificar como devolvido após resposta
   canônica e recibo integral concluído.

Este roteiro e o worker não programam cron, não enviam mensagens reais e não
alteram a aplicação publicada.
