import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { aplicarCicloClinico, assinaturaConfere, escolherAssinaturaClinica, idAsaas, igualValor, pagamentoConfirmado, pagamentoConfere, planoClinico } from "../_shared/bf-cobranca-clinica.ts";
import { catalogoAssinatura, definicaoPlano, planoParaNovaCobranca, planosElegiveis } from "../_shared/bf-catalogo-assinatura.ts";

/**
 * Assinatura do BlackFlow, fechada dentro do proprio sistema.
 *
 * Por que no servidor
 * -------------------
 * A chave da conta do Asaas nao pode ficar no aplicativo: quem abre o console
 * do navegador le tudo o que esta la. Entao o aplicativo fala com esta funcao,
 * e so esta funcao conhece a chave, guardada como segredo do projeto.
 *
 * O que entra e o que nao fica
 * ----------------------------
 * Os dados do cartao atravessam esta funcao uma unica vez, no caminho para o
 * Asaas, e nao sao gravados em lugar nenhum, nem no banco, nem no registro de
 * execucao. O que volta e fica guardado e apenas o numero da assinatura, a
 * bandeira e os quatro ultimos digitos, que servem para a pessoa reconhecer o
 * cartao na tela. O Asaas e quem guarda o cartao, sob a responsabilidade dele.
 *
 * Direito de arrependimento
 * -------------------------
 * O artigo 49 do Codigo de Defesa do Consumidor da sete dias para desistir de
 * compra feita fora do estabelecimento. A funcao aceita o cancelamento pela
 * acao "cancelar", sem passar por atendimento, e a tela avisa o prazo antes da
 * confirmacao.
 *
 * Sem a chave do Asaas, toda resposta volta com configurado:false, e a tela
 * continua oferecendo o caminho antigo. Nada cobra ninguem por engano.
 */

const h = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const responde = (x: unknown, status = 200) =>
  new Response(JSON.stringify(x), { status, headers: h });

const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/* A chave pode vir de duas fontes: do segredo do projeto, ou da tabela
   bs_config_pagamento, gravada pelo painel da BlackSolutions. A segunda existe
   para a configuracao inteira caber dentro do sistema, sem ninguem precisar
   abrir o painel do Supabase. A tabela e fechada por RLS: ninguem le por fora,
   so o servidor, com a chave de servico. */
let CHAVE = Deno.env.get("ASAAS_CHAVE") || "";
let BASE = (Deno.env.get("ASAAS_BASE") || "https://api.asaas.com/v3").replace(/\/+$/, "");
let lidoDoBanco = false;

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MODO_OS010 = Deno.env.get("BF_OS010_VENDAS") || "";
const PIX_CLINICO_QA = Deno.env.get("BF_OS010_PIX_CLINICO") === "homologacao";
const CLINICAS_PIX_QA = new Set((Deno.env.get("BF_OS010_PIX_CLINICAS_QA") || "").split(",").map((id) => id.trim().toLowerCase()).filter((id) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)));
const TOKEN_OS010 = Deno.env.get("ASAAS_WEBHOOK_TOKEN") || "";

