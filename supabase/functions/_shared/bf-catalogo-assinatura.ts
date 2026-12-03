import { PLANOS_CLINICOS } from "./bf-cobranca-clinica.ts";

/** Novas contratações: a identidade do segmento é do cadastro do servidor. */
const PLANOS = {
  agenda: { nome: "Só agenda", valor: 29.9 },
  barbearia: { nome: "Barbearia", valor: 34.9 },
  completo: { nome: "Completo", valor: 79.9 },
  podologia: { nome: "Podologia", valor: 79.9 },
  ...PLANOS_CLINICOS,
} as const;
type Plano = keyof typeof PLANOS;
const COMPLETO_POR_SEGMENTO = {
  barbearia: "barbearia",
  podologia: "podologia",
  estetica: "completo",
  beleza: "completo",
  biomedicina: "biomedicina",
  odontologia: "odontologia",
} as const;

export function definicaoPlano(plano: unknown) {
  return typeof plano === "string" && Object.hasOwn(PLANOS, plano)
    ? PLANOS[plano as Plano] : null;
}

function modulo(segmento: unknown) {
  return typeof segmento === "string" && Object.hasOwn(COMPLETO_POR_SEGMENTO, segmento)
    ? COMPLETO_POR_SEGMENTO[segmento as keyof typeof COMPLETO_POR_SEGMENTO] : null;
}

export function planosElegiveis(segmento: unknown): Plano[] {
  const p = modulo(segmento);
  if (!p) return [];
  return p === "biomedicina" || p === "odontologia" ? [p] : ["agenda", p];
}

export function catalogoAssinatura(segmento: unknown) {
  return Object.fromEntries(planosElegiveis(segmento).map(plano => [plano, PLANOS[plano]]));
}

export function planoParaNovaCobranca(segmento: unknown, pedido: unknown, planoAtual: unknown): Plano | null {
  const opcoes = planosElegiveis(segmento);
  if (pedido != null && typeof pedido !== "string") return null;
  const escolha = typeof pedido === "string" ? pedido.trim() : "";
  const padrao = planoAtual === "agenda" && opcoes.includes("agenda") ? "agenda" : modulo(segmento);
  const p = escolha || padrao;
  return p && opcoes.includes(p as Plano) ? p as Plano : null;
}
