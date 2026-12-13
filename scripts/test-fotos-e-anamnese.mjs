/* Navegacao entre fotos e respiro da anamnese.
   Em 13/12/2026 a podologa pediu duas coisas: passar da foto aberta para a
   vizinha sem fechar a janela, por seta no computador e por deslize no
   celular; e parar de ver as respostas da anamnese amontoadas uma do lado da
   outra. Este teste prende as duas. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function recortar(nome) {
  const i = index.indexOf('function ' + nome + '(');
  assert.notEqual(i, -1, 'nao achei a funcao ' + nome);
  let j = index.indexOf('{', i), n = 0;
  for (let k = j; k < index.length; k++) {
    if (index[k] === '{') n++;
    else if (index[k] === '}') { n--; if (!n) { j = k; break } }
  }
  return index.slice(i, j + 1);
}

const foto = (id, data) => ({id, data, pacienteId: 'p1', area: 'Pé direito', momento: 'Depois'});
const S = {fotos: [foto('a', '2026-10-01'), foto('b', '2026-12-05'), foto('c', '2026-11-02'),
                   {id: 'z', data: '2026-12-09', pacienteId: 'outro', area: 'Pé'}]};
const pintadas = [];
const ctx = vm.createContext({
  S, console,
  pode: () => true,
  openModal: html => pintadas.push(html),
  closeModal: () => pintadas.push(null),
  fotoCarregar: () => {},
  fotoMini: () => '',
  esc: v => String(v ?? ''),
  br: v => String(v ?? ''),
  document: {addEventListener: () => {}},
  $: () => null,
});
vm.runInContext([recortar('fotoFilaDe'), recortar('fotoVer'), recortar('fotoVerIr'),
                 recortar('fotoVerPintar'), recortar('fotoVerGestos'),
                 'var FV={fila:[],i:0};'].join('\n'), ctx);
const {fotoFilaDe, fotoVer, fotoVerIr} = ctx;

let passou = 0;
const ok = (nome, fn) => { fn(); passou++; console.log('  ok ' + nome) };

ok('a fila vai da foto mais recente para a mais antiga', () => {
  assert.deepEqual(fotoFilaDe(S.fotos[0]), ['b', 'c', 'a']);
});

ok('a fila e so do paciente daquela foto', () => {
  assert.ok(!fotoFilaDe(S.fotos[0]).includes('z'), 'foto de outro paciente entrou na fila');
});

ok('abrir uma foto posiciona a fila nela', () => {
  fotoVer('c');
  assert.deepEqual(ctx.FV.fila, ['b', 'c', 'a']);
  assert.equal(ctx.FV.i, 1);
});

ok('a seta anda para a vizinha nos dois sentidos', () => {
  fotoVer('c');
  fotoVerIr(1);  assert.equal(ctx.FV.fila[ctx.FV.i], 'a', 'para frente vai para a mais antiga');
  fotoVerIr(-1); assert.equal(ctx.FV.fila[ctx.FV.i], 'c');
  fotoVerIr(-1); assert.equal(ctx.FV.fila[ctx.FV.i], 'b', 'para tras vai para a mais recente');
});

ok('a fila da a volta em vez de travar na ponta', () => {
  fotoVer('b');
  fotoVerIr(-1); assert.equal(ctx.FV.fila[ctx.FV.i], 'a', 'da primeira para tras cai na ultima');
  fotoVerIr(1);  assert.equal(ctx.FV.fila[ctx.FV.i], 'b');
});

ok('uma fila recebida de fora manda na ordem', () => {
  fotoVer('a', ['a', 'b']);
  assert.deepEqual(ctx.FV.fila, ['a', 'b']);
  fotoVerIr(1);
  assert.equal(ctx.FV.fila[ctx.FV.i], 'b');
});

ok('foto sozinha nao quebra nem oferece navegacao', () => {
  fotoVer('z');
  assert.deepEqual(ctx.FV.fila, ['z']);
  pintadas.length = 0;
  fotoVerIr(1);
  assert.equal(ctx.FV.i, 0);
  assert.equal(pintadas.length, 0, 'com uma foto so nao ha por que repintar');
});

ok('a janela mostra a posicao e desliga a seta quando nao ha vizinha', () => {
  pintadas.length = 0; fotoVer('c');
  assert.match(pintadas[0], /foto 2 de 3/);
  assert.ok(!/disabled/.test(pintadas[0]), 'com tres fotos as setas ficam ativas');
  pintadas.length = 0; fotoVer('z');
  assert.ok(/disabled/.test(pintadas[0]), 'com uma foto so a seta tem de vir desligada');
  assert.ok(!/foto 1 de 1/.test(pintadas[0]), 'nao faz sentido anunciar foto 1 de 1');
});

ok('a anamnese separa as respostas do botao de limpar', () => {
  const fn = recortar('bfAnamOpcoes');
  assert.ok(fn.includes('class="ana-opts"'), 'o grupo de respostas tem de ter classe propria');
  assert.ok(fn.includes('class="ana-limpar"'), 'Limpar resposta saiu da fila dos botoes');
  assert.ok(!/style="display:flex;gap:8px/.test(fn), 'sobrou estilo embutido apertado');
});

ok('no celular a lista da anamnese ganha altura em vez de perder o rolo', () => {
  const css = index.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.ok(/\.ana-rolo\{max-height:52vh;overflow:auto/.test(css), 'no computador a lista mantem o rolo');
  const estreito = css.slice(css.indexOf('@media(max-width:700px){'));
  assert.ok(/\.ana-rolo\{max-height:calc\(100dvh - 310px\);min-height:300px\}/.test(estreito),
    'no celular a lista precisa de altura: 52vh mostra duas perguntas');
  assert.ok(!/\.ana-rolo\{[^}]*overflow:visible/.test(estreito),
    'o rolo proprio tem de ficar: e ele que guarda a posicao de leitura no repinte');
  assert.ok(/\.ana-opts \.btn,\.modal \.ana-opts \.btn\{flex:1 1 calc\(50% - 5px\);min-height:46px!important\}/.test(estreito),
    'no celular as respostas ficam em duas colunas, com alvo de toque de 46px');
});

ok('responder nao joga a lista de volta para o topo', () => {
  const fn = recortar('anaPintar');
  assert.ok(/const onde\s*=\s*antes\s*\?\s*antes\.scrollTop/.test(fn),
    'anaPintar tem de ler a posicao antes de trocar o conteudo da janela');
  assert.ok(fn.indexOf('scrollTop=onde') > fn.indexOf('openModal('),
    'e tem de devolver a posicao depois de repintar, nao antes');
});

ok('o alvo de toque da resposta vence a folha que o modulo injeta depois', () => {
  const css = index.match(/<style>([\s\S]*?)<\/style>/)[1];
  const modulo = fs.readFileSync(new URL('../bf-workflow-124.js', import.meta.url), 'utf8');
  assert.ok(/\.modal \.btn\{min-height:40px!important/.test(modulo),
    'se o modulo parar de fixar 40px, a especificidade extra daqui pode sair junto');
  assert.ok(/\.ana-opts \.btn,\.modal \.ana-opts \.btn\{min-height:44px!important/.test(css),
    'sem o .modal no seletor a regra do modulo ganha por ser a ultima a carregar');
});

ok('a seta da foto continua a vista no celular', () => {
  const css = index.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.ok(!/pointer:coarse\)\{\.fv-seta\{display:none/.test(css),
    'esconder a seta no toque deixa quem nao descobre o deslize sem saida');
  assert.ok(/@media\(max-width:700px\)\{\.fv-seta\{width:38px/.test(css));
});

console.log('Fotos e anamnese: ' + passou + ' verificacoes passaram.');
