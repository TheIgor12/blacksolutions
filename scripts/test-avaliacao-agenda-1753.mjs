/* BlackFlow 1.75.3: a próxima avaliação da Biomedicina respeita a agenda.
   Antes ela entrava sempre às 9h, com o dia fechado ou o horário ocupado.
   Pessoas fictícias, sem nuvem. node scripts/test-avaliacao-agenda-1753.mjs [raiz] */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const raiz=path.resolve(process.argv[2]||'.');let pw;try{pw=await import('playwright')}catch{pw=createRequire(process.env.PW_BASE)('playwright')}
const T={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',webmanifest:'application/json',webp:'image/webp',png:'image/png'};
const srv=http.createServer((q,r)=>{let p=path.join(raiz,decodeURIComponent(new URL(q.url,'http://x').pathname));if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,c)=>e?r.writeHead(404).end():r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'}).end(c))});
await new Promise(k=>srv.listen(0,'127.0.0.1',k));const base='http://127.0.0.1:'+srv.address().port;
const b=await (pw.default||pw)[process.env.MOTOR||'chromium'].launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-gpu']}:{});let ruins=0,bons=0;
const ctx=await b.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});await ctx.route(u=>!u.href.startsWith(base),r=>r.abort());
const p=await ctx.newPage(),erros=[];p.on('pageerror',e=>erros.push(e.message));let perguntas=[],resposta=true;
p.on('dialog',d=>{perguntas.push(d.message());resposta?d.accept():d.dismiss()});
await p.goto(base+'/segmentos/biomedicina/');await p.waitForFunction(()=>window.BFBS&&window.__bfDiaFechado&&typeof render==='function');await p.waitForTimeout(1200);
const D='2027-01-12';
async function marcar(ags,fechada,prof=''){perguntas=[];
 return p.evaluate(([D,ags,fechada,prof])=>{closeModal();save=function(){};window.AVISO='';toast=t=>{window.AVISO=t};S=defaultState();Object.assign(S.config,{clinica:'T',segmento:'biomedicina',confAuto:false});Object.assign(NV,{ativa:true,papel:'admin',segmento:'biomedicina',sb:null});UI.auth=null;
  S.pacientes=[{id:'p1',nome:'Pessoa Inventada'}];S.profissionais=[{id:'a',nome:'Ana',ativo:true},{id:'b',nome:'Bia',ativo:true}];S.agendamentos=ags.map((a,i)=>({id:'g'+i,pacienteId:'p1',data:D,duracao:30,status:'Agendado',...a}));S.agendaFechada=fechada.map((f,i)=>({id:'f'+i,data:D,fechado:true,profissional:f}));
  BFBS.abrir?BFBS.abrir('p1'):go('biosaude','p1');render();
  const v=(k,x)=>{let e=document.getElementById('bfbs-'+k);if(!e){e=document.createElement('input');e.id='bfbs-'+k;document.body.appendChild(e)}e.value=x};
  v('mpeso','70');v('gprox',D);v('mprof',prof);BFBS.salvarMetrica();
  const n=S.agendamentos.filter(x=>x.procedimento==='Avaliação de acompanhamento');return {n:n.length,hora:n[0]?.hora||'',salvo:S.avaliacoes.length,aviso:window.AVISO}},[D,ags,fechada,prof])}
const diz=(n,ok,x)=>{ok?bons++:ruins++;console.log(ok?'PASS':'FALHA',n,ok?'':JSON.stringify(x))};
let r=await marcar([],[]);diz('dia livre: 9h, como sempre',r.n===1&&r.hora==='09:00'&&/09:00/.test(perguntas[0]),[r,perguntas]);
r=await marcar([{hora:'09:00',profissional:'Ana'}],[],'Ana');diz('9h ocupada: vai para outro horario livre',r.n===1&&r.hora!=='09:00'&&perguntas[0].includes(r.hora),[r,perguntas]);
r=await marcar([{hora:'09:00',profissional:'Bia'}],[],'Ana');diz('ocupada para outra pessoa nao atrapalha',r.hora==='09:00',r);
r=await marcar([],['']);diz('dia fechado: nao marca, guarda o registro e avisa',r.n===0&&r.salvo===1&&/fechada/.test(r.aviso)&&!perguntas.length,[r,perguntas]);
r=await marcar([],['Ana'],'Ana');diz('fechado so para a profissional: nao marca com ela',r.n===0&&/fechada/.test(r.aviso),r);
r=await marcar([{hora:'07:00',duracao:900,profissional:'Ana'}],[],'Ana');diz('dia cheio: nao marca e avisa',r.n===0&&r.salvo===1&&/horário livre/.test(r.aviso),r);
resposta=false;r=await marcar([],[]);diz('quem responde nao: nada na agenda',r.n===0&&r.salvo===1,r);
diz('sem erro na pagina',!erros.length,erros);
console.log(bons+' certos, '+ruins+' errados');await b.close();srv.close();process.exit(ruins?1:0);
