import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { aplicarCicloClinico, aplicarCicloPixClinico, assinaturaConfere, escolherAssinaturaClinica, idAsaas, igualValor, limiteDoCiclo, pagamentoConfirmado, pagamentoConfere, planoClinico, PLANOS_CLINICOS } from "../_shared/bf-cobranca-clinica.ts";

import { aplicarCicloOrdinario, assinaturaOrdinaria, donoOrdinario, pagamentoOrdinario, planoOrdinario, PLANOS_ORDINARIOS, referenciaOrdinaria } from "../_shared/bf-cobranca-ordinaria.ts";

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

const mesValidadeBrasil = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit",
});
function cartaoVencido(mes: string, ano: string, agora = new Date()) {
  const partes = mesValidadeBrasil.formatToParts(agora);
  const anoAtual = Number(partes.find(p => p.type === "year")?.value);
  const mesAtual = Number(partes.find(p => p.type === "month")?.value);
  return Number(ano) < anoAtual || (Number(ano) === anoAtual && Number(mes) < mesAtual);
}


/* A chave pode vir de duas fontes: do segredo do projeto, ou da tabela
   bs_config_pagamento, gravada pelo painel da BlackSolutions. A segunda existe
   para a configuracao inteira caber dentro do sistema, sem ninguem precisar
   abrir o painel do Supabase. A tabela e fechada por RLS: ninguem le por fora,
   so o servidor, com a chave de servico. */
let CHAVE = Deno.env.get("ASAAS_CHAVE") || "";
const ASAAS_AMBIENTE = Deno.env.get("ASAAS_AMBIENTE");
function baseAsaas(valor: unknown): string | null {
  // Não deduza o ambiente a partir da própria URL nem use produção como padrão.
  const esperada = ASAAS_AMBIENTE === "sandbox" ? "https://api-sandbox.asaas.com/v3"
    : ASAAS_AMBIENTE === "producao" ? "https://api.asaas.com/v3" : null;
  if (!esperada || typeof valor !== "string") return null;
  const limpa = valor.endsWith("/") ? valor.slice(0, -1) : valor;
  return limpa === esperada ? esperada : null;
}
let BASE = baseAsaas(Deno.env.get("ASAAS_BASE"));
let lidoDoBanco = false;

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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
  CHAVE = data?.chave ? String(data.chave) : "";
  BASE = baseAsaas(data?.base);
}
function configurado() { return CHAVE.length > 20 && BASE !== null; }

async function asaas(caminho: string, metodo = "GET", corpo?: unknown) {
  const aviso = "Não foi possível concluir a operação no Asaas. Confira o estado da assinatura antes de tentar novamente.";
  if (!BASE) throw new Error(aviso);
  let r: Response;
  try {
    r = await fetch(BASE + caminho, {
      method: metodo,
      signal: AbortSignal.timeout(metodo === "POST" && caminho === "/subscriptions" && (corpo as { billingType?: string } | undefined)?.billingType === "CREDIT_CARD" ? 75000 : 20000),
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "access_token": CHAVE,
        "User-Agent": "BlackFlow",
      },
      body: metodo === "GET" || metodo === "DELETE" ? undefined : JSON.stringify(corpo ?? {}),
    });
  } catch {
    // Não repasse mensagens geradas pela rede ou pelo cliente HTTP.
    throw new Error(aviso);
  }
  // Descrições externas podem ecoar dados recebidos; não leia o corpo do erro.
  if (!r.ok) throw new Error(aviso);
  return r.json().catch(() => ({}));
}

