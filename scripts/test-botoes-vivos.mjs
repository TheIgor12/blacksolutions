/* Todo botao que a pessoa clica tem de chamar alguma coisa que existe.
   Em 13/12/2026 a podologa relatou que "Seguir com agendamento" nao fazia
   nada. A funcao existia, mas tinha sido escrita dentro de avisoPaciente, e
   um onclick so enxerga o escopo global. O navegador engole o ReferenceError
   em silencio e o botao vira enfeite.
   Este teste varre todo manipulador escrito no HTML e nos arquivos bf-*.js e
   cobra que a funcao chamada exista no escopo global. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

/* acorn vem instalado ao lado do playwright, pelo mesmo passo do workflow.
   Sem um analisador de verdade nao da para separar o que e declarado no
   escopo global do que esta escrito dentro de outra funcao, que foi
   exatamente o caso do botao Seguir com agendamento. */
let acorn;
for (const base of ['/opt/npm-tools/package.json', import.meta.url]) {
  try { acorn = createRequire(base)('acorn'); break } catch (e) {}
}
if (!acorn) throw new Error('acorn nao encontrado: instale-o junto do playwright antes de rodar este teste');
const raiz = new URL('../', import.meta.url);
const ler = f => fs.readFileSync(new URL(f, raiz), 'utf8');

const indexHtml = ler('index.html');
const arquivosJs = fs.readdirSync(new URL('.', raiz))
  .filter(n => /^bf-[\w-]+\.js$/.test(n)).sort();

/* Nomes que o proprio navegador oferece dentro de um manipulador. */
const DO_NAVEGADOR = new Set(['alert','confirm','prompt','event','this','window','document',
  'console','setTimeout','setInterval','clearTimeout','clearInterval','Number','String',
  'Boolean','Array','Object','JSON','Math','Date','parseInt','parseFloat','encodeURIComponent',
  'decodeURIComponent','isNaN','RegExp','Promise','fetch','open','print','close','require',
  'if','for','while','return','typeof','new','function','else','switch','case','catch','do','try']);

function globaisDe(codigo, origem) {
  let arvore;
  try { arvore = acorn.parse(codigo, {ecmaVersion: 2023, sourceType: 'script'}) }
  catch (e) { throw new Error('nao consegui ler ' + origem + ': ' + e.message) }
  const nomes = new Set();
  const doPadrao = p => {
    if (!p) return;
    if (p.type === 'Identifier') nomes.add(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => doPadrao(q.value || q.argument));
    else if (p.type === 'ArrayPattern') p.elements.forEach(doPadrao);
    else if (p.type === 'AssignmentPattern') doPadrao(p.left);
    else if (p.type === 'RestElement') doPadrao(p.argument);
  };
  for (const no of arvore.body) {
    if (no.type === 'FunctionDeclaration' && no.id) nomes.add(no.id.name);
    else if (no.type === 'ClassDeclaration' && no.id) nomes.add(no.id.name);
    else if (no.type === 'VariableDeclaration') no.declarations.forEach(d => doPadrao(d.id));
    else if (no.type === 'ExpressionStatement') {
      const e = no.expression;
      /* window.algo = ... tambem publica no escopo global. */
      if (e.type === 'AssignmentExpression' && e.left.type === 'MemberExpression'
          && e.left.object.type === 'Identifier'
          && (e.left.object.name === 'window' || e.left.object.name === 'globalThis')
          && e.left.property.type === 'Identifier') nomes.add(e.left.property.name);
    }
  }
  /* Varios modulos fazem const W=window e publicam como W.algo=... . O apelido
     vale tanto quanto o nome original, entao e preciso segui-lo. */
  const apelidos = new Set(['window', 'globalThis', 'self', 'top']);
  for (const m of codigo.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(window|globalThis|self)\b/g))
    apelidos.add(m[1]);
  const alvo = '(?:' + [...apelidos].join('|') + ')';
  for (const m of codigo.matchAll(new RegExp('\\b' + alvo + '\\.([A-Za-z_$][\\w$]*)\\s*=(?!=)', 'g'))) nomes.add(m[1]);
  return nomes;
}

const globais = new Set();
const blocos = [...indexHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(m => !/\bsrc=/i.test(m[1]) && !/type=["']module["']/i.test(m[1]));
blocos.forEach((m, i) => globaisDe(m[2], 'index.html bloco ' + i).forEach(n => globais.add(n)));
for (const nome of arquivosJs) globaisDe(ler(nome), nome).forEach(n => globais.add(n));

/* Manipuladores escritos a mao, tanto na pagina quanto dentro de template
   literal no JavaScript, que e como quase toda tela do BlackFlow e montada. */
const EVENTOS = 'click|change|input|submit|keydown|keyup|keypress|blur|focus|dblclick|mousedown|mouseup|mouseenter|mouseleave|touchstart|touchend|load|error|paste|contextmenu|wheel|scroll';
const fontes = [['index.html', indexHtml], ...arquivosJs.map(n => [n, ler(n)])];
const mortos = [];
const vistos = new Set();
let manipuladores = 0, chamadas = 0;

for (const [origem, texto] of fontes) {
  const re = new RegExp('\\bon(?:' + EVENTOS + ')\\s*=\\s*(["\'])([\\s\\S]*?)\\1', 'gi');
  for (const m of texto.matchAll(re)) {
    manipuladores++;
    /* O manipulador costuma ser montado por concatenacao ou por template
       literal. O que esta dentro de '+ ... +' ou de ${ ... } roda na hora de
       montar a tela, nao na hora do clique, e por isso nao entra na conta. */
    const corpo = m[2]
      .replace(/\$\{[^{}]*\}/g, '')
      .replace(/'\s*\+[\s\S]*?\+\s*'/g, '')
      .replace(/"\s*\+[\s\S]*?\+\s*"/g, '');
    for (const c of corpo.matchAll(/(^|[^\w$.\u0060'"])([A-Za-z_$][\w$]*)\s*\(/g)) {
      const nome = c[2];
      if (DO_NAVEGADOR.has(nome)) continue;
      chamadas++;
      if (globais.has(nome)) continue;
      const linha = texto.slice(0, m.index).split('\n').length;
      const chave = origem + ':' + nome;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      mortos.push({origem, linha, nome, trecho: corpo.slice(0, 90)});
    }
  }
}

if (mortos.length) {
  console.error('\nManipuladores que chamam funcao inexistente no escopo global:\n');
  for (const d of mortos) console.error('  ' + d.origem + ':' + d.linha + '  ' + d.nome + '()   em: ' + d.trecho);
  console.error('');
}
assert.equal(mortos.length, 0, mortos.length + ' botao(oes) chamando funcao que nao existe no escopo global');
assert.ok(manipuladores > 300, 'a varredura so achou ' + manipuladores + ' manipuladores; o padrao de busca deve ter quebrado');
assert.ok(chamadas > 300, 'a varredura so achou ' + chamadas + ' chamadas; o padrao de busca deve ter quebrado');
console.log('Botoes vivos: ' + manipuladores + ' manipuladores e ' + chamadas +
  ' chamadas conferidas, todas apontam para funcao que existe no escopo global.');
