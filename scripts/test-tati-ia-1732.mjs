import {chromium} from 'playwright';
import assert from 'node:assert/strict';
/* 1.73.2: a caixa "Escreva a sua duvida" da Tati manda a pergunta para a IA
   quando a clinica esta logada, e "como" nao puxa mais "Combos". */
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
for(const width of [390,1440]){
const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
await page.goto('http://127.0.0.1:8099/');
await page.waitForFunction(()=>typeof bfTatiAbrir==='function'&&typeof bfAIAsk==='function');
await page.evaluate(()=>{UI.auth=null;NV.ativa=true;S.config.clinica='T';render()});
/* Sem login: continua na busca local, sem IA. */
await page.evaluate(()=>bfTatiAbrir());
await page.fill('#bfTatiQ','Como marco um agendamento');
await page.click('.bf-tati-campo button');
const local=await page.locator('#bfTatiR').innerText();
assert.ok(!/Combos/.test(local),'"como" ainda puxa Combos: '+local);
/* Com login (servidor simulado, nenhum dado real): a pergunta vai para bf-ajuda-ia. */
await page.evaluate(()=>{window.__pedidos=[];NV.sessao={};NV.clinicaId='00000000-0000-0000-0000-000000000001';
 NV.sb={functions:{invoke:async(nome,o)=>{window.__pedidos.push({nome,o});return {data:{modo:'ia',resposta:'Na Agenda, toque no horario livre e escolha o cliente.'}}}}}});
await page.fill('#bfTatiQ','Como marco um agendamento');
await page.click('.bf-tati-campo button');
await page.waitForFunction(()=>/Agenda, toque/.test(document.getElementById('bfTatiIA')?.textContent||''));
const ped=await page.evaluate(()=>window.__pedidos);
assert.equal(ped.length,1);assert.equal(ped[0].nome,'bf-ajuda-ia');
assert.equal(ped[0].o.body.pergunta,'Como marco um agendamento');
/* Sem internet (abrirOffline): volta para a busca local, sem pedir a IA. */
await page.evaluate(()=>{NV.offline=true});
await page.fill('#bfTatiQ','Como marco um agendamento');
await page.click('.bf-tati-campo button');
assert.equal((await page.evaluate(()=>window.__pedidos)).length,1,'pediu a IA offline');
assert.equal(await page.locator('#bfTatiIA').count(),0);
await page.evaluate(()=>{NV.offline=false});
assert.deepEqual(errors,[]);
console.log(width,'ok',JSON.stringify(await page.locator('#bfTatiR').innerText()));
await page.close();
}
}finally{await browser.close()}
