# BlackFlow · saída segura da função Assinante

A função `bf-assinatura` aceita uma URL base explicitamente configurada, somente dentre as duas documentadas pelo Asaas: `https://api.asaas.com/v3` (produção) ou `https://api-sandbox.asaas.com/v3` (Sandbox). Admite barra final única. Não aceita origem alternativa, porta explícita, credenciais embutidas, query, fragmento ou caracteres extras. A chamada usa `redirect: "error"` e não encaminha automaticamente chave/corpo a outro destino.

Antes de implantar, verificar sem imprimir valores se a configuração do ambiente informa a base oficial e se corresponde à chave daquele mesmo ambiente: segredo de função com base explícita, ou par chave/base vindo da configuração no banco se não houver chave no ambiente. Uma base ausente agora fecha a cobrança em vez de implicitamente usar produção. Configuração incorreta mantém o checkout indisponível sem chamar o provedor. Não troque chaves/URLs entre ambientes. Não exibir valores da configuração, credenciais ou dados de cartão em logs.

A mudança é restrita à saída da função `bf-assinatura`; o webhook e outras integrações precisam de revisão própria. Não é só por pertencer à lista que a URL do Sandbox se torna aceitável em produção: a verificação de ambiente é pré-requisito de implantação. Não existe mudança de fluxo, moedas, gatilhos ou timeout neste commit.

Teste offline em `scripts/test-cobranca-clinica-guard.mjs` substitui `fetch` de modo que as origens oficiais são apenas nomes de fixtures, sem qualquer acesso remoto. São 22 estados de configuração recusados, quatro aceitos e um redirecionamento recusado, além das regressões existentes.

Fonte oficial de URLs: https://docs.asaas.com/reference/comece-por-aqui
