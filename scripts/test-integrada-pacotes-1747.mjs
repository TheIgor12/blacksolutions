/* Clínica Integrada, 1.74.7: a sessão de um pacote vendido por uma colega não é
   cobrada de novo, e a comanda não cobra sessão de pacote. Nuvem falsa e dados
   fictícios. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,...(process.env.BF_SEM_CANAL?{}:{channel:'chrome'})});
try{
for(const [caminho,larg] of [['/',1440],['/app/',390],['/segmentos/clinica-integrada/',1440],['/segmentos/clinica-integrada/',390]]){
const page=await browser.newPage({viewport:{width:larg,height:860},serviceWorkers:'block'}),erros=[];page.on('pageerror',e=>erros.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
await page.goto('http://127.0.0.1:8099'+caminho);await page.waitForFunction(()=>!!window.__bfIntegradaNuvem);
await page.evaluate(()=>{window.avisos=[];const t0=toast;window.toast=m=>{avisos.push(String(m));return t0(m)};
 window.nuvem={feitas:1,total:4,usos:new Set(),chamadas:[],modo:'ok'};
 const rpc=async(n,p)=>{const v=nuvem;
  if(n==='bf_integrada_pacotes')return v.modo==='fora'?{error:{message:'rede'}}:{data:v.feitas<v.total?{c1:[{id:'tA',procedimento:'Drenagem',profissional:'Ana',data:'2026-12-01',validade:'',sessoesTotal:v.total,sessoesRealizadas:v.feitas}]}:{}};
  if(n==='bf_integrada_pacote_sessao'){v.chamadas.push([p.p_agendamento,!!p.p_desfazer]);if(v.modo==='fora')return {error:{message:'rede'}};if(v.subir>0&&!p.p_desfazer){v.subir--;return {error:{code:'P0002',message:'ainda não chegou'}}}
   if(p.p_desfazer){if(v.usos.delete(p.p_agendamento))v.feitas--;return {data:{feitas:v.feitas,total:v.total}}}
   if(!v.usos.has(p.p_agendamento)){if(v.feitas>=v.total)return {error:{code:'P0001',message:'Este pacote não tem mais sessões.'}};v.usos.add(p.p_agendamento);v.feitas++}
   if(v.modo==='perdida')return {error:{message:'rede'}};
   return {data:{n:v.feitas,feitas:v.feitas,total:v.total,procedimento:'Drenagem'}}}
  if(n==='bf_integrada_resumo_clinico')return {data:{alertas:{},fora:{}}};if(n==='bf_equipe_registros')return {data:[]};return {data:null}};
 window.base=(nome='Bia',seg='beleza',nuv=true)=>{closeModal();fecha2();UI.auth=null;avisos.length=0;Object.assign(nuvem,{feitas:1,total:4,usos:new Set(),chamadas:[],modo:'ok'});S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'T',modeloEquipe:'clinica'});
  S.profissionais.push({id:'ana',nome:'Ana',ativo:true,comServ:50},{id:'bia',nome:'Bia',ativo:true,comServ:50});S.pacientes.push({id:'c1',nome:'Cliente Teste',ativo:true});S.servicos.push({id:'s',nome:'Drenagem',preco:120,duracao:30,ativo:true});
  S.agendamentos.push({id:'g',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:nome,procedimento:'Drenagem',status:'Agendado'});
  if(nome==='Ana')S.tratamentos.push({id:'tA',pacienteId:'c1',procedimento:'Drenagem',sessoesTotal:4,sessoesRealizadas:1,valor:400,statusOrig:'Aprovado',profissional:'Ana',pacote:true});
  const q={};['select','eq','gt','order','insert','update','limit'].forEach(k=>q[k]=()=>q);q.maybeSingle=async()=>({data:null});q.single=async()=>({data:{segmento:seg,plano:'completo'}});q.then=(a,b)=>Promise.resolve({data:[{seq:9}],error:null}).then(a,b);
  Object.assign(NV,{ativa:nuv,offline:false,papel:'usuario',plano:'completo',segmento:seg,clinicaId:nuv?'cl':null,hashes:{},cursor:0,conflitos:{},ocupado:false,sessao:{user:{id:'u1',email:'t@t'}},sb:nuv?{from:()=>q,rpc}:null});
  S.config.acessos={'t@t':{perfil:'profissional',profissional:nome}};localStorage.clear();UI.view='inicio'};
 window.modal=()=>document.querySelector('#modalRoot').innerText;window.G=()=>S.agendamentos.find(x=>x.id==='g');
 window.espera=async f=>{for(let i=0;i<100&&!f();i++)await new Promise(r=>setTimeout(r,20));return !!f()}});
const no=(f,a)=>page.evaluate(f,a);
/* Bia atende a cliente que comprou o pacote com a Ana. */
assert.deepEqual(await no(async()=>{base();const aviso=/data-bf-falta-pacote/.test(agSessHTML(G()));await sincronizar();
 const r=[aviso,/data-bf-falta-pacote/.test(agSessHTML(G())),S.tratamentos.length,valorAg(G())];agModal('g');const tela=document.querySelector('#modalRoot').innerText;r.push(/Pacote vendido por Ana/.test(tela),/400,00/.test(tela+agValHTML(G())),/não é cobrada de novo/.test(agValHTML(G())));
 setAgSt('g','Atendido');r.push(/Executar sessão do pacote/.test(modal()),/Pacote vendido por Ana/.test(modal()),S.lancamentos.length);
 sessExecutar('g');await espera(()=>G().sessaoPacote);const a=G();
 r.push(a.sessaoPacote,valorAg(a),nuvem.feitas,S.lancamentos.length,S.tratamentos.length,/2 de 4/.test(agSessHTML(a)),/2\/4/.test(sessTagAg(a)),S.evolucoes.length);
 comandaDoAgendamento('g');const c=S.comandas[0];r.push(c.itens[0].valor,/sessão 2 do pacote/.test(c.itens[0].descricao),/sessão 2 do pacote/.test(modal()),'valor' in a);cmdFechar(c.id);r.push(c.status,S.lancamentos.length);return r}),
 [true,false,0,0,true,false,true,true,true,0,2,0,2,0,0,true,true,1,0,true,true,false,'Fechada',0],caminho);
