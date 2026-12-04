# OS 010 — candidata isolada de homologação

Não implantar nem habilitar vendas a partir desta candidata. As provas do
handler e do SQL são sintéticas. A confirmação Pix no Sandbox precedente
não demonstrou uma entrega HTTP iniciada pelo Asaas.

O checkout exige ASAAS_AMBIENTE explícito (`sandbox` ou `producao`) e
recusa URL do outro ambiente, origens não documentadas e redirects. O
webhook tem configuração de leitura própria: mantenha o pin também no seu
provisionamento e nunca reutilize chave de produção no Sandbox.

A conferência manual do ciclo clínico PIX usa a mesma confirmação atômica
da candidata Pix. Nunca cria cobrança e só aceita reserva e vínculos
canônicos. Valide o comportamento de clínicas suspensas com a política
ativação/bloqueio antes de habilitar; não presuma que inatividade técnica
seja sempre suspensão administrativa.

Pendências de liberação: cartão confirmado, novo ciclo e estorno no
Sandbox; webhook entregue pelo prestador em conta de teste isolada; escopo
de dados do cartão e logs com o adquirente; teste de permissões no ambiente
hospedado e recuperação operacional do BlackFlow. Sem cobrança real.

Testes sem rede do prestador: `node scripts/test-cobranca-clinica-guard.mjs`,
`node scripts/test-privacidade-cartao-frontend.mjs`; execute as suítes SQL
de checkout em PostgreSQL descartável (PGlite).
