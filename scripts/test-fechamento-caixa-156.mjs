import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
await page.goto('http://127.0.0.1:8099/');
await page.waitForFunction(()=>typeof bfPayCommit==='function');
async function preparar(){
 await page.evaluate(()=>{NV.ativa=false;NV.sb=null;NV.clinicaId=null;UI.auth=null;S=defaultState();S.config.segmento='podologia';S.config.plano='completo';S.config.clinica='QA';S.pacientes.push({id:'qa',nome:'Paciente QA',ativo:true});S.agendamentos.push({id:'qa-ag',pacienteId:'qa',data:todayISO(),hora:'09:00',duracao:30,profissional:'QA',procedimento:'Avaliação QA',valor:0,status:'Atendido',extras:[],semPacote:true});agModal('qa-ag')});
 await page.locator('.bf-atend-fin').waitFor();
 await page.locator('#agValBase').fill('150');
 await page.locator('#bfpay-aplicar').selectOption('sim');
 await page.locator('#bfpay-desconto').fill('15');
 await page.locator('.bfpay-amount').focus();
 assert.equal(await page.locator('#agValBase').inputValue(),'150,00');
 assert.equal(await page.locator('#bfpay-desconto').inputValue(),'15,00');
 assert.equal(await page.locator('#bfpay-preco').inputValue(),'150,00');
 assert.match(await page.locator('#bfpay-liquido').innerText(),/135,00/);
}
async function estado(){return page.evaluate(()=>{const l=lancDoAg(S.agendamentos[0]);return {valor:l.valor,pago:pagoEf(l),saldo:saldoL(l),status:stLanc(l),desconto:l.descontoConcedido,n:l.pagamentos.length}})}
await preparar();
await page.locator('.bfpay-amount').fill('100');
await page.locator('#bfpay button[onclick="bfPayAdd()"]').click();
await page.locator('.bfpay-amount').nth(1).fill('35');
await page.getByRole('button',{name:'Fechar o caixa para este cliente'}).click();
await page.locator('#cfY').click();
assert.deepEqual(await estado(),{valor:135,pago:135,saldo:0,status:'Pago',desconto:15,n:2});
await preparar();await page.locator('.bfpay-amount').fill('100');
await page.getByRole('button',{name:'Cliente deixou pendência'}).click();
await page.locator('#bfpay-pendencia').fill('35');
await page.getByRole('button',{name:'Cliente deixou pendência'}).click();
await page.locator('#cfY').click();
const e=await estado();assert.equal(e.valor,135);assert.equal(e.pago,100);assert.equal(e.saldo,35);assert.equal(e.desconto,15);assert.equal(e.n,1);
assert.deepEqual(errors,[]);
console.log('PASS 150-15=135; quitado com Pix e cartão; pendência de 35 com 100 recebidos; sem duplicação.');
}finally{await browser.close()}