/* Abrir a comanda direto pergunta antes de cobrar; avulso continua cobrando. */
assert.deepEqual(await no(async()=>{base();await sincronizar();comandaDoAgendamento('g');const r=[S.comandas.length,/Executar sessão do pacote/.test(modal())];sessAvulso('g');comandaDoAgendamento('g');return [...r,S.comandas[0].itens[0].valor,nuvem.feitas,nuvem.chamadas.length]}),[0,true,120,1,0]);
/* Desfazer devolve a sessão, também quando estava sem internet. */
assert.deepEqual(await no(async()=>{base();await sincronizar();setAgSt('g','Atendido');sessExecutar('g');await espera(()=>G().sessaoPacote);nuvem.modo='fora';setAgSt('g','Agendado');await espera(()=>nuvem.chamadas.length===2);await new Promise(r=>setTimeout(r,60));
 const r=['sessaoPacote' in G(),'tratamentoId' in G(),nuvem.feitas,S.bfPacotesDevolver.length];nuvem.modo='ok';await sincronizar();return [...r,nuvem.feitas,S.bfPacotesDevolver.length,S.evolucoes.length,pacotesAbertos('c1')[0].sessoesRealizadas]}),[false,false,2,1,1,0,0,1]);
/* A resposta se perdeu: a nova tentativa não conta duas vezes. */
assert.deepEqual(await no(async()=>{base();await sincronizar();setAgSt('g','Atendido');nuvem.modo='perdida';sessExecutar('g');await espera(()=>avisos.some(x=>/Tente de novo/.test(x)));const r=['sessaoPacote' in G(),S.lancamentos.length];nuvem.modo='ok';sessExecutar('g');await espera(()=>G().sessaoPacote);return [...r,G().sessaoPacote,nuvem.feitas,S.bfPacotesDevolver.length]}),[false,0,2,2,0]);
/* Clique duplo, sem internet e pacote que acabou em outro aparelho. */
assert.deepEqual(await no(async()=>{base();await sincronizar();setAgSt('g','Atendido');sessExecutar('g');executarSessao('g','tA');await espera(()=>G().sessaoPacote);const dois=nuvem.feitas;
 base();await sincronizar();setAgSt('g','Atendido');NV.offline=true;sessExecutar('g');const off=[avisos.some(x=>/preciso internet/.test(x)),'sessaoPacote' in G(),S.lancamentos.length];NV.offline=false;
 base();await sincronizar();setAgSt('g','Atendido');nuvem.feitas=4;sessExecutar('g');await espera(()=>avisos.some(x=>/não tem mais/.test(x)));await espera(()=>!pacotesAbertos('c1').length);return [dois,...off,'sessaoPacote' in G(),pacotesAbertos('c1').length]}),[2,true,false,0,false,0]);
