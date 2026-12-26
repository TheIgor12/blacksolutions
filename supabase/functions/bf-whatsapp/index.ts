import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { chaveTelefone, faltaCartao, limiteDe, motivoSemEnvio, telefone } from "../_shared/bf-whatsapp-regras.ts";

/**
 * BlackFlow 1.73.0: WhatsApp automatico pela API oficial da Meta.
 *
 * Quem paga
 * ---------
 * Cada clinica conecta a PROPRIA conta WhatsApp Business (cadastro guiado da
 * Meta) e cadastra o PROPRIO cartao na Meta. A Meta cobra a clinica direto,
 * por mensagem enviada. A BlackSolutions nao recebe, nao repassa e nao soma
 * nada a esse valor. O custo mostrado aqui e so uma estimativa para a clinica
 * acompanhar; o valor oficial e a fatura da Meta.
 *
 * O que faz
 * ---------
 * status, salvar, iniciar, conectar, escolher, desconectar, teste, enviar (pelo app,
 * com login de administrador da clinica) e rodar (pelo agendador do banco,
 * a cada 10 minutos, com o segredo do cofre). No modo automatico envia o
 * lembrete de confirmacao X horas antes do horario, so dentro da janela de
 * horario escolhida, uma unica vez por atendimento.
 *
 * 1.74.9: o lembrete so sai com o aceite do paciente registrado, leva o
 * telefone da clinica, respeita o limite de pessoas da Meta e nunca mostra
 * "conectado" quando a Meta recusou o numero.
 *
 * O que nao faz
 * -------------
 * Nao envia propaganda, nao manda dado clinico na mensagem (so nome, clinica,
 * data e hora) e nao devolve o token da Meta para o aplicativo.
 */

const G = "https://graph.facebook.com/v23.0";
const CUSTO = 0.035; // reserva, se a tabela bf_whats_precos nao responder. Fatura oficial: Meta.
const MODELO = "blackflow_confirmacao_v2";
const RETORNO = "https://blackflow.app.br/whatsapp-retorno.html";
const URL_SB = Deno.env.get("SUPABASE_URL") || "";
const SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const APP_ID = Deno.env.get("META_APP_ID") || "";
const APP_SECRET = Deno.env.get("META_APP_SECRET") || "";
const CONFIG_ID = Deno.env.get("META_CONFIG_ID") || "";
const sb = createClient(URL_SB, SRV, { auth: { persistSession: false } });

const h = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: h });
const metaPronta = () => !!(APP_ID && APP_SECRET && CONFIG_ID);
async function hash(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function graph(path: string, token: string, init: RequestInit = {}) {
  const r = await fetch(G + path, { ...init, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, j };
}
const erroMeta = (j: any) => String(j?.error?.error_user_msg || j?.error?.message || "Erro da Meta").slice(0, 300);
const agoraISO = () => new Date().toISOString();
const SEM_CARTAO = "A Meta não conseguiu cobrar. Confira o cartão da clínica no WhatsApp Manager.";

/* Hora de Brasilia (sem horario de verao desde 2019). */
const agoraSP = () => new Date(Date.now() - 3 * 3600e3);
const isoSP = (d: Date) => d.toISOString().slice(0, 10);
const hmSP = (d: Date) => d.toISOString().slice(11, 16);
const inicioAg = (data: string, hora: string) => new Date(`${data}T${(hora || "00:00").slice(0, 5)}:00-03:00`);
function situacao(s: unknown) {
  const t = String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/falt|nao compareceu|ausen/.test(t)) return "Faltou";
  if (/desmarc|cancel|remarc/.test(t)) return "Desmarcado";
  if (/atendid|conclu|finaliz|realizad/.test(t)) return "Atendido";
  if (/chegou|na recep|aguardando/.test(t)) return "Chegou";
  if (/confirm/.test(t)) return "Confirmado";
  return "Agendado";
}

async function usuario(req: Request, clinica: string) {
  const tk = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!tk || !/^[0-9a-f-]{36}$/i.test(clinica)) return null;
  const { data } = await sb.auth.getUser(tk);
  if (!data?.user) return null;
  const { data: m } = await sb.from("membros").select("papel").eq("clinica_id", clinica).eq("user_id", data.user.id).maybeSingle();
  return m ? { id: data.user.id, admin: m.papel === "admin" } : null;
}

