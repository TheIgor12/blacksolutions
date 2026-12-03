/**
 * Proposta OS010, sem efeitos externos.
 * Estes resultados não autorizam alterar acesso e não se conectam ao worker
 * de cobrança: a política comercial e a confirmação do canal são requisitos.
 * A chave estável é destinada a uma fila transacional com restrição UNIQUE.
 */
export function avaliarPendencia({
  conta, agora, expira, avisoAntecedenciaMs, prazoAposEntregaMs,
  aviso = null,
}) {
  const idValido = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
  if (!conta || !idValido(conta.clinica) || !idValido(conta.cobranca) ||
      !Number.isSafeInteger(agora) || !Number.isSafeInteger(expira) ||
      !Number.isSafeInteger(avisoAntecedenciaMs) || avisoAntecedenciaMs <= 0 ||
      !Number.isSafeInteger(prazoAposEntregaMs) || prazoAposEntregaMs <= 0 ||
      avisoAntecedenciaMs < prazoAposEntregaMs) return { acao: 'conferir-configuracao' };
  if (!['PENDING', 'OVERDUE'].includes(conta.status)) return { acao: 'nenhuma' };
  const chave = 'os010:aviso:' + conta.clinica + ':' + conta.cobranca;
  if (agora < expira - avisoAntecedenciaMs) return { acao: 'aguardar' };
  if (aviso?.chave !== chave || !['enfileirado', 'enviado', 'entregue', 'falhou'].includes(aviso.estado)) {
    if (agora >= expira) return { acao: 'revisar-sem-corte', motivo: 'aviso-ainda-nao-entregue' };
    return { acao: 'enfileirar-aviso', chave, expira };
  }
  if (aviso.estado === 'falhou') return { acao: 'revisar-sem-corte', motivo: 'falha-no-canal', chave };
  if (aviso.estado !== 'entregue') {
    return agora < expira ? { acao: 'aguardar-recibo', chave }
      : { acao: 'revisar-sem-corte', motivo: 'aviso-ainda-nao-entregue', chave };
  }
  if (!Number.isSafeInteger(aviso.entregaEm) || aviso.entregaEm > agora ||
      aviso.entregaEm < expira - avisoAntecedenciaMs || aviso.entregaEm >= expira ||
      expira - aviso.entregaEm < prazoAposEntregaMs) {
    return { acao: 'revisar-sem-corte', motivo: 'prazo-de-aviso-nao-comprovado', chave };
  }
  if (agora < expira || conta.status !== 'OVERDUE') return { acao: 'aguardar', chave };
  return { acao: 'cumpre-requisitos-de-aviso', chave, expira };
}
