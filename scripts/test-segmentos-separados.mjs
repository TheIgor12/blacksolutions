/* OS 001: cada segmento no seu quadrado. Compara o pacote com o aplicativo unico
   e prova que nenhum arquivo de outro segmento e carregado. So dados ficticios. */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const raiz=path.resolve(process.argv[2]||'.');let pw;try{pw=await import('playwright')}catch{pw=createRequire(process.env.PW_BASE)('playwright')}const motor=pw[process.env.MOTOR||'chromium'];
/* Depois que um pacote ganha versao propria ele pode mudar: so se compara com a raiz enquanto as versoes sao iguais. */
const versaoDe=p=>JSON.parse(fs.readFileSync(path.join(raiz,p,'versao.json'),'utf8')).versao;
const PASTAS={podologia:'podologia',estetica:'estetica',beleza:'clinica-integrada',odontologia:'odontologia',biomedicina:'biomedicina',barbearia:'barbearia'};
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',png:'image/png',webmanifest:'application/json'};
const srv=http.createServer((q,r)=>{let p=path.join(raiz,decodeURIComponent(new URL(q.url,'http://x').pathname));if(!p.startsWith(raiz)){r.writeHead(403).end();return}if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,b)=>{if(e){r.writeHead(404).end();return}r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'}).end(b)})}).listen(0,'127.0.0.1');
await new Promise(k=>srv.once('listening',k));const url='http://127.0.0.1:'+srv.address().port+'/';
const b=await motor.launch({headless:true});
async function visita(seg,caminho,w){
 const ctx=await b.newContext({viewport:{width:w,height:900},serviceWorkers:'block'}),p=await ctx.newPage(),erros=[],pedidos=[],faltas=[];let onde='abrir';
 p.on('pageerror',e=>erros.push(onde+': '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|Failed to load resource/.test(m.text()))erros.push(onde+': '+m.text().slice(0,250))});
 p.on('response',r=>{if(r.url().startsWith(url)){pedidos.push(new URL(r.url()).pathname);if(r.status()>=400)faltas.push(r.url())}});
 await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await p.clock.setFixedTime(new Date('2026-12-22T15:00:00-03:00'));
 await p.goto(url+caminho);await p.waitForFunction(()=>document.readyState==='complete'&&typeof menuItens==='function');
 const itens=await p.evaluate(seg=>{let n=0;UI.auth=null;NV.ativa=true;NV.offline=true;NV.plano='completo';NV.sessao={user:{id:'u',email:'t@t'}};NV.papel='admin';S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'Clínica Teste'});
  S.profissionais.push({id:'a',nome:'Ana Teste',ativo:true,comServ:50},{id:'b',nome:'Bia Teste',ativo:true});S.pacientes.push({id:'c1',codigo:1,nome:'Pessoa Teste',ativo:true,celular:'11900000000'});S.servicos.push({id:'s1',nome:'Serviço Teste',preco:100,duracao:30,ativo:true});S.produtos.push({id:'p1',nome:'Produto Teste',preco:20,estoque:5});
  S.agendamentos.push({id:'g1',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Ana Teste',procedimento:'Serviço Teste',status:'Agendado'});S.lancamentos.push({id:'l1',pacienteId:'c1',data:todayISO(),venc:todayISO(),valor:100,descricao:'Serviço Teste',profissional:'Ana Teste'});
  UI.segPerguntado=true;UI.planoPerguntado=true;UI.view='inicio';closeModal();render();return menuItens().map(x=>[x[0],x[1]])},seg);
 const telas={};for(const [k,l] of [['inicio','Início'],...itens,['config','Configurações'],['paciente','Ficha']]){onde=l;
  telas[k]=await p.evaluate(async k=>{closeModal();go(k,k==='paciente'?'c1':null);await new Promise(r=>setTimeout(r,60));const t=(document.querySelector('main')||document.body).innerText;
   if(k==='relatorios'){let x=t;for(const r of Object.values(REPORTS).flat()){UI.rel=r[0];render();x+='\n#'+r[0]+document.querySelector('main').innerText}UI.rel='pac_aniv';return {t:x}}
   if(k==='config'){let x=t;for(const [id] of CFG_ABAS){UI.cfgTab=id;render();x+='\n#'+id+document.querySelector('main').innerText}return {t:x}}
   return {t,sobra:document.documentElement.scrollWidth-innerWidth,falha:/Erro ao montar a tela/.test(t)}},k)}
 const extra=await p.evaluate(()=>{const busca=[];for(const [l,k] of FUNCS){const g=document.querySelector('#gs');if(!g)continue;globalSearch(l);if([...document.querySelectorAll('#gsr a')].some(a=>a.textContent===l))busca.push(k)}return {busca,segs:Object.keys(SEGMENTOS),scripts:[...document.scripts].map(x=>x.src).filter(x=>/bf-/.test(x)).length}});
 await ctx.close();return {itens,telas,erros,pedidos,faltas,...extra}}
async function segmento(seg){const pasta=PASTAS[seg],saida=[],igual=versaoDe('.')===versaoDe('segmentos/'+pasta);
 for(const w of [390,1440]){const [velho,novo]=await Promise.all([visita(seg,'',w),visita(seg,`segmentos/${pasta}/`,w)]);
  if(igual)assert.deepEqual(novo.itens,velho.itens,seg+' menu');assert.deepEqual(novo.erros,[],seg+' erros');assert.deepEqual(novo.faltas,[],seg+' arquivos faltando');assert.deepEqual(novo.segs,[seg]);
  const fora=novo.pedidos.filter(x=>!x.startsWith(`/segmentos/${pasta}/`)&&!x.startsWith('/segmentos/compartilhado/')&&!/^\/(img\/mascote\.webp|blackpay\/)/.test(x));assert.deepEqual([...new Set(fora)],[],seg+' pediu arquivo de fora');
  const dif=Object.keys(velho.telas).filter(k=>velho.telas[k].t!==novo.telas[k]?.t);
  if(igual)for(const k of dif){const a=velho.telas[k].t.split('\n'),z=novo.telas[k].t.split('\n');console.log(`DIF ${seg} ${w} ${k}: `+JSON.stringify(a.filter(x=>!z.includes(x)).slice(0,5))+' => '+JSON.stringify(z.filter(x=>!a.includes(x)).slice(0,5)))}
  if(igual)assert.deepEqual(dif,[],seg+' tela diferente da raiz');
  assert.equal(Object.values(novo.telas).filter(t=>t.falha||t.sobra>0).length,0,seg+' tela com falha ou sobra');
  const menu=new Set(novo.itens.map(x=>x[0]));const vaza=novo.busca.filter(k=>!menu.has(k.replace(/^fin:.*/,'financeiro').replace(/^rel:.*/,'relatorios'))&&!['config','novoPaciente'].includes(k));assert.deepEqual(vaza,[],seg+' busca');
  saida.push(`${w}: ${Object.keys(novo.telas).length} telas, ${dif.length} diferentes, ${velho.scripts}->${novo.scripts} modulos, busca ${velho.busca.length}->${novo.busca.length}`)}
 return seg+' | '+saida.join(' | ')}
const so=process.argv[3];const r=await Promise.allSettled(Object.keys(PASTAS).filter(k=>!so||so===k).map(segmento));
for(const x of r)console.log(x.status==='fulfilled'?'PASS '+x.value:'FALHA '+String(x.reason.message).slice(0,1500));
await b.close();srv.close();if(r.some(x=>x.status!=='fulfilled'))process.exitCode=1;