async function config(clinica: string) {
  const { data } = await sb.from("bf_whats_config").select("*").eq("clinica_id", clinica).maybeSingle();
  return data || { clinica_id: clinica, ativo: false, modo: "manual", horas_antes: 24, janela_inicio: "08:00", janela_fim: "20:00" };
}
async function conexao(clinica: string) {
  const { data } = await sb.from("bf_whats_conexao").select("*").eq("clinica_id", clinica).maybeSingle();
  return data;
}

/* Preco do lembrete pela data: a Meta publica tabelas novas com dia para comecar. */
async function preco() {
  const { data, error } = await sb.from("bf_whats_precos").select("utilidade").lte("vigencia", isoSP(agoraSP())).order("vigencia", { ascending: false }).limit(1).maybeSingle();
  if (error) console.error("preco", error.message);
  return Number(data?.utilidade) || CUSTO;
}
async function pessoas24h(clinica: string) {
  const { data, error } = await sb.rpc("bf_whats_pessoas_24h", { p_clinica: clinica });
  if (error) throw new Error("limite de envio: " + error.message);
  return Number(data) || 0;
}
async function modeloAprovado(clinica: string, cx: any) {
  if (cx.modelo === MODELO && cx.modelo_status === "APPROVED") return true;
  if (!cx.waba_id) return false;
  /* Conta conectada antes desta versao ainda nao tem o modelo com o telefone. */
  const st = cx.modelo === MODELO ? await situacaoModelo(cx.waba_id, cx.token) : await criarModelo(cx.waba_id, cx.token);
  await sb.from("bf_whats_conexao").update({ modelo: MODELO, modelo_status: st }).eq("clinica_id", clinica);
  return st === "APPROVED";
}
async function situacaoModelo(waba: string, token: string) {
  const { j } = await graph(`/${waba}/message_templates?name=${MODELO}&fields=name,status`, token);
  return String(j?.data?.[0]?.status || "PENDING");
}

