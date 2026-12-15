/* Dono: agenda e recuperação (1.63.0).
   Duas coisas que faltavam: mudar dia e hora de um atendimento sem excluir, e
   uma forma de achar e subir o que ficou preso no aparelho. Em 14/12/2026 um
   agendamento nunca chegou ao servidor e nao havia nem como procurar. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const alvo = 'http://127.0.0.1:8099/';
const browser = await chromium.launch({headless: true, channel: 'chrome'});
let falhas = 0;
const caso = async (nome, fn) => {
  try { await fn(); console.log('  ok   ' + nome) }
  catch (e) { falhas++; console.log('  FALHA ' + nome + ': ' + e.message) }
};

try {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, serviceWorkers: 'block'});
  await page.route('**/*', r => r.request().url().startsWith(alvo) ? r.continue() : r.abort());
  await page.goto(alvo);
  await page.waitForFunction(() => typeof agModal === 'function' && typeof bfConferirNuvem === 'function');

  const preparar = () => page.evaluate(() => {
    NV.ativa = false; NV.sb = null; NV.clinicaId = null; UI.auth = null;
    NV.hashes = {}; NV.conflitos = {};
    S = defaultState(); S.config.segmento = 'podologia'; S.config.clinica = 'QA';
    S.pacientes.push({id: 'pq', nome: 'Paciente Agenda', celular: '(47) 99999-0000', ativo: true});
    S.agendamentos.push({id: 'agq', pacienteId: 'pq', data: '2026-12-15', hora: '12:00',
      duracao: 30, profissional: '', procedimento: 'PODOPROFILAXIA', status: 'Agendado', extras: []});
  });

  console.log('Editar o atendimento e recuperar o que ficou preso');

  await caso('a janela do atendimento oferece Editar', async () => {
    await preparar();
    await page.evaluate(() => agModal('agq'));
    const encontrados = await page.evaluate(() =>
      [...document.querySelectorAll('#modalRoot button')]
        .filter(b => /agForm\('agq'\)/.test(b.getAttribute('onclick') || ''))
        .map(b => b.textContent.trim()));
    assert.equal(encontrados.length, 1,
      'esperava um botão que abra a edição deste atendimento, achei ' + JSON.stringify(encontrados));
    assert.match(encontrados[0], /Editar dia e hora/, 'o botão não diz o que faz: ' + encontrados[0]);
  });

  await caso('dá para mudar dia e hora sem excluir e sem duplicar', async () => {
    await preparar();
    await page.evaluate(() => agForm('agq'));
    await page.locator('#mf [name=data]').waitFor();
    await page.locator('#mf [name=data]').fill('2026-12-18');
    await page.locator('#mf [name=hora]').selectOption('15:30');
    await page.locator('#mfSave').click();
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => ({
      quantos: S.agendamentos.length,
      id: S.agendamentos[0].id,
      dia: S.agendamentos[0].data,
      hora: S.agendamentos[0].hora,
      procedimento: S.agendamentos[0].procedimento,
    }));
    assert.equal(r.quantos, 1, 'o atendimento foi duplicado em vez de alterado');
    assert.equal(r.id, 'agq', 'o atendimento perdeu a identidade e virou outro');
    assert.equal(r.dia, '2026-12-18', 'o dia não mudou');
    assert.equal(r.hora, '15:30', 'a hora não mudou');
    assert.equal(r.procedimento, 'PODOPROFILAXIA', 'o procedimento se perdeu na edição');
  });

  await caso('a conferência acha o que só existe neste aparelho', async () => {
    await preparar();
    await page.evaluate(() => {
      NV.clinicaId = 'clinica-teste';
      /* Nuvem de mentira: tem a paciente, nao tem o agendamento. */
      NV.sb = {from: () => ({select: () => ({eq: () => ({range: async () => ({
        data: [{colecao: 'pacientes', id: 'pq'}], error: null})})})})};
    });
    const r = await page.evaluate(async () => {
      const x = await bfConferirNuvem();
      return {soAqui: x.soAqui.map(i => i.k), texto: x.soAqui.map(i => i.texto)};
    });
    assert.deepEqual(r.soAqui, ['agendamentos:agq'], 'não achou o agendamento preso: ' + JSON.stringify(r.soAqui));
    assert.match(r.texto[0], /2026-12-15 12:00 Paciente Agenda/, 'a descrição não ajuda a reconhecer: ' + r.texto[0]);
  });

  await caso('não ressuscita o que foi excluído em outro aparelho', async () => {
    await preparar();
    await page.evaluate(() => {
      NV.clinicaId = 'clinica-teste';
      /* A nuvem tem a linha do agendamento, marcada como excluida. A linha
         existe, entao nao pode entrar na lista de coisas a subir. */
      NV.sb = {from: () => ({select: () => ({eq: () => ({range: async () => ({
        data: [{colecao: 'pacientes', id: 'pq'}, {colecao: 'agendamentos', id: 'agq'}],
        error: null})})})})};
    });
    const r = await page.evaluate(async () => (await bfConferirNuvem()).soAqui.length);
    assert.equal(r, 0, 'ia subir de novo um registro que alguém apagou de propósito');
  });

  await caso('o aviso do topo abre a conferência', async () => {
    await preparar();
    await page.evaluate(() => { NV.ativa = true; render() });
    const sync = page.locator('#sync');
    assert.equal(await sync.count(), 1, 'o aviso sumiu do topo');
    assert.match(await sync.getAttribute('onclick') || '', /bfJanelaSincronia/,
      'o aviso do topo não abre a conferência');
  });
} finally { await browser.close() }

console.log(falhas ? '\n' + falhas + ' verificação(ões) falharam' : '\n5 verificações passaram');
process.exit(falhas ? 1 : 0);
