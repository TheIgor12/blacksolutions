/* Dono: financeiro do atendimento (1.64.0).
   Quem paga pacote por semana ou por mes entrega o dinheiro na hora do
   atendimento. Antes era preciso sair da janela, abrir Inadimplencia e
   procurar a pessoa, e a baixa recusava parcela que ainda nao tinha vencido. */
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
  await page.waitForFunction(() => typeof baixaRapida === 'function' && typeof abertoDoPaciente === 'function');

  /* Um lancamento de 100 ja vencido e outro de 200 que so vence depois.
     O sistema trata o lancamento inteiro como vencido quando a data dele
     passou, entao os dois ficam separados para a conta ficar clara. */
  const preparar = () => page.evaluate(() => {
    NV.ativa = false; NV.sb = null; UI.auth = null;
    S = defaultState(); S.config.segmento = 'podologia'; S.config.clinica = 'QA';
    S.pacientes.push({id: 'pq', nome: 'Luiz Teste', celular: '(47) 99999-0000', ativo: true});
    const parc = (venc, valor) => ({id: 'p' + venc, venc, data: '', receb: '', valor,
      forma: 'Dinheiro', status: 'Em aberto'});
    S.lancamentos.push(
      {id: 'lv', pacienteId: 'pq', descricao: 'SESSAO VENCIDA', valor: 100, valorPago: 0,
       vencimento: '2026-12-01', statusOrig: 'Em aberto', parcelas: [parc('2026-12-01', 100)]},
      {id: 'lf', pacienteId: 'pq', descricao: 'PACOTE A VENCER', valor: 200, valorPago: 0,
       vencimento: '2027-01-01', statusOrig: 'Em aberto',
       parcelas: [parc('2027-01-01', 100), parc('2027-02-01', 100)]});
    window.__avisos = []; const o = window.toast;
    window.toast = m => { window.__avisos.push(String(m)); return o(m) };
  });
  const saldoTotal = () => page.evaluate(() =>
    r2(S.lancamentos.reduce((a, l) => a + saldoL(l), 0)));

  console.log('Abater pendência do paciente na hora do atendimento');

  await caso('o total em aberto conta o vencido e o que ainda vai vencer', async () => {
    await preparar();
    const r = await page.evaluate(() => ({aberto: bfAbertoTotal('pq'), atraso: bfAtrasoTotal('pq')}));
    assert.equal(r.aberto, 300, 'o total em aberto saiu errado');
    assert.equal(r.atraso, 100, 'o vencido deveria ser só o lançamento de 100, veio ' + r.atraso);
  });

  await caso('pagamento de uma semana abate da parcela mais antiga', async () => {
    await preparar();
    await page.evaluate(() => baixaRapida('pq', true));
    await page.locator('#bxValor').waitFor();
    await page.locator('#bxValor').fill('100');
    await page.evaluate(() => baixaRapidaSalvar('pq'));
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      recebidas: S.lancamentos.flatMap(l => l.parcelas.filter(x => x.status === 'Recebido').map(x => x.venc)),
      total: r2(S.lancamentos.reduce((a, l) => a + saldoL(l), 0)),
    }));
    assert.deepEqual(r.recebidas, ['2026-12-01'], 'abateu na parcela errada: ' + JSON.stringify(r.recebidas));
    assert.equal(r.total, 200, 'o saldo total ficou errado: ' + r.total);
  });

  await caso('dá para adiantar parcela que ainda não venceu', async () => {
    await preparar();
    await page.evaluate(() => baixaRapida('pq', true));
    await page.locator('#bxValor').waitFor();
    await page.locator('#bxValor').fill('250');
    await page.evaluate(() => baixaRapidaSalvar('pq'));
    await page.waitForTimeout(200);
    const total = await saldoTotal();
    const avisos = await page.evaluate(() => window.__avisos);
    assert.equal(total, 50, 'o adiantamento não entrou direito, saldo ' + total
      + ' avisos ' + JSON.stringify(avisos));
  });

  await caso('não aceita mais do que o paciente deve', async () => {
    await preparar();
    await page.evaluate(() => baixaRapida('pq', true));
    await page.locator('#bxValor').waitFor();
    await page.locator('#bxValor').fill('400');
    await page.evaluate(() => baixaRapidaSalvar('pq'));
    await page.waitForTimeout(200);
    const total = await saldoTotal();
    const avisos = await page.evaluate(() => window.__avisos);
    assert.equal(total, 300, 'aceitou valor acima do devido');
    assert.ok(avisos.some(m => /maior que/.test(m)), 'não avisou que o valor passa do devido');
  });

  await caso('o botão aparece no caixa do atendimento com o valor certo', async () => {
    await preparar();
    const html = await page.evaluate(() => W_bfBotaoAbaterTeste());
    assert.match(html, /Abater pendência do paciente/, 'o botão não aparece: ' + html);
    assert.match(html, /baixaRapida\('pq',true,'[^']*'\)/, 'o botão não abre a baixa do paciente');
  });

  await caso('sem nada em aberto o botão não aparece', async () => {
    await preparar();
    await page.evaluate(() => { S.lancamentos = [] });
    const html = await page.evaluate(() => W_bfBotaoAbaterTeste());
    assert.equal(html, '', 'o botão apareceu sem haver o que abater: ' + html);
  });
} finally { await browser.close() }

console.log(falhas ? '\n' + falhas + ' verificação(ões) falharam' : '\n6 verificações passaram');
process.exit(falhas ? 1 : 0);
