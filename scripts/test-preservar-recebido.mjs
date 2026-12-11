/* Dinheiro ja recebido nao pode ser apagado por planilha nem por reabertura
   de comanda. Em 23/11/2026, as 14:37, cinco pacientes da HappyFEET tiveram
   o lancamento "Saldo de tratamento em aberto" devolvido de Pago para Em
   aberto no mesmo minuto, e a Fernanda sofreu o mesmo sete vezes seguidas em
   29/11. A causa era o importador financeiro generico, que em modo
   substituir apagava todo lancamento de origem import sem olhar se ele tinha
   recebimento. Este teste prende o comportamento novo. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* Recorta uma funcao pelo nome, contando chaves, para o teste rodar sobre o
   codigo real e nao sobre uma copia que envelhece sozinha. */
function recortar(nome) {
  const i = index.indexOf('function ' + nome + '(');
  assert.notEqual(i, -1, 'nao achei a funcao ' + nome + ' no index.html');
  let j = index.indexOf('{', i), n = 0;
  for (let k = j; k < index.length; k++) {
    const c = index[k];
    if (c === '{') n++;
    else if (c === '}') { n--; if (!n) { j = k; break } }
  }
  return index.slice(i, j + 1);
}

const trechoImportador = (() => {
  const marca = " financeiro(rows,head,map,mode){const r={lidas:0,importadas:0,ignoradas:0,novosPacientes:0,preservadas:0};";
  const i = index.indexOf(marca);
  assert.notEqual(i, -1, 'nao achei o importador financeiro com o contador de preservadas');
  const fim = index.indexOf("\n", i);
  return index.slice(i, fim);
})();

const fonte = [
  "const norm=s=>String(s??'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();",
  'const r2=v=>Math.round((Number(v)||0)*100)/100;',
  recortar('stLanc'),
  recortar('pagoEf'),
  recortar('bfRecebidoParc'),
  recortar('bfProtegido'),
  recortar('cmdDesfazer'),
  recortar('bfMarcarEstorno'),
  'var Importador={' + trechoImportador.replace(/;$/, '') + '\n rows.forEach(()=>{});return r}};',
].join('\n');

const S = {lancamentos: [], movEstoque: [], pacientes: []};
const avisos = [];
const ctx = vm.createContext({S, console, toast: m => avisos.push(m), setTimeout: f => f()});
vm.runInContext(fonte, ctx);
const {bfProtegido, cmdDesfazer, Importador} = ctx;

let passou = 0;
const ok = (nome, fn) => { fn(); passou++; console.log('  ok ' + nome) };

ok('valorPago torna o lancamento protegido', () => {
  assert.equal(bfProtegido({statusOrig: 'Pago', valor: 273, valorPago: 273}), true);
});

ok('parcela recebida torna o lancamento protegido mesmo sem valorPago', () => {
  assert.equal(bfProtegido({statusOrig: 'Parcial', valor: 860, valorPago: 0,
    parcelas: [{valor: 300, status: 'Recebido'}, {valor: 560, status: 'Em aberto'}]}), true);
});

ok('lancamento sem nenhum recebimento nao e protegido', () => {
  assert.equal(bfProtegido({statusOrig: 'Em aberto', valor: 1860, valorPago: 0}), false);
  assert.equal(bfProtegido({statusOrig: 'Em aberto', valor: 500,
    parcelas: [{valor: 500, status: 'Em aberto'}]}), false);
});

ok('caixa fechado e ajuste combinado tambem protegem', () => {
  assert.equal(bfProtegido({statusOrig: 'Em aberto', valor: 100, bfCaixaFechado: true}), true);
  assert.equal(bfProtegido({statusOrig: 'Em aberto', valor: 100, ajusteCombinado: true}), true);
});

ok('importar em modo substituir preserva quem ja tem recebimento', () => {
  S.lancamentos = [
    {id: 'a', origem: 'import', statusOrig: 'Pago', valor: 273, valorPago: 273},
    {id: 'b', origem: 'import', statusOrig: 'Em aberto', valor: 500, valorPago: 0},
    {id: 'c', origem: 'manual', statusOrig: 'Em aberto', valor: 90, valorPago: 0},
  ];
  const r = Importador.financeiro([], [], {}, 'substituir');
  const ids = S.lancamentos.map(x => x.id).sort();
  assert.deepEqual(ids, ['a', 'c'], 'o lancamento pago tinha de sobreviver e o vazio tinha de sair');
  assert.equal(r.preservadas, 1);
});

ok('importar em modo acrescentar nao apaga nada', () => {
  S.lancamentos = [{id: 'a', origem: 'import', statusOrig: 'Pago', valor: 273, valorPago: 273}];
  Importador.financeiro([], [], {}, 'acrescentar');
  assert.equal(S.lancamentos.length, 1);
});

ok('reabrir comanda mantem o lancamento ja recebido e solta o vinculo', () => {
  S.lancamentos = [
    {id: 'p', comandaId: 'c1', statusOrig: 'Pago', valor: 200, valorPago: 200, obs: ''},
    {id: 'q', comandaId: 'c1', statusOrig: 'Em aberto', valor: 80, valorPago: 0},
  ];
  S.movEstoque = [{comandaId: 'c1'}];
  avisos.length = 0;
  const mantidos = cmdDesfazer({id: 'c1', numero: 42});
  assert.equal(mantidos, 1);
  assert.deepEqual(S.lancamentos.map(x => x.id), ['p']);
  assert.equal(S.lancamentos[0].comandaId, '', 'o vinculo com a comanda tinha de sair');
  assert.match(S.lancamentos[0].obs, /42/);
  assert.equal(S.movEstoque.length, 0);
  assert.equal(avisos.length, 1);
});

ok('reabrir comanda sem recebimento continua limpando tudo em silencio', () => {
  S.lancamentos = [{id: 'q', comandaId: 'c2', statusOrig: 'Em aberto', valor: 80, valorPago: 0}];
  S.movEstoque = [];
  avisos.length = 0;
  assert.equal(cmdDesfazer({id: 'c2', numero: 43}), 0);
  assert.equal(S.lancamentos.length, 0);
  assert.equal(avisos.length, 0);
});

ok('o estorno declarado carrega motivo e horario', () => {
  const l = {id: 'x', valorPago: 100};
  ctx.bfMarcarEstorno(l, 'pagamento da parcela cancelado');
  assert.equal(l.bfEstorno.motivo, 'pagamento da parcela cancelado');
  assert.match(l.bfEstorno.em, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(typeof l.bfEstorno.por, 'string');
});

ok('os tres caminhos que desfazem recebimento declaram o estorno', () => {
  for (const marca of [
    "P.splice(i,1);bfMarcarEstorno(l,'pagamento excluído na tela de pagamentos')",
    "if(era)bfMarcarEstorno(l,'parcela recebida excluída')",
    "bfMarcarEstorno(l,'pagamento da parcela cancelado')",
  ]) assert.ok(index.includes(marca), 'faltou o estorno declarado em: ' + marca);
});

console.log('Preservar recebido: ' + passou + ' verificacoes passaram.');
