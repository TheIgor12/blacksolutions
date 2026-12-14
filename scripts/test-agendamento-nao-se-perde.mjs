/* Dono: agenda (1.62.0).
   Em 14/12/2026 uma paciente nova foi cadastrada e o agendamento dela nao
   existiu em lugar nenhum: nem na nuvem, nem na agenda. O cadastro e o
   agendamento sao gravados no mesmo passo, um depois do outro. Se algo falhar
   entre os dois, antes sobrava a pessoa sem horario e ninguem era avisado.
   Este teste garante que isso nao acontece mais calado. */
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
  await page.waitForFunction(() => typeof agForm === 'function' && typeof defaultState === 'function');
  await page.evaluate(() => {
    window.__avisos = [];
    const o = window.toast; window.toast = m => { window.__avisos.push(String(m)); return o(m) };
  });

  const preparar = () => page.evaluate(() => {
    NV.ativa = false; NV.sb = null; NV.clinicaId = null; UI.auth = null;
    S = defaultState(); S.config.segmento = 'podologia'; S.config.clinica = 'QA';
    window.__avisos = [];
  });

  const preencher = async (nome, hora) => {
    await page.locator('#mf [name=paciente]').fill(nome);
    /* Paciente nova: o formulario passa a pedir o celular. */
    const cel = page.locator('#mf [name=celular]');
    if (await cel.count()) await cel.fill('(47) 99999-0000');
    await page.locator('#mf [name=data]').fill('2026-12-15');
    await page.locator('#mf [name=hora]').selectOption(hora);
    await page.locator('#mf [name=procedimento]').fill('PODOPROFILAXIA');
  };

  console.log('A agenda não perde um agendamento em silêncio');

  await caso('paciente nova e horário entram juntos na agenda', async () => {
    await preparar();
    await page.evaluate(() => agForm());
    await page.locator('#mf [name=paciente]').waitFor();
    await preencher('Paciente Teste Um', '12:00');
    await page.locator('#mfSave').click();
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      pacientes: S.pacientes.length,
      agendamentos: S.agendamentos.length,
      hora: S.agendamentos[0] && S.agendamentos[0].hora,
    }));
    assert.equal(r.pacientes, 1, 'a paciente não foi cadastrada');
    assert.equal(r.agendamentos, 1, 'o agendamento não entrou na agenda');
    assert.equal(r.hora, '12:00', 'o horário saiu errado');
  });

  await caso('se algo falhar no meio, quem agendou é avisado na hora', async () => {
    await preparar();
    /* Quebra de proposito um passo que roda depois de cadastrar a pessoa e
       antes de guardar o horario. Era assim que o agendamento sumia. */
    await page.evaluate(() => { window.ensureProf = () => { throw new Error('falha de propósito no teste') } });
    await page.evaluate(() => agForm());
    await page.locator('#mf [name=paciente]').waitFor();
    await preencher('Paciente Teste Dois', '12:00');
    await page.locator('#mfSave').click();
    /* A janela fica aberta para tentar de novo. Mede-se logo, porque 120 ms
       depois o convite de anamnese da paciente nova aparece por cima. */
    await page.waitForTimeout(60);
    const formAberto = await page.evaluate(() => !!document.querySelector('#mf [name=paciente]'));
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => ({
      agendamentos: S.agendamentos.length,
      avisos: window.__avisos,
    }));
    r.formAberto = formAberto;
    assert.equal(r.agendamentos, 0, 'o agendamento entrou mesmo com a falha');
    assert.ok(r.avisos.some(m => /NAO foi guardado|não foi guardado/i.test(m)),
      'ninguém foi avisado de que o agendamento não foi guardado. Avisos: ' + JSON.stringify(r.avisos));
    assert.ok(r.formAberto, 'a janela fechou e quem agendou perdeu o que digitou');
  });

  await caso('a leitura do formulário acontece antes de mexer no cadastro', async () => {
    const fonte = await page.evaluate(() => String(window.agForm));
    const leitura = fonte.indexOf("$('#mf [name=duracao]')");
    const criacao = fonte.indexOf('ensurePatient(');
    assert.ok(leitura > 0 && criacao > 0, 'não achei os dois pontos no código');
    assert.ok(leitura < criacao,
      'o formulário ainda é lido depois de criar a pessoa: a perda pode voltar');
  });
} finally { await browser.close() }

console.log(falhas ? '\n' + falhas + ' verificação(ões) falharam' : '\n3 verificações passaram');
process.exit(falhas ? 1 : 0);
