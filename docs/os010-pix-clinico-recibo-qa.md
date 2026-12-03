# OS010 — Pix clínico no Assinante e suspensão administrativa

Candidato sobre #59. Não modifica produção, contratos ou vigência real,
nem disponibiliza uma nova forma de pagamento.

## Ensaio isolado com o Asaas Sandbox

Nos dois segmentos, o JavaScript do Assinante chamou o handler #59 na
bancada local com cadastro artificial em memória. O provedor Sandbox
criou assinaturas PIX ACTIVE e a parcela PIX PENDING com o valor canônico:
Biomedicina R$ 104,90 e Odontologia R$ 114,90. O Assinante recebeu QR e
Copia e Cola, sem liberar o plano apenas pela emissão.

A [confirmação exclusiva do Sandbox](https://docs.asaas.com/reference/confirmar-pagamento)
mudou cada cobrança para RECEIVED, reconsultado diretamente. A entrega
do evento foi exercitada **localmente**, com autenticação, leitura
canônica e reentrega; uma única alteração de vigência por clínica e
status de pagamento visível pela ação de conferência do Assinante.
Isto não comprova pagamento por escaneamento, entrega de webhook em
rede, integração de banco hospedado ou dinheiro de verdade. Não havia
destinos webhook ativos no Sandbox antes do ensaio. Duas assinaturas
canceladas, dois clientes fictícios removidos, nenhum item incerto e
todos os temporários removidos. Sem publicação.

## Defesa

A leitura agora evita renovar clínica com `ativa` diferente de verdadeiro.
A própria escrita repete essa condição junto à comparação da data e ao
vínculo do segmento: uma suspensão administrativa concorrente vence.
Confirmação de pagamento não escreve a flag `ativa`. A data é estendida uma
vez nos casos legítimos, sem encurtamento nem reativação.

`node scripts/test-cobranca-clinica-suspensao-os010.mjs` verifica os
dois módulos: clínica ativa, repetição, suspensão anterior e suspensão
concorrente entre leitura e atualização. Matriz regressiva do #59 também
passou localmente. A adesão clínica também recusa novas cobranças se a clínica foi suspensa:
usa a mesma flag do Assinante, confere depois de reservar e não inicia POST
se o estado não estiver comprovado. Trial vencido e cancelamento da assinatura
não mudam essa flag. A checagem local não constitui trava distribuída do
prestador. Permanecem a homologação do webhook hospedado, dos avisos e os
demais gates de produção.
