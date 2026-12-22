import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
await page.goto('http://127.0.0.1:8099/');
await page.waitForFunction(()=>typeof bfPayCommit==='function');
await page.evaluate(()=>{window.__avisos=[];const o=window.toast;window.toast=m=>{window.__avisos.push(String(m));return o(m)}});
/* Quando o caixa nao grava o lancamento, estourar em "undefined" nao ensina
   nada. Esta conferencia diz o que havia na tela no instante da falha: quantos
   lancamentos existem, a qual agendamento cada um esta preso, os avisos que o
   sistema mostrou e os erros que o navegador registrou. */
async function exigirLancamento(rotulo){
 const d=await page.evaluate(()=>{
  const ag=S.agendamentos[0];
  const l=typeof lancDoAg==='function'?lancDoAg(ag):undefined;
  return {tem:!!l,
   qtdLancamentos:S.lancamentos.length,
   qtdAgendamentos:S.agendamentos.length,
   agendamentoId:ag&&ag.id,
   lancamentos:S.lancamentos.map(x=>({id:x.id,ag:x.agendamentoId||x.agId||null,
    valor:x.valor,status:x.statusOrig||null})),
   avisos:(window.__avisos||[]).slice(-8)};
 });
 if(!d.tem){
  console.log('SEM LANCAMENTO em '+rotulo+': '+JSON.stringify(d));
  console.log('ERROS DA PAGINA: '+JSON.stringify(errors.slice(-6)));
  throw new Error('o caixa nao gravou o lancamento em '+rotulo);
 }
 return d;
}
async function preparar(seg,plano='completo'){
 await page.evaluate(({seg,plano})=>{NV.ativa=false;NV.sb=null;NV.clinicaId=null;NV.plano=plano;UI.auth=null;S=defaultState();S.config.segmento=seg;S.config.plano=plano;S.config.clinica='QA';S.pacientes.push({id:'qa',nome:'Cliente QA',ativo:true});S.agendamentos.push({id:'qa-ag',pacienteId:'qa',data:todayISO(),hora:'09:00',duracao:30,profissional:'QA',procedimento:'Avaliação QA',valor:0,status:'Atendido',extras:[],semPacote:true});agModal('qa-ag')},{seg,plano});
}
/* A mascara de dinheiro entra um quadro depois de a janela abrir. O robo digita antes disso,
   o campo volta a 0,00 e o sistema recusa salvar. Uma pessoa nao alcanca essa velocidade. */