async function criarModelo(waba: string, token: string) {
  const corpo = {
    name: MODELO, language: "pt_BR", category: "UTILITY",
    components: [
      { type: "BODY", text: "Olá, {{1}}! Passando para lembrar do seu horário na {{2}}, no dia {{3}} às {{4}}. Você confirma a sua presença? Para falar com uma pessoa, ligue para {{5}} em horário comercial.",
        example: { body_text: [["Maria", "Clínica Exemplo", "20/12", "14:30", "(47) 3000-0000"]] } },
      { type: "FOOTER", text: "Para não receber lembretes, responda PARAR." },
      { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Confirmar presença" }, { type: "QUICK_REPLY", text: "Preciso remarcar" }] },
    ],
  };
  await graph(`/${waba}/message_templates`, token, { method: "POST", body: JSON.stringify(corpo) });
  return situacaoModelo(waba, token);
}

/* Registra o numero e assina os avisos. Se a Meta recusar, a clinica fica
   sabendo o motivo, nada aparece como conectado e a conexao que ja existia
   continua como estava. */
async function ligarNumero(clinica: string, cx: any, waba: string, numero: any, token: string): Promise<any> {
  const id = String(numero.id), pend = cx?.opcoes?.pendente;
  const usado = cx?.phone_number_id === id ? cx?.pin : pend?.id === id ? pend.pin : "";
  const pin = /^\d{6}$/.test(String(usado || "")) ? String(usado) : String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  /* O PIN e guardado antes: se a resposta da Meta se perder, a proxima tentativa usa o mesmo. */
  await gravarConexao({ clinica_id: clinica, estado_oauth: null, opcoes: { pendente: { id, pin } }, atualizado_em: agoraISO() });
  const parar = (motivo: string) => ({ ok: false, erro: motivo });
  const reg = await graph(`/${numero.id}/register`, token, { method: "POST", body: JSON.stringify({ messaging_product: "whatsapp", pin }) });
  if (!reg.ok) {
    const c = Number(reg.j?.error?.code);
    if (c === 133005) return parar("Este número já tem um PIN de duas etapas. Desligue o PIN no WhatsApp Manager, em Telefones, e conecte de novo.");
    if (c === 133016) return parar("A Meta bloqueou novas tentativas com este número por um tempo. Tente de novo em algumas horas.");
    return parar("A Meta não registrou o número: " + erroMeta(reg.j));
  }
  const ass = await graph(`/${waba}/subscribed_apps`, token, { method: "POST" });
  if (!ass.ok) return parar("A Meta não ligou os avisos de resposta: " + erroMeta(ass.j));
  const st = await criarModelo(waba, token);
  const { j: lim } = await graph(`/${numero.id}?fields=whatsapp_business_manager_messaging_limit`, token);
  await gravarConexao({ clinica_id: clinica, estado_oauth: null, waba_id: waba, phone_number_id: String(numero.id), numero_exibicao: numero.display_phone_number || "",
    nome_verificado: numero.verified_name || "", token, pin, modelo: MODELO, modelo_status: st, limite: limiteDe(lim?.whatsapp_business_manager_messaging_limit),
    aviso: null, opcoes: null, status: "conectado", conectado_em: agoraISO(), atualizado_em: agoraISO() });
  return { ok: true, numero: numero.display_phone_number, modelo_status: st };
}
async function gravarConexao(linha: any) {
  const { error } = await sb.from("bf_whats_conexao").upsert(linha);
  if (error) throw new Error("conexao: " + error.message);
}

async function enviarModelo(cx: any, para: string, nome: string, clinica: string, data: string, hora: string, contato: string, agId: string) {
  const [a, m, d] = data.split("-");
  const corpo = {
    messaging_product: "whatsapp", to: para, type: "template",
    template: { name: MODELO, language: { code: "pt_BR" }, components: [
      { type: "body", parameters: [nome, clinica, `${d}/${m}`, hora, contato].map((t) => ({ type: "text", text: String(t || "-").slice(0, 60) })) },
      { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: "C|" + agId }] },
      { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: "R|" + agId }] },
    ] },
  };
  void a;
  const { ok, j } = await graph(`/${cx.phone_number_id}/messages`, cx.token, { method: "POST", body: JSON.stringify(corpo) });
  return ok ? { ok: true, id: String(j?.messages?.[0]?.id || "") } : { ok: false, erro: faltaCartao(j?.error?.code) ? SEM_CARTAO : erroMeta(j), cartao: faltaCartao(j?.error?.code) };
}

