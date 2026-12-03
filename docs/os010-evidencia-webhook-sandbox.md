# OS 010 | Retorno do pagamento em homologação

02/12/2026, 23h29 de Brasília. Cartão oficial fictício e R$ 29,90 simulados. A conta de produção não foi usada.

1. O Asaas Sandbox entregou `PAYMENT_CREATED` e `PAYMENT_CONFIRMED` a um endpoint temporário e autenticado da homologação. Validação pelo token específico do ensaio, referência fictícia e SHA-256 do identificador da cobrança. A consulta canônica ao Asaas confirmou `CONFIRMED`, vínculo, valor e assinatura.
2. No IgorNot, executei a mesma lógica implantada do recebedor BlackFlow, isolada com banco de memória e resposta canônica desta cobrança, reproduzindo o evento observado. A clínica fictícia mudou para o plano Só Agenda, com assinatura `PAGA`. Uma segunda entrega sequencial não alterou novamente a validade; uma tentativa sem token foi recusada antes de ler o prestador. Não houve gravação em produção.
3. O evento enviado pelo Asaas pode ter `&` no ID. A integração temporária trata o identificador como opaco. Isso é diferente dos formatos novos de ID de cobrança, que podem trazer um segundo `_`.
4. O teste verificou entrega de evento e tratamento isolado em dois passos. Não é ativação permanente do recebedor, não comprova simultaneidade em produção nem autoriza venda. Pix Sandbox ainda em `AWAITING_ACTIVATION`. O aviso real antes do corte, exportação integral e cobrança de produção controlada permanecem pendentes.
