/* Dono: diagnóstico (1.65.0).
   Em 14/12/2026 um agendamento nunca chegou a existir e não houve como saber
   por quê: o erro morria no console do navegador da clínica. Agora toda falha
   fica anotada no aparelho, com hora e lugar, e aparece na janela de
   sincronização. Guarda a mensagem do erro, nunca o conteúdo do registro. */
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
  await page.waitForFunction(() => typeof bfRegistrarFalha === 'function');

  const preparar = () => page.evaluate(() => {
    NV.ativa = false; NV.sb = null; UI.auth = null; NV.falhas = [];
    S = defaultState(); S.config.segmento = 'podologia';
    S.pacientes.push({id: 'pq', nome: 'Paciente Diario', celular: '(47) 99999-0000', ativo: true});
  });

  console.log('Diário de falhas do aparelho');

  await caso('uma falha fica anotada com hora e lugar', async () => {
    await preparar();
    const r = await page.evaluate(() => {
      bfRegistrarFalha('salvar agendamento', new Error('deu ruim aqui'));
      const f = bfFalhasLista();
      return {quantas: f.length, onde: f[0].onde, msg: f[0].msg, quando: f[0].quando};
    });
    assert.equal(r.quantas, 1, 'a falha não foi anotada');
    assert.equal(r.onde, 'salvar agendamento', 'não diz onde falhou');
    assert.equal(r.msg, 'deu ruim aqui', 'não guarda a mensagem');
    assert.ok(/^\d{4}-\d{2}-\d{2}T/.test(r.quando), 'não guarda a hora');
  });

  await caso('erro repetido vira contador, não enche a lista', async () => {
    await preparar();
    const r = await page.evaluate(() => {
      for (let i = 0; i < 5; i++) bfRegistrarFalha('mesmo lugar', new Error('mesma coisa'));
      const f = bfFalhasLista();
      return {quantas: f.length, vezes: f[0].vezes};
    });
    assert.equal(r.quantas, 1, 'repetiu linha em vez de contar');
    assert.equal(r.vezes, 5, 'o contador não subiu');
  });

  await caso('a lista não cresce sem limite', async () => {
    await preparar();
    const n = await page.evaluate(() => {
      for (let i = 0; i < 40; i++) bfRegistrarFalha('lugar ' + i, new Error('erro ' + i));
      return bfFalhasLista().length;
    });
    assert.ok(n <= 20, 'a lista passou do limite: ' + n);
  });

  await caso('a mensagem é cortada e nada do registro entra junto', async () => {
    await preparar();
    const r = await page.evaluate(() => {
      bfRegistrarFalha('salvar', new Error('x'.repeat(500)));
      return bfFalhasLista()[0];
    });
    assert.ok(r.msg.length <= 200, 'a mensagem não foi cortada: ' + r.msg.length);
    assert.deepEqual(Object.keys(r).sort(), ['msg', 'onde', 'quando', 'vezes'],
      'o diário guarda campo que não devia: ' + JSON.stringify(Object.keys(r)));
  });

  await caso('erro solto na tela também é anotado', async () => {
    await preparar();
    await page.evaluate(() => { setTimeout(() => { throw new Error('erro solto de teste') }, 0) });
    await page.waitForTimeout(200);
    const achou = await page.evaluate(() => bfFalhasLista().some(f => /erro solto de teste/.test(f.msg)));
    assert.ok(achou, 'um erro que estourou sozinho na tela não foi anotado');
  });

  await caso('a falha ao salvar agendamento entra no diário', async () => {
    await preparar();
    await page.evaluate(() => { window.ensureProf = () => { throw new Error('falha de propósito') } });
    await page.evaluate(() => agForm());
    await page.locator('#mf [name=paciente]').waitFor();
    await page.locator('#mf [name=paciente]').fill('Pessoa Nova Diario');
    const cel = page.locator('#mf [name=celular]');
    if (await cel.count()) await cel.fill('(47) 98888-0000');
    await page.locator('#mf [name=data]').fill('2026-12-20');
    await page.locator('#mf [name=hora]').selectOption('09:00');
    await page.locator('#mfSave').click();
    await page.waitForTimeout(300);
    const achou = await page.evaluate(() =>
      bfFalhasLista().some(f => f.onde === 'salvar agendamento'));
    assert.ok(achou, 'a falha ao guardar o agendamento não ficou anotada');
  });
} finally { await browser.close() }

console.log(falhas ? '\n' + falhas + ' verificação(ões) falharam' : '\n6 verificações passaram');
process.exit(falhas ? 1 : 0);
