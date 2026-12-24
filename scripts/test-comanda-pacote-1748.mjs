/* 1.74.8: sessão de pacote na comanda. Estética, Odontologia, Biomedicina e
   Clínica Integrada. Podologia e Barbearia continuam como antes. Dados fictícios. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,...(process.env.BF_SEM_CANAL?{}:{channel:'chrome'})});
const PORTAS=[['estetica','estetica'],['odontologia','odontologia'],['biomedicina','biomedicina'],['beleza','clinica-integrada']];
async function porta(seg,caminho,larg,muda=true){
 const page=await browser.newPage({viewport:{width:larg,height:860},serviceWorkers:'block'}),erros=[],janelas=[];page.on('pageerror',e=>erros.push(e.message));page.on('dialog',d=>{janelas.push(d.message());d.accept()});
 await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
 await page.goto('http://127.0.0.1:8099'+caminho);await page.waitForFunction(()=>document.readyState==='complete'&&typeof window.bfSoIntegrada!=='undefined'||document.readyState==='complete'&&typeof executarSessao==='function');
 await page.evaluate(seg=>{window.base=(st='Agendado')=>{closeModal();UI.auth=null;NV.ativa=false;NV.papel='admin';NV.plano='completo';S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'T'});
  S.profissionais.push({id:'ana',nome:'Ana',ativo:true});S.pacientes.push({id:'c1',nome:'Cliente Teste',ativo:true});S.servicos.push({id:'s',nome:'Drenagem',preco:120,duracao:30,ativo:true},{id:'s2',nome:'Corte',preco:55,duracao:30,ativo:true});
  S.tratamentos.push({id:'t',pacienteId:'c1',procedimento:'Drenagem',sessoesTotal:4,sessoesRealizadas:1,valor:400,statusOrig:'Aprovado',profissional:'Ana',pacote:true});
  S.agendamentos.push({id:'g',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Ana',procedimento:'Drenagem',status:st})};
  window.G=()=>S.agendamentos.find(x=>x.id==='g');window.modal=()=>document.querySelector('#modalRoot').innerText;window.T=()=>S.tratamentos[0].sessoesRealizadas},seg);
 const no=f=>page.evaluate(f),onde=seg+' '+caminho+' '+larg;
 /* Sessão já contada: entra com valor zero, identificada, e fecha sem dinheiro novo. */
 const contada=await no(()=>{base();setAgSt('g','Atendido');executarSessao('g','t');comandaDoAgendamento('g');const c=S.comandas[0],r=[c.itens[0].valor,/sessão 2 do pacote/.test(c.itens[0].descricao),c.agendamentos.length];cmdFechar(c.id);return [...r,c.status,S.lancamentos.length,T()]});
 if(!muda){assert.deepEqual(contada.slice(0,3),[120,false,1],onde);assert.deepEqual(erros,[]);await page.close();return console.log('PASS '+onde+' px sem mudança')}
 assert.deepEqual(contada,[0,true,1,'Fechada',0,2],onde);
 /* Ainda não contada: pergunta, não cobra, e a resposta vale. */
 assert.deepEqual(await no(()=>{base();comandaDoAgendamento('g');const r=[S.comandas.length,/Executar sessão do pacote/.test(modal())];sessExecutar('g');comandaDoAgendamento('g');return [...r,S.comandas[0].itens[0].valor,T()]}),[0,true,0,2],onde);
 assert.deepEqual(await no(()=>{base();comandaDoAgendamento('g');sessAvulso('g');comandaDoAgendamento('g');return [S.comandas[0].itens[0].valor,T(),S.comandas[0].itens[0].descricao]}),[120,1,'Drenagem'],onde);
 assert.deepEqual(await no(()=>{base('Confirmado');comandaDoAgendamento('g');sessVoltar('g');return [stAg(G()),S.comandas.length,T()]}),['Confirmado',0,1],onde);
 assert.deepEqual(await no(()=>{base('Atendido');comandaDoAgendamento('g');const r=/Executar sessão do pacote/.test(modal());sessExecutar('g');return [r,T(),stAg(G())]}),[true,2,'Atendido'],onde);
 /* A cliente faltou depois: a sessão volta ao pacote. */
 assert.deepEqual(await no(()=>{base();comandaDoAgendamento('g');sessExecutar('g');const r=T();setAgSt('g','Faltou');return [r,T(),'sessaoPacote' in G()]}),[2,1,false],onde);
 /* Falta e serviço sem pacote continuam como antes; no grupo, só o avulso é cobrado. */
 assert.deepEqual(await no(()=>{base('Faltou');comandaDoAgendamento('g');const r=[S.comandas[0].itens[0].valor,stAg(G())];base();S.tratamentos.length=0;comandaDoAgendamento('g');return [...r,S.comandas[0].itens[0].valor,stAg(G())]}),[120,'Faltou',120,'Agendado'],onde);
 assert.deepEqual(await no(()=>{base();G().grupoId='x';S.agendamentos.push({...G(),id:'h',hora:'10:00',procedimento:'Corte'});setAgSt('g','Atendido');sessExecutar('g');comandaDoAgendamento('h');return S.comandas[0].itens.map(i=>i.valor).sort((a,b)=>a-b)}),[0,55],onde);
 assert.ok(await no(()=>{base();setAgSt('g','Atendido');sessExecutar('g');comandaDoAgendamento('g');return document.documentElement.scrollWidth<=innerWidth}),'rolagem '+onde);
 assert.deepEqual([erros,janelas],[[],[]],onde);await page.close();console.log('PASS '+onde+' px');
}
try{
 for(const [seg,pasta] of PORTAS)await Promise.all([porta(seg,'/',1440),porta(seg,'/app/',390),porta(seg,`/segmentos/${pasta}/`,1440),porta(seg,`/segmentos/${pasta}/`,390)]);
 await Promise.all([porta('podologia','/segmentos/podologia/',390,false),porta('barbearia','/segmentos/barbearia/',390,false)]);
}finally{await browser.close()}
