/* OS 001: comportamento da separacao: troca de aplicativo, cache e versao proprios, compartilhado sem dado clinico. */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const raiz=path.resolve(process.argv[2]||'.');let chromium;try{({chromium}=await import('playwright'))}catch{({chromium}=createRequire(process.env.PW_BASE)('playwright'))}
const PASTAS={podologia:'podologia',estetica:'estetica',beleza:'clinica-integrada',odontologia:'odontologia',biomedicina:'biomedicina',barbearia:'barbearia'};
const V=Object.fromEntries(Object.values(PASTAS).map(p=>[p,JSON.parse(fs.readFileSync(path.join(raiz,'segmentos',p,'versao.json'),'utf8')).versao]));
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',png:'image/png',webmanifest:'application/json'};let nova='';
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;let p=path.join(raiz,decodeURIComponent(u));if(!p.startsWith(raiz)){r.writeHead(403).end();return}if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,b)=>{if(e){r.writeHead(404).end();return}if(nova&&u===`/segmentos/${nova}/sw.js`)b=Buffer.from(String(b).replace("PREFIXO+'v","PREFIXO+'vNOVA"));r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'}).end(b)})}).listen(0,'127.0.0.1');
await new Promise(k=>srv.once('listening',k));const url='http://127.0.0.1:'+srv.address().port+'/segmentos/';const b=await chromium.launch({headless:true});
const abre=async(ctx,pasta)=>{const p=await ctx.newPage();p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1')?r.continue():r.abort());await p.goto(url+pasta+'/');await p.waitForFunction(()=>document.readyState==='complete');return p};
try{
 for(const [seg,pasta] of Object.entries(PASTAS)){const ctx=await b.newContext({serviceWorkers:'block'}),p=await abre(ctx,pasta);
  const r=await p.evaluate(async seg=>{const lidos=[];const pedidos=[];window.fetch=async u=>{pedidos.push(String(u));return {json:async()=>({versao:'1.74.0'})}};await atuChecar(false);
   const telas=[];for(const m of ['entrar','criar','clinica'])for(let op=0;op<8;op++){try{UI.auth={modo:m,op,seg:Object.keys(SEG_PASTAS)[op%6],plano:'completo'};NV.ativa=true;render()}catch(e){telas.push(m+op+': '+e.message)}}
   UI.auth=null;NV.offline=true;NV.papel='admin';NV.sessao={user:{id:'u',email:'t@t'}};S=defaultState();S.config.plano='completo';const seg0=S.config.segmento;UI.segPerguntado=UI.planoPerguntado=true;
   const clin=['pacientes','anamneses','evolucoes','fotos','exames','tratamentos','receitasDocs','documentos'],guarda={};
   UI.view='assinante';render();for(const c of clin){guarda[c]=S[c];Object.defineProperty(S,c,{configurable:true,get(){const quem=(new Error().stack.split('\n')[2]||'');if(/compartilhado\//.test(quem))lidos.push(c+' '+quem.trim());return guarda[c]},set(v){guarda[c]=v}})}
   for(const v of ['assinante','blackpay']){UI.view=v;render();await new Promise(r=>setTimeout(r,80))}
   let msg='';const w=window.open;window.open=u=>{msg=u};NV.offline=false;NV.clinicaId='k';S.pacientes=[{id:'c1',nome:'Pessoa Teste',celular:'11900000000'}];
   NV.sb={from:()=>{const q={select:()=>q,eq:()=>q,single:async()=>({data:{id:'n',paciente_ref:'c1',status:'autorizada',chave_acesso:'9',numero_nfse:'7'}})};return q}};await bfNfseWhatsApp('n');window.open=w;
   return {seg0,pedidos,telas,lidos,msg}},seg);
  assert.equal(r.seg0,seg);assert.deepEqual(r.telas,[],pasta+' entrada');assert.deepEqual(r.lidos,[],pasta+' compartilhado leu dado clinico');assert.match(r.msg,/wa\.me|whatsapp/i,pasta+' nota');
  assert.ok(r.pedidos.some(x=>x.includes(`/segmentos/${pasta}/versao.json`)),pasta+' versao');assert.deepEqual(p.erros,[]);
  const outro=seg==='podologia'?'barbearia':'podologia';await Promise.all([p.waitForURL('**/segmentos/'+PASTAS[outro]+'/'),p.evaluate(o=>{segForaDoPacote(o)},outro)]);
  await ctx.close()}
 console.log('PASS entrada, versao propria, nota por WhatsApp, compartilhado sem dado clinico e troca de aplicativo nos seis');
 {const ctx=await b.newContext({serviceWorkers:'block'}),p=await abre(ctx,'odontologia');const r=await p.evaluate(async()=>{const ins=[];UI.auth=null;NV.ativa=true;NV.offline=false;NV.papel='admin';NV.clinicaId='k';NV.sessao={user:{id:'u',email:'t@t'}};S=defaultState();
   NV.sb={from:t=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:async()=>({data:[]}),insert:async v=>{ins.push([t,v.conselho,v.segmento]);return {}}};return q},rpc:async()=>({data:null})};await bfProvisionarProfissional();await bfProvisionarProfissional();return ins});
  assert.deepEqual(r,[['bf_profissionais','CRO','odontologia']]);await ctx.close();console.log('PASS odontologia cria o proprio profissional uma vez so')}
 {const ctx=await b.newContext();const ver=async p=>p.evaluate(async()=>{await navigator.serviceWorker.ready;for(let i=0;i<60;i++){const k=(await caches.keys());if(k.length)break;await new Promise(r=>setTimeout(r,100))}return (await caches.keys()).sort()});
  for(const x of ['podologia','barbearia','estetica']){const p=await abre(ctx,x);await ver(p);await p.waitForTimeout(500);await p.close()}
  let p=await abre(ctx,'podologia');const antes=await ver(p);nova='barbearia';const q=await abre(ctx,'barbearia');await q.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update()});await q.waitForFunction(async v=>(await caches.keys()).filter(k=>k.includes('barbearia')).join()===v,'bfseg-barbearia-vNOVA'+V.barbearia,{timeout:15000});
  const depois=await ver(p);assert.deepEqual(antes,['bfseg-barbearia-v'+V.barbearia+'','bfseg-estetica-v'+V.estetica+'','bfseg-podologia-v'+V.podologia+'']);assert.ok(depois.includes('bfseg-barbearia-vNOVA'+V.barbearia+''));assert.deepEqual(depois.filter(k=>!k.includes('barbearia')),['bfseg-estetica-v'+V.estetica+'','bfseg-podologia-v'+V.podologia+'']);await ctx.close();console.log('PASS atualizar a Barbearia nao mexe na Podologia nem na Estetica')}
}finally{await b.close();srv.close()}
