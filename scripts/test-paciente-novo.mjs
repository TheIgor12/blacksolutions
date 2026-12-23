/* Dono: sincronizacao. Paciente novo e exclusao logo depois de criar (1.74.2).
   Usa uma nuvem falsa com registros numerados: nenhuma chamada chega ao Supabase de verdade. */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const raiz=path.resolve(process.argv[2]||'.');let pw;try{pw=await import('playwright')}catch{pw=createRequire(process.env.PW_BASE)('playwright')}
const nome=process.env.MOTOR||'chromium',NUVEM='https://blszdbjpxgtloblxlusr.supabase.co';
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webmanifest:'application/json',webp:'image/webp',png:'image/png'};
const ID='11111111-1111-4111-8111-111111111111',UID='22222222-2222-4222-8222-222222222222';
const PASTAS={podologia:'podologia',estetica:'estetica',beleza:'clinica-integrada',odontologia:'odontologia',biomedicina:'biomedicina',barbearia:'barbearia'};
const srv=http.createServer((q,r)=>{let p=path.join(raiz,decodeURIComponent(new URL(q.url,'http://x').pathname));if(!p.startsWith(raiz)){r.writeHead(403).end();return}if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,c)=>{if(e){r.writeHead(404).end();return}r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'}).end(c)})});
await new Promise(k=>srv.listen(0,'127.0.0.1',k));const base=`http://127.0.0.1:${srv.address().port}`;
async function mundo(b,seg='podologia',pacote=false){
 const m={linhas:[],seq:100,recusa:false,erros:[],auditorias:[]};
 const por=(c,i)=>m.linhas.find(x=>x.colecao===c&&x.id===i);m.por=por;
 const ctx=await b.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
 const lib={segmentos:pacote?[seg]:[],perfis:[]};
 await ctx.route(u=>u.origin===base&&u.pathname==='/segmentos/liberacao.json',rt=>rt.fulfill({json:lib}));
 await ctx.route(u=>u.origin===NUVEM,async rt=>{const q=rt.request(),u=new URL(q.url()),g=k=>u.searchParams.get(k),J=(d,s=200)=>rt.fulfill({status:s,headers:cors,contentType:'application/json',body:JSON.stringify(d)});
  const um=/object/.test(q.headers().accept||'');
  if(q.method()==='OPTIONS')return rt.fulfill({status:200,headers:cors});
  if(u.pathname==='/rest/v1/membros')return J([{clinica_id:ID,papel:'admin',clinicas:{nome:'Perfil ficticio',ativa:true,valido_ate:null,plano:'cortesia',segmento:seg}}]);
  if(u.pathname==='/rest/v1/clinicas'){const c={segmento:seg,plano:'cortesia',nome:'Perfil ficticio',ativa:true};return J(um?c:[c])}
  if(u.pathname==='/rest/v1/rpc/bf_auditar_leitura_prontuario'){const d=q.postDataJSON(),l=por('pacientes',d.p),ok=!!l&&!l.excluido;m.auditorias.push([d.p,d.ac,ok]);return J(ok)}
  if(u.pathname==='/rest/v1/registros'){
   const eq=k=>g(k)?.replace(/^eq\./,'');
   if(q.method()==='GET'){let L=m.linhas.slice();if(g('seq'))L=L.filter(x=>x.seq>Number(g('seq').replace('gt.','')));if(g('colecao'))L=L.filter(x=>x.colecao===eq('colecao')&&x.id===eq('id'));L.sort((a,b)=>a.seq-b.seq);return J(um?L[0]||null:L)}
   if(m.recusa)return J({message:'recusado',code:'42501'},403);
   if(q.method()==='POST'){const d=[q.postDataJSON()].flat()[0];if(por(d.colecao,d.id))return J({code:'23505',message:'repetido'},409);const l={...d,seq:++m.seq};m.linhas.push(l);return J([{seq:l.seq}],201)}
   if(q.method()==='PATCH'){const l=por(eq('colecao'),eq('id'));if(!l||l.seq!==Number(eq('seq')))return J([]);Object.assign(l,q.postDataJSON(),{seq:++m.seq});return J([{seq:l.seq}])}
  }
  if(u.pathname==='/rest/v1/rpc/lm_e_mestre')return J(false);
  if(u.pathname.startsWith('/rest/v1/rpc/'))return J(null);
  return J(um?null:[])});
 await ctx.route(u=>u.protocol.startsWith('http')&&u.origin!==base&&u.origin!==NUVEM&&u.host!=='cdn.jsdelivr.net',rt=>rt.abort());
 const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),exp=Math.floor(Date.now()/1000)+36000;
 const sessao={access_token:`${b64({alg:'HS256',typ:'JWT'})}.${b64({sub:UID,role:'authenticated',exp})}.ficticio`,refresh_token:'ficticio',token_type:'bearer',expires_in:36000,expires_at:exp,user:{id:UID,aud:'authenticated',email:'teste@exemplo.invalid',user_metadata:{},app_metadata:{}}};
 await ctx.addInitScript(([k,v])=>{try{localStorage.setItem(k,v)}catch(_){}},['sb-blszdbjpxgtloblxlusr-auth-token',JSON.stringify(sessao)]);
 const p=m.p=await ctx.newPage();p.on('pageerror',e=>{if(nome==='webkit'&&/due to access control checks\.$/.test(e.message))return;m.erros.push(e.message)});
 const alvo=pacote?`/segmentos/${PASTAS[seg]}/`:'/';await p.goto(base+alvo);await p.waitForFunction(()=>typeof UI!=='undefined'&&!UI.auth&&NV.clinicaId&&NV.reconc,null,{timeout:20000});
 assert.equal(new URL(p.url()).pathname,alvo);await p.waitForTimeout(500);
 m.sinc=()=>p.evaluate(async()=>{for(let i=0;i<40;i++){if(!bfSyncRodando&&!NV.ocupado)break;await new Promise(r=>setTimeout(r,100))}await sincronizar();for(let i=0;i<40&&(bfSyncRodando||NV.ocupado);i++)await new Promise(r=>setTimeout(r,100))});
 /* Cadastra pela tela, como a pessoa faz. */
 m.cadastrar=async n=>{await p.evaluate(()=>{closeModal();go('pacientes');pacForm()});await p.locator('.modal [name=nome]').fill(n);await p.locator('.modal [name=celular]').fill('(11) 90000-0000');await p.locator('.modal').getByRole('button',{name:'Salvar',exact:true}).click();await p.waitForFunction(n=>S.pacientes.some(x=>x.nome===n),n);return p.evaluate(n=>S.pacientes.find(x=>x.nome===n).id,n)};
 m.ficha=()=>p.evaluate(()=>{/* Antes de a ficha entrar na tela ainda e a lista: nao vale como aberta. */if(UI.view!=='paciente'||!document.querySelector('#app .page'))return 'esperando';const t=document.querySelector('#app').innerText;return /Não foi possível registrar/.test(t)?'aviso':/Registrando a abertura/.test(t)?'esperando':'aberta'});
 m.fim=()=>ctx.close();return m}
const espera=async(f,q,ms=11000)=>{const t=Date.now();let v;while(Date.now()-t<ms){v=await f();if(q(v))return v;await new Promise(r=>setTimeout(r,150))}return v};
const casos={
 'ficha do paciente novo abre sem aviso':async b=>{const m=await mundo(b);const id=await m.cadastrar('Paciente Ficticio');assert.equal(await espera(m.ficha,v=>v!=='esperando'),'aberta');assert.equal(m.auditorias.filter(x=>x[0]===id&&x[1]==='ficha_aberta'&&x[2]).length,1,'a abertura fica registrada uma vez');return m},
 'nuvem que recusa o cadastro mostra o aviso e deixa tentar':async b=>{const m=await mundo(b);m.recusa=true;await m.cadastrar('Paciente Recusado');assert.equal(await espera(m.ficha,v=>v!=='esperando',15000),'aviso');m.recusa=false;/* O convite do tutorial pode estar por cima do botao. */await m.p.getByRole('button',{name:'Tentar novamente'}).dispatchEvent('click');assert.equal(await espera(m.ficha,v=>v==='aberta'),'aberta');return m},
 'paciente apagado logo depois de criar continua apagado':async b=>{const m=await mundo(b);const id=await m.cadastrar('Paciente Engano');await espera(async()=>!!m.por('pacientes',id),v=>v);await m.p.evaluate(id=>{S.pacientes=S.pacientes.filter(x=>x.id!==id);UI.view='pacientes';render();save()},id);await m.sinc();await m.sinc();assert.equal(await m.p.evaluate(id=>S.pacientes.some(x=>x.id===id),id),false,'voltou sozinho para a tela');assert.equal(m.por('pacientes',id).excluido,true,'a exclusao nao chegou na nuvem');return m},
 'agendamento criado, mudado e apagado continua apagado':async b=>{const m=await mundo(b);const p=m.p;await p.evaluate(()=>{S.agendamentos.push({id:'ag1',data:todayISO(),hora:'09:00',duracao:30,procedimento:'Teste',status:'Agendado',extras:[]});save()});await m.sinc();await p.evaluate(()=>{S.agendamentos[0].hora='10:00';save()});await m.p.evaluate(()=>enviar());assert.equal(m.por('agendamentos','ag1').dados.hora,'10:00');await p.evaluate(()=>{S.agendamentos=[];save()});await m.sinc();await m.sinc();assert.equal(await p.evaluate(()=>S.agendamentos.length),0,'voltou sozinho para a agenda');assert.equal(m.por('agendamentos','ag1').excluido,true);return m},
 'mudanca feita em outro aparelho continua chegando':async b=>{const m=await mundo(b);m.linhas.push({clinica_id:ID,colecao:'pacientes',id:'outro',dados:{id:'outro',nome:'Vindo de fora',status:'Ativo'},excluido:false,seq:++m.seq});await m.sinc();assert.equal(await m.p.evaluate(()=>S.pacientes.map(x=>x.nome).join()),'Vindo de fora');const l=m.por('pacientes','outro');l.dados={...l.dados,nome:'Nome novo'};l.seq=++m.seq;await m.sinc();assert.equal(await m.p.evaluate(()=>S.pacientes.map(x=>x.nome).join()),'Nome novo');return m},
 'apagado aqui e alterado em outro aparelho nao se perde':async b=>{const m=await mundo(b);const id=await m.cadastrar('Paciente Dividido');await espera(async()=>!!m.por('pacientes',id),v=>v);const l=m.por('pacientes',id);l.dados={...l.dados,observacoes:'escrito em outro aparelho'};l.seq=++m.seq;await m.p.evaluate(id=>{S.pacientes=S.pacientes.filter(x=>x.id!==id);save()},id);await m.sinc();await m.sinc();assert.equal(m.por('pacientes',id).excluido,false,'apagou o que o outro aparelho escreveu');return m},
 'aparelho que abre de novo rele a clinica inteira':async b=>{const m=await mundo(b);const id=await m.cadastrar('Paciente Guardado');await espera(async()=>!!m.por('pacientes',id),v=>v);await m.sinc();await m.p.evaluate(()=>DB.set(null,'c_'+NV.clinicaId));await m.p.reload();await m.p.waitForFunction(()=>typeof UI!=='undefined'&&!UI.auth&&NV.clinicaId,null,{timeout:20000});assert.equal(await m.p.evaluate(()=>S.pacientes.length),1);return m},
 ...Object.fromEntries(Object.keys(PASTAS).map(seg=>['aplicativo '+PASTAS[seg]+' abre a ficha nova e respeita a exclusao',async b=>{const m=await mundo(b,seg,true);const id=await m.cadastrar('Pessoa Ficticia');assert.equal(await espera(m.ficha,v=>v!=='esperando'),'aberta');await espera(async()=>!!m.por('pacientes',id),v=>v);await m.p.evaluate(id=>{S.pacientes=S.pacientes.filter(x=>x.id!==id);UI.view='pacientes';render();save()},id);await m.sinc();await m.sinc();assert.equal(await m.p.evaluate(()=>S.pacientes.length),0,'voltou sozinho');assert.equal(m.por('pacientes',id).excluido,true);return m}]))};
const b=await pw[nome].launch();let falhas=0;const fila=Object.entries(casos);
try{await Promise.all(Array.from({length:4},async()=>{while(fila.length){const [n,f]=fila.shift();let m;try{m=await f(b);assert.deepEqual(m.erros,[]);console.log('PASS '+n);await m.fim()}catch(e){falhas++;console.log('FALHA '+n+': '+String(e.message).slice(0,300).replace(/\s+/g,' '))}}}))}finally{await b.close();srv.close()}
process.exit(falhas?1:0);
