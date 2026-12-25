/**
 * BlackFlow 1.74.9: regras do WhatsApp que as duas funcoes usam.
 *
 * Fica num arquivo so para o envio e o retorno nunca discordarem sobre quem e
 * o dono de um numero. Nao fala com o banco nem com a Meta, por isso e testado
 * sem rede em scripts/test-whatsapp-1749.mjs.
 */

export const digitos = (s: unknown) => String(s ?? "").replace(/\D/g, "");
export const semAcento = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Numero pronto para enviar. Sem "+", o numero e brasileiro. */
export function telefone(s: unknown) {
  let d = digitos(s);
  if (/^\s*\+/.test(String(s ?? "")) && !d.startsWith("55")) return d.length >= 8 && d.length <= 15 ? d : "";
  d = d.replace(/^0+/, "");
  if (d.length < 10) return "";
  if (!d.startsWith("55") || d.length <= 11) d = "55" + d;
  return d;
}

/**
 * Dono do numero, com ou sem o nono digito. Fora dos DDD 11 a 28 a Meta
 * costuma devolver o celular sem o 9: a clinica cadastra 47 99999-1234 e a
 * resposta chega de 47 9999-1234. Por isso a comparacao e pelo DDD e pelos
 * oito ultimos digitos. Recebe o numero inteiro, com o codigo do pais.
 */
export function chaveTelefone(internacional: unknown) {
  const d = digitos(internacional);
  return /^55\d{10,11}$/.test(d) ? "55" + d.slice(2, 4) + d.slice(-8) : d;
}

/** A pessoa pediu para parar? So frases curtas e sem outro assunto. */
export function pediuParar(texto: unknown) {
  const t = semAcento(texto).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 90) return false;
  return /^(por favor |quero |pode |favor )?(parar|pare|para|sair|stop|descadastrar|cancelar (os )?(lembretes?|mensage(?:m|ns)|avisos?))( (com|de))?( (os |as |esses |essas |me ))?( ?(lembretes?|mensage(?:m|ns)|avisos?|receber|enviar|mandar)( mais)?)*( por favor| obrigad[oa])?$/.test(t) ||
    /\bnao (quero|desejo|gostaria de) (mais )?(receber|os lembretes|lembretes?)\b/.test(t) ||
    /\bnao (me )?(mande|mandem|envie|enviem)( mais)?( (mensage(?:m|ns)|lembretes?|avisos?|nada))?$/.test(t) ||
    /\b(parem?|pare) de (me )?(mandar|enviar)\b/.test(t);
}

/**
 * O lembrete so sai com aceite registrado. Quem pediu para parar pelo
 * WhatsApp so volta a receber com um aceite registrado depois do pedido.
 */
export function motivoSemEnvio(p: any, parouEm?: string | null) {
  if (p?.waBloqueado) return "pediu para não receber";
  const a = p?.waAceite;
  if (!a?.sim || !Number.isFinite(Date.parse(a.em))) return "sem aceite registrado";
  if (parouEm && !(Date.parse(a.em) > Date.parse(parouEm))) return "pediu para não receber";
  return "";
}

/** Limite da Meta: pessoas diferentes em 24 horas. TIER_250, TIER_2K, TIER_10K, TIER_100K, TIER_UNLIMITED. */
export function limiteDe(faixa: unknown) {
  const t = String(faixa ?? "").toUpperCase();
  if (/UNLIMITED/.test(t)) return 1000000;
  const m = t.match(/^TIER_(\d+)(K?)$/);
  return m ? Number(m[1]) * (m[2] ? 1000 : 1) : 250;
}

/** O horario ainda nao passou ha mais de tres horas? A hora da agenda e a de Brasilia. */
export function aindaVale(data: unknown, hora: unknown, agora = Date.now()) {
  const t = Date.parse(`${data}T${String(hora || "23:59").slice(0, 5)}:00-03:00`);
  return Number.isFinite(t) && t >= agora - 3 * 3600e3;
}

/** 131042: a Meta nao conseguiu cobrar. E a clinica que resolve, no cartao dela. */
export const faltaCartao = (codigo: unknown) => Number(codigo) === 131042;