const campoPronto=()=>page.locator('#agValBase[data-bf-moeda]').waitFor();
for(const seg of ['podologia','estetica','beleza','barbearia','biomedicina','odontologia']){
 await preparar(seg);await page.locator('#agValBase[data-bf-moeda]').waitFor();
 const base=page.locator('#agValBase');await base.focus();await base.press('Control+a');await base.pressSequentially('150');assert.equal(await base.inputValue(),'150,00',seg);
 await page.locator('#bfpay-aplicar').selectOption('sim');
 const disc=page.locator('#bfpay-desconto');await disc.focus();await disc.press('Control+a');await disc.pressSequentially('15');assert.equal(await disc.inputValue(),'15,00',seg);
 assert.match(await page.locator('#agValTot').innerText(),/135,00/,seg);assert.match(await page.locator('#bfpay-liquido').innerText(),/135,00/,seg);
 await disc.fill('20');assert.match(await page.locator('#agValTot').innerText(),/130,00/);await disc.fill('30');assert.match(await page.locator('#agValTot').innerText(),/120,00/);await disc.fill('15');
 await page.locator('.bfpay-amount').fill('100');await page.locator('#bfpay button[onclick="bfPayAdd()"]').click();await page.locator('.bfpay-amount').nth(1).fill('35');
 await page.getByRole('button',{name:'Fechar o caixa para este cliente'}).click();await page.locator('#cfY').click();
 await exigirLancamento('fechar caixa em '+seg);
 const e=await page.evaluate(()=>{const l=lancDoAg(S.agendamentos[0]);return {valor:l.valor,pago:pagoEf(l),saldo:saldoL(l),status:stLanc(l),n:S.lancamentos.length,entradas:entradasList().reduce((s,x)=>s+x.valor,0)}});
 /* Em beleza o padrão da Clínica Integrada é o modelo espaço: cada
    profissional é dono do próprio faturamento e a casa só vê o que é dela.
    O lançamento tem profissional, então não entra no caixa da casa. Nos
    outros seis segmentos a casa controla tudo e o recebimento entra. */
 const esperado=seg==='beleza'?0:135;
 assert.deepEqual(e,{valor:135,pago:135,saldo:0,status:'Pago',n:1,entradas:esperado},seg);
 if(seg==='beleza'){
  const nota=await page.evaluate(()=>bfNotaModelo(null));
  assert.match(nota,/só o que é da casa/,'a casa precisa saber por que o caixa está zerado');
  assert.match(nota,/dos profissionais/,seg);
  assert.match(nota,/135,00/,'a nota precisa dizer quanto ficou de fora');
 }else{
  assert.equal(await page.evaluate(()=>bfNotaModelo(null)),'','sem modelo espaço não há nada a explicar');
 }
 await page.waitForTimeout(120);await preparar(seg);await campoPronto();await page.locator('#agValBase').fill('150');await page.locator('#bfpay-aplicar').selectOption('sim');await page.locator('#bfpay-desconto').fill('15');await page.locator('.bfpay-amount').fill('100');
 await page.getByRole('button',{name:'Cliente deixou pendência'}).click();
 await page.locator('#bfpay-pendencia').fill('35');
 /* O segundo clique neste botao pode cair no meio de um redesenho da tela e se
    perder, e ai a janela de confirmacao nunca abre. Esperar o campo assentar e
    insistir ate a janela aparecer deixa o teste determinado. */
 await page.waitForFunction(()=>{const e=document.querySelector('#bfpay-pendencia');
  return !!e&&/35/.test(String(e.value||''))});
 const bfBotao=page.getByRole('button',{name:'Cliente deixou pendência'});
 const bfConfirma=page.locator('#cfY');
 /* A janela de confirmacao pode ser apagada por um redesenho disparado por um
    temporizador deixado pela rodada anterior. Clicar de novo apenas reabre a
    confirmacao, nao alterna nada, entao insistir aqui e seguro. */
 for(let tentativa=0;tentativa<3;tentativa++){
  await bfBotao.click();
  try{ await bfConfirma.waitFor({timeout:6000}); break; }
  catch(_){ if(tentativa===2){ const av=await page.evaluate(()=>window.__avisos.slice(-6));
   console.log('AVISOS '+seg+': '+JSON.stringify(av));
   throw new Error('a confirmacao nao abriu em '+seg); } }
 }
 await bfConfirma.click();
 await exigirLancamento('pendencia em '+seg);
 assert.deepEqual(await page.evaluate(()=>{const l=lancDoAg(S.agendamentos[0]);return [l.valor,pagoEf(l),saldoL(l),S.lancamentos.length]}),[135,100,35,1],seg);
 console.log('PASS '+seg+' total e máscara; recebimento e pendência');
}
await preparar('beleza','agenda');assert.equal(await page.locator('#bfpay').count(),0);
await preparar('beleza');await page.evaluate(()=>{S.comandas.push({id:'comanda-qa',status:'Aberta',agendamentos:['qa-ag']});agModal('qa-ag')});assert.equal(await page.locator('#bfpay').count(),0);assert.equal(await page.evaluate(()=>bfCaixaAg(S.agendamentos[0])),false);
await preparar('beleza');await campoPronto();await page.locator('#agValBase').fill('150');await page.locator('#bfpay-aplicar').selectOption('sim');await page.locator('#bfpay-desconto').fill('15');await page.getByRole('button',{name:'Salvar valores'}).click();await exigirLancamento('beleza apos salvar valores');assert.deepEqual(await page.evaluate(()=>{const l=lancDoAg(S.agendamentos[0]);return [l.valor,pagoEf(l),l.descontoConcedido]}),[135,0,15]);
await preparar('beleza');await page.evaluate(()=>{S.config.cashback=5;agModal('qa-ag')});assert.equal(await page.locator('#bfpay').count(),0);assert.equal(await page.getByRole('button',{name:'Abrir comanda'}).count(),1);
await preparar('podologia');await campoPronto();await page.locator('#agValBase').fill('150');await page.locator('#bfpay-aplicar').selectOption('sim');await page.locator('#bfpay-desconto').fill('15');await page.getByRole('button',{name:'Salvar valores'}).click();
await exigirLancamento('pix apos salvar valores');
await page.evaluate(()=>{let l=lancDoAg(S.agendamentos[0]);PX={valor:100,lid:l.id};pixRecebido()});
assert.deepEqual(await page.evaluate(()=>{const l=lancDoAg(S.agendamentos[0]);return [l.valor,pagoEf(l),saldoL(l),l.parcelas.filter(parcRec).length]}),[135,100,35,1]);
await page.evaluate(()=>{PX.valor=35;pixRecebido()});
assert.deepEqual(await page.evaluate(()=>{const l=lancDoAg(S.agendamentos[0]);return [l.valor,pagoEf(l),saldoL(l),stLanc(l)]}),[135,135,0,'Pago']);
await page.evaluate(()=>{PX.valor=35;pixRecebido()});assert.equal(await page.evaluate(()=>pagoEf(lancDoAg(S.agendamentos[0]))),135);
assert.deepEqual(errors,[]);console.log('PASS agenda sem financeiro, comanda sem duplicação, salvar desconto sem registrar pagamento.');
}finally{await browser.close()}
