/* OS 001: entrada unica. Usa uma nuvem falsa: nenhuma chamada chega ao Supabase de verdade. */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
const raiz=path.resolve(process.argv[2]||'.');let pw;try{pw=await import('playwright')}catch{pw=createRequire(process.env.PW_BASE)('playwright')}
const nome=process.env.MOTOR||'chromium',NUVEM='https://blszdbjpxgtloblxlusr.supabase.co';
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webmanifest:'application/json',webp:'image/webp',png:'image/png'};
const ID='11111111-1111-4111-8111-111111111111',UID='22222222-2222-4222-8222-222222222222',marca=createHash('sha256').update(ID).digest('hex');
const publicada=JSON.parse(fs.readFileSync(path.join(raiz,'segmentos/liberacao.json'),'utf8'));
assert.ok(publicada.segmentos.every(x=>['podologia','estetica','beleza','odontologia','biomedicina','barbearia'].includes(x)));assert.ok(publicada.perfis.every(x=>/^[0-9a-f]{64}$/.test(x)),'a lista publica so aceita marca embaralhada');
/* Cada caso tem servidor, nuvem e navegador proprios, para rodarem ao mesmo tempo sem se misturar. */
async function mundo(b,{seg='barbearia',mestre=false,lista={segmentos:[],perfis:[]},sw='block'}={}){
 const m={seg,mestre,lista,trocas:[],listaFora:false,nuvemRecusa:false,alterna:null,erros:[],passos:[]};
 const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;
  if(u==='/segmentos/liberacao.json'){if(m.listaFora){r.writeHead(500).end();return}if(m.alterna)m.lista=m.alterna();r.writeHead(200,{'content-type':T.json}).end(JSON.stringify(m.lista));return}
  let p=path.join(raiz,decodeURIComponent(u));if(!p.startsWith(raiz)){r.writeHead(403).end();return}if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,c)=>{if(e){r.writeHead(404).end();return}r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'}).end(c)})});
 await new Promise(k=>srv.listen(0,'127.0.0.1',k));m.base=`http://127.0.0.1:${srv.address().port}`;
 const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:sw});
 const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
 await ctx.route(u=>u.origin===NUVEM,async rt=>{const q=rt.request(),u=new URL(q.url()),J=(d,s=200)=>rt.fulfill({status:s,headers:cors,contentType:'application/json',body:JSON.stringify(d)});
  if(q.method()==='OPTIONS')return rt.fulfill({status:200,headers:cors});
  if(u.pathname==='/rest/v1/membros')return J([{clinica_id:ID,papel:'admin',clinicas:{nome:'Perfil ficticio',ativa:true,valido_ate:null,plano:'cortesia',segmento:m.seg}}]);
  if(u.pathname==='/rest/v1/clinicas'){const c={segmento:m.seg,plano:'cortesia',nome:'Perfil ficticio',ativa:true};return J(/object/.test(q.headers().accept||'')?c:[c])}
  if(u.pathname==='/rest/v1/rpc/lm_e_mestre')return J(m.mestre);
  if(u.pathname==='/rest/v1/rpc/bs_segmento_trocar'){const d=q.postDataJSON();m.trocas.push(d);m.seg=d.p_segmento;return J({agora:m.seg})}
  if(q.method()!=='GET'&&m.nuvemRecusa)return J({message:'fora do ar'},503);
  if(u.pathname.startsWith('/rest/v1/rpc/'))return J(null);
  return J(/object/.test(q.headers().accept||'')?null:[])});
 await ctx.route(u=>u.protocol.startsWith('http')&&u.origin!==m.base&&u.origin!==NUVEM&&u.host!=='cdn.jsdelivr.net',rt=>rt.abort());
 const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),exp=Math.floor(Date.now()/1000)+36000;
 const sessao={access_token:`${b64({alg:'HS256',typ:'JWT'})}.${b64({sub:UID,role:'authenticated',exp})}.ficticio`,refresh_token:'ficticio',token_type:'bearer',expires_in:36000,expires_at:exp,user:{id:UID,aud:'authenticated',email:'teste@exemplo.invalid',user_metadata:{},app_metadata:{}}};
 await ctx.addInitScript(([k,v])=>{try{localStorage.setItem(k,v)}catch(_){}},['sb-blszdbjpxgtloblxlusr-auth-token',JSON.stringify(sessao)]);
 m.abrir=async u=>{const p=await ctx.newPage();p.on('pageerror',e=>{/* O WebKit relata assim a consulta que a mudanca de pagina interrompeu. */if(nome==='webkit'&&/\/rest\/v1\/\S+ due to access control checks\.$/.test(e.message))return;m.erros.push(e.message)});p.on('framenavigated',f=>{if(f===p.mainFrame())m.passos.push(new URL(f.url()).pathname)});await p.goto(m.base+u).catch(e=>{if(!/interrupt|abort/i.test(e.message))throw e});return p};
 m.chegar=async(p,alvo)=>{await p.waitForURL(m.base+alvo,{timeout:20000});await p.waitForFunction(()=>typeof UI!=='undefined'&&!UI.auth&&NV.clinicaId,null,{timeout:20000});await p.waitForTimeout(400);assert.equal(new URL(p.url()).pathname,alvo);return p};
 m.ctx=ctx;m.fim=async()=>{await ctx.close();srv.close()};return m}