/* Quem vendeu usa o pacote como antes, e a comanda dela também não cobra. */
assert.deepEqual(await no(async()=>{base('Ana');const v=valorAg(G());setAgSt('g','Atendido');sessExecutar('g');const t=S.tratamentos[0],r=[v,G().sessaoPacote,t.sessoesRealizadas,t.bfSessoes.length,nuvem.chamadas.length];comandaDoAgendamento('g');r.push(S.comandas[0].itens[0].valor);
 S.comandas.length=0;setAgSt('g','Agendado');return [...r,t.sessoesRealizadas,t.bfSessoes.length]}),[0,2,2,1,0,0,1,0]);
/* Combo: só a sessão do pacote sai de graça. */
assert.deepEqual(await no(async()=>{base('Ana');await sincronizar();Object.assign(G(),{grupoId:'x'});S.agendamentos.push({...G(),id:'h',hora:'10:00',procedimento:'Corte',valor:55});executarSessao('g','tA');comandaDoAgendamento('h');return S.comandas[0].itens.map(i=>i.valor).sort((a,b)=>a-b)}),[0,55]);
/* Sem ter conferido, a comanda pergunta em vez de cobrar. */
assert.deepEqual(await no(async()=>{base();NV.offline=true;comandaDoAgendamento('g');const r=[S.comandas.length,/Conferir pacote antes de cobrar/.test(modal())];await bfPacoteConferir('g');r.push(S.comandas.length);NV.offline=false;await bfPacoteConferir('g');r.push(S.comandas.length,/Executar sessão do pacote/.test(modal()));
 base();NV.offline=true;comandaDoAgendamento('g');bfPacoteAvulso('g');return [...r,S.comandas.length,S.comandas[0].itens[0].valor]}),[0,true,0,0,true,1,120]);
/* Atendimento que ainda não subiu: envia e repete uma vez; se não der, não conta nem cobra. */
assert.deepEqual(await no(async()=>{base();await sincronizar();setAgSt('g','Atendido');nuvem.subir=1;sessExecutar('g');await espera(()=>G().sessaoPacote);const r=[G().sessaoPacote,nuvem.feitas];base();await sincronizar();setAgSt('g','Atendido');nuvem.subir=2;sessExecutar('g');await espera(()=>avisos.some(x=>/ainda está sendo enviado/.test(x)));nuvem.subir=0;return [...r,'sessaoPacote' in G(),nuvem.feitas,S.lancamentos.length,(S.bfPacotesDevolver||[]).length]}),[2,2,false,1,0,0]);
/* Outros segmentos e quem administra não mudam. */
if(caminho==='/')assert.deepEqual(await no(async()=>{base('Bia','estetica');await sincronizar();const r=[pacotesAbertos('c1').length,valorAg(G()),'bfPacotesColegas' in S];base('Bia');NV.papel='admin';await sincronizar();return [...r,pacotesAbertos('c1').length,/data-bf-falta-pacote/.test(agSessHTML(G()))]}),[0,120,false,0,false]);
assert.ok(await no(async()=>{base();await sincronizar();setAgSt('g','Atendido');return document.documentElement.scrollWidth<=innerWidth}),'rolagem lateral');
if(process.env.BF_FOTO){await page.screenshot({path:process.env.BF_FOTO+larg+'.png'})}
assert.deepEqual(erros,[]);await page.close();console.log('PASS pacote da colega em '+caminho+' '+larg+' px');
}
}finally{await browser.close()}