/* Preços por módulo. A tela mostra o valor, o servidor é quem decide. */
const PLANOS: Record<string, { nome: string; valor: number }> = { ...PLANOS_ORDINARIOS, ...PLANOS_CLINICOS };
const checkoutOrdinarioOk = () => Deno.env.get("ASAAS_CHECKOUT_ORDINARIO_HOMOLOGADO") === "true";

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
    .select("nome,plano,segmento,valido_ate,cpf_responsavel,cnpj,celular_responsavel,razao_social")
    .eq("id", clinicaId).maybeSingle();
  if (!clinica) return responde({ erro: "clínica não encontrada" }, 404);
  const segmentado = planoClinico(clinica.segmento);
  const pedido = txt(corpo.plano);
  if ((segmentado && pedido && pedido !== segmentado) || (!segmentado && planoClinico(pedido))) {
    return responde({ erro: "O plano solicitado não corresponde ao segmento da clínica." }, 400);
  }

  let cartaoClinico = false;
  let pixClinico = false;
  if (segmentado && ["estado","cartao","pix"].includes(acao)) {
    const { data: acesso, error } = await adm.from("bf_cobranca_clinica_config")
      .select("checkout_cartao,webhook_token_sha").eq("id",1).maybeSingle();
    const webhookPronto = !error && /^[a-f0-9]{64}$/.test(acesso?.webhook_token_sha || "") && configurado();
    cartaoClinico = webhookPronto && acesso?.checkout_cartao === true;
    pixClinico = webhookPronto && Deno.env.get("ASAAS_PIX_CLINICO_HOMOLOGADO") === "true";
  }
  if (segmentado && ((acao === "pix" && !pixClinico) || (acao === "cartao" && !cartaoClinico))) {
    return responde({ erro: acao === "pix" ? "O Pix deste plano ainda está em homologação. Nenhuma cobrança foi iniciada." :
      "A contratação deste plano ainda não está habilitada. Não foi iniciada nenhuma cobrança." },503);
  }

  let { data: assinatura, error: erroAssinatura } = await adm.from("bs_assinaturas")
    .select("*").eq("clinica_id", clinicaId).maybeSingle();

  if (erroAssinatura) return responde({ erro: "Não foi possível conferir a assinatura." }, 503);
  const preferido = clinica.segmento === "barbearia" || clinica.segmento === "podologia" ? clinica.segmento : "completo";
  const ordinario = pedido || (clinica.plano === "agenda" ? "agenda" : preferido);
  const operacao = acao === "pix" || acao === "cartao";
  const renovar = acao === "conferir" && corpo.renovacao === true;
  if (!segmentado && operacao) {
    if (!planoOrdinario(clinica.segmento, ordinario)) return responde({ erro: "Plano incompatível com a clínica." }, 400);
    if (!checkoutOrdinarioOk()) return responde({ erro: "Contratação ainda em homologação. Nenhuma cobrança iniciada." }, 503);
  }
  if (acao === "estado") {
    return responde({
      ok: true, configurado: configurado(),
      planos: PLANOS,
      ...(segmentado ? { checkoutHabilitado: cartaoClinico || pixClinico, formas: [...(cartaoClinico ? ["cartao"] : []), ...(pixClinico ? ["pix"] : [])] } : { checkoutHabilitado: checkoutOrdinarioOk(), formas: checkoutOrdinarioOk() ? ["cartao", "pix"] : [] }),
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
      erro: "A cobrança dentro do sistema ainda não foi ligada. Confira a chave e a URL oficial do Asaas para este ambiente.",
    }, 503);
  }

  let reserva: string | null = null;
  type Pendencia = { tipo: "cliente"; referencia: string } | {
    tipo: "assinatura"; referencia: string; cliente: string; plano: keyof typeof PLANOS_ORDINARIOS | keyof typeof PLANOS_CLINICOS; forma: "PIX" | "CREDIT_CARD";
  };
  let pendencia: Pendencia | null = null;
  let recuperado: string | null = null;
  const trava = segmentado ? "bf_checkout_clinico" : "bf_checkout_ordinario";
  async function marcar(p: Pendencia | null) {
    if (!reserva) throw new Error("Não foi possível reservar a contratação.");
    const { data, error } = await adm.rpc(trava + "_marcar", { p_clinica: clinicaId, p_token: reserva, p_pendencia: p });
    if (error || data !== true) throw new Error("Não foi possível registrar a operação com segurança.");
    pendencia = p;
  }
  // A reserva dura além da janela de execução do Edge e é renovada antes de
  // qualquer criação. Um timeout do prestador não prova que nada foi criado.
  async function criarNoPrestador(caminho: string, dados: Record<string, unknown>) {
    if (pendencia) throw new Error("Há uma operação pendente no prestador.");
    if (caminho === "/customers") await marcar({ tipo: "cliente", referencia: clinicaId });
    else if (caminho === "/subscriptions" && planoDuravel && idAsaas(dados.customer, "cus") &&
        (dados.billingType === "PIX" || dados.billingType === "CREDIT_CARD")) {
      await marcar({ tipo: "assinatura", referencia, cliente: dados.customer, plano: planoDuravel, forma: dados.billingType });
    } else throw new Error("A operação de cobrança é incompatível.");
    return asaas(caminho, "POST", dados);
  }
  if (operacao || ["conferir", "historico", "cancelar"].includes(acao)) {
    try {
      const { data, error } = await adm.rpc(trava + "_reservar", { p_clinica: clinicaId, p_segmento: clinica.segmento });
      if (error) throw error;
      if (!data?.token) return responde({ erro: "Já há uma operação em andamento. Aguarde antes de tentar de novo." }, 409);
      reserva = String(data.token);
      pendencia = data.pendencia || null;
    } catch {
      return responde({ erro: "Não foi possível reservar a operação. Tente novamente mais tarde." }, 503);
    }
  }
  /* ---------- Cliente no Asaas, um por clínica ---------- */
  async function clienteAsaas(dados: Record<string, unknown>) {
    if (assinatura?.asaas_cliente) {
      if (!segmentado || acao === "pix") await clienteOrdinario(assinatura.asaas_cliente);
      return String(assinatura.asaas_cliente);
    }
    const doc = dig(dados.documento) || dig(clinica.cnpj) || dig(clinica.cpf_responsavel);
    if (!(cpfValido(doc) || cnpjValido(doc))) {
      throw new Error("Informe um CPF ou CNPJ válido para emitir a cobrança.");
    }
    if (idAsaas(recuperado, "cus")) {
      await clienteOrdinario(recuperado, doc);
      return recuperado;
    }
    const achado = await asaas("/customers?cpfCnpj=" + doc);
    if ((!segmentado || acao === "pix") && (!Array.isArray(achado?.data) || achado.hasMore)) {
      throw new Error("Não foi possível conferir todos os cadastros. Nenhuma cobrança iniciada.");
    }
    if (achado?.data?.length) {
      if (!segmentado || acao === "pix") {
        if (achado.data.length !== 1 || !donoOrdinario(achado.data[0], clinicaId, undefined, doc)) {
          throw new Error("O cadastro do prestador não corresponde à clínica. Fale com o suporte.");
        }
        await clienteOrdinario(achado.data[0].id, doc);
      }
      if (segmentado && (achado.hasMore || achado.data.length !== 1 || !idAsaas(achado.data[0].id, "cus"))) {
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
    if (!donoOrdinario(novo, clinicaId, undefined, doc)) {
      throw new Error("O prestador não confirmou o cadastro da clínica. Nenhuma assinatura iniciada.");
    }
    await marcar(null);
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
    // Um vínculo pendente reconciliado não depende da atualização do índice do Asaas.
    if (recuperado && idAsaas(recuperado, "sub")) return segmentado ? assinaturaVinculada() : vinculoOrdinario();
    const r = await asaas("/subscriptions?customer=" + encodeURIComponent(cliente) + "&status=ACTIVE");
    const lista = (r?.data || []) as Record<string, unknown>[];
    if (segmentado) {
      if (!r || !Array.isArray(r.data)) throw new Error("Não foi possível conferir as assinaturas existentes.");
      const exata = escolherAssinaturaClinica(lista, r.hasMore === true, clinicaId, cliente, P.valor);
      if (assinatura?.asaas_assinatura && (!exata || exata.id !== assinatura.asaas_assinatura) &&
        !(assinatura.status === "CANCELADA" && assinatura.cancelado_em && !exata)) {
        throw new Error("O cadastro já está vinculado a outra assinatura. Fale com o suporte.");
      }
      if (acao === "pix" && exata) {
        const conf = await asaas("/subscriptions/" + encodeURIComponent(String(exata.id)));
        if (!assinaturaConfere(conf, clinicaId, cliente, P.valor, String(exata.id))) throw new Error("O prestador não confirmou a assinatura.");
        return conf;
      }
      return exata;
    }
    if (!Array.isArray(r?.data) || r.hasMore || lista.length > 1) throw new Error("Não foi possível conferir as assinaturas deste cadastro.");
    if (!lista.length) {
      if (assinatura?.asaas_assinatura && !(assinatura.status === "CANCELADA" && assinatura.cancelado_em)) {
        // A listagem pode demorar a refletir uma criação já vinculada.
        return vinculoOrdinario();
      }
      return null;
    }
    const pedidoPlano = planoOrdinario(clinica.segmento, ordinario) ? ordinario : null;
    const existe = lista[0];
    const local = assinatura?.asaas_assinatura;
    if (!pedidoPlano || (local && local !== existe.id) || (local && !vinculoLocal(pedidoPlano)) ||
      !assinaturaOrdinaria(existe, clinicaId, cliente, pedidoPlano, local || undefined, !!local)) {
      throw new Error("A assinatura em aberto não corresponde à clínica e ao plano. Nenhuma nova cobrança foi criada.");
    }
    const conf = await asaas("/subscriptions/" + encodeURIComponent(String(existe.id)));
    if (!assinaturaOrdinaria(conf, clinicaId, cliente, pedidoPlano, String(existe.id), !!local)) {
      throw new Error("O prestador não confirmou a assinatura em aberto.");
    }
    return conf;
  }

  async function gravar(campos: Record<string, unknown>) {
    const { error } = await adm.from("bs_assinaturas").upsert({
      clinica_id: clinicaId, atualizado_em: new Date().toISOString(), ...campos,
    }, { onConflict: "clinica_id" });
    if (error) throw new Error("Não foi possível vincular a assinatura à clínica. Não tente pagar novamente antes de falar com o suporte.");
  }

  const plano = segmentado || (operacao ? ordinario : (pendencia?.tipo === "assinatura" ? pendencia.plano : txt(assinatura?.plano)) || ordinario);
  const planoComum = !segmentado && planoOrdinario(clinica.segmento, plano) ? plano : null;
  const planoDuravel = segmentado || planoComum;
  const referencia = planoComum ? referenciaOrdinaria(clinicaId, planoComum) : clinicaId;
  async function clienteOrdinario(id: unknown, doc?: string) {
    if (!idAsaas(id, "cus") || !donoOrdinario(await asaas("/customers/" + encodeURIComponent(id)), clinicaId, id, doc)) {
      throw new Error("A titularidade do cadastro no prestador não pôde ser confirmada.");
    }
  }
  function vinculoLocal(p: keyof typeof PLANOS_ORDINARIOS) {
    return assinatura?.plano === p && igualValor(assinatura.valor, PLANOS_ORDINARIOS[p].valor) &&
      idAsaas(assinatura.asaas_cliente, "cus") && idAsaas(assinatura.asaas_assinatura, "sub");
  }
  async function vinculoOrdinario() {
    if (!planoComum || !vinculoLocal(planoComum)) throw new Error("Não foi possível conferir o vínculo salvo da assinatura.");
    await clienteOrdinario(assinatura.asaas_cliente);
    const reg = await asaas("/subscriptions/" + encodeURIComponent(assinatura.asaas_assinatura));
    if (!assinaturaOrdinaria(reg, clinicaId, assinatura.asaas_cliente, planoComum, assinatura.asaas_assinatura, true)) throw new Error("O prestador não confirmou o vínculo salvo da assinatura.");
    return reg;
  }
  async function pagamentoComum(id: unknown, ass: any) {
    if (!idAsaas(id, "pay")) throw new Error("O prestador não informou uma cobrança vinculada.");
    const pg = await asaas("/payments/" + encodeURIComponent(id));
    if (!pagamentoOrdinario(pg, ass, id)) throw new Error("O pagamento não corresponde à assinatura e ao valor.");
    return pg;
  }
  async function ativarComum(pg: any) {
    return planoComum && pagamentoConfirmado(pg) ? await aplicarCicloOrdinario(adm, clinicaId, clinica.segmento, planoComum, pg) : null;
  }
  async function ativarComumDepoisDoVinculo(ass: any, cliente: string, pg: any) {
    await gravar({ asaas_cliente: cliente, asaas_assinatura: ass.id, asaas_cobranca: pg.id,
      plano, valor: P.valor, forma: "cartao", status: pg.status, proximo_vencimento: ass.nextDueDate || null });
    return ativarComum(pg);
  }
  async function listarCompleto(caminho: string, prefixo: string) {
    const itens: Record<string, any>[] = [];
    const vistos = new Set<string>();
    for (let pagina = 0; pagina < 20; pagina++) {
      const separador = caminho.includes("?") ? "&" : "?";
      const r = await asaas(caminho + separador + "limit=100&offset=" + itens.length);
      if (!Array.isArray(r?.data) || r.data.length > 100 || typeof r.hasMore !== "boolean" ||
          (r.hasMore && !r.data.length)) throw new Error("O prestador não retornou uma página válida.");
      for (const item of r.data) {
        if (!idAsaas(item?.id, prefixo) || vistos.has(item.id)) throw new Error("A lista do prestador mudou durante a consulta. Tente novamente.");
        vistos.add(item.id); itens.push(item);
      }
      if (!r.hasMore) return itens;
    }
    throw new Error("Não foi possível conferir todas as páginas do prestador. Procure o suporte.");
  }
  async function pagamentosDaAssinatura(id: string) {
    return listarCompleto("/payments?subscription=" + encodeURIComponent(id), "pay");
  }
  async function selecionarPagamentoComum(ass: any) {
    const lista = await pagamentosDaAssinatura(ass.id);
    if (lista.some(x => !pagamentoOrdinario(x, ass))) throw new Error("Há cobranças não conferidas nesta assinatura.");
    const abertas = lista.filter(x => ["PENDING", "OVERDUE"].includes(String(x.status)));
    if (abertas.length > 1) throw new Error("Há mais de uma cobrança em aberto. Confira com o suporte.");
    const pagas = lista.filter(pagamentoConfirmado).sort((a,b) => String(b.dueDate).localeCompare(String(a.dueDate)));
    const alvo = abertas[0] || pagas[0];
    return alvo ? await pagamentoComum(alvo.id, ass) : null;
  }
  const P = PLANOS[plano] || PLANOS.completo;

  async function vincularPendente(reg: any, cliente: string, p: keyof typeof PLANOS_ORDINARIOS | keyof typeof PLANOS_CLINICOS) {
    if (segmentado ? !assinaturaConfere(reg, clinicaId, cliente, P.valor) :
        !assinaturaOrdinaria(reg, clinicaId, cliente, p)) throw new Error("Não foi possível confirmar os dados da assinatura.");
    const existente = assinatura?.asaas_assinatura === reg.id;
    if (existente && (segmentado ? assinatura?.plano !== p || assinatura?.asaas_cliente !== cliente || !igualValor(assinatura?.valor, P.valor) ||
      assinatura?.status === "CANCELADA" || (reg.billingType === "PIX" && assinatura?.forma !== "pix") : !vinculoLocal(p))) throw new Error("Não foi possível confirmar o vínculo já existente.");
    if (!existente) {
      const dados = {
        asaas_cliente: cliente, asaas_assinatura: reg.id, asaas_cobranca: null,
        plano: p, valor: PLANOS[p].valor, forma: reg.billingType === "PIX" ? "pix" : "cartao",
        status: "PENDING", proximo_vencimento: reg.nextDueDate || null,
        cancelado_em: null, cartao_mascara: null, criado_em: new Date().toISOString(),
      };
      await gravar(dados);
      assinatura = { ...assinatura, ...dados };
    }
    if (pendencia?.tipo === "assinatura") await marcar(null);
  }
  async function reconciliar() {
    const p = pendencia;
    if (!p) return;
    if (p.tipo === "cliente" && p.referencia === clinicaId) {
      const candidatos = await listarCompleto("/customers?externalReference=" + encodeURIComponent(p.referencia), "cus");
      if (candidatos.length !== 1 || !donoOrdinario(candidatos[0], clinicaId)) throw new Error("Cadastro ainda não localizado.");
      await clienteOrdinario(candidatos[0].id);
      recuperado = candidatos[0].id;
      await marcar(null);
      return;
    }
    if (p.tipo !== "assinatura" || !planoDuravel || p.referencia !== referencia ||
        !["PIX", "CREDIT_CARD"].includes(p.forma)) throw new Error("Operação em revisão.");
    if (planoDuravel !== p.plano) throw new Error("O plano anterior ainda está em revisão.");
    await clienteOrdinario(p.cliente);
    const candidatos = await listarCompleto("/subscriptions?customer=" + encodeURIComponent(p.cliente) +
      "&externalReference=" + encodeURIComponent(p.referencia), "sub");
    const provaveis = candidatos.filter(x => x.status === "ACTIVE" && !x.deleted);
    if (provaveis.length !== 1) throw new Error("Assinatura ainda não localizada.");
    const reg = await asaas("/subscriptions/" + encodeURIComponent(provaveis[0].id));
    if (reg.status !== "ACTIVE" || reg.deleted || reg.billingType !== p.forma ||
        (segmentado ? !assinaturaConfere(reg, clinicaId, p.cliente, P.valor, provaveis[0].id) :
          !assinaturaOrdinaria(reg, clinicaId, p.cliente, p.plano, provaveis[0].id))) throw new Error("A assinatura não foi confirmada.");
    if (assinatura?.asaas_assinatura && assinatura.asaas_assinatura !== reg.id &&
        !(assinatura.status === "CANCELADA" && assinatura.cancelado_em)) throw new Error("Há outro vínculo não encerrado.");
    await vincularPendente(reg, p.cliente, p.plano);
    recuperado = reg.id;
  }


  async function assinaturaVinculada() {
    if (!segmentado || assinatura?.plano !== segmentado || !igualValor(assinatura.valor, P.valor) ||
      !idAsaas(assinatura.asaas_cliente, "cus") || !idAsaas(assinatura.asaas_assinatura, "sub")) {
      throw new Error("O vínculo desta assinatura com a clínica não pôde ser confirmado.");
    }
    const reg = await asaas("/subscriptions/" + encodeURIComponent(assinatura.asaas_assinatura));
    if (!assinaturaConfere(reg, clinicaId, assinatura.asaas_cliente, P.valor, assinatura.asaas_assinatura) ||
        (assinatura.forma === "pix" && reg.billingType !== "PIX")) {
      throw new Error("A assinatura não corresponde a esta clínica e plano.");
    }
    return reg;
  }
  async function pagamentoCanonico(id: unknown, cliente: string, idAssinatura: string) {
    if (!idAsaas(id, "pay")) throw new Error("O prestador não informou uma cobrança vinculada.");
    const reg = await asaas("/payments/" + encodeURIComponent(id));
    const verificar = !reg?.externalReference && reg?.billingType === "PIX" ? { ...reg, externalReference: clinicaId } : reg;
    if (!pagamentoConfere(verificar, clinicaId, cliente, idAssinatura, P.valor, id) ||
        ((acao === "pix" || assinatura?.forma === "pix") && reg.billingType !== "PIX")) {
      throw new Error("A cobrança não corresponde a esta clínica, assinatura e plano.");
    }
    return reg;
  }
  function conferirAssinaturaNova(reg: any, cliente: string) {
    if (segmentado ? !assinaturaConfere(reg, clinicaId, cliente, P.valor) :
      (!planoComum || !assinaturaOrdinaria(reg, clinicaId, cliente, planoComum))) {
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
    }
    if (pendencia) await reconciliar();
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
        externalReference: referencia,
      });
      if (!jaTem || segmentado) conferirAssinaturaNova(assin, cliente);
      if (assin.billingType !== "PIX") {
        return responde({ erro: "A assinatura desta clínica já usa outra forma de pagamento." }, 409);
      }
      if (planoDuravel && (segmentado || !jaTem || !assinatura?.asaas_assinatura)) await vincularPendente(assin, cliente, planoDuravel);
      let pg;
      if (segmentado) {
        const lista = await pagamentosDaAssinatura(assin.id);
        const abertos = lista.filter(x => x.status === "PENDING" || x.status === "OVERDUE");
        if (abertos.length > 1) {
          return responde({ erro: "Há mais de uma cobrança possível nesta assinatura. Confira com o suporte." }, 409);
        }
        const pagas = lista.filter(pagamentoConfirmado).sort((a, b) => String(b.dueDate).localeCompare(String(a.dueDate)));
        pg = abertos[0] || pagas[0];
      } else pg = await selecionarPagamentoComum(assin);
      if (segmentado && pg) pg = await pagamentoCanonico(pg.id, cliente, String(assin.id));
      if (pg && pagamentoConfirmado(pg)) {
        if (!segmentado) await gravar({ asaas_cliente: cliente, asaas_assinatura: assin.id, asaas_cobranca: pg.id, plano, valor: P.valor, forma: "pix", status: pg.status });
        const fim = segmentado ? await aplicarCicloPixClinico(adm, clinicaId, segmentado, pg) : await ativarComum(pg);
        return responde({ ok: true, configurado: true, forma: "pix", reaproveitada: true, cobranca: pg.id, valor: P.valor, plano: P.nome, pago: !!fim });
      }
      if (!["PENDING", "OVERDUE"].includes(String(pg?.status))) {
        return responde({ erro: "Não há uma cobrança aberta para esta clínica." }, 409);
      }
      if (!pg) throw new Error("o Asaas não gerou a cobrança");
      if (segmentado) {
        const { error } = await adm.from("bs_assinaturas").update({ asaas_cobranca: pg.id })
          .eq("clinica_id", clinicaId).eq("asaas_assinatura", assin.id).eq("forma", "pix");
        if (error) throw error;
      } else {
        await gravar({
          asaas_cliente: cliente, asaas_assinatura: assin.id, asaas_cobranca: pg.id,
          plano, valor: P.valor, forma: "pix", status: pg.status || "PENDING",
          ...(!jaTem ? { cancelado_em: null } : {}),
          proximo_vencimento: pg.dueDate || amanha(0), criado_em: assinatura?.criado_em || new Date().toISOString(),
        });
      }
      let qr;
      try { qr = await asaas("/payments/" + pg.id + "/pixQrCode"); }
      catch { return responde({ erro: "A cobrança foi vinculada, mas o Pix não está disponível. Tente gerar o código novamente sem pagar duas vezes." }, 502); }
      if (!txt(qr?.payload) || !txt(qr?.encodedImage)) return responde({ erro: "O prestador não devolveu um código Pix completo. A cobrança já está vinculada." }, 502);
      return responde({
        ok: true, configurado: true, forma: "pix", reaproveitada: !!jaTem,
        cobranca: pg.id, valor: Number(assin.value || P.valor), plano: P.nome,
        copia_e_cola: qr?.payload || "", imagem: qr?.encodedImage || "",
        expira_em: qr?.expirationDate || "",
      });
    }

    /* ---------- Cartão de crédito ---------- */
    if (acao === "cartao") {
      const c = (corpo.cartao || {}) as Record<string, unknown>;
      const numero = dig(c.numero);
      const mes = dig(c.mes).padStart(2, "0");
      const ano = dig(c.ano).length === 2 ? "20" + dig(c.ano) : dig(c.ano);
      const ccv = dig(c.ccv);
      const doc = dig(corpo.documento) || dig(clinica.cnpj) || dig(clinica.cpf_responsavel);

      if (numero.length < 13 || numero.length > 19) return responde({ erro: "Confira o número do cartão." }, 400);
      if (+mes < 1 || +mes > 12) return responde({ erro: "Confira o mês de validade." }, 400);
      if (ano.length !== 4) return responde({ erro: "Confira o ano de validade." }, 400);
      if (cartaoVencido(mes, ano)) return responde({ erro: "O cartão está vencido. Informe outro cartão." }, 400);
      if (ccv.length < 3) return responde({ erro: "Confira o código de segurança." }, 400);
      if (!txt(c.titular)) return responde({ erro: "Informe o nome impresso no cartão." }, 400);
      if (!(cpfValido(doc) || cnpjValido(doc))) return responde({ erro: "Informe um CPF ou CNPJ válido do titular." }, 400);
      if (!dig(corpo.cep)) return responde({ erro: "Informe o CEP do titular." }, 400);
      if (!txt(corpo.numero)) return responde({ erro: "Informe o número do endereço do titular." }, 400);

      const cliente = await clienteAsaas(corpo);
      const jaTem = await assinaturaAtivaDe(cliente);
      if (segmentado && jaTem) {
        return responde({ erro: "Esta clínica já tem uma assinatura ativa. Nenhuma cobrança nova foi criada." }, 409);
      }
      if (jaTem) {
        if (jaTem.billingType !== "CREDIT_CARD") return responde({ erro: "A assinatura já usa outra forma de pagamento." }, 409);
        const pg = await selecionarPagamentoComum(jaTem);
        const pago = pg ? !!await ativarComumDepoisDoVinculo(jaTem, cliente, pg) : false;
        return responde({ ok: true, configurado: true, forma: "cartao", reaproveitada: true, pago,
          assinatura: jaTem.id, proxima: jaTem.nextDueDate || null,
          aviso: "A assinatura já existe. Nenhuma cobrança nova foi criada." });
      }
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

      const assin = await criarNoPrestador("/subscriptions", {
        customer: cliente,
        billingType: "CREDIT_CARD",
        value: P.valor,
        nextDueDate: segmentado ? amanha(0) : txt(corpo.primeiro_vencimento) || amanha(0),
        cycle: "MONTHLY",
        description: "BlackFlow " + P.nome + " · " + clinica.nome,
        externalReference: referencia,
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
      if (assin.billingType !== "CREDIT_CARD") throw new Error("O prestador não confirmou a forma de pagamento.");
      if (planoDuravel) await vincularPendente(assin, cliente, planoDuravel);
      const bandeiraBruta = txt(assin?.creditCard?.creditCardBrand);
      const ultimosBrutos = txt(assin?.creditCard?.creditCardNumber);
      const bandeira = /^[A-Z -]{2,20}$/i.test(bandeiraBruta) ? bandeiraBruta : "";
      const ultimos = /^\d{4}$/.test(ultimosBrutos) ? ultimosBrutos : "";
      await gravar({
        asaas_cliente: cliente, asaas_assinatura: assin.id,
        plano, valor: P.valor, forma: "cartao", status: assin.status || "ACTIVE",
        cancelado_em: null,
        cartao_mascara: (bandeira ? bandeira + " " : "") + (ultimos ? "•••• " + ultimos : ""),
        proximo_vencimento: assin.nextDueDate || amanha(0),
        criado_em: assinatura?.criado_em || new Date().toISOString(),
      });

      /* A primeira cobrança do ciclo diz se o cartão passou. */
      const pagamentos = segmentado ? await asaas("/subscriptions/" + assin.id + "/payments") : null;
      let pg = segmentado ? pagamentos?.data?.[0] : await selecionarPagamentoComum(assin);
      if (segmentado && pg) pg = await pagamentoCanonico(pg.id, cliente, String(assin.id));
      let pago = !!pg && pagamentoConfirmado(pg);
      if (pg) {
        await gravar({ asaas_cobranca: pg.id, status: pg.status });
        if (pago) pago = !!(segmentado ? await aplicarCicloClinico(adm, clinicaId, segmentado, pg) : await ativarComum(pg));
      }
      return responde({
        ok: true, configurado: true, forma: "cartao",
        assinatura: assin.id, status: pg?.status || assin.status, pago: !!pago,
        cartao: (bandeira ? bandeira + " " : "") + (ultimos ? "•••• " + ultimos : ""),
        proxima: assin.nextDueDate || null,
      });
    }

    /* ---------- Reconciliação manual do ciclo, mesmo sem webhook ---------- */
    if (renovar) {
      if (!assinatura?.asaas_assinatura || assinatura.status === "CANCELADA") {
        return responde({ ok: true, pago: false, status: "sem assinatura ativa" });
      }
      const ass = segmentado ? await assinaturaVinculada() : await vinculoOrdinario();
      const pertence = (p: any) => {
        if (!segmentado) return pagamentoOrdinario(p, ass);
        if (!p || p.billingType !== ass.billingType) return false;
        // Alguns filhos PIX não trazem referência; a assinatura mãe já foi conferida.
        const verificar = ass.billingType === "PIX" && !p.externalReference ? { ...p, externalReference: clinicaId } : p;
        return pagamentoConfere(verificar, clinicaId, assinatura.asaas_cliente, ass.id, P.valor);
      };
      const obter = (id: any) => segmentado
        ? pagamentoCanonico(id, assinatura.asaas_cliente, ass.id)
        : pagamentoComum(id, ass);
      const atual = assinatura.asaas_cobranca ? await obter(assinatura.asaas_cobranca) : null;
      const limiteAtual = atual ? limiteDoCiclo(atual) : null;
      if (atual && (!pertence(atual) || !limiteAtual)) throw new Error("Não foi possível conferir o ciclo salvo.");
      const hoje = new Date().toISOString().slice(0, 10);
      const lista = await pagamentosDaAssinatura(ass.id);
      if (lista.some(p => !pertence(p))) throw new Error("Há cobranças não conferidas nesta assinatura.");
      const pagas = lista.filter(pagamentoConfirmado).map(p => ({ p, fim: limiteDoCiclo(p) }));
      if (pagas.some(c => !c.fim)) throw new Error("Há pagamentos sem ciclo verificável nesta assinatura.");
      const recentes = pagas.filter(c => c.fim && c.fim >= hoje && (!limiteAtual || c.fim > limiteAtual));
      recentes.sort((a,b) => String(b.fim).localeCompare(String(a.fim)));
      if (!recentes.length) return responde({ ok: true, pago: false, status: "nenhuma renovação confirmada" });
      if (recentes[0].fim === recentes[1]?.fim) throw new Error("Mais de um pagamento corresponde ao mesmo ciclo.");
      const p = await obter(recentes[0].p.id);
      if (!pertence(p) || !pagamentoConfirmado(p) || limiteDoCiclo(p) !== recentes[0].fim) {
        throw new Error("O prestador não confirmou o novo pagamento.");
      }
      const fim = segmentado ? await (assinatura.forma === "pix" ? aplicarCicloPixClinico : aplicarCicloClinico)(adm, clinicaId, segmentado, p) : await ativarComum(p);
      if (!fim) return responde({ ok: true, pago: false, status: "vigência não confirmada" });
      await gravar({ asaas_cobranca: p.id, status: p.status, proximo_vencimento: ass.nextDueDate || null });
      return responde({ ok: true, pago: true, status: p.status, valido_ate: fim });
    }

    /* ---------- Conferir se o Pix caiu ---------- */
    if (acao === "conferir") {
      if (!assinatura?.asaas_assinatura) return responde({ ok: true, pago: false, status: "sem cobrança" });
      if (assinatura.status === "CANCELADA") return responde({ ok: true, pago: false, status: "cancelada" });
      if (segmentado) {
        const ass = await assinaturaVinculada();
        let id = assinatura.asaas_cobranca;
        if (!id && assinatura.forma === "pix") {
          const pagamentos = await pagamentosDaAssinatura(ass.id);
          const abertos = pagamentos.filter(p => ["PENDING", "OVERDUE"].includes(p.status));
          if (abertos.length > 1) return responde({ erro: "Há mais de uma cobrança em aberto." }, 409);
          id = (abertos[0] || pagamentos.filter(pagamentoConfirmado).sort((a,b) => String(b.dueDate).localeCompare(String(a.dueDate)))[0])?.id;
        }
        if (!id) return responde({ ok: true, pago: false, status: "aguardando cobrança" });
        const pg = await pagamentoCanonico(id, assinatura.asaas_cliente, assinatura.asaas_assinatura);
        const pix = assinatura.forma === "pix";
        const fim = pagamentoConfirmado(pg) ? await (pix ? aplicarCicloPixClinico : aplicarCicloClinico)(adm, clinicaId, segmentado, pg) : null;
        if (!pix) await gravar({ status: pg.status });
        return responde({ ok: true, pago: !!fim, status: pg.status });
      }
      const ass = await vinculoOrdinario();
      const pg = assinatura.asaas_cobranca ? await pagamentoComum(assinatura.asaas_cobranca, ass) : await selecionarPagamentoComum(ass);
      if (!pg) return responde({ ok: true, pago: false, status: "aguardando cobrança" });
      const pago = !!await ativarComum(pg);
      await gravar({ asaas_cobranca: pg.id, status: pg.status });
      return responde({ ok: true, pago, status: pg.status });
    }

    /* ---------- Histórico de cobranças, para a tela do assinante ---------- */
    if (acao === "historico") {
      if (!assinatura?.asaas_assinatura) return responde({ ok: true, cobrancas: [] });
      const vinculo = segmentado ? await assinaturaVinculada() : await vinculoOrdinario();
      const pagamentos = await pagamentosDaAssinatura(assinatura.asaas_assinatura);
      const cobrancas = pagamentos.filter(p => segmentado ? pagamentoConfere(p, clinicaId, assinatura.asaas_cliente, assinatura.asaas_assinatura, P.valor) : pagamentoOrdinario(p, vinculo)).map((p) => ({
        id: p.id, valor: p.value, status: p.status, forma: p.billingType,
        vencimento: p.dueDate, pago: p.paymentDate || p.clientPaymentDate || null,
        descricao: p.description || "",
      }));
      return responde({ ok: true, cobrancas });
    }

    /* ---------- Cancelamento, inclusive o arrependimento de sete dias ---------- */
    if (acao === "cancelar") {
      if (!assinatura?.asaas_assinatura) return responde({ ok: true, cancelada: false, aviso: "Nenhuma assinatura vinculada para cancelar." });
      if (assinatura.status === "CANCELADA" && assinatura.cancelado_em) return responde({
        ok: true, cancelada: true, aviso: "A assinatura já foi cancelada. Nenhum estorno foi confirmado.",
      });
      if (segmentado) await assinaturaVinculada(); else await vinculoOrdinario();
      const cancelamento = await asaas("/subscriptions/" + assinatura.asaas_assinatura, "DELETE");
      if (cancelamento?.deleted !== true || (cancelamento.id && cancelamento.id !== assinatura.asaas_assinatura)) {
        throw new Error("O prestador não confirmou o cancelamento. Consulte o suporte antes de tentar de novo.");
      }
      await gravar({ status: "CANCELADA", cancelado_em: new Date().toISOString() });
      return responde({
        ok: true, cancelada: true,
        aviso: "Assinatura cancelada. Este cancelamento não confirma estorno. Consulte o suporte se precisar solicitar a devolução.",
      });
    }

    return responde({ erro: "ação desconhecida" }, 400);
  } catch (e) {
    if (pendencia) {
      return responde({ ok: false, erro: "O prestador ainda não confirmou a criação. Não tente pagar novamente antes de verificar com o suporte." }, 502);
    }
    return responde({ ok: false, erro: String((e as Error).message || e) }, 502);
  } finally {
    if (reserva) {
      try { await adm.rpc(trava + "_sair", { p_clinica: clinicaId, p_token: reserva }); } catch { /* pendência permanece */ }
    }
  }
});
