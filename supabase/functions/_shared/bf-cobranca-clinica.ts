/* Conferência interna do BlackFlow Clínico. A resposta autenticada do
   prestador, nunca nome, e-mail ou valor isolado, identifica a assinatura. */
export const PLANOS_CLINICOS = {
  biomedicina: { nome: "Biomedicina", valor: 104.9 },
  odontologia: { nome: "Odontologia", valor: 114.9 },
} as const;
export type PlanoClinico = keyof typeof PLANOS_CLINICOS;
export type RegistroAsaas = Record<string, unknown>;

export function planoClinico(segmento: unknown): PlanoClinico | null {
  return segmento === "biomedicina" || segmento === "odontologia" ? segmento : null;
}

export function igualValor(valor: unknown, esperado: number): boolean {
  return typeof valor === "number" && Number.isFinite(valor) && valor === esperado;
}

export const idAsaas = (valor: unknown, prefixo: "cus" | "sub" | "pay"): valor is string =>
  typeof valor === "string" && new RegExp("^" + prefixo + "_[A-Za-z0-9_-]+$").test(valor);

export function assinaturaConfere(a: RegistroAsaas | null, clinica: string, cliente: string, valor: number, id?: string): boolean {
  return !!a && idAsaas(a.id, "sub") && (!id || a.id === id) && idAsaas(cliente, "cus") && a.customer === cliente &&
    a.externalReference === clinica && a.cycle === "MONTHLY" && a.status === "ACTIVE" && igualValor(a.value, valor);
}

export function escolherAssinaturaClinica(
  lista: RegistroAsaas[], temMais: boolean, clinica: string, cliente: string, valor: number,
): RegistroAsaas | null {
  if (temMais) throw new Error("Não foi possível conferir todas as assinaturas do cadastro. Fale com o suporte.");
  if (!lista.length) return null;
  if (lista.length !== 1 || !assinaturaConfere(lista[0], clinica, cliente, valor)) {
    throw new Error("Há uma assinatura ativa que não corresponde a esta clínica e plano. Nenhuma nova cobrança foi criada.");
  }
  return lista[0];
}

export function pagamentoConfere(p: RegistroAsaas | null, clinica: string, cliente: string, assinatura: string, valor: number, id?: string): boolean {
  return !!p && idAsaas(p.id, "pay") && (!id || p.id === id) && idAsaas(cliente, "cus") && p.customer === cliente &&
    idAsaas(assinatura, "sub") && p.subscription === assinatura && p.externalReference === clinica && igualValor(p.value, valor);
}

export function pagamentoConfirmado(p: RegistroAsaas): boolean {
  return p.status === "CONFIRMED" || p.status === "RECEIVED";
}

function dataISO(d: unknown): string | null {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = new Date(d + "T00:00:00Z");
  return Number.isFinite(+t) && t.toISOString().slice(0, 10) === d ? d : null;
}

export function limiteDoCiclo(p: RegistroAsaas): string | null {
  const inicial = dataISO(p.originalDueDate) || dataISO(p.dueDate);
  if (!inicial) return null;
  const limite = new Date(new Date(inicial + "T00:00:00Z").getTime() + 31 * 86400000);
  return limite.toISOString().slice(0, 10);
}

/* Não se soma tempo ao estado atual: repetir a mesma cobrança tem o mesmo
   limite. A comparação reduz corrida com outra cobrança e jamais encurta validade. */
export async function aplicarCicloClinico(
  banco: { from: (t: string) => any }, clinica: string, plano: PlanoClinico, pagamento: RegistroAsaas,
): Promise<string | null> {
  const limite = limiteDoCiclo(pagamento);
  if (!limite || limite < new Date().toISOString().slice(0, 10)) return null;
  for (let i = 0; i < 3; i++) {
    const { data, error } = await banco.from("clinicas").select("valido_ate,segmento,ativa,plano").eq("id", clinica).maybeSingle();
    if (error) throw error;
    if (!data || data.segmento !== plano) return null;
    const fim = data.valido_ate && data.valido_ate > limite ? data.valido_ate : limite;
    if (data.ativa === true && data.plano === plano && fim === data.valido_ate) return fim;
    const update = banco.from("clinicas").update({ plano, ativa: true, valido_ate: fim }).eq("id", clinica).eq("segmento", plano);
    const cas = data.valido_ate == null ? update.is("valido_ate", null) : update.eq("valido_ate", data.valido_ate);
    const { data: rows, error: write } = await cas.select("id");
    if (write) throw write;
    if (rows?.length === 1) return fim;
  }
  throw new Error("A clínica foi atualizada durante a conferência. Tente conferir novamente.");
}

// Confirmação do Pix tem barreira transacional distinta do cartão legado.
export async function aplicarCicloPixClinico(
  banco: { rpc: (nome: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> },
  clinica: string, plano: PlanoClinico, pagamento: RegistroAsaas,
): Promise<string | null> {
  if (pagamento.billingType !== "PIX" || !pagamentoConfirmado(pagamento)) return null;
  const fim = limiteDoCiclo(pagamento);
  if (!fim) return null;
  const { data, error } = await banco.rpc("bf_checkout_clinico_confirmar_pix", {
    p_clinica: clinica, p_segmento: plano, p_cliente: pagamento.customer, p_assinatura: pagamento.subscription,
    p_cobranca: pagamento.id, p_valor: PLANOS_CLINICOS[plano].valor, p_fim: fim,
  });
  if (error) throw error;
  return typeof data === "string" ? data : null;
}