/* Envia o lembrete de um atendimento. Grava antes para nunca mandar duas vezes. */
async function lembrete(clinica: string, cx: any, nomeClinica: string, contato: string, custo: number, ag: any, origem: string, semVaga = false) {
  const d = ag.dados || {};
  const { data: pr } = await sb.from("registros").select("dados").eq("clinica_id", clinica).eq("colecao", "pacientes").eq("id", String(d.pacienteId ?? "")).eq("excluido", false).maybeSingle();
  const p = pr?.dados || {};
  const para = telefone(p.celular || p.telefone || p.whatsapp);
  if (!para) return { ok: false, motivo: "sem celular válido" };
  const telHash = await hash(clinica + chaveTelefone(para));
  const { data: ct, error: ec } = await sb.from("bf_whats_contatos").select("parou_em").eq("clinica_id", clinica).eq("telefone_hash", telHash).maybeSingle();
  if (ec) { console.error("contato", ec.message); return { ok: false, motivo: "erro ao conferir o aceite" }; }
  const impede = motivoSemEnvio(p, ct?.parou_em);
  if (impede) return { ok: false, motivo: impede };
  /* Vagas do dia no fim: so sai para quem ja recebeu nas ultimas 24 horas, porque nao ocupa vaga nova. */
  if (semVaga) {
    const { data: ja } = await sb.from("bf_whats_envios").select("id").eq("clinica_id", clinica).eq("telefone_hash", telHash).neq("status", "falhou")
      .gte("atualizado_em", new Date(Date.now() - 24 * 3600e3).toISOString()).limit(1);
    if (!ja?.length) return { ok: false, motivo: "limite de pessoas do dia" };
  }
  const linha = { clinica_id: clinica, agendamento_id: ag.id, paciente_id: String(d.pacienteId ?? ""), data_atendimento: d.data, tipo: "confirmacao", origem,
    telefone_final: para.slice(-4), telefone_hash: telHash, status: "enviando", custo_estimado: custo };
  const { data: novo, error } = await sb.from("bf_whats_envios").upsert(linha, { onConflict: "clinica_id,agendamento_id,data_atendimento,tipo", ignoreDuplicates: true }).select("id");
  if (error) { console.error("envio", error.message); return { ok: false, motivo: "erro ao registrar o envio" }; }
  let idEnvio = novo?.[0]?.id;
  if (!idEnvio) {
    /* Já existe registro: só tenta de novo se o anterior falhou. */
    /* No automático, espera 6 horas antes de tentar de novo, para não insistir num número inválido. */
    let q = sb.from("bf_whats_envios").update({ status: "enviando", erro: null, custo_estimado: custo, origem, atualizado_em: new Date().toISOString() })
      .eq("clinica_id", clinica).eq("agendamento_id", ag.id).eq("data_atendimento", d.data).eq("tipo", "confirmacao").eq("status", "falhou");
    if (origem === "automatico") q = q.lt("atualizado_em", new Date(Date.now() - 6 * 3600e3).toISOString());
    const { data: re } = await q.select("id");
    idEnvio = re?.[0]?.id;
    if (!idEnvio) return { ok: false, motivo: "já enviado" };
  }
  const nome = String(p.nome || "").trim().split(/\s+/)[0] || "tudo bem";
  const r = await enviarModelo(cx, para, nome, nomeClinica, d.data, String(d.hora || "").slice(0, 5), contato, ag.id + "|" + d.data);
  await sb.from("bf_whats_envios").update(r.ok ? { status: "enviado", meta_id: r.id, atualizado_em: new Date().toISOString() } : { status: "falhou", erro: r.erro, custo_estimado: 0, atualizado_em: new Date().toISOString() }).eq("id", idEnvio);
  if (r.cartao) await sb.from("bf_whats_conexao").update({ aviso: "cartao" }).eq("clinica_id", clinica);
  if (r.ok) {
    const nd = { ...d, confEnviada: true, confEnviadaEm: new Date().toISOString(), confVia: "whatsapp_api" };
    const { error: e2 } = await sb.from("registros").update({ dados: nd }).eq("clinica_id", clinica).eq("colecao", "agendamentos").eq("id", ag.id);
    if (e2) console.error("agenda", e2.message);
  }
  return r.ok ? { ok: true } : { ok: false, motivo: r.erro, cartao: r.cartao };
}

