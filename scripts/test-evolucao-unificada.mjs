/* Todo ato clinico tem de chegar na evolucao do paciente.
   Antes de 10/12/2026, anamnese, procedimento, odontograma e receituario eram
   gravados cada um na sua tabela, e a profissional abria a aba Evolucao e nao
   via nada do que tinha acabado de fazer. O proprio sistema avisava isso na
   tela, em vez de resolver.
   Este teste prende o comportamento novo, nos tres segmentos clinicos. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const js = fs.readFileSync(new URL('../bf-clinical.js', import.meta.url), 'utf8');
const receituario = fs.readFileSync(new URL('../bf-receituario.js', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const elemento = () => ({insertAdjacentHTML: () => {}, appendChild: () => {},
  addEventListener: () => {}, setAttribute: () => {}, classList: {add(){},remove(){}},
  style: {}, isConnected: true, focus: () => {}, scrollIntoView: () => {},
  querySelector: () => null, querySelectorAll: () => [], remove: () => {}});

function montar({falharEvolucao = false} = {}) {
  const escritas = [];
  const tabela = nome => ({
    insert: item => { escritas.push(['insert', nome, item]);
      if (falharEvolucao && nome === 'bf_evolucoes')
        return {select: async () => ({data: null, error: {message: 'rls negou'}})};
      return {select: async () => ({data: [{id: 'novo'}], error: null})}; },
    update: item => { escritas.push(['update', nome, item]);
      const q = {eq: () => q, select: async () => ({data: [{id: 'f1'}], error: null})};
      return q; },
    select: () => { const q = {eq: () => q, order: () => q,
        then: (ok) => ok({data: [{id: 'f1', paciente_ref: 'pac-7', segmento: 'odontologia',
                                  anamnese: {}}], error: null})};
      return q; },
  });
  const win = {addEventListener: () => {}, removeEventListener: () => {}};
  const S = {config: {segmento: 'odontologia'}, pacientes: [{id: 'pac-7', nome: 'Paciente Teste'}],
             servicos: [{id: 's1', codigoCatalogo: 'ODO-21', nome: 'Restauração em resina'}],
             evolucoes: [], profissionais: []};
  const avisos = [];
  const ctx = vm.createContext({
    window: win, SEGMENTOS: {}, S, UI: {view: 'bfclinico'},
    NV: {ativa: true, papel: 'admin', clinicaId: 'cl1', sessao: {user: {id: 'prof-1'}},
         sb: {from: tabela}, offline: false},
    esc: s => String(s), toast: t => avisos.push(t), uid: () => 'ev-' + (S.evolucoes.length + 1),
    todayISO: () => '2026-12-10', save: () => { S.salvou = (S.salvou || 0) + 1; },
    pode: () => true, podeTela: () => true,
    document: {getElementById: () => null, querySelector: () => null,
               querySelectorAll: () => [], createElement: () => elemento(),
               head: elemento(), body: elemento(), addEventListener: () => {}},
    MutationObserver: class { observe() {} disconnect() {} },
    queueMicrotask, setTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: () => 0, console,
    // o modulo registra menu, telas e ajuda ao carregar; aqui so a parte
    // clinica importa, entao esses pontos de encaixe viram no-op.
    menuItens: [], TELAS: {}, TELAS_CLINICAS: [], AJUDA: [], NOVIDADES: {},
    go: () => {}, render: () => {}, closeModal: () => {}, openModal: () => {},
    formModal: () => {}, confirmModal: () => {}, ico: () => '', br: s => s,
    fmt: v => String(v), money: v => String(v), dlg: () => {},
    escolherSegmento: () => {}, vPaciente: () => '', pac: id => ({id}),
  });
  new vm.Script(js).runInContext(ctx);
  return {win, S, escritas, avisos, ctx};
}

function valores(ctx, mapa) {
  ctx.document.getElementById = id => (id in mapa
    ? {value: mapa[id], checked: !!mapa[id]} : null);
}

// ---------------------------------------------------------------- anamnese
{
  const t = montar();
  valores(t.ctx, {bfalergias: 'Dipirona', bfmeds: 'Losartana', bfanobs: 'Hipertensa'});
  await t.win.bfSaveAnamnesis('f1');
  const evo = t.escritas.find(x => x[0] === 'insert' && x[1] === 'bf_evolucoes');
  assert.ok(evo, 'anamnese salva nao gerou evolucao no prontuario');
  assert.match(evo[2].conteudo, /registro automatico/);
  assert.match(evo[2].conteudo, /Anamnese atualizada/);
  assert.match(evo[2].conteudo, /Dipirona/);
  assert.match(evo[2].conteudo, /Losartana/);
  assert.equal(t.S.evolucoes.length, 1, 'anamnese nao apareceu na ficha comum');
  assert.equal(t.S.evolucoes[0].pacienteId, 'pac-7');
  assert.equal(t.S.evolucoes[0].data, '2026-12-10');
  assert.ok(t.avisos.some(a => /evolução/i.test(a)), 'a profissional nao foi avisada');
}

// ------------------------------------------------------------ procedimento
{
  const t = montar();
  valores(t.ctx, {bfproc: 'ODO-21', bfprocdesc: 'Dente 36, face oclusal'});
  await t.win.bfSaveProcedure('f1');
  const proc = t.escritas.find(x => x[1] === 'bf_procedimentos_realizados');
  const evo = t.escritas.find(x => x[1] === 'bf_evolucoes');
  assert.ok(proc, 'o procedimento deixou de ser gravado');
  assert.ok(evo, 'procedimento realizado nao gerou evolucao');
  // o nome do servico entra, nao so o codigo, porque e o que a profissional le
  assert.match(evo[2].conteudo, /Restauração em resina/);
  assert.match(evo[2].conteudo, /Dente 36/);
  assert.equal(t.S.evolucoes.length, 1);
}

// -------------------------------------------------------------- odontograma
{
  const t = montar();
  valores(t.ctx, {bfdente: '36', bfcondicao: 'cariado', bfdenteobs: 'face oclusal'});
  await t.win.bfSaveTooth('f1');
  const evo = t.escritas.find(x => x[1] === 'bf_evolucoes');
  assert.ok(evo, 'marcacao de dente nao gerou evolucao');
  assert.match(evo[2].conteudo, /dente 36 marcado como cariado/);
  assert.equal(t.S.evolucoes.length, 1);

  // sem dente informado nao grava nada, nem odontograma nem evolucao
  const v = montar();
  valores(v.ctx, {bfdente: '', bfcondicao: 'cariado', bfdenteobs: ''});
  await v.win.bfSaveTooth('f1');
  assert.equal(v.escritas.length, 0, 'gravou odontograma sem dente');
}

// --------------------------------------------- evolucao escrita a mao
{
  const t = montar();
  valores(t.ctx, {bfevol: 'Paciente retornou sem queixas.', bfintercorrencia: false});
  await t.win.bfSaveEvolution('f1');
  assert.equal(t.S.evolucoes.length, 1,
    'evolucao do prontuario especializado nao apareceu na ficha comum');
  assert.equal(t.S.evolucoes[0].texto, 'Paciente retornou sem queixas.');
  assert.doesNotMatch(t.S.evolucoes[0].texto, /registro automatico/,
    'o que a profissional escreveu nao pode vir marcado como automatico');
}

// ------------------------------ falha na evolucao nao pode ser silenciosa
{
  const t = montar({falharEvolucao: true});
  valores(t.ctx, {bfproc: 'ODO-21', bfprocdesc: 'teste'});
  await t.win.bfSaveProcedure('f1');
  assert.ok(t.escritas.some(x => x[1] === 'bf_procedimentos_realizados'),
    'o ato clinico foi perdido quando a evolucao falhou');
  assert.ok(t.avisos.some(a => /evolução não recebeu/i.test(a)),
    'a falha na evolucao passou em silencio');
  assert.equal(t.S.evolucoes.length, 0,
    'escreveu na ficha comum mesmo com o prontuario recusando');
}

// ------------------------------------------- receituario, nos tres segmentos
assert.match(receituario,
  /from\('bf_receituario_documentos'\)\.insert\(rec\)[\s\S]{0,900}S\.evolucoes\.push/,
  'o receituario emitido voltou a nao aparecer na evolucao');
assert.match(receituario, /registro automatico.{0,80}emitido em rascunho/,
  'a linha do receituario na evolucao perdeu a marca ou o teor');
// o teor prescrito NAO e copiado: ele vale no documento, que e onde fica
assert.doesNotMatch(receituario, /S\.evolucoes\.push\([\s\S]{0,200}texto:\s*texto/,
  'o conteudo prescrito foi copiado para a evolucao');

// ------------------------------------------- a tela nao pode mais mentir
assert.doesNotMatch(index, /não são copiadas para a lista abaixo/,
  'a ficha ainda diz que as evolucoes do prontuario nao sao copiadas');
assert.match(index, /também entra na lista abaixo/,
  'a ficha nao explica que agora os registros entram');

console.log('Evolução: anamnese, procedimento, odontograma, receituário e evolução escrita '
  + 'chegam na ficha do paciente; falha avisa e não apaga o ato clínico.');
