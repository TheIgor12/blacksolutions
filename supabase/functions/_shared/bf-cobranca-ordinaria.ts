import { assinaturaConfere, idAsaas, igualValor, limiteDoCiclo } from "./bf-cobranca-clinica.ts";

export const PLANOS_ORDINARIOS = {
  agenda: { nome: "Só agenda", valor: 29.9 },
  barbearia: { nome: "Barbearia", valor: 34.9 },
  completo: { nome: "Completo", valor: 79.9 },
  podologia: { nome: "Podologia", valor: 79.9 },
} as const;
type Plano = keyof typeof PLANOS_ORDINARIOS;

export function planoOrdinario(segmento: unknown, plano: unknown): plano is Plano {
  switch (segmento) {
    case "podologia": return plano === "podologia" || plano === "agenda";
    case "barbearia": return plano === "barbearia" || plano === "agenda";
    case "estetica":
    case "beleza": return plano === "completo" || plano === "agenda";
    default: return false;
  }
}

export const referenciaOrdinaria = (clinica: string, plano: Plano) => `blackflow:${clinica}:${plano}`;

export function referenciaDaClinica(ref: unknown): string {
  if (typeof ref !== "string") return "";
  const m = /^(?:blackflow:)?([0-9a-f-]{36})(?::[a-z]+)?$/i.exec(ref);
  return m?.[1] || "";
}

export function donoOrdinario(reg: any, clinica: string, esperado?: string, documento?: string): boolean {
  return !!reg && idAsaas(reg.id, "cus") && (!esperado || reg.id === esperado) &&
    reg.externalReference === clinica &&
    (!documento || String(reg.cpfCnpj || "").replace(/\D/g, "") === documento);
}

export function assinaturaOrdinaria(reg: any, clinica: string, cliente: string, plano: Plano, id?: string, localValidado = false): boolean {
  if (!reg) return false;
  const ref = referenciaOrdinaria(clinica, plano), p = PLANOS_ORDINARIOS[plano];
  // Os vínculos antigos só são reutilizados quando um vínculo local exato
  // existe e a descrição do prestador ainda confirma o plano sem ambiguidades.
  const legado = localValidado && reg.externalReference === clinica &&
    typeof reg.description === "string" && reg.description.startsWith(`BlackFlow ${p.nome} · `);
  return (reg.externalReference === ref || legado) &&
    assinaturaConfere(reg, legado ? clinica : ref, cliente, p.valor, id) &&
    ["PIX", "CREDIT_CARD"].includes(reg.billingType);
}

export function pagamentoOrdinario(reg: any, assinatura: any, id?: string): boolean {
  return !!reg && !!assinatura && idAsaas(reg.id, "pay") && (!id || reg.id === id) &&
    reg.subscription === assinatura.id && reg.customer === assinatura.customer &&
    // Pagamentos de recorrência podem omitir a referência; nesse caso
    // a assinatura canônica autenticada fornece o vínculo. Se informada,
    // a referência não pode contradizê-lo.
    (!reg.externalReference || reg.externalReference === assinatura.externalReference) &&
    reg.billingType === assinatura.billingType && igualValor(reg.value, assinatura.value);
}

export async function aplicarCicloOrdinario(
  adm: any, clinica: string, segmento: string, plano: Plano, pagamento: any,
): Promise<string | null> {
  const limite = limiteDoCiclo(pagamento);
  if (!limite || limite < new Date().toISOString().slice(0, 10)) return null;
  for (let i = 0; i < 3; i++) {
    const { data, error } = await adm.from("clinicas").select("valido_ate,segmento,ativa,plano").eq("id", clinica).maybeSingle();
    if (error) throw error;
    if (!data || data.segmento !== segmento || !planoOrdinario(segmento, plano)) return null;
    const fim = data.valido_ate && data.valido_ate > limite ? data.valido_ate : limite;
    if (data.ativa === true && data.plano === plano && fim === data.valido_ate) return fim;
    const q = adm.from("clinicas").update({ plano, ativa: true, valido_ate: fim }).eq("id", clinica).eq("segmento", segmento);
    const cas = data.valido_ate == null ? q.is("valido_ate", null) : q.eq("valido_ate", data.valido_ate);
    const { data: rows, error: write } = await cas.select("id");
    if (write) throw write;
    if (rows?.length === 1) return fim;
  }
  throw new Error("A clínica foi atualizada durante a conferência. Tente conferir novamente.");
}