async function rodar() {
  const { data: cfgs } = await sb.from("bf_whats_config").select("*").eq("ativo", true).eq("modo", "automatico");
  const agora = new Date(), sp = agoraSP(), hm = hmSP(sp);
  const out: Record<string, number> = {}, custo = await preco();
  for (const c of cfgs || []) {
    const cx = await conexao(c.clinica_id);
    if (!cx || cx.status !== "conectado" || !cx.token) continue;
    if (hm < String(c.janela_inicio).slice(0, 5) || hm > String(c.janela_fim).slice(0, 5)) continue;
    const { data: cl } = await sb.from("clinicas").select("nome,ativa").eq("id", c.clinica_id).maybeSingle();
    if (!cl?.ativa || !telefone(c.telefone_contato)) continue;
    if (!(await modeloAprovado(c.clinica_id, cx))) continue;
    /* Limite da Meta: pessoas diferentes nas ultimas 24 horas. O que passar fica para a proxima rodada. */
    let vagas = (Number(cx.limite) || 250) - await pessoas24h(c.clinica_id);
    const fim = isoSP(new Date(sp.getTime() + (c.horas_antes + 24) * 3600e3));
    const { data: ags } = await sb.from("registros").select("id,dados").eq("clinica_id", c.clinica_id).eq("colecao", "agendamentos").eq("excluido", false)
      .gte("dados->>data", isoSP(sp)).lte("dados->>data", fim).limit(500);
    let n = 0;
    for (const ag of ags || []) {
      const d = ag.dados || {};
      if (!d.data || !d.hora || situacao(d.status) !== "Agendado" || d.confEnviada) continue;
      const ini = inicioAg(d.data, d.hora);
      if (isNaN(ini.getTime()) || ini <= agora || ini.getTime() - c.horas_antes * 3600e3 > agora.getTime()) continue;
      const r = await lembrete(c.clinica_id, cx, cl.nome || "clínica", c.telefone_contato, custo, ag, "automatico", vagas <= 0);
      /* Conta de novo pelo banco: dois horarios da mesma pessoa ocupam uma vaga so. */
      if (r.ok) { n++; vagas = (Number(cx.limite) || 250) - await pessoas24h(c.clinica_id); }
      /* Sem cartao, todos os outros seriam recusados tambem. */
      if (r.cartao) break;
      if (n >= 80) break;
    }
    out[c.clinica_id] = n;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST") return res({ erro: "Método não permitido" }, 405);
  const b = await req.json().catch(() => ({}));
  const acao = String(b?.acao || "");
  try {
    if (acao === "rodar") {
      const s = req.headers.get("x-bf-cron") || "";
      const { data: ok } = await sb.rpc("bf_whats_cron_ok", { p: s });
      if (!ok) return res({ erro: "Não autorizado" }, 401);
      return res({ ok: true, enviados: await rodar() });
    }
    const clinica = String(b?.clinica_id || "");
    const u = await usuario(req, clinica);
    if (!u) return res({ erro: "Faça login na clínica." }, 401);
    const precisaAdmin = ["salvar", "iniciar", "conectar", "escolher", "desconectar", "teste", "enviar"].includes(acao);
    if (precisaAdmin && !u.admin) return res({ erro: "Só o administrador da clínica pode mudar o WhatsApp automático." }, 403);

    if (acao === "status") {
      const cx = await conexao(clinica);
      const ini = new Date(); ini.setUTCDate(1); ini.setUTCHours(3, 0, 0, 0);
      const { data: env } = await sb.from("bf_whats_envios").select("agendamento_id,data_atendimento,status,resposta,origem,telefone_final,custo_estimado,erro,criado_em").eq("clinica_id", clinica).order("criado_em", { ascending: false }).limit(60);
      /* Totais do mês contados no banco (sem limite de linhas). */
      const conta = async (f: (q: any) => any) => (await f(sb.from("bf_whats_envios").select("id", { count: "exact", head: true }).eq("clinica_id", clinica).gte("criado_em", ini.toISOString()).neq("status", "falhou"))).count || 0;
      const [enviados, confirmados, remarcar] = await Promise.all([conta((q) => q), conta((q) => q.eq("resposta", "confirmou")), conta((q) => q.eq("resposta", "remarcar"))]);
      const [custo, pessoas, parados] = await Promise.all([preco(), pessoas24h(clinica), sb.rpc("bf_whats_parados", { p_clinica: clinica })]);
      return res({
        metaPronta: metaPronta(), app_id: APP_ID || null, config_id: CONFIG_ID || null, retorno: RETORNO, custoUnitario: custo,
        config: await config(clinica),
        conexao: cx ? { status: cx.status, numero: cx.numero_exibicao, nome: cx.nome_verificado, modelo_status: cx.modelo_status, conectado_em: cx.conectado_em, limite: cx.limite || 250, aviso: cx.aviso || null } : { status: "desconectado" },
        mes: { enviados, custo: Math.round(enviados * custo * 100) / 100, confirmados, remarcar },
        pessoas24h: pessoas, parados: parados.data || [],
        envios: env || [],
      });
    }
    if (acao === "salvar") {
      const c = b.config || {};
      const hr = (x: unknown, p: string) => /^\d{2}:\d{2}$/.test(String(x)) ? String(x) : p;
      const linha = { clinica_id: clinica, ativo: !!c.ativo, modo: c.modo === "automatico" ? "automatico" : "manual",
        horas_antes: Math.min(72, Math.max(1, Math.round(Number(c.horas_antes) || 24))),
        janela_inicio: hr(c.janela_inicio, "08:00"), janela_fim: hr(c.janela_fim, "20:00"),
        telefone_contato: String(c.telefone_contato || "").trim().slice(0, 30) || null, atualizado_em: new Date().toISOString(), atualizado_por: u.id };
      if (linha.janela_inicio >= linha.janela_fim) return res({ erro: "O horário inicial precisa ser antes do final." }, 400);
      const cx = await conexao(clinica);
      if (linha.ativo && linha.modo === "automatico" && cx?.status !== "conectado") return res({ erro: "Conecte o WhatsApp Business da clínica antes de ligar o automático." }, 400);
      if (linha.telefone_contato && !telefone(linha.telefone_contato)) return res({ erro: "Confira o telefone da clínica, com DDD." }, 400);
      if (linha.ativo && linha.modo === "automatico" && !linha.telefone_contato) return res({ erro: "Informe o telefone da clínica. O lembrete mostra esse número para quem quiser falar com uma pessoa." }, 400);
      const { error: es } = await sb.from("bf_whats_config").upsert(linha);
      if (es) throw new Error("config: " + es.message);
      return res({ ok: true, config: linha });
    }
    if (acao === "iniciar") {
      if (!metaPronta()) return res({ erro: "A conexão com a Meta ainda está sendo liberada pela BlackSolutions." }, 503);
      const estado = crypto.randomUUID();
      await sb.from("bf_whats_conexao").upsert({ clinica_id: clinica, estado_oauth: estado, estado_criado: new Date().toISOString(), atualizado_em: new Date().toISOString() });
      const extras = encodeURIComponent(JSON.stringify({ setup: {}, featureType: "", sessionInfoVersion: "3" }));
      /* A pagina whatsapp-conectar.html usa o componente oficial da Meta. O endereco antigo fica
         de reserva, para quando o navegador bloqueia o componente. */
      const url = `https://www.facebook.com/v23.0/dialog/oauth?client_id=${APP_ID}&config_id=${CONFIG_ID}&response_type=code&override_default_response_type=true&redirect_uri=${encodeURIComponent(RETORNO)}&state=${estado}&extras=${extras}`;
      return res({ ok: true, url, estado, app_id: APP_ID, config_id: CONFIG_ID });
    }
    if (acao === "conectar") {
      if (!metaPronta()) return res({ erro: "A conexão com a Meta ainda está sendo liberada." }, 503);
      const cx = await conexao(clinica);
      const code = String(b.code || ""), estado = String(b.state || "");
      if (!code || !cx?.estado_oauth || cx.estado_oauth !== estado || Date.now() - new Date(cx.estado_criado).getTime() > 30 * 60e3) return res({ erro: "A conexão expirou. Tente de novo." }, 400);
      /* O codigo do componente oficial e trocado sem endereco de retorno; o do endereco, com ele. */
      const volta = b.componente === true ? "" : `&redirect_uri=${encodeURIComponent(RETORNO)}`;
      const tr = await fetch(`${G}/oauth/access_token?client_id=${APP_ID}&client_secret=${APP_SECRET}${volta}&code=${encodeURIComponent(code)}`);
      const tj = await tr.json().catch(() => ({}));
      if (!tr.ok || !tj.access_token) return res({ erro: erroMeta(tj) }, 400);
      const token = String(tj.access_token);
      const dt = await fetch(`${G}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${APP_ID}|${APP_SECRET}`).then((r) => r.json()).catch(() => ({}));
      const esc = (dt?.data?.granular_scopes || []).find((s: any) => s.scope === "whatsapp_business_management");
      const contas: string[] = (esc?.target_ids || []).map(String);
      if (!contas.length) return res({ erro: "Não encontrei a conta WhatsApp Business escolhida. Refaça a conexão." }, 400);
      const opcoes: any[] = [];
      for (const waba of contas) {
        const { ok, j: nums } = await graph(`/${waba}/phone_numbers?fields=id,display_phone_number,verified_name`, token);
        if (!ok) return res({ erro: "A Meta não mostrou os números da conta: " + erroMeta(nums) }, 400);
        for (const n of nums?.data || []) opcoes.push({ waba, id: String(n.id), display_phone_number: n.display_phone_number || "", verified_name: n.verified_name || "" });
      }
      if (!opcoes.length) return res({ erro: "A conta não tem número de WhatsApp. Adicione um número na Meta e conecte de novo." }, 400);
      /* So o que a Meta confirmou no acesso vale; o aviso da janela serve para escolher. */
      const pedido = String(b.phone_number_id || "");
      const certo = pedido ? opcoes.find((o) => o.id === pedido && (!b.waba_id || o.waba === String(b.waba_id))) : opcoes.length === 1 ? opcoes[0] : null;
      if (pedido && !certo) return res({ erro: "O número escolhido na Meta não veio na autorização. Refaça a conexão." }, 400);
      if (certo) { const r = await ligarNumero(clinica, cx, certo.waba, certo, token); return r.ok ? res(r) : res({ erro: r.erro }, 400); }
      /* Mais de um numero e a Meta nao disse qual: a clinica escolhe, em vez de o sistema adivinhar. */
      await gravarConexao({ clinica_id: clinica, estado_oauth: null, opcoes: { token, numeros: opcoes, pendente: cx.opcoes?.pendente || null }, atualizado_em: agoraISO() });
      return res({ ok: true, escolher: opcoes.map((o) => ({ id: o.id, numero: o.display_phone_number, nome: o.verified_name })) });
    }
    if (acao === "escolher") {
      const cx = await conexao(clinica);
      const guardado = cx?.opcoes?.token ? cx.opcoes : null;
      const o = Date.now() - new Date(cx?.atualizado_em || 0).getTime() < 30 * 60e3 ? (guardado?.numeros || []).find((x: any) => x.id === String(b.phone_number_id || "")) : null;
      if (!o) return res({ erro: "A escolha expirou. Conecte de novo." }, 400);
      const r = await ligarNumero(clinica, cx, o.waba, o, guardado.token);
      return r.ok ? res(r) : res({ erro: r.erro }, 400);
    }
    if (acao === "desconectar") {
      await sb.from("bf_whats_conexao").update({ token: null, opcoes: null, aviso: null, status: "desconectado", atualizado_em: new Date().toISOString() }).eq("clinica_id", clinica);
      await sb.from("bf_whats_config").update({ ativo: false, atualizado_em: new Date().toISOString() }).eq("clinica_id", clinica);
      return res({ ok: true });
    }
    const cx = await conexao(clinica);
    if (acao === "teste" || acao === "enviar") {
      if (cx?.status !== "conectado" || !cx.token) return res({ erro: "Conecte o WhatsApp Business da clínica primeiro." }, 400);
      if (!(await modeloAprovado(clinica, cx))) return res({ erro: "A Meta ainda está aprovando o modelo da mensagem (costuma levar minutos). Tente mais tarde." }, 409);
      const contato = String((await config(clinica)).telefone_contato || "");
      if (!telefone(contato)) return res({ erro: "Informe o telefone da clínica em Confirmação e Alertas e salve antes de enviar." }, 400);
      const { data: cl } = await sb.from("clinicas").select("nome").eq("id", clinica).maybeSingle();
      if (acao === "teste") {
        const para = telefone(b.telefone);
        if (!para) return res({ erro: "Digite um celular com DDD. Para outro país, comece com + e o código do país." }, 400);
        const hoje = isoSP(agoraSP());
        const r = await enviarModelo(cx, para, "teste", cl?.nome || "clínica", hoje, "10:00", contato, "teste");
        if (r.cartao) await sb.from("bf_whats_conexao").update({ aviso: "cartao" }).eq("clinica_id", clinica);
        return r.ok ? res({ ok: true }) : res({ erro: r.erro }, 400);
      }
      const { data: ag } = await sb.from("registros").select("id,dados").eq("clinica_id", clinica).eq("colecao", "agendamentos").eq("id", String(b.agendamento_id || "")).eq("excluido", false).maybeSingle();
      if (!ag) return res({ erro: "Atendimento não encontrado. Aguarde a sincronização e tente de novo." }, 404);
      const r = await lembrete(clinica, cx, cl?.nome || "clínica", contato, await preco(), ag, "manual");
      return r.ok ? res({ ok: true }) : res({ erro: "Não enviado: " + r.motivo }, 400);
    }
    return res({ erro: "Ação desconhecida" }, 400);
  } catch (e) {
    console.error("bf-whatsapp", (e as Error).message);
    return res({ erro: "Não foi possível concluir agora." }, 500);
  }
});
