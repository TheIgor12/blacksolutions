import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * BlackFlow 1.73.0: retorno do WhatsApp (Meta) para o sistema.
 *
 * Recebe da Meta, com assinatura conferida (X-Hub-Signature-256):
 *  - situacao de cada mensagem (enviada, entregue, lida, falhou);
 *  - toque no botao "Confirmar presenca": o horario vira Confirmado na agenda;
 *  - toque em "Preciso remarcar": o horario fica marcado para a clinica ligar
 *    (nao desmarca sozinho, para nao liberar o horario sem a clinica saber);
 *  - resposta PARAR/SAIR: a ficha passa a nao receber lembretes.
 * Nao grava o texto livre das conversas.
 */

const sb = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", { auth: { persistSession: false } });
const SEGREDO = Deno.env.get("META_APP_SECRET") || "";
const VERIFICA = Deno.env.get("META_VERIFY_TOKEN") || "";
const agora = () => new Date().toISOString();

async function assinaturaOk(corpo: string, cab: string) {
  if (!SEGREDO || !cab.startsWith("sha256=")) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(SEGREDO), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(corpo)));
  const hex = [...sig].map((x) => x.toString(16).padStart(2, "0")).join("");
  const esperado = cab.slice(7);
  if (hex.length !== esperado.length) return false;
  let d = 0;
  for (let i = 0; i < hex.length; i++) d |= hex.charCodeAt(i) ^ esperado.charCodeAt(i);
  return d === 0;
}
async function hash(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function mudarAgendamento(clinica: string, agId: string, f: (d: any) => any) {
  const { data } = await sb.from("registros").select("dados").eq("clinica_id", clinica).eq("colecao", "agendamentos").eq("id", agId).maybeSingle();
  if (!data) return;
  const nd = f({ ...(data.dados || {}) });
  if (nd) await sb.from("registros").update({ dados: nd }).eq("clinica_id", clinica).eq("colecao", "agendamentos").eq("id", agId);
}
const ordem: Record<string, number> = { enviando: 0, enviado: 1, entregue: 2, lido: 3, falhou: 4 };
const traduz: Record<string, string> = { sent: "enviado", delivered: "entregue", read: "lido", failed: "falhou" };

Deno.serve(async (req) => {
  const u = new URL(req.url);
  if (req.method === "GET") {
    const ok = VERIFICA && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === VERIFICA;
    return new Response(ok ? (u.searchParams.get("hub.challenge") || "") : "proibido", { status: ok ? 200 : 403 });
  }
  if (req.method !== "POST") return new Response("", { status: 405 });
  const corpo = await req.text();
  if (!(await assinaturaOk(corpo, req.headers.get("x-hub-signature-256") || ""))) return new Response("assinatura", { status: 401 });
  let j: any = {};
  try { j = JSON.parse(corpo); } catch { return new Response("", { status: 200 }); }
  try {
    for (const e of j?.entry || []) for (const ch of e?.changes || []) {
      const v = ch?.value || {};
      const pid = String(v?.metadata?.phone_number_id || "");
      if (!pid) continue;
      const { data: cx } = await sb.from("bf_whats_conexao").select("clinica_id").eq("phone_number_id", pid).maybeSingle();
      if (!cx) continue;
      const clinica = cx.clinica_id;
      for (const s of v.statuses || []) {
        const novo = traduz[String(s.status)];
        if (!novo) continue;
        const { data: env } = await sb.from("bf_whats_envios").select("id,status").eq("clinica_id", clinica).eq("meta_id", String(s.id)).maybeSingle();
        if (!env || (ordem[novo] ?? 0) < (ordem[env.status] ?? 0)) continue;
        await sb.from("bf_whats_envios").update({ status: novo, erro: novo === "falhou" ? String(s?.errors?.[0]?.title || "falhou").slice(0, 200) : null,
          custo_estimado: novo === "falhou" ? 0 : undefined, atualizado_em: agora() }).eq("id", env.id);
      }
      for (const m of v.messages || []) {
        const de = String(m.from || "");
        const payload = String(m?.button?.payload || m?.interactive?.button_reply?.id || "");
        const [tipo, agId, dataEnv] = payload.split("|");
        if ((tipo === "C" || tipo === "R") && agId) {
          /* A resposta vale só para a mensagem de origem e para o dia que ela anunciou. */
          const ctx = String(m?.context?.id || "");
          if (!ctx) continue;
          const { data: env } = await sb.from("bf_whats_envios").select("id,agendamento_id,data_atendimento").eq("clinica_id", clinica).eq("meta_id", ctx).maybeSingle();
          if (!env || env.agendamento_id !== agId || (dataEnv && env.data_atendimento !== dataEnv)) continue;
          const { data: atual } = await sb.from("registros").select("dados").eq("clinica_id", clinica).eq("colecao", "agendamentos").eq("id", agId).maybeSingle();
          if (!atual || String(atual.dados?.data || "") !== String(env.data_atendimento || "")) {
            await sb.from("bf_whats_envios").update({ resposta: "desatualizada", atualizado_em: agora() }).eq("id", env.id);
            continue;
          }
          await sb.from("bf_whats_envios").update({ resposta: tipo === "C" ? "confirmou" : "remarcar", atualizado_em: agora() }).eq("id", env.id);
          await mudarAgendamento(clinica, agId, (d) => {
            if (/desmarc|cancel|falt|atendid|conclu/i.test(String(d.status || ""))) return null;
            if (tipo === "C") return { ...d, status: "Confirmado", confResposta: "Confirmou pelo WhatsApp", confRespostaEm: agora() };
            return { ...d, waResposta: "remarcar", confResposta: "Pediu para remarcar pelo WhatsApp", confRespostaEm: agora() };
          });
          continue;
        }
        const texto = String(m?.text?.body || "").trim().toLowerCase();
        if (/^(parar|sair|stop|cancelar lembretes?)$/.test(texto)) {
          const hsh = await hash(clinica + de);
          const { data: env } = await sb.from("bf_whats_envios").select("paciente_id").eq("clinica_id", clinica).eq("telefone_hash", hsh).order("criado_em", { ascending: false }).limit(1).maybeSingle();
          if (!env?.paciente_id) continue;
          const { data: p } = await sb.from("registros").select("dados").eq("clinica_id", clinica).eq("colecao", "pacientes").eq("id", env.paciente_id).maybeSingle();
          if (p) await sb.from("registros").update({ dados: { ...(p.dados || {}), waBloqueado: true, waBloqueadoEm: agora() } }).eq("clinica_id", clinica).eq("colecao", "pacientes").eq("id", env.paciente_id);
        }
      }
    }
  } catch (e) {
    console.error("bf-whatsapp-webhook", (e as Error).message);
  }
  return new Response("", { status: 200 });
});
