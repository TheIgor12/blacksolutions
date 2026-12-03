# OS 010: autoridade de catálogo da assinatura

Candidato depois de #51; **sem deploy, sem débito e sem alteração de catálogo público ou de contratos**. Não é parte da correção de agenda #52.

| Segmento do cadastro | Módulo | Mensalidade | Só Agenda |
|---|---|---:|---|
| Barbearia | Barbearia | R$ 34,90 | R$ 29,90 |
| Salão de beleza (`beleza`) | Completo | R$ 79,90 | R$ 29,90 |
| Estética | Completo | R$ 79,90 | R$ 29,90 |
| Podologia | Podologia | R$ 79,90 | R$ 29,90 |
| Biomedicina | Biomedicina | R$ 104,90 | — |
| Odontologia | Odontologia | R$ 114,90 | — |

A aba Assinante consulta somente os planos elegíveis do cadastro. A função de servidor valida novamente no início de uma nova cobrança e calcula o valor pelo catálogo; não aceita preço enviado pela tela nem plano de outro ramo. O piloto por cartão valida o módulo sob a trava da clínica. O primeiro ciclo exige o preço de catálogo; uma renovação da mesma assinatura e módulo usa o valor pactuado já conciliado no vínculo interno, desde que corresponda à cobrança canônica. O valor combinado de contratos existentes não é regravado por esta alteração. Histórico e cancelamento não exigem nova seleção de plano. A troca de plano pago mantém a operação orientada ao suporte já existente.

Os dois módulos clínicos continuam dependentes do controle existente, cartão, configuração e confirmação pelo provedor. Configuração detectada não equivale a venda homologada. Este candidato não altera a política de autorização dentro do app, o webhook legado, as permissões sobre prontuários, as rotinas de inadimplência e exportação ou as regras de devolução. A homologação ainda requer ambiente isolado, aviso/prazo, bloqueio sem perda, exportação, cancelamento/devolução e confirmação de recebimento real em teste controlado. Alteração somente no Asaas, sem valor conciliado no vínculo, não libera a renovação: encaminhar ao suporte, sem cobrar novamente. A conciliação de reajuste com autorização é dependência operacional; não foi criado mecanismo ou tela de conciliação nem modificado um contrato real. Se houver troca de ramo entre início e confirmação de um pedido do piloto, a transação recusa liberar módulo incompatível; reconciliar com suporte sem cobrar novamente.

## Testes sem rede ou dados reais

- `node scripts/test-cobranca-clinica-guard.mjs`: 10 combinações válidas chegam ao prestador simulado com valor exato; 42 inválidas não alcançam prestador nem gravam. Pendente não muda o plano. Verifica a paridade com o Assinante da raiz e de `/app/` e preserva os ensaios do controle clínico.
- `BF_OS010_PGLITE=/caminho/local/do/modulo/index.js node scripts/test-checkout-cartao-sql-os010.mjs`: 8 liberações regulares válidas, 20 vínculos incompatíveis recusados, além de valor errado, duplicidade, suspensão e cancelamento no PostgreSQL isolado.
- `node scripts/test-plano-e-baixa.mjs`: Só Agenda continua sem Financeiro, Prontuário e outras funções de plano completo.
