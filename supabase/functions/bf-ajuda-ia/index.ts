import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * BlackFlow 1.73.0: Tati com IA (Google Gemini), so para ensinar a usar o BlackFlow.
 *
 * - A chave do Gemini fica no servidor (segredo GEMINI_API_KEY), nunca no navegador.
 * - Vai para o Gemini somente: a pergunta (com numeros longos apagados, como
 *   CPF e telefone), o segmento da clinica e a base de ajuda aprovada
 *   (bf_tati_faq). Nenhum dado de paciente, agenda ou financeiro e enviado.
 * - Limite de 40 perguntas por clinica por dia, para o custo ficar previsivel.
 * - Sem a chave, responde que a IA ainda nao foi ativada (a ajuda local segue).
 */

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS", "Content-Type": "application/json" };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: cors });
const sb = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", { auth: { persistSession: false } });
const KEY = Deno.env.get("GEMINI_API_KEY") || "";
const MODELO = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";
const usos = new Map<string, { dia: string; n: number }>();

const EXTRA = [
  "WhatsApp automatico: em Configuracoes > WhatsApp automatico a clinica conecta a propria conta WhatsApp Business da Meta e cadastra o cartao dela na Meta. A Meta cobra por mensagem direto da clinica (cerca de R$ 0,035 por lembrete); a BlackSolutions nao cobra nada sobre as mensagens.",
  "Confirmacao e Alertas: escolha Manual (abre o WhatsApp com a mensagem pronta, voce envia) ou Automatico (o sistema envia sozinho X horas antes do horario, so dentro da janela de horario escolhida). A paciente toca em Confirmar presenca e a agenda fica Confirmado sozinha; se tocar em Preciso remarcar, o horario aparece marcado para a clinica ligar.",
  "Se a paciente responder PARAR, ela deixa de receber lembretes automaticos.",
];
const limpa = (s: string) => s.replace(/\d[\d.\-\/\s()]{6,}\d/g, "[número removido]").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[e-mail removido]");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ erro: "Método não permitido" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body?.acao === "status") return reply({ ia: !!KEY, modelo: KEY ? MODELO : null });
    const tk = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(tk);
    if (!u?.user) return reply({ erro: "Faça login para utilizar a ajuda." }, 401);
    const clinic = typeof body?.clinica_id === "string" ? body.clinica_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(clinic)) return reply({ erro: "Clínica inválida." }, 400);
    const { data: m } = await sb.from("membros").select("user_id").eq("clinica_id", clinic).eq("user_id", u.user.id).maybeSingle();
    if (!m) return reply({ erro: "Sem acesso à clínica." }, 403);
    const q = limpa(typeof body?.pergunta === "string" ? body.pergunta.trim() : "");
    if (!q || q.length > 600) return reply({ erro: "Escreva uma dúvida de até 600 caracteres." }, 400);
    if (!KEY) return reply({ modo: "sem_chave", resposta: "A IA da Tati ainda não foi ativada pela BlackSolutions. Use as respostas verificadas ou fale com o suporte." });
    const dia = new Date().toISOString().slice(0, 10), uso = usos.get(clinic);
    if (uso && uso.dia === dia && uso.n >= 40) return reply({ modo: "limite", resposta: "A clínica chegou ao limite de perguntas à IA de hoje. Amanhã libera de novo; as respostas verificadas continuam disponíveis." });
    usos.set(clinic, { dia, n: uso && uso.dia === dia ? uso.n + 1 : 1 });
    const [{ data: faq }, { data: cl }] = await Promise.all([
      sb.from("bf_tati_faq").select("topic,question,answer,view_label").eq("approved", true).limit(120),
      sb.from("clinicas").select("segmento").eq("id", clinic).maybeSingle(),
    ]);
    const docs = [...(faq || []).map((f: any) => `${f.topic} | ${f.question} | ${f.answer}${f.view_label ? " (tela: " + f.view_label + ")" : ""}`), ...EXTRA].join("\n");
    const seg = String(cl?.segmento || "clínica");
    const sistema = `Você é a Tati, assistente do software BlackFlow (gestão de ${seg}). Responda em português do Brasil, curto, em palavras simples, com o caminho das telas (ex.: Configurações > Agenda e mensagens). Use só o que está na DOCUMENTAÇÃO; se não estiver, diga que não sabe e indique o suporte (suporte@blacksolutions.net.br). Não dê diagnóstico, tratamento, dose, conselho jurídico ou financeiro. Nunca peça nem repita dados de pacientes.\nDOCUMENTAÇÃO:\n${docs}`;
    const hist = Array.isArray(body?.historico) ? body.historico.slice(-4).map((x: any) => ({ role: x?.de === "tati" ? "model" : "user", parts: [{ text: limpa(String(x?.texto || "")).slice(0, 600) }] })) : [];
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [...hist, { role: "user", parts: [{ text: q }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 500 } }),
    });
    if (!r.ok) return reply({ modo: "indisponivel", resposta: "A IA está temporariamente indisponível. Consulte as respostas verificadas ou fale com o suporte." });
    const j = await r.json();
    const answer = (j?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("").trim();
    return reply({ modo: "ia", resposta: answer || "Não encontrei uma resposta segura para essa dúvida. Fale com o suporte." });
  } catch (_) {
    return reply({ modo: "indisponivel", resposta: "Não foi possível consultar a IA neste momento." });
  }
});
