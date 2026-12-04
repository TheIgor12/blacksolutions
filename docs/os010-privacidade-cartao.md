# Revisão defensiva do formulário de cartão
## Caminho observado no código
- `bf-assinante-138.js` monta os campos próprios (PAN, titular, validade, código de segurança, documento e contato). `bf-cobranca-138.js` guarda os valores temporariamente em memória, limpa os quatro campos do cartão antes de chamar `bf-assinatura` e mostra a resposta mascarada. O formulário não envia cartão via query string.
- A função do servidor recebe o cartão no corpo JSON, usa-o no POST para a API Asaas e grava vínculo, situação e máscara. O commit antecessor restringe máscara a bandeira e últimos quatro e transforma erro não-2xx/erro de transporte em texto próprio. Não se verificou persistência de PAN/CVV na escrita do caminho testado, nem chamadas explícitas de console nesse módulo; isso não verifica logs de gateway, corpo coletado por observabilidade, extensões, cofre ou opções de armazenamento do navegador.
- Os service workers da raiz e de `app/` não interceptam POST nem recursos cross-origin, e o servidor devolve JSON com `Cache-Control: no-store`. Isso não verifica intermediários ou controles externos.
- A página partilha o contexto com scripts do app, dependências CDN e `/cliques.js`. Este último usa metadados de página, origem e interações rotuladas; leitura do checkout não mostrou envio dos campos de cartão. Ele tenta carregar uma tag, cuja origem não consta da CSP observada em fonte. Não foi feita captura de tráfego ou verificação de produção.
- A forma de pagamento permanece no BlackFlow; a candidata corrige a descrição do trânsito, mascara CVV, solicita ausência de autocomplete (sujeita ao comportamento do navegador) e limpa os campos na saída da página. Não muda a abertura das vendas nem certifica conformidade.

## Limites para liberação
O checkout atual recebe PAN/CVV no próprio site e no servidor BlackFlow. A documentação do PCI SSC não caracteriza esse desenho como SAQ A apenas porque o processador executa a cobrança. Num formulário embutido, todos os elementos relacionados à captura precisam vir diretamente do prestador PCI DSS validado, além dos demais critérios, incluindo avaliar proteção contra ataques de script. Confirmar escopo, formulário aceito e evidências com o adquirente, não prometer SAQ A ou certificação. Não guardar CVV após autorização nem para cobranças recorrentes. Revisar controles de scripts, ausência de captura em proxy/APM/logger/analytics e proteção da superfície do cartão.

O checkout hospedado documentado pelo Asaas redireciona a pessoa; isso não atende automaticamente ao requisito de permanecer dentro do BlackFlow. Usar um token nas cobranças seguintes não retira a captura inicial da arquitetura atual. Confirmar se o Asaas oferece campos embutidos sob suporte oficial na conta e, se não oferecer, discutir a compatibilidade com o requisito de UX antes de modificar o fluxo.

Referências primárias:
- https://www.pcisecuritystandards.org/faqs/1280/
- https://www.pcisecuritystandards.org/faqs/1438/
- https://www.pcisecuritystandards.org/faqs/1588/
- https://docs.asaas.com/docs/checkout-asaas
- https://docs.asaas.com/reference/tokenizacao-de-cartao-de-credito

Ensaio offline: `node scripts/test-privacidade-cartao-frontend.mjs` com campos fictícios, handlers de navegador/worker em VM e envio simulado. Sem rede ao provedor nem dados reais.