const L=(s=[],p=[])=>({segmentos:s,perfis:p});
const casos={
 'quem nao foi liberado fica na entrada atual':async b=>{const m=await mundo(b);const p=await m.chegar(await m.abrir('/'),'/');assert.equal(await p.evaluate(()=>segK()),'barbearia');assert.deepEqual(m.passos,['/']);return m},
 'perfil liberado segue para o aplicativo dele':async b=>{const m=await mundo(b,{lista:L([],[marca])});const p=await m.chegar(await m.abrir('/'),'/segmentos/barbearia/');assert.deepEqual(await p.evaluate(()=>[SEG_PACOTE,S.config.segmento,Object.keys(SEGMENTOS)]),['barbearia','barbearia',['barbearia']]);return m},
 'outro perfil do mesmo segmento nao e levado':async b=>{const m=await mundo(b,{lista:L([],['0'.repeat(64)])});await m.chegar(await m.abrir('/'),'/');return m},
 'segmento liberado leva os seis':async b=>{const pastas={podologia:'podologia',estetica:'estetica',beleza:'clinica-integrada',odontologia:'odontologia',biomedicina:'biomedicina',barbearia:'barbearia'};const m=await mundo(b);for(const [s,d] of Object.entries(pastas)){m.seg=s;m.lista=L([s]);const p=await m.chegar(await m.abrir('/'),`/segmentos/${d}/`);assert.equal(await p.evaluate(()=>SEG_PACOTE),s);await p.close()}return m},
 'a copia em app tambem leva':async b=>{const m=await mundo(b,{lista:L(['barbearia'])});await m.chegar(await m.abrir('/app/'),'/segmentos/barbearia/');return m},
 'endereco de outro segmento corrige sozinho':async b=>{const m=await mundo(b,{lista:L(['barbearia','podologia'])});await m.chegar(await m.abrir('/segmentos/podologia/'),'/segmentos/barbearia/');return m},
 'tirar da lista traz de volta':async b=>{const m=await mundo(b,{lista:L([],[marca])});const p=await m.chegar(await m.abrir('/'),'/segmentos/barbearia/');m.lista=L();await p.reload().catch(()=>{});await m.chegar(p,'/');return m},
 'lista fora do ar usa a ultima conhecida':async b=>{const m=await mundo(b,{lista:L([],[marca])});m.listaFora=true;let p=await m.chegar(await m.abrir('/'),'/');m.listaFora=false;await p.reload().catch(()=>{});await m.chegar(p,'/segmentos/barbearia/');m.listaFora=true;await p.goto(m.base+'/').catch(()=>{});await m.chegar(p,'/segmentos/barbearia/');return m},
 'lista que muda sem parar nao prende a pessoa':async b=>{const m=await mundo(b);let v=false;m.alterna=()=>(v=!v)?L([],[marca]):L();const p=await m.abrir('/');await p.waitForFunction(()=>typeof UI!=='undefined'&&!UI.auth&&NV.clinicaId,null,{timeout:30000});assert.ok(m.passos.length<=6,'passos '+m.passos);return m},
 'o que nao foi enviado aparece no aplicativo novo':async b=>{const m=await mundo(b);m.nuvemRecusa=true;const p=await m.chegar(await m.abrir('/'),'/');await p.evaluate(()=>{S.pacientes.push({id:'ficticio1',nome:'Cliente Ficticio',ativo:true});save()});await p.waitForTimeout(1200);m.lista=L([],[marca]);await p.reload().catch(()=>{});await m.chegar(p,'/segmentos/barbearia/');assert.equal(await p.evaluate(()=>S.pacientes.filter(x=>x.id==='ficticio1').length),1);return m},
 'mestre troca o segmento dentro do aplicativo':async b=>{const m=await mundo(b,{mestre:true,lista:L([],[marca])});const p=await m.chegar(await m.abrir('/'),'/segmentos/barbearia/');await p.evaluate(()=>trocarSegmento());assert.equal(await p.locator('[data-seg-ir]').count(),6);await p.locator('[data-seg-ir="estetica"]').click();await m.chegar(p,'/segmentos/estetica/');assert.deepEqual(m.trocas,[{p_clinica:ID,p_segmento:'estetica'}]);return m},
 'quem nao e mestre nao troca':async b=>{const m=await mundo(b,{lista:L([],[marca])});const p=await m.chegar(await m.abrir('/'),'/segmentos/barbearia/');await p.evaluate(()=>trocarSegmento());assert.equal(await p.locator('[data-seg-ir]').count(),0);await p.evaluate(()=>segMestreIr('estetica'));assert.deepEqual(m.trocas,[]);return m},
 ...(nome==='chromium'?{'sem internet abre o aplicativo ja guardado':async b=>{const m=await mundo(b,{lista:L([],[marca]),sw:'allow'});const p=await m.chegar(await m.abrir('/'),'/segmentos/barbearia/');await p.evaluate(async()=>{await navigator.serviceWorker.ready;for(let i=0;i<80;i++){for(const k of await caches.keys())if(k.startsWith('bfseg-barbearia-')&&(await (await caches.open(k)).keys()).length>25)return;await new Promise(r=>setTimeout(r,100))}throw Error('nao guardou')});
  const r=await p.evaluate(async id=>{const antes=SEG_AQUI;const vai=await segEntrar(id,'barbearia',true);return [antes,vai]},ID);assert.deepEqual(r,['barbearia',false]);
  await m.ctx.setOffline(true);await p.reload().catch(()=>{});await p.waitForFunction(()=>typeof SEG_PACOTE!=='undefined'&&SEG_PACOTE==='barbearia'&&typeof VERSAO_APP==='string',null,{timeout:20000});return m}}:{})};
const b=await pw[nome].launch();let falhas=0;const fila=Object.entries(casos);
try{await Promise.all(Array.from({length:4},async()=>{while(fila.length){const [n,f]=fila.shift();let m;try{m=await f(b);assert.deepEqual(m.erros,[]);console.log('PASS '+n)}catch(e){falhas++;console.log('FALHA '+n+': '+String(e.message).slice(0,500))}finally{await m?.fim()}}}))}finally{await b.close()}
process.exit(falhas?1:0);
