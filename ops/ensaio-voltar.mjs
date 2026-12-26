/* OS 022, item 4: ensaio da volta de versao, com nuvem falsa e dados ficticios.
   No mesmo aparelho: cria registros na versao de hoje, troca os arquivos pelos da
   volta e confere que nada se perdeu, nem o que ainda nao tinha subido.
   node ops/ensaio-voltar.mjs <pasta de hoje> <pasta da volta> */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const [hoje,volta]=process.argv.slice(2,4).map(x=>path.resolve(x)),ver=r=>JSON.parse(fs.readFileSync(path.join(r,'versao.json'))).versao;
let pw;try{pw=await import('playwright')}catch{pw=createRequire(process.env.PW_BASE)('playwright')}
const NUVEM='https://blszdbjpxgtloblxlusr.supabase.co',ID='11111111-1111-4111-8111-111111111111',UID='22222222-2222-4222-8222-222222222222';
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webmanifest:'application/json',webp:'image/webp',png:'image/png'};
const PASTAS={'':'podologia',podologia:'podologia',estetica:'estetica','clinica-integrada':'beleza',odontologia:'odontologia',biomedicina:'biomedicina',barbearia:'barbearia'};
async function caso(b,pasta,tela){
 const seg=PASTAS[pasta];let raiz=hoje,recusa=false,seq=100;const linhas=[],erros=[];
 const srv=http.createServer((q,r)=>{let p=path.join(raiz,decodeURIComponent(new URL(q.url,'http://x').pathname));if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,c)=>e||!p.startsWith(raiz)?r.writeHead(404).end():r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream','cache-control':'no-store'}).end(c))});
 await new Promise(k=>srv.listen(0,'127.0.0.1',k));const base=`http://127.0.0.1:${srv.address().port}`;
 const ctx=await b.newContext({viewport:tela,serviceWorkers:'block'}),cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
 try{
  await ctx.route(u=>u.origin===base&&u.pathname==='/segmentos/liberacao.json',rt=>rt.fulfill({json:{segmentos:pasta?[seg]:[],perfis:[]}}));
  await ctx.route(u=>u.protocol.startsWith('http')&&u.origin!==base&&u.origin!==NUVEM&&u.host!=='cdn.jsdelivr.net',rt=>rt.abort());
  await ctx.route(u=>u.origin===NUVEM,async rt=>{const q=rt.request(),u=new URL(q.url()),g=k=>u.searchParams.get(k),eq=k=>g(k)?.replace(/^eq\./,''),um=/object/.test(q.headers().accept||''),J=(d,s=200)=>rt.fulfill({status:s,headers:cors,contentType:'application/json',body:JSON.stringify(d)}),por=(c,i)=>linhas.find(x=>x.colecao===c&&x.id===i);
   if(q.method()==='OPTIONS')return rt.fulfill({status:200,headers:cors});
   const c={segmento:seg,plano:'cortesia',nome:'Perfil ficticio',ativa:true};
   if(u.pathname==='/rest/v1/membros')return J([{clinica_id:ID,papel:'admin',clinicas:{...c,valido_ate:null}}]);
   if(u.pathname==='/rest/v1/clinicas')return J(um?c:[c]);
   if(u.pathname==='/rest/v1/registros'){
    if(q.method()==='GET'){let L=linhas.slice();if(g('seq'))L=L.filter(x=>x.seq>Number(g('seq').replace('gt.','')));if(g('colecao'))L=L.filter(x=>x.colecao===eq('colecao')&&x.id===eq('id'));L.sort((a,z)=>a.seq-z.seq);return J(um?L[0]||null:L)}
    if(recusa)return rt.abort();
    if(q.method()==='POST'){const d=[q.postDataJSON()].flat()[0];if(por(d.colecao,d.id))return J({code:'23505'},409);linhas.push({...d,seq:++seq});return J([{seq}],201)}
    if(q.method()==='PATCH'){const l=por(eq('colecao'),eq('id'));if(!l||l.seq!==Number(eq('seq')))return J([]);Object.assign(l,q.postDataJSON(),{seq:++seq});return J([{seq}])}}
   if(u.pathname==='/rest/v1/rpc/lm_e_mestre')return J(false);
   if(u.pathname.startsWith('/rest/v1/rpc/'))return J(null);
   return J(um?null:[])});
  const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),exp=Math.floor(Date.now()/1000)+36000;
  await ctx.addInitScript(([k,v])=>{try{localStorage.setItem(k,v)}catch(_){}},['sb-blszdbjpxgtloblxlusr-auth-token',JSON.stringify({access_token:`${b64({alg:'HS256',typ:'JWT'})}.${b64({sub:UID,role:'authenticated',exp})}.ficticio`,refresh_token:'ficticio',token_type:'bearer',expires_in:36000,expires_at:exp,user:{id:UID,aud:'authenticated',email:'teste@exemplo.invalid',user_metadata:{},app_metadata:{}}})]);
  const p=await ctx.newPage();p.on('pageerror',e=>erros.push(e.message));
  const abre=async v=>{await p.goto(base+(pasta?`/segmentos/${pasta}/`:'/'));await p.waitForFunction(()=>typeof UI!=='undefined'&&!UI.auth&&NV.clinicaId&&NV.reconc,null,{timeout:20000});assert.equal(await p.evaluate(()=>VERSAO_APP),v);await p.waitForTimeout(400)};
  const sinc=()=>p.evaluate(async()=>{const livre=async()=>{for(let i=0;i<60&&(bfSyncRodando||NV.ocupado);i++)await new Promise(r=>setTimeout(r,100))};await livre();await sincronizar();await livre()});
  const poe=s=>p.evaluate(s=>{S.pacientes.push({id:'p'+s,nome:'Pessoa Ficticia '+s,celular:'(11) 90000-0000',status:'Ativo',criadoEm:todayISO()});S.agendamentos.push({id:'a'+s,pacienteId:'p'+s,data:todayISO(),hora:'09:00',duracao:30,procedimento:'Teste',status:'Agendado',extras:[]});save()},s);
  await abre(ver(hoje));await poe('1');await sinc();assert.equal(linhas.filter(x=>['p1','a1'].includes(x.id)).length,2,'nao subiu na versao de hoje');
  /* Este fica preso no aparelho, como num momento sem internet. */
  recusa=true;await poe('2');await p.waitForTimeout(1500);assert.ok(!linhas.some(x=>x.id==='p2'));
  raiz=volta;recusa=false;await abre(ver(volta));await sinc();await sinc();
  assert.deepEqual(await p.evaluate(()=>[S.pacientes.map(x=>x.id).sort(),S.agendamentos.map(x=>x.id).sort()]),[['p1','p2'],['a1','a2']],'faltou registro depois da volta');
  assert.equal(linhas.filter(x=>['p1','p2','a1','a2'].includes(x.id)&&!x.excluido).length,4,'faltou registro na nuvem');
  assert.deepEqual(erros,[]);
 }finally{await ctx.close();srv.close()}
}
const b=await pw.chromium.launch();let falhas=0;
const fila=Object.keys(PASTAS).flatMap(s=>[[s,{width:1440,height:900}],[s,{width:390,height:844}]]);
await Promise.all(Array.from({length:4},async()=>{while(fila.length){const [s,t]=fila.shift(),n=`${s||'entrada comum'}, tela de ${t.width}`;try{await caso(b,s,t);console.log('PASS '+n)}catch(e){falhas++;console.log('FALHA '+n+': '+String(e.message).slice(0,300).replace(/\s+/g,' '))}}}));
await b.close();console.log(`${ver(hoje)} para ${ver(volta)}: ${falhas?falhas+' falha(s)':'nenhum registro perdido'}`);process.exit(falhas?1:0);