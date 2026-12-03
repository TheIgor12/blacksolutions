# OS010 — matriz do Pix na aba Assinante

Bancada sem rede, cliente ou cobrança real. Não habilita o meio de pagamento.

| Segmento | Modalidade Pix em modo legado de QA | Valor canônico |
|---|---|---|
| Barbearia | Só Agenda e Barbearia | R$ 29,90 / R$ 34,90 |
| Podologia | Só Agenda e Podologia | R$ 29,90 / R$ 79,90 |
| Estética | Só Agenda e Completo | R$ 29,90 / R$ 79,90 |
| Salão de beleza | Só Agenda e Completo | R$ 29,90 / R$ 79,90 |
| Biomedicina | Pix bloqueado sem consultar o prestador | Módulo R$ 104,90, por cartão conforme controle |
| Odontologia | Pix bloqueado sem consultar o prestador | Módulo R$ 114,90, por cartão conforme controle |

No modo piloto só cartão, ou no modo pausado, o servidor não inicia Pix.
No modo legado, os 8 pares elegíveis foram testados com valores canônicos
contra alterações do corpo. 16 retornos simulados com imagem+código
passaram (Pix ou cobrança boleto com QR válido no fixture); 24 respostas
sem QR, QR incompleto ou erro do provedor viraram 503 sem imagem/código
e sem gravar vínculo local. 22 bloqueios recusaram antes do provedor.
A falta de QR pode ocorrer **depois** de o provedor criar cobrança; não
apresentar isso como inexistência de cobrança ou convite para repetir.

## Defesa candidata, sem implantação

O QR legado só deve ser entregue depois de confirmar identificação da
clínica, cliente, assinatura e cobrança canônica no provedor, valor do
plano e uma única cobrança Pix/BOLETO em aberto. Não usar fallback de
assinatura divergente e não mostrar QR se o vínculo local não foi salvo.
Se o prestador não confirmar identidade ou criação, orientar conciliação
em vez de gerar outra cobrança. O candidato preserva as travas de
clínicos, piloto e pausa, e não muda planos, valores ou políticas.

Somente o checkout está endurecido neste rascunho. Ainda não há
homologação hospedada do Pix recorrente, retorno íntegro de pagamento
com o vínculo correto, deduplicação durável de novas criações em caso
de resultado incerto ou aceite de aviso/corte/exportação. QR dinâmico
gerado diretamente na API Asaas não é prova do ciclo recorrente nem
desbloqueia a venda. Não publicar este candidato como autorização Pix.

Comando no branch: `node scripts/test-cobranca-clinica-guard.mjs`.
