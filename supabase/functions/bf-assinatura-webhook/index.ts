import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { aplicarCicloClinico, assinaturaConfere, idAsaas, igualValor, pagamentoConfirmado, pagamentoConfere, planoClinico, PLANOS_CLINICOS } from "../_shared/bf-cobranca-clinica.ts";

/**
 * Aviso de pagamento vindo do Asaas.
 *
 * Sem isto, a liberacao dependeria de a pessoa estar com a tela aberta no
 * momento em que o Pix cai, ou da cobranca mensal seguinte. Com isto, o Asaas
 * avisa, e a validade da conta anda sozinha.
 *
 * Por que nao existe token combinado
 * ----------------------------------
 * O caminho comum seria combinar uma senha com o Asaas e conferir no cabecalho.
 * Isso obriga a pessoa a inventar um texto e grava-lo em dois lugares, e, pior,
 * faz a liberacao depender do que veio escrito na chamada. Aqui o corpo da
 * chamada nao e acreditado em nada: ele serve so de aviso de que algo mudou.
 * A funcao pega o numero da cobranca, pergunta ao proprio Asaas, com a chave
 * da conta, qual e a situacao de verdade, e so entao mexe na validade.
 *
 * Quem quiser forjar uma confirmacao nao consegue: a resposta que vale e a do
 * Asaas, nao a de quem chamou. Numero de cobranca que nao existe, ou que
 * existe e nao esta paga, nao libera nada.
 *
 * Se ainda assim for gravado o segredo ASAAS_WEBHOOK_TOKEN, a conferencia do
 * cabecalho volta a valer, somada a confirmacao na origem.
 *
 * Eventos tratados:
 *   pagamento confirmado ou recebido -> estende a validade em 31 dias
 *   pagamento vencido                -> marca atraso, sem cortar o acesso
 *   pagamento estornado ou apagado   -> marca devolucao
 *   assinatura removida              -> marca cancelamento
 *
 * O corte de acesso por falta de pagamento continua sendo a regra de validade
 * da conta, que ja existe. Aqui nada e apagado.
 */

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TOKEN = Deno.env.get("ASAAS_WEBHOOK_TOKEN") || "";
const PILOTO_CARTAO = Deno.env.get("BF_OS010_VENDAS") === "cartao";
let CHAVE = Deno.env.get("ASAAS_CHAVE") || "";
let BASE = (Deno.env.get("ASAAS_BASE") || "https://api.asaas.com/v3").replace(/\/+$/, "");

const ok = (x: unknown, status = 200) =>
  new Response(JSON.stringify(x), { status, headers: { "Content-Type": "application/json" } });

