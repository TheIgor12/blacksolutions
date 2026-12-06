# OS 010 — reserva e recuperação de checkout ordinário

A migração nova é aditiva. Ela só permite ao servidor reservar por clínica e
guardar uma referência técnica pendente. Junto da assinatura e cobrança
canônicas, nenhuma entrada de cartão, documento ou chave fica nessa fila.
Sem a migração, o servidor recusa a contratação ordinária antes de chamar o
Asaas. Os sinalizadores de liberação permanecem como já estavam.

Em homologação, aplicar a migração antes de implantar a função. Testar
pagamento sem dinheiro real, confirmação automática, novo ciclo, QR dinâmico,
leitura, histórico e cancelamento. Se uma criação não tiver resposta, retentar
consulta, nunca repetir criação sem conciliação. Ausência temporária na listagem
não é prova de que não criou. Impasse requer conciliação do suporte com a conta
correta, referência, histórico e confirmação do provedor; não reduzir a trava ou
oferecer cobrança paralela. Cancelamento não confirma devolução e não substitui
controle de solicitações/reembolsos.

Ensaios isolados: `node scripts/test-cobranca-clinica-guard.mjs` (Node 24);
para PostgreSQL local, instale PGlite em ambiente de teste e informe a URL do
módulo no ambiente `BF_PGLITE`, ou instale-o no ambiente Node, depois execute
`node scripts/test-checkout-ordinario-reserva.mjs`.
