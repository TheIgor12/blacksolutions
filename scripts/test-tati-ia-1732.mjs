import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
/* 1.73.2: a caixa "Escreva a sua duvida" da Tati manda a pergunta para a IA
   quando a clinica esta logada, e "como" nao puxa mais "Combos".
   Sobe um servidor proprio com a pasta do BlackFlow; nada sai para a internet. */
const raiz=fileURLToPath(new URL('../',import.meta.url));
const tipos={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p.endsWith('/'))p+='index.html';
 const f=path.join(raiz,path.normalize(p));if(!f.startsWith(raiz)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);return s.end()}
 s.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(s)});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+srv.address().port;
const browser=await chromium.launch({headless:true});
try{
for(const width of [390,1440]){
const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
await page.goto(base+'/');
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
}finally{await browser.close();srv.close()}