async function asaas(caminho: string) {
  const r = await fetch(BASE + caminho, {
    redirect: "error",
    headers: { "access_token": CHAVE, "User-Agent": "BlackFlow" },
  });
  if (!r.ok) return null;
  return await r.json().catch(() => null);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok({ erro: "método não permitido" }, 405);

  const adm0 = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
  if (!CHAVE) {
    /* A chave pode estar gravada pelo painel, e não como segredo do projeto. */
    const { data } = await adm0.from("bs_config_pagamento").select("chave,base").eq("id", 1).maybeSingle();
    if (data?.chave) CHAVE = String(data.chave);
    if (data?.base) BASE = String(data.base).replace(/\/+$/, "");
  }
  if (!CHAVE) return ok({ erro: "recebedor sem a chave do prestador" }, 503);

  const tokenRecebido = req.headers.get("asaas-access-token") || "";
  let clinicaAutenticada: boolean | null = null;
  async function tokenClinicoConfere() {
    if (clinicaAutenticada !== null) return clinicaAutenticada;
    if (tokenRecebido.length < 32 || tokenRecebido.length > 255) return clinicaAutenticada = false;
    const { data: cfg, error } = await adm0.from("bf_cobranca_clinica_config")
      .select("webhook_token_sha").eq("id",1).maybeSingle();
    const esperado = cfg?.webhook_token_sha || "";
    if (error || !/^[a-f0-9]{64}$/.test(esperado)) return clinicaAutenticada = false;
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(tokenRecebido)));
    const got = Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
    let cmp=0; for(let i=0;i<64;i++) cmp|=got.charCodeAt(i)^esperado.charCodeAt(i);
    return clinicaAutenticada = cmp === 0;
  }
  // Preserva a autenticação legada; a clínica exige o novo token em qualquer hipótese.
  if (PILOTO_CARTAO && (TOKEN.length < 32 || TOKEN.length > 255)) return ok({erro:"Recebedor de cartão sem autenticação."},503);
  if (TOKEN && tokenRecebido !== TOKEN && !await tokenClinicoConfere()) {
    return ok({ erro: "não autorizado" }, 401);
  }

  let evento: Record<string, any>;
  try { evento = await req.json(); } catch { return ok({ erro: "corpo inválido" }, 400); }

  const tipo = String(evento.event || "");
  const avisado = evento.payment || evento.subscription || {};
  const adm = adm0;

  /* O corpo é só aviso. A verdade vem do Asaas. */
  let cobranca: Record<string, any> | null = null;
  if (avisado.id && String(avisado.id).startsWith("pay_")) {
    cobranca = await asaas("/payments/" + encodeURIComponent(String(avisado.id)));
  }
  const fonte = cobranca || avisado;
  const clinicaId = String(fonte.externalReference || avisado.externalReference || "");
  const situacao = String(fonte.status || "");

  // A referência do aviso nunca identifica uma clínica de Biomedicina ou Odontologia. Somente
  // leitura autenticada do pagamento e da assinatura pode autorizar acesso.
  const pareceClinica = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clinicaId);
  if (pareceClinica) {
    const { data: perfil, error: erroPerfil } = await adm.from("clinicas").select("segmento").eq("id", clinicaId).maybeSingle();
    if (erroPerfil) return ok({ erro: "Não foi possível verificar o segmento." }, 503);
    const segmento = planoClinico(perfil?.segmento);
    if (segmento) {
      if (!await tokenClinicoConfere()) return ok({ erro:"Notificação clínica não autenticada." },401);
      if (!cobranca || cobranca.externalReference !== clinicaId || cobranca.id !== avisado.id ||
        !idAsaas(cobranca.subscription, "sub") || !idAsaas(cobranca.customer, "cus")) {
        return ok({ recebido: true, liberado: false, motivo: "A origem da cobrança clínica não foi confirmada." });
      }
      const { data: vinculo, error: erroVinculo } = await adm.from("bs_assinaturas")
        .select("clinica_id,asaas_cliente,asaas_assinatura,plano,valor,forma").eq("clinica_id", clinicaId).maybeSingle();
      if (erroVinculo || !vinculo) return ok({ erro: "O vínculo de cobrança clínica ainda não foi confirmado." }, 503);
      const valor = PLANOS_CLINICOS[segmento].valor;
      if (vinculo.plano !== segmento || !igualValor(vinculo.valor, valor) ||
        !pagamentoConfere(cobranca, clinicaId, vinculo.asaas_cliente, vinculo.asaas_assinatura, valor, String(avisado.id))) {
        return ok({ recebido: true, liberado: false, motivo: "Pagamento, assinatura ou plano não correspondem ao cadastro." });
      }
      const ass = await asaas("/subscriptions/" + encodeURIComponent(vinculo.asaas_assinatura));
      if (!assinaturaConfere(ass, clinicaId, vinculo.asaas_cliente, valor, vinculo.asaas_assinatura)) {
        return ok({ recebido: true, liberado: false, motivo: "O prestador não confirmou o vínculo da assinatura." });
      }

      if (vinculo.forma === "pix" && (ass.billingType !== "PIX" || cobranca.billingType !== "PIX")) {
        return ok({ recebido: true, liberado: false, motivo: "Forma de cobrança clínica não confirmada." });
      }

      const eventosPagos = ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"];
      if (!eventosPagos.includes(tipo) || !pagamentoConfirmado(cobranca)) {
        const estados: Record<string, [string, string]> = {
          PAYMENT_OVERDUE: ["OVERDUE", "EM_ATRASO"],
          PAYMENT_REFUNDED: ["REFUNDED", "DEVOLVIDA"],
        };
        const estado = estados[tipo];
        if (estado && estado[0] === cobranca.status) {
          const { error } = await adm.from("bs_assinaturas").update({ status: estado[1], atualizado_em: new Date().toISOString() })
            .eq("clinica_id", clinicaId).eq("asaas_assinatura", vinculo.asaas_assinatura);
          if (error) return ok({ erro: "Não foi possível registrar o estado da assinatura." }, 503);
          return ok({ recebido: true, marcado: estado[1] });
        }
        return ok({ recebido: true, liberado: false });
      }
      const bruto = { conferido: { id: cobranca.id, status: cobranca.status, value: cobranca.value,
        externalReference: cobranca.externalReference, customer: cobranca.customer, subscription: cobranca.subscription } };
      try {
        const fim = await aplicarCicloClinico(adm, clinicaId, segmento, cobranca);
        if (!fim) return ok({ recebido: true, liberado: false, motivo: "O ciclo já venceu ou o segmento mudou." });
        const { error } = await adm.from("bs_assinaturas").update({ status: "PAGA", proximo_vencimento: fim, atualizado_em: new Date().toISOString() })
          .eq("clinica_id", clinicaId).eq("asaas_assinatura", vinculo.asaas_assinatura);
        if (error) throw error;
        const { error: registro } = await adm.from("bs_assinatura_eventos").insert({
          clinica_id: clinicaId, evento: tipo, cobranca: String(cobranca.id), valor, bruto, liberou: true,
        });
        if (registro) throw registro;
        return ok({ recebido: true, liberado: true, valido_ate: fim });
      } catch {
        return ok({ erro: "Não foi possível concluir a conferência da assinatura clínica." }, 503);
      }
    }
  }

  if (pareceClinica && ["PAYMENT_CONFIRMED","PAYMENT_RECEIVED","PAYMENT_RECEIVED_IN_CASH"].includes(tipo)) {
    const {data:registroPiloto,error:faltou}=await adm.from("bs_assinaturas")
      .select("os010_piloto_cartao").eq("clinica_id",clinicaId).maybeSingle();
    if (faltou && PILOTO_CARTAO) return ok({erro:"Não foi possível verificar o vínculo do piloto."},503);
    if (registroPiloto?.os010_piloto_cartao === true) {
      if (TOKEN.length < 32 || TOKEN.length > 255 || tokenRecebido !== TOKEN)
        return ok({erro:"notificação de cartão não autenticada"},401);
      if (!pareceClinica || !cobranca || cobranca.id !== avisado.id || cobranca.externalReference !== clinicaId ||
          cobranca.billingType !== "CREDIT_CARD" || !pagamentoConfirmado(cobranca) ||
          !idAsaas(cobranca.customer,"cus") || !idAsaas(cobranca.subscription,"sub")) {
        return ok({recebido:true,liberado:false,motivo:"pagamento em conferência"});
      }
      const {data:resultado,error}=await adm.rpc("bs_os010_confirmar_cartao", {
        p_clinica:clinicaId,p_cliente:cobranca.customer,p_assinatura:cobranca.subscription,
        p_cobranca:cobranca.id,p_valor:cobranca.value,p_vencimento:cobranca.originalDueDate || cobranca.dueDate
      });
      if (error || ["sem_vinculo","revisar"].includes(resultado?.estado)) return ok({erro:"Ciclo em conferência."},503);
      return ok({recebido:true,liberado:resultado?.estado === "aplicado",valido_ate:resultado?.valido_ate ?? null});
    }
  }

  await adm.from("bs_assinatura_eventos").insert({
    clinica_id: clinicaId || null,
    evento: tipo,
    cobranca: String(fonte.id || ""),
    valor: Number(fonte.value || 0),
    bruto: { aviso: evento, conferido: cobranca ? { id: fonte.id, status: situacao, value: fonte.value } : null },
  });

  if (!clinicaId) return ok({ recebido: true, aviso: "evento sem clínica identificada" });

  const pago = ["CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"].includes(situacao);
  const anunciaPagamento = ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_RECEIVED_IN_CASH"].includes(tipo);

  if (anunciaPagamento) {
    /* Só libera quando o próprio Asaas confirma a situação da cobrança. */
    if (!cobranca || !pago) {
      return ok({ recebido: true, liberado: false, motivo: "o prestador não confirmou o pagamento", situacao });
    }
    /* Cada cobranca estende a validade uma vez so. O Asaas reenvia aviso
       quando a resposta demora ou falha, e sem esta trava o mesmo pagamento
       daria dois meses de acesso. */
    const { data: jaLiberado } = await adm.from("bs_assinatura_eventos")
      .select("id").eq("cobranca", String(fonte.id)).eq("liberou", true).limit(1);
    if (jaLiberado && jaLiberado.length) {
      return ok({ recebido: true, liberado: false, motivo: "esta cobrança já havia sido liberada" });
    }
    const { data: c } = await adm.from("clinicas").select("valido_ate,plano").eq("id", clinicaId).maybeSingle();
    if (!c) return ok({ recebido: true, liberado: false, motivo: "clínica não encontrada" });
    const hoje = new Date();
    const atual = c.valido_ate ? new Date(c.valido_ate + "T00:00:00") : hoje;
    const partida = atual > hoje ? atual : hoje;
    const novo = new Date(partida.getTime() + 31 * 86400000).toISOString().slice(0, 10);
    const { data: a } = await adm.from("bs_assinaturas").select("plano").eq("clinica_id", clinicaId).maybeSingle();
    const { data: acessoAtualizado, error: falha } = await adm.from("clinicas").update({
      valido_ate: novo,
      plano: a?.plano || (c.plano === "teste" ? "completo" : c.plano),
    }).eq("id", clinicaId).eq("ativa", true).select("id").maybeSingle();
    if (falha) return ok({ erro: "Não foi possível concluir a conferência." }, 503);
    if (!acessoAtualizado) return ok({ recebido: true, liberado: false, motivo: "A clínica está suspensa ou indisponível." });
    await adm.from("bs_assinaturas").update({
      status: "PAGA", proximo_vencimento: novo, atualizado_em: new Date().toISOString(),
    }).eq("clinica_id", clinicaId);
    await adm.from("bs_assinatura_eventos").update({ liberou: true })
      .eq("clinica_id", clinicaId).eq("cobranca", String(fonte.id)).eq("evento", tipo);
    return ok({ recebido: true, liberado: true, valido_ate: novo });
  }

  const marca: Record<string, string> = {
    PAYMENT_OVERDUE: "EM_ATRASO",
    PAYMENT_REFUNDED: "DEVOLVIDA",
    PAYMENT_DELETED: "CANCELADA",
    SUBSCRIPTION_DELETED: "CANCELADA",
  };
  if (marca[tipo]) {
    await adm.from("bs_assinaturas").update({
      status: marca[tipo], atualizado_em: new Date().toISOString(),
    }).eq("clinica_id", clinicaId);
  }
  return ok({ recebido: true, marcado: marca[tipo] || null });
});
