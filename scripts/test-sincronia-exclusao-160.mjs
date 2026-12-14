/* Dono: sincronização entre aparelhos (1.60.0).
   Cobre as três falhas que deixavam o celular desencontrado do notebook:
   exclusão que não chegava, coleção descartada em silêncio e cursor que
   passava por cima de registro nunca entregue. */
import fs from 'node:fs';
import vm from 'node:vm';

const raiz = new URL('..', import.meta.url).pathname;
const index = fs.readFileSync(raiz + 'index.html', 'utf8');
const sincronia = fs.readFileSync(raiz + 'bf-sincronia-138.js', 'utf8');

function recortar(nome) {
  const i = index.indexOf('function ' + nome + '(');
  if (i < 0) throw new Error('não achei a função ' + nome);
  let j = index.indexOf('{', i), n = 0;
  for (let k = j; k < index.length; k++) {
    if (index[k] === '{') n++;
    else if (index[k] === '}') { n--; if (!n) { j = k; break } }
  }
  return index.slice(i, j + 1);
}

const fonte = [
  'var SEGMENTOS={};',
  recortar('bfRegCanon'), recortar('bfRegMesmo'), recortar('bfHashMesmo'),
  recortar('bfRegBase'), recortar('bfEcoProprio'), recortar('temAlteracaoLocal'),
  recortar('aplicarRemoto'),
  'function defaultState(){return {config:{}}}',
].join('\n');

function bancada() {
  const S = { agendamentos: [], lancamentos: [], config: {} };
  const NV = { hashes: {}, conflitos: {}, papel: 'admin', segmento: 'podologia' };
  const conflitos = [];
  const ctx = vm.createContext({
    S, NV, console,
    bfRegistrarConflito: (k, razao, seq) => conflitos.push({ k, razao, seq }),
    persistirNuvem: () => {}, bfConflitosResolverAuto: () => {}, setTimeout: () => {},
  });
  vm.runInContext(fonte, ctx);
  return { S, NV, conflitos, ctx };
}

let falhas = 0;
const caso = (nome, fn) => {
  try { fn(); console.log('  ok   ' + nome) }
  catch (e) { falhas++; console.log('  FALHA ' + nome + ': ' + e.message) }
};
const exigir = (cond, msg) => { if (!cond) throw new Error(msg) };
const ag = (extra = {}) => ({ id: 'A1', data: '2026-12-15', hora: '11:00', paciente: 'Paula', ...extra });
const linha = (excluido, dados) => ({ colecao: 'agendamentos', id: 'A1', dados, excluido, seq: 999 });

console.log('Sincronização entre aparelhos, versão 1.60.0');

caso('exclusão feita no notebook some da agenda do celular', () => {
  const b = bancada(), d = ag();
  b.S.agendamentos.push({ ...d });
  b.NV.hashes['agendamentos:A1'] = JSON.stringify(d);
  b.ctx.aplicarRemoto(linha(true, d));
  exigir(b.S.agendamentos.length === 0, 'o agendamento continuou ocupando o horário');
  exigir(b.conflitos.length === 0, 'virou divergência sem necessidade');
});

caso('exclusão também vale quando o aparelho não guardou a marca', () => {
  const b = bancada();
  b.S.agendamentos.push(ag());
  b.ctx.aplicarRemoto(linha(true, ag()));
  exigir(b.S.agendamentos.length === 0, 'o agendamento continuou ocupando o horário');
});

caso('registro de coleção desconhecida não é mais descartado em silêncio', () => {
  const b = bancada();
  b.ctx.aplicarRemoto({ colecao: 'jornadas', id: 'X9', dados: { id: 'X9' }, excluido: false, seq: 1000 });
  exigir(b.conflitos.length === 1, 'o registro sumiu sem deixar rastro');
  exigir(/colecao|coleção/.test(b.conflitos[0].razao), 'a divergência não diz o motivo');
});

caso('alteração local de verdade ainda é tratada como divergência', () => {
  const b = bancada(), d = ag();
  b.S.agendamentos.push({ ...d, hora: '14:00' });
  b.NV.hashes['agendamentos:A1'] = JSON.stringify(d);
  b.ctx.aplicarRemoto(linha(true, d));
  exigir(b.conflitos.length === 1, 'a alteração deste aparelho foi descartada sem aviso');
});

caso('agendamento excluído na nuvem libera o horário mesmo com edição local', () => {
  const t = sincronia.slice(sincronia.indexOf("if(at?.excluido&&aqui)"), sincronia.indexOf("if(at?.excluido&&aqui)") + 1400);
  exigir(/col==='agendamentos'/.test(t), 'não trata agendamento à parte');
  exigir(/bfArquivarVersao\(k,\{dados:aqui/.test(t), 'não guarda a versão deste aparelho antes de excluir');
  exigir(/arr\.splice\(j,1\)/.test(t), 'não retira o agendamento da agenda');
  exigir(/segurar\(k,'Excluído na nuvem, editado neste aparelho'/.test(t), 'deixou de segurar lançamento para conferência');
});

caso('lançamento excluído na nuvem continua esperando conferência', () => {
  const i = sincronia.indexOf("if(at?.excluido&&aqui)");
  const t = sincronia.slice(i, i + 1400);
  const corteAg = t.indexOf("if(col==='agendamentos')");
  const depois = t.slice(t.indexOf('return segurar'));
  exigir(corteAg > 0 && depois.startsWith('return segurar'), 'o caminho de dinheiro foi alterado sem querer');
});

caso('a atualização obriga uma releitura completa da clínica', () => {
  const versao = JSON.parse(fs.readFileSync(raiz + 'versao.json', 'utf8')).versao;
  exigir(index.includes("const BF_RECONCILIAR='" + versao + "'"),
    'a marca de releitura não acompanha a versão publicada');
  exigir(/if\(NV\.reconc!==BF_RECONCILIAR\)\{NV\.cursor=0\}/.test(index), 'o cursor não volta ao início');
  exigir(/reconc:NV\.reconc\|\|''/.test(index), 'a marca não é gravada junto com o cursor');
  exigir(/NV\.reconc=BF_RECONCILIAR;persistirNuvem\(\)/.test(index), 'a marca nunca é fechada');
});

caso('a marca só fecha depois que a leitura chega ao fim', () => {
  const i = index.indexOf('NV.reconc=BF_RECONCILIAR;persistirNuvem()');
  const antes = index.lastIndexOf('if(!data||data.length<250)break;', i);
  exigir(antes > 0 && antes < i, 'a marca fecharia antes de a leitura terminar');
});

console.log(falhas ? '\n' + falhas + ' verificação(ões) falharam' : '\n8 verificações passaram');
process.exit(falhas ? 1 : 0);
