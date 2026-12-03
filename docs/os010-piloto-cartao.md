# OS 010: piloto de vendas por cartão

Candidato isolado. **Não ativar produção com esta documentação apenas.** Não muda os preços ou o fluxo legado enquanto não houver uma opção explícita no servidor.

- `BF_OS010_VENDAS=cartao`: habilita só cartão em novas contratações dos segmentos não clínicos quando o segredo do webhook estiver pronto. Não cria Pix por trás. Biomedicina e Odontologia conservam a regra específica.
- `BF_OS010_VENDAS=pausado`: nenhum método novo é anunciado e o servidor recusa as solicitações novas antes de contatar o Asaas. Conferir, histórico e cancelar continuam disponíveis. Em branco, o modo anterior não muda.
- Registros feitos por este piloto têm marca própria. Mantêm o tratamento de confirmação autenticada mesmo se as novas vendas forem pausadas. Assinantes antigos não são atrelados ao piloto por CPF, tipo de cobrança ou coincidência de valor.
- O checkout e o retorno do provedor aplicam o mesmo ciclo em transação, uma vez por cobrança verificada e pelo vínculo com clínica, cliente e assinatura. Não reativam clínica suspensa ou assinatura cancelada. Na instabilidade, não pedir que a pessoa tente cobrar novamente.
- Este ajuste não substitui a homologação de aviso/prazo (PR #50), a exportação de portabilidade em produção (PR #47) nem a política de estorno. Cancelar a recorrência e devolver o valor são ações separadas.

## Ensaios
- `node scripts/test-cobranca-clinica-guard.mjs`, sem credenciais e com rede bloqueada pelo fixture.
- `BF_OS010_PGLITE=/caminho/do/modulo/index.js node scripts/test-checkout-cartao-sql-os010.mjs`, PGlite 0.3.14, tabelas fictícias. Testa duas requisições ao mesmo ciclo, recusa de vínculo/valor, privilégio exclusivo de servidor, bloqueio e cancelamento preservados.
- `BF_PLAYWRIGHT=/caminho/do/playwright BF_CHROMIUM=/caminho/do/chromium node scripts/test-assinante-unico.cjs`, fluxo da interface local desktop/móvel, sem chamadas externas.
- No ambiente compartilhado, ligar primeiro em teste isolado com configuração, contratos e clientes de teste próprios. Conferir aviso antes de corte, portabilidade pós-bloqueio, devolução e proteção de segredos. Somente depois decidir se faz a compra real de valor controlado; nenhuma venda foi aberta por este candidato.
