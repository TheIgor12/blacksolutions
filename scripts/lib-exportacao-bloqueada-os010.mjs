/* Candidato OS010. Sem ligação com Supabase, Storage ou frontend.
 * Os adaptadores devem verificar sessão no Auth, vínculo vigente, corte por
 * inadimplência no servidor e entregar snapshot filtrado (não dados de cache).
 * A trilha deve ser persistida antes da entrega; não precisa copiar conteúdo.
 * Não é um backup; mídia e tabelas fora de registros não são exportadas.
 */
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const maxBytes = 5 * 1024 * 1024;
const maxRows = 5000;
const common = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};
function reply(status, erro) {
  return new Response(JSON.stringify({erro}), {status, headers:common});
}
export function criarExportadorDeRegistros({ verificarSessao, consultarAcesso, lerSnapshot, auditarEntrega }) {
  async function pode(escopo) {
    const a = await consultarAcesso(escopo);
    return a?.clinica === escopo.clinica && a?.usuario === escopo.usuario &&
      a.papel === 'admin' && a.estado === 'bloqueada_por_inadimplencia';
  }
  return async (req) => {
    if (req.method !== 'POST') return reply(405, 'Método inválido.');
    const auth = req.headers.get('authorization');
    if (!auth || !/^Bearer [\w.-]{20,4096}$/.test(auth)) return reply(401, 'Sessão inválida.');
    const input = await req.json().catch(() => null);
    if (!input || typeof input.clinica !== 'string' || !uuid.test(input.clinica)) return reply(400, 'Clínica inválida.');
    try {
      const usuario = await verificarSessao(auth);
      if (!usuario || typeof usuario.id !== 'string' || !uuid.test(usuario.id)) return reply(401, 'Sessão inválida.');
      const escopo = Object.freeze({ clinica:input.clinica, usuario:usuario.id });
      if (!await pode(escopo)) return reply(403, 'Exportação não autorizada.');
      const snap = await lerSnapshot(escopo, maxRows + 1);
      if (snap?.limiteExcedido === true || (Array.isArray(snap?.linhas) && snap.linhas.length > maxRows)) {
        return reply(413, 'Exportação não gerada: limite de registros excedido.');
      }
      if (!Array.isArray(snap?.linhas) || snap.linhas.some(r => !r || r.clinica_id !== escopo.clinica ||
          r.excluido !== false || typeof r.id !== 'string' || typeof r.colecao !== 'string')) {
        return reply(503, 'Não foi possível preparar a exportação.');
      }
      const dados = JSON.stringify({
        formato: 'blackflow-registros-os010-v1',
        completo: false,
        naoInclui: ['arquivos de Storage', 'tabelas fora de registros'],
        clinica: escopo.clinica,
        registros:snap.linhas.map(r => ({ id:r.id, colecao:r.colecao, dados:r.dados })),
      });
      const bytes = new TextEncoder().encode(dados);
      if (bytes.length > maxBytes) return reply(413, 'Exportação não gerada: limite de tamanho excedido.');
      if ((await verificarSessao(auth))?.id !== escopo.usuario) return reply(401, 'Sessão inválida.');
      if (!await pode(escopo)) return reply(403, 'Exportação não autorizada.');
      if (await auditarEntrega({ ...escopo, tipo:'exportacao_estruturada_parcial', total:snap.linhas.length }) !== true) {
        return reply(503, 'Não foi possível registrar a exportação.');
      }
      return new Response(bytes, {status:200, headers:{
        ...common,
        'Content-Disposition': 'attachment; filename="blackflow-registros-parcial.json"',
      }});
    } catch {
      return reply(503, 'Não foi possível preparar a exportação.');
    }
  };
}