function cpfValido(v: string) {
  if (!/^\d{11}$/.test(v) || /^(\d)\1{10}$/.test(v)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += +v[i] * (10 - i);
  let d = ((s * 10) % 11) % 10;
  if (d !== +v[9]) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += +v[i] * (11 - i);
  d = ((s * 10) % 11) % 10;
  return d === +v[10];
}
function cnpjValido(v: string) {
  if (!/^\d{14}$/.test(v) || /^(\d)\1{13}$/.test(v)) return false;
  const calc = (base: string, pesos: number[]) => {
    const s = base.split("").reduce((a, c, i) => a + +c * pesos[i], 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(v.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === +v[12] &&
    calc(v.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === +v[13];
}

async function carregarChave(adm: any) {
  if (CHAVE || lidoDoBanco) return;
  lidoDoBanco = true;
  const { data } = await adm.from("bs_config_pagamento").select("chave,base").eq("id", 1).maybeSingle();
  if (data?.chave) CHAVE = String(data.chave);
  if (data?.base) BASE = String(data.base).replace(/\/+$/, "");
}
function configurado() { return CHAVE.length > 20; }

// O valor vem da consulta canônica, não de texto no código ou no navegador.
function qrClinicoValido(q: { payload?: unknown; encodedImage?: unknown; expirationDate?: unknown }) {
  if (typeof q.payload !== "string" || !q.payload.startsWith("000201") ||
      q.payload.length > 1024 || !/6304[0-9a-f]{4}$/i.test(q.payload) ||
      typeof q.encodedImage !== "string" || !q.encodedImage.startsWith("iVBORw0KGgo") ||
      q.encodedImage.length > 2_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(q.encodedImage) ||
      typeof q.expirationDate !== "string") return false;
  const data = q.expirationDate.trim().replace(" ", "T");
  const iso = /(?:Z|[+-]\d\d:?\d\d)$/i.test(data) ? data : data + "-03:00";
  const fim = Date.parse(iso);
  if (!Number.isFinite(fim) || fim <= Date.now()) return false;
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(q.payload.slice(0,-4))) {
    crc ^= byte << 8;
    for(let bit=0;bit<8;bit++) crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
  }
  return crc.toString(16).padStart(4,"0").toUpperCase() === q.payload.slice(-4).toUpperCase();
}

async function asaas(caminho: string, metodo = "GET", corpo?: unknown) {
  const r = await fetch(BASE + caminho, {
    method: metodo,
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "access_token": CHAVE,
      "User-Agent": "BlackFlow",
    },
    body: metodo === "GET" || metodo === "DELETE" ? undefined : JSON.stringify(corpo ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = (j?.errors && j.errors[0] && j.errors[0].description) || j?.message || "o Asaas recusou a operação";
    throw new Error(String(e));
  }
  return j;
}

function amanha(dias = 0) {
  const d = new Date(Date.now() + dias * 86400000);
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST") return responde({ erro: "método não permitido" }, 405);

  let corpo: Record<string, unknown>;
  try { corpo = await req.json(); } catch { return responde({ erro: "corpo inválido" }, 400); }

  const acao = txt(corpo.acao);
  const autorizacao = req.headers.get("Authorization") || "";
  if (!autorizacao.startsWith("Bearer ")) return responde({ erro: "faça login primeiro" }, 401);

  /* Quem está chamando, e de qual clínica é administrador. */
  const comoUsuario = createClient(SB_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: autorizacao } },
  });
  const { data: u } = await comoUsuario.auth.getUser();
  if (!u?.user) return responde({ erro: "sessão expirada, entre de novo" }, 401);

  const adm = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
  await carregarChave(adm);
  const clinicaId = txt(corpo.clinica);
  if (!clinicaId) return responde({ erro: "clínica não informada" }, 400);

  const { data: membro } = await adm.from("membros")
    .select("papel").eq("clinica_id", clinicaId).eq("user_id", u.user.id).maybeSingle();
  if (!membro || membro.papel !== "admin") {
    return responde({ erro: "só o administrador da conta pode tratar da assinatura" }, 403);
  }

  const { data: clinica } = await adm.from("clinicas")
    .select("nome,plano,segmento,ativa,valido_ate,cpf_responsavel,cnpj,celular_responsavel,razao_social")
    .eq("id", clinicaId).maybeSingle();
  if (!clinica) return responde({ erro: "clínica não encontrada" }, 404);
  const segmentado = planoClinico(clinica.segmento);
  const cobraAgora = acao === "pix" || acao === "cartao";
  // A suspensão administrativa é independente de vencimento, teste e cancelamento.
  if (cobraAgora && clinica.ativa !== true) {
    return clinica.ativa === false
      ? responde({ erro: "A clínica está suspensa. Nenhuma cobrança foi iniciada.", codigo: "CLINICA_SUSPENSA" }, 403)
      : responde({ erro: "Não foi possível confirmar o estado da clínica. Nenhuma cobrança foi iniciada." }, 503);
  }
  const autorizado = cobraAgora ? planoParaNovaCobranca(clinica.segmento, corpo.plano, clinica.plano) : null;
  if (cobraAgora && !autorizado) {
    return responde({ erro: "O plano solicitado não corresponde ao segmento da clínica. Nenhuma cobrança foi iniciada." }, 400);
  }

  const pilotoCartao = MODO_OS010 === "cartao" && !segmentado;
  const validarVinculoPix = acao === "pix";
  const foraDoLote = MODO_OS010 !== "" && MODO_OS010 !== "cartao";
  const cartaoPilotoPronto = pilotoCartao && TOKEN_OS010.length >= 32 && TOKEN_OS010.length <= 255 && configurado();
  if (cobraAgora && (foraDoLote || (pilotoCartao && (!cartaoPilotoPronto || acao === "pix")))) {
    return responde({ erro: "Esta forma não está disponível neste momento. Nenhuma cobrança foi iniciada." }, 503);
  }

  let cartaoClinico = false;
  let pixClinico = false;
  if (segmentado && clinica.ativa === true && ["estado","cartao","pix"].includes(acao)) {
    const { data: acesso, error } = await adm.from("bf_cobranca_clinica_config")
      .select("checkout_cartao,webhook_token_sha").eq("id",1).maybeSingle();
    const webhookClinico = !error && /^[a-f0-9]{64}$/.test(acesso?.webhook_token_sha || "") && configurado();
    cartaoClinico = webhookClinico && acesso?.checkout_cartao === true;
    // Só permite testes em clínicas sintéticas cadastradas no servidor.
    // Nem o cliente nem o site podem ligar Pix em produção.
    pixClinico = webhookClinico && PIX_CLINICO_QA && MODO_OS010 === "" &&
      BASE === "https://api-sandbox.asaas.com/v3" && CHAVE.startsWith("$aact_hmlg_") &&
      CLINICAS_PIX_QA.has(clinicaId.toLowerCase());
  }
  if (segmentado && ((acao === "pix" && !pixClinico) || (acao === "cartao" && !cartaoClinico))) {
    return responde({ erro: acao === "pix" ? "Pix não está habilitado nesta conta. Nenhuma cobrança foi iniciada." :
      "A contratação deste plano ainda não está habilitada. Não foi iniciada nenhuma cobrança." },503);
  }

  let { data: assinatura } = await adm.from("bs_assinaturas")
    .select("*").eq("clinica_id", clinicaId).maybeSingle();

  // O catálogo é para novas contratações, não para trocar plano sob um vínculo
  // existente. O suporte já é o caminho de migração de um contrato em aberto.
  const outraContratacao = () => autorizado && assinatura?.asaas_assinatura &&
    assinatura.plano !== autorizado && !["CANCELADA", "DEVOLVIDA"].includes(assinatura.status);
  const erroTroca = () => responde({ erro: "Já existe um vínculo de outro plano. Confirme a mudança com o suporte. Nenhuma cobrança foi iniciada." }, 409);
  if (outraContratacao()) return erroTroca();

  if (acao === "estado") {
    return responde({
      ok: true, configurado: configurado(),
      planos: catalogoAssinatura(clinica.segmento),
      ...(foraDoLote || clinica.ativa !== true ? { checkoutHabilitado:false, formas:[] } :
        pilotoCartao ? { checkoutHabilitado:cartaoPilotoPronto, formas:cartaoPilotoPronto ? ["cartao"] : [] } :
        segmentado ? { checkoutHabilitado: cartaoClinico || pixClinico, formas: [...(cartaoClinico ? ["cartao"] : []), ...(pixClinico ? ["pix"] : [])] } : {}),
      assinatura: assinatura
        ? {
          status: assinatura.status, plano: assinatura.plano, valor: assinatura.valor,
          forma: assinatura.forma, cartao: assinatura.cartao_mascara,
          proxima: assinatura.proximo_vencimento, criada_em: assinatura.criado_em,
        }
        : null,
      clinica: { nome: clinica.nome, plano: clinica.plano, valido_ate: clinica.valido_ate },
    });
  }

  if (!configurado()) {
    return responde({
      ok: false, configurado: false,
      erro: "A cobrança dentro do sistema ainda não foi ligada. Falta gravar a chave da conta do Asaas nos segredos do projeto.",
    }, 503);
  }

  let reserva: string | null = null;
  let criacaoIncerta = false;
  // A reserva dura além da janela de execução do Edge e é renovada antes de
  // qualquer criação. Um timeout do prestador não prova que nada foi criado.
  async function criarNoPrestador(caminho: string, dados: unknown) {
    if (segmentado || pilotoCartao) {
      if (!reserva) throw new Error("Não foi possível reservar a cobrança.");
      const { data, error } = pilotoCartao
        ? await adm.rpc("bs_os010_checkout_prorrogar", {p_clinica:clinicaId,p_token:reserva})
        : await adm.rpc("bf_cobranca_clinica_prorrogar", { p_clinica: clinicaId, p_token: reserva, p_segmento: segmentado });
      if (error || data !== true) throw new Error("A reserva da cobrança expirou. Não foi feita nova cobrança.");
      if (segmentado) {
        const { data: atual, error: indisponivel } = await adm.from("clinicas").select("id")
          .eq("id", clinicaId).eq("segmento", segmentado).eq("ativa", true).maybeSingle();
        if (indisponivel || !atual) throw new Error("Não foi possível confirmar que a clínica permanece ativa. Nenhuma nova operação foi iniciada no prestador.");
      }
      criacaoIncerta = true;
    }
    return asaas(caminho, "POST", dados);
  }
  if ((segmentado || pilotoCartao) && cobraAgora) {
    try {
      const { data, error } = await adm.rpc(pilotoCartao ? "bs_os010_checkout_reservar" : "bf_cobranca_clinica_reservar", { p_clinica: clinicaId });
      if (error) return responde({ erro: "Não foi possível reservar a cobrança. Nenhuma cobrança foi iniciada." }, 503);
      if (!data) return responde({ erro: "Já há uma cobrança em conferência. Não tente pagar novamente; aguarde ou fale com o suporte." }, 409);
      reserva = String(data);
    } catch {
      return responde({ erro: "Não foi possível reservar a cobrança. Nenhuma cobrança foi iniciada." }, 503);
    }
  }

  /* ---------- Cliente no Asaas, um por clínica ---------- */
  async function clienteAsaas(dados: Record<string, unknown>) {
    if (assinatura?.asaas_cliente) return String(assinatura.asaas_cliente);
    const doc = dig(dados.documento) || dig(clinica.cnpj) || dig(clinica.cpf_responsavel);
    if (!(cpfValido(doc) || cnpjValido(doc))) {
      throw new Error("Informe um CPF ou CNPJ válido para emitir a cobrança.");
    }
    const achado = await asaas("/customers?cpfCnpj=" + doc);
    if (achado?.data?.length) {
      if ((segmentado || pilotoCartao || validarVinculoPix) && (achado.hasMore || achado.data.length !== 1 || !idAsaas(achado.data[0].id, "cus"))) {
        throw new Error("Há mais de um cadastro para esse documento. Fale com o suporte antes de pagar.");
      }
      return String(achado.data[0].id);
    }
    const novo = await criarNoPrestador("/customers", {
      name: txt(dados.nome) || clinica.razao_social || clinica.nome,
      cpfCnpj: doc,
      email: u!.user!.email,
      mobilePhone: dig(dados.celular) || dig(clinica.celular_responsavel) || undefined,
      postalCode: dig(dados.cep) || undefined,
      addressNumber: txt(dados.numero) || undefined,
      externalReference: clinicaId,
      notificationDisabled: false,
    });
    return String(novo.id);
  }

  /* Guarda contra cobranca dobrada.
     A conta do Asaas ja tem assinaturas criadas por link de pagamento, de
     antes desta tela existir. Se a pessoa clicar em assinar aqui, uma segunda
     assinatura nasceria para o mesmo cliente, e ela pagaria duas vezes todo
     mes sem perceber. Entao, antes de criar qualquer coisa, procuramos uma
     assinatura ativa do mesmo cliente. Havendo, ela e reaproveitada: no Pix,
     devolvemos a cobranca em aberto que ja existe; no cartao, avisamos em vez
     de criar outra. */
  async function assinaturaAtivaDe(cliente: string) {
    const r = await asaas("/subscriptions?customer=" + encodeURIComponent(cliente) + "&status=ACTIVE");
    const lista = (r?.data || []) as Record<string, unknown>[];
    if (segmentado || pilotoCartao || validarVinculoPix) {
      if (!r || !Array.isArray(r.data)) throw new Error("Não foi possível conferir as assinaturas existentes.");
      const exata = escolherAssinaturaClinica(lista, r.hasMore === true, clinicaId, cliente, P.valor);
      if (assinatura?.asaas_assinatura && (!exata || exata.id !== assinatura.asaas_assinatura) &&
        !(assinatura.status === "CANCELADA" && assinatura.cancelado_em && !exata)) {
        throw new Error("O cadastro já está vinculado a outra assinatura. Fale com o suporte.");
      }
      return exata;
    }
    if (!lista.length) return null;
    /* A da propria clinica vem primeiro; qualquer outra ativa tambem conta. */
    return lista.find((x) => String(x.externalReference || "") === clinicaId) || lista[0];
  }

  async function gravar(campos: Record<string, unknown>) {
    const { error } = await adm.from("bs_assinaturas").upsert({
      clinica_id: clinicaId, atualizado_em: new Date().toISOString(), ...campos,
    }, { onConflict: "clinica_id" });
    if ((segmentado || pilotoCartao || validarVinculoPix) && error) throw new Error("Não foi possível vincular a assinatura à clínica. Não tente pagar novamente antes de falar com o suporte.");
    if ((segmentado || pilotoCartao) && campos.asaas_assinatura && campos.asaas_cliente) criacaoIncerta = false;
  }

  // Consulta e histórico usam o vínculo cadastrado, nunca uma nova escolha do cliente.
  const plano = autorizado || segmentado || assinatura?.plano || txt(clinica.plano) || "completo";
  const P = definicaoPlano(plano) || definicaoPlano("completo")!;

  async function assinaturaVinculada() {
    if (!segmentado || assinatura?.plano !== segmentado || !igualValor(assinatura.valor, P.valor) ||
      !idAsaas(assinatura.asaas_cliente, "cus") || !idAsaas(assinatura.asaas_assinatura, "sub")) {
      throw new Error("O vínculo desta assinatura com a clínica não pôde ser confirmado.");
    }
    const reg = await asaas("/subscriptions/" + encodeURIComponent(assinatura.asaas_assinatura));
    if (!assinaturaConfere(reg, clinicaId, assinatura.asaas_cliente, P.valor, assinatura.asaas_assinatura)) {
      throw new Error("A assinatura não corresponde a esta clínica e plano.");
    }
    return reg;
  }
  async function pagamentoCanonico(id: unknown, cliente: string, idAssinatura: string) {
    if (!idAsaas(id, "pay")) throw new Error("O prestador não informou uma cobrança vinculada.");
    const reg = await asaas("/payments/" + encodeURIComponent(id));
    if (!pagamentoConfere(reg, clinicaId, cliente, idAssinatura, P.valor, id)) {
      throw new Error("A cobrança não corresponde a esta clínica, assinatura e plano.");
    }
    return reg;
  }
  function conferirAssinaturaNova(reg: any, cliente: string) {
    if ((segmentado || pilotoCartao || validarVinculoPix) && !assinaturaConfere(reg, clinicaId, cliente, P.valor)) {
      throw new Error("A assinatura gerada não corresponde a esta clínica. Não pague novamente antes de falar com o suporte.");
    }
  }
  try {
    if (reserva) {
      // Leia depois de obter a reserva; outra requisição pode ter acabado de
      // gravar o vínculo enquanto esta aguardava.
      const { data, error } = await adm.from("bs_assinaturas").select("*").eq("clinica_id", clinicaId).maybeSingle();
      if (error) return responde({ erro: "Não foi possível conferir a assinatura. Nenhuma cobrança foi iniciada." }, 503);
      assinatura = data;
      if (outraContratacao()) return erroTroca();
    }
    /* ---------- Pix ---------- */
    if (acao === "pix") {
      const cliente = await clienteAsaas(corpo);
      const jaTem = await assinaturaAtivaDe(cliente);
      const assin = jaTem || await criarNoPrestador("/subscriptions", {
        customer: cliente,
        billingType: "PIX",
        value: P.valor,
        nextDueDate: amanha(0),
        cycle: "MONTHLY",
        description: "BlackFlow " + P.nome + " · " + clinica.nome,
        externalReference: clinicaId,
      });
      conferirAssinaturaNova(assin, cliente);
      if ((segmentado || validarVinculoPix) && jaTem && jaTem.billingType !== "PIX") {
        return responde({ erro: "A assinatura desta clínica já usa outra forma de pagamento." }, 409);
      }
      const pagamentos = await asaas("/subscriptions/" + assin.id + "/payments");
      let pg = pagamentos?.data?.[0];
      if (validarVinculoPix) {
        const abertas = Array.isArray(pagamentos?.data)
          ? pagamentos.data.filter((x: Record<string, unknown>) => ["PENDING", "OVERDUE"].includes(String(x.status))) : [];
        if (pagamentos?.hasMore || abertas.length !== 1) {
          return responde({ erro: "Não foi possível identificar uma única cobrança aberta. Confira a assinatura antes de pagar." }, 409);
        }
        pg = await pagamentoCanonico(abertas[0].id, cliente, String(assin.id));
        const tiposPix = segmentado ? ["PIX"] : ["PIX", "BOLETO"];
        if (!["PENDING", "OVERDUE"].includes(String(pg.status)) || !tiposPix.includes(String(pg.billingType))) {
          return responde({ erro: "O prestador não confirmou uma cobrança em aberto compatível com Pix." }, 409);
        }
      }
      if (!pg) throw new Error("o Asaas não gerou a cobrança");
      let qr: { payload?: unknown; encodedImage?: unknown; expirationDate?: unknown };
      try {
        qr = await asaas("/payments/" + pg.id + "/pixQrCode");
      } catch {
        return responde({ erro: "O Asaas ainda não disponibilizou o QR Pix. Confira a ativação do Pix ou escolha cartão. Nenhum QR foi exibido.", codigo: "PIX_QR_INDISPONIVEL" }, 503);
      }
      if (typeof qr?.payload !== "string" || !qr.payload.trim() ||
          typeof qr?.encodedImage !== "string" || !qr.encodedImage.trim() || (segmentado && !qrClinicoValido(qr))) {
        return responde({ erro: "O Asaas ainda não disponibilizou o QR Pix. Confira a ativação do Pix ou escolha cartão. Nenhum QR foi exibido.", codigo: "PIX_QR_INDISPONIVEL" }, 503);
      }
      await gravar({
        asaas_cliente: cliente, asaas_assinatura: assin.id, asaas_cobranca: pg.id,
        plano, valor: P.valor, forma: "pix", status: pg.status || "PENDING",
        ...(segmentado && !jaTem ? { cancelado_em: null } : {}),
        proximo_vencimento: pg.dueDate || amanha(0), criado_em: assinatura?.criado_em || new Date().toISOString(),
      });
      return responde({
        ok: true, configurado: true, forma: "pix", reaproveitada: !!jaTem,
        cobranca: pg.id, valor: Number(assin.value || P.valor), plano: P.nome,
        copia_e_cola: qr.payload, imagem: qr.encodedImage,
        expira_em: typeof qr.expirationDate === "string" ? qr.expirationDate : "",
      });
    }

    /* ---------- Cartão de crédito ---------- */
    if (acao === "cartao") {
      if (pilotoCartao && !["agenda","barbearia","completo","podologia"].includes(plano))
        return responde({erro:"Plano não disponível para esta contratação."},400);
      const c = (corpo.cartao || {}) as Record<string, unknown>;
      const numero = dig(c.numero);
      const mes = dig(c.mes).padStart(2, "0");
      const ano = dig(c.ano).length === 2 ? "20" + dig(c.ano) : dig(c.ano);
      const ccv = dig(c.ccv);
      const doc = dig(corpo.documento) || dig(clinica.cnpj) || dig(clinica.cpf_responsavel);

      if (numero.length < 13 || numero.length > 19) return responde({ erro: "Confira o número do cartão." }, 400);
      if (+mes < 1 || +mes > 12) return responde({ erro: "Confira o mês de validade." }, 400);
      if (ano.length !== 4) return responde({ erro: "Confira o ano de validade." }, 400);
      if (ccv.length < 3) return responde({ erro: "Confira o código de segurança." }, 400);
      if (!txt(c.titular)) return responde({ erro: "Informe o nome impresso no cartão." }, 400);
      if (!(cpfValido(doc) || cnpjValido(doc))) return responde({ erro: "Informe um CPF ou CNPJ válido do titular." }, 400);
      if (!dig(corpo.cep)) return responde({ erro: "Informe o CEP do titular." }, 400);
      if (!txt(corpo.numero)) return responde({ erro: "Informe o número do endereço do titular." }, 400);

      const cliente = await clienteAsaas(corpo);
      const jaTem = await assinaturaAtivaDe(cliente);
      if ((segmentado || pilotoCartao) && jaTem) {
        return responde({ erro: "Esta clínica já tem uma assinatura ativa. Nenhuma cobrança nova foi criada." }, 409);
      }
      if (jaTem && !corpo.forcar) {
        await gravar({
          asaas_cliente: cliente, asaas_assinatura: String(jaTem.id), plano,
          valor: Number(jaTem.value || P.valor), forma: "cartao", status: "ACTIVE",
          proximo_vencimento: String(jaTem.nextDueDate || ""),
          criado_em: assinatura?.criado_em || new Date().toISOString(),
        });
        return responde({
          ok: true, configurado: true, forma: "cartao", reaproveitada: true, pago: true,
          assinatura: String(jaTem.id), proxima: jaTem.nextDueDate || null,
          aviso: "Já existe uma assinatura ativa neste CPF ou CNPJ, no valor de R$ " +
            String(jaTem.value).replace(".", ",") + ", com próxima cobrança em " +
            String(jaTem.nextDueDate || "") + ". Nenhuma cobrança nova foi criada.",
        });
      }
      if (pilotoCartao) {
        // Registra o teste de vínculo antes de criar no prestador. Se o aviso
        // vier antes do ID da assinatura, exige retorno posterior e não libera.
        criacaoIncerta = true;
        await gravar({
          asaas_cliente:cliente, plano, valor:P.valor, forma:"cartao", status:"PENDENTE",
          cancelado_em:null, os010_piloto_cartao:true,
        });
      }
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

      const assin = await criarNoPrestador("/subscriptions", {
        customer: cliente,
        billingType: "CREDIT_CARD",
        value: P.valor,
        nextDueDate: (segmentado || pilotoCartao) ? amanha(0) : txt(corpo.primeiro_vencimento) || amanha(0),
        cycle: "MONTHLY",
        description: "BlackFlow " + P.nome + " · " + clinica.nome,
        externalReference: clinicaId,
        creditCard: {
          holderName: txt(c.titular),
          number: numero,
          expiryMonth: mes,
          expiryYear: ano,
          ccv: ccv,
        },
        creditCardHolderInfo: {
          name: txt(c.titular),
          email: u!.user!.email,
          cpfCnpj: doc,
          postalCode: dig(corpo.cep),
          addressNumber: txt(corpo.numero),
          addressComplement: txt(corpo.complemento) || null,
          phone: dig(corpo.celular) || dig(clinica.celular_responsavel) || undefined,
          mobilePhone: dig(corpo.celular) || dig(clinica.celular_responsavel) || undefined,
        },
        remoteIp: ip,
      });

      conferirAssinaturaNova(assin, cliente);
      const bandeira = txt(assin?.creditCard?.creditCardBrand);
      const ultimos = dig(assin?.creditCard?.creditCardNumber).slice(-4);
      await gravar({
        asaas_cliente: cliente, asaas_assinatura: assin.id,
        plano, valor: P.valor, forma: "cartao", status: assin.status || "ACTIVE",
        ...((segmentado || pilotoCartao) ? { cancelado_em: null } : {}),
        ...(pilotoCartao ? { os010_piloto_cartao:true } : {}),
        cartao_mascara: (bandeira ? bandeira + " " : "") + (ultimos ? "•••• " + ultimos : ""),
        proximo_vencimento: assin.nextDueDate || amanha(0),
        criado_em: assinatura?.criado_em || new Date().toISOString(),
      });

      /* A primeira cobrança do ciclo diz se o cartão passou. */
      const pagamentos = await asaas("/subscriptions/" + assin.id + "/payments");
      let pg = pagamentos?.data?.[0];
      if (pilotoCartao && (!Array.isArray(pagamentos?.data) || pagamentos.hasMore === true || pagamentos.data.length > 1)) {
        return responde({erro:"O prestador ainda não confirmou uma única cobrança. Não tente pagar novamente."},503);
      }
      if ((segmentado || pilotoCartao) && pg) pg = await pagamentoCanonico(pg.id, cliente, String(assin.id));
      let pago = pg && ((segmentado || pilotoCartao) ? pagamentoConfirmado(pg) : ["CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"].includes(String(pg.status)));
      if (segmentado && pg) {
        await gravar({ asaas_cobranca: pg.id, status: pg.status });
        if (pago) pago = !!await aplicarCicloClinico(adm, clinicaId, segmentado, pg);
      }
      if (pilotoCartao && pg) {
        await gravar({ asaas_cobranca:pg.id, status:pg.status });
        if (pago && pg.billingType === "CREDIT_CARD") {
          const {data:resultado,error}=await adm.rpc("bs_os010_confirmar_cartao", {
            p_clinica:clinicaId, p_cliente:cliente, p_assinatura:assin.id, p_cobranca:pg.id,
            p_valor:pg.value, p_vencimento:pg.originalDueDate || pg.dueDate
          });
          if(error) return responde({erro:"Pagamento em conferência. Não tente pagar novamente."},503);
          pago = ["aplicado","ja_aplicado"].includes(resultado?.estado);
        } else pago=false;
      }
      if (pago && !segmentado && !pilotoCartao) {
        const { data: atual, error } = await adm.from("clinicas").update({
          plano,
          valido_ate: new Date(Date.now() + 31 * 86400000).toISOString().slice(0, 10),
        }).eq("id", clinicaId).eq("ativa", true).select("id").maybeSingle();
        if (error) return responde({ erro: "Pagamento em conferência. Não tente pagar novamente." }, 503);
        pago = !!atual;
      }
      return responde({
        ok: true, configurado: true, forma: "cartao",
        assinatura: assin.id, status: pg?.status || assin.status, pago: !!pago,
        cartao: (bandeira ? bandeira + " " : "") + (ultimos ? "•••• " + ultimos : ""),
        proxima: assin.nextDueDate || null,
      });
    }

    /* ---------- Conferir se o Pix caiu ---------- */
    if (acao === "conferir") {
      if (!assinatura?.asaas_cobranca) return responde({ ok: true, pago: false, status: "sem cobrança" });
      if (segmentado) {
        const vinculada = await assinaturaVinculada();
        const pg = await pagamentoCanonico(assinatura.asaas_cobranca, assinatura.asaas_cliente, assinatura.asaas_assinatura);
        if (assinatura.forma === "pix" && (vinculada.billingType !== "PIX" || pg.billingType !== "PIX")) {
          return responde({ ok: true, pago: false, status: "forma não confirmada" });
        }
        const fim = pagamentoConfirmado(pg) ? await aplicarCicloClinico(adm, clinicaId, segmentado, pg) : null;
        await gravar({ status: pg.status });
        return responde({ ok: true, pago: !!fim, status: pg.status });
      }
      if (assinatura.os010_piloto_cartao) {
        const planoVinculado = assinatura.plano;
        const valorVinculado = assinatura.valor;
        // A transação decide se é primeiro ciclo (catálogo) ou renovação do
        // mesmo vínculo (valor conciliado). Não há reajuste pelo checkout.
        if (!planosElegiveis(clinica.segmento).includes(planoVinculado) ||
            typeof valorVinculado !== "number" || !Number.isFinite(valorVinculado) || valorVinculado <= 0 ||
            assinatura.forma !== "cartao" ||
            !idAsaas(assinatura.asaas_assinatura, "sub") || !idAsaas(assinatura.asaas_cliente, "cus") ||
            !idAsaas(assinatura.asaas_cobranca, "pay")) {
          return responde({ok:true,pago:false,status:"vínculo em conferência"});
        }
        const canon = await asaas("/payments/" + encodeURIComponent(assinatura.asaas_cobranca));
        if (!pagamentoConfere(canon, clinicaId, assinatura.asaas_cliente, assinatura.asaas_assinatura, valorVinculado, assinatura.asaas_cobranca) ||
            canon.billingType !== "CREDIT_CARD" || !pagamentoConfirmado(canon)) {
          return responde({ok:true,pago:false,status:"pagamento não confirmado"});
        }
        const {data:resultado,error}=await adm.rpc("bs_os010_confirmar_cartao", {
          p_clinica:clinicaId,p_cliente:canon.customer,p_assinatura:canon.subscription,p_cobranca:canon.id,
          p_valor:canon.value,p_vencimento:canon.originalDueDate || canon.dueDate
        });
        if(error) return responde({erro:"Pagamento em conferência. Não tente pagar novamente."},503);
        return responde({ok:true,pago:["aplicado","ja_aplicado"].includes(resultado?.estado),status:canon.status});
      }
      const pg = await asaas("/payments/" + assinatura.asaas_cobranca);
      let pago = ["CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"].includes(String(pg.status));
      await gravar({ status: pg.status });
      if (pago) {
        const { data: atual, error } = await adm.from("clinicas").update({
          plano: assinatura.plano || plano,
          valido_ate: new Date(Date.now() + 31 * 86400000).toISOString().slice(0, 10),
        }).eq("id", clinicaId).eq("ativa", true).select("id").maybeSingle();
        if (error) return responde({ erro: "Pagamento em conferência. Não tente pagar novamente." }, 503);
        pago = !!atual;
      }
      return responde({ ok: true, pago, status: pg.status });
    }

    /* ---------- Histórico de cobranças, para a tela do assinante ---------- */
    if (acao === "historico") {
      if (!assinatura?.asaas_assinatura) return responde({ ok: true, cobrancas: [] });
      if (segmentado) await assinaturaVinculada();
      const r = await asaas("/subscriptions/" + assinatura.asaas_assinatura + "/payments");
      const cobrancas = ((r?.data || []) as Record<string, unknown>[]).filter(p => !segmentado ||
        pagamentoConfere(p, clinicaId, assinatura.asaas_cliente, assinatura.asaas_assinatura, P.valor)).map((p) => ({
        id: p.id, valor: p.value, status: p.status, forma: p.billingType,
        vencimento: p.dueDate, pago: p.paymentDate || p.clientPaymentDate || null,
        descricao: p.description || "",
      }));
      return responde({ ok: true, cobrancas });
    }

    /* ---------- Cancelamento, inclusive o arrependimento de sete dias ---------- */
    if (acao === "cancelar") {
      if (!assinatura?.asaas_assinatura) return responde({ ok: true, cancelada: true });
      if (segmentado) await assinaturaVinculada();
      if (assinatura.os010_piloto_cartao && assinatura.status === "CANCELADA" && assinatura.cancelado_em)
        return responde({ok:true,cancelada:true,aviso:"A renovação já está cancelada. A devolução, quando cabível, é verificada separadamente."});
      if (assinatura.os010_piloto_cartao) {
        const id = assinatura.asaas_assinatura;
        if (!idAsaas(id, "sub") || !idAsaas(assinatura.asaas_cliente, "cus"))
          return responde({erro:"Vínculo de cancelamento em conferência."},409);
        const atual = await asaas("/subscriptions/" + encodeURIComponent(id));
        if (!assinaturaConfere(atual, clinicaId, assinatura.asaas_cliente, assinatura.valor, id))
          return responde({erro:"O prestador não confirmou o vínculo de cancelamento."},409);
      }
      await asaas("/subscriptions/" + encodeURIComponent(assinatura.asaas_assinatura), "DELETE");
      await gravar({ status: "CANCELADA", cancelado_em: new Date().toISOString() });
      return responde({
        ok: true, cancelada: true,
        aviso: assinatura.os010_piloto_cartao
          ? "Renovação cancelada. A devolução, quando cabível, é verificada separadamente."
          : "Assinatura cancelada. Dentro de sete dias da contratação, o valor já pago é devolvido na forma do artigo 49 do Código de Defesa do Consumidor.",
      });
    }

    return responde({ erro: "ação desconhecida" }, 400);
  } catch (e) {
    if (criacaoIncerta) {
      return responde({ ok: false, erro: "O prestador ainda não confirmou a criação. Não tente pagar novamente antes de verificar com o suporte." }, 502);
    }
    return responde({ ok: false, erro: String((e as Error).message || e) }, 502);
  } finally {
    if (reserva && !criacaoIncerta) {
      // Em caso de falha na liberação preserve a reserva; ela expira sozinha.
      try { await adm.rpc("bf_cobranca_clinica_liberar", { p_clinica: clinicaId, p_token: reserva }); } catch { /* expira */ }
    }
  }
});
