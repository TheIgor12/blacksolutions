/* Regras comuns aos seis segmentos (versão 1.74.4): reabrir comanda não repete
   dinheiro, troca de nome não perde horário, agenda fechada para quem não tem
   perfil, combo na agenda e na comanda. Roda na entrada comum e em cada
   aplicativo separado, no computador e no celular. Só dado inventado. */
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const raiz=process.env.RAIZ||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',png:'image/png',webmanifest:'application/json'};
const srv=http.createServer((q,r)=>{let p=path.join(raiz,decodeURIComponent(new URL(q.url,'http://x').pathname));if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,b)=>{if(e){r.writeHead(404).end();return}r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'}).end(b)})});
await new Promise(k=>srv.listen(0,'127.0.0.1',k));const B=`http://127.0.0.1:${srv.address().port}/`;
const SEG={podologia:'podologia',estetica:'estetica',beleza:'clinica-integrada',odontologia:'odontologia',biomedicina:'biomedicina',barbearia:'barbearia'};
const casos=[...Object.keys(SEG).map(s=>[s,'']),...Object.entries(SEG).map(([s,p])=>[s,`segmentos/${p}/`])];
const motor=process.env.MOTOR==='webkit'?webkit:chromium,browser=await motor.launch(process.env.CI&&motor===chromium?{channel:undefined}:{});
const falhas=[];
async function um([seg,dir]){
 const nome=`${seg} ${dir?'(aplicativo)':'(entrada comum)'}`,page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'}),erros=[];
 const ok=(a,b,m)=>{try{assert.deepEqual(a,b)}catch(e){falhas.push(`${nome}: ${m}\n   veio ${JSON.stringify(a)}\n   esperado ${JSON.stringify(b)}`)}};
 try{
  page.on('pageerror',e=>erros.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|Failed to load|net::|access control|blocked/i.test(m.text()))erros.push(m.text())});
  await page.route('**/*',r=>r.request().url().startsWith(B)?r.continue():r.abort());
  await page.goto(B+dir);await page.waitForFunction(()=>typeof S!=='undefined'&&typeof comandaModal==='function'&&document.readyState==='complete');
  await page.evaluate(seg=>{
   window.avisos=[];const t0=window.toast;window.toast=m=>{avisos.push(String(m));return t0(m)};
   window.base=()=>{closeModal();NV.ativa=false;NV.sb=null;NV.clinicaId=null;NV.plano='completo';NV.sessao=null;NV.papel='';UI.auth=null;UI.atend=null;avisos.length=0;
    S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'T',modeloEquipe:'clinica'});
    S.profissionais.push({id:'ana',nome:'Ana',ativo:true,comServ:50},{id:'bia',nome:'Bia',ativo:true,comServ:40});S.pacientes.push({id:'c1',nome:'Cliente Teste',celular:'(47) 99999-9999',ativo:true});
    S.servicos.push({id:'s1',nome:'Corte',preco:60,duracao:30,ativo:true},{id:'s2',nome:'Barba',preco:40,duracao:20,ativo:true});S.produtos.push({id:'p1',nome:'Creme',preco:10,tipo:'Revenda',ativo:true});
    UI.view='inicio';render()};
   window.entrar=(ac,papel='equipe')=>{NV.ativa=true;NV.offline=false;NV.papel=papel;NV.sessao={user:{id:'u1',email:'t@t'}};S.config.acessos=ac?{'t@t':ac}:{}};
   window.nova=(v,pags)=>{const c={id:'k1',numero:1,clienteId:'c1',data:todayISO(),abertaEm:new Date().toISOString(),status:'Aberta',itens:[{id:'i1',tipo:'servico',qtd:1,descricao:'Corte',refId:'s1',profissional:'Ana',valor:v-10},{id:'i2',tipo:'produto',qtd:1,descricao:'Creme',refId:'p1',profissional:'',valor:10}],pagamentos:pags,desconto:0,agendamentos:[]};S.comandas.push(c);return c};
   window.rec=()=>r2(S.lancamentos.reduce((a,l)=>a+pagoEf(l),0));window.cx=()=>r2(Object.values(esperadoCaixa(todayISO())).reduce((a,v)=>a+v,0));
   window.sim=()=>document.querySelector('#cfY').click();
  },seg);
  const no=(f,a)=>page.evaluate(f,a);
  /* Item 4 */
  ok(await no(()=>{base();const c=nova(100,[{forma:'Pix',valor:60,parcelas:1},{forma:'Cartão de crédito',valor:40,parcelas:3}]),v=[];for(let k=0;k<3;k++){cmdFechar(c.id);v.push([rec(),cx(),S.movEstoque.length,c.status]);if(k<2){cmdReabrir(c.id);sim()}}return v}),Array(3).fill([100,100,1,'Fechada']),'reabrir e fechar de novo repete o dinheiro');
  ok(await no(()=>{base();const c=nova(100,[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);cmdReabrir(c.id);sim();c.itens[0].valor=60;c.pagamentos=[{forma:'Pix',valor:70,parcelas:1}];cmdFechar(c.id);const a=[rec(),S.lancamentos.some(l=>l.bfEstorno)];cmdReabrir(c.id);sim();c.itens[0].valor=110;c.pagamentos=[{forma:'Pix',valor:120,parcelas:1}];cmdFechar(c.id);return [...a,rec(),cx()]}),[70,true,120,120],'valor menor e valor maior depois de reabrir');
  ok(await no(()=>{base();const c=nova(100,[{forma:'Pix',valor:30,parcelas:1},{forma:'Deixar em aberto',valor:70,parcelas:1}]);cmdFechar(c.id);cmdReabrir(c.id);sim();cmdFechar(c.id);return [rec(),r2(S.lancamentos.reduce((a,l)=>a+saldoL(l),0))]}),[30,70],'parte em aberto depois de reabrir');
  ok(await no(()=>{base();const c=nova(100,[{forma:'Pix',valor:100,parcelas:1}]);/* fechada pela versão anterior */c.status='Fechada';S.lancamentos.push({id:'cmd_k1_0',pacienteId:'c1',descricao:'Comanda nº 1',valor:100,valorPago:100,vencimento:todayISO(),pagamento:todayISO(),forma:'Pix',parcela:'',statusOrig:'Pago',profissional:'',origem:'comanda',comandaId:'k1'});cmdReabrir(c.id);sim();cmdFechar(c.id);return rec()}),100,'comanda fechada na versão anterior');
  ok(await no(()=>{base();const c=nova(100,[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);S.caixas.push({id:'cx',data:todayISO(),fechado:true});cmdReabrir(c.id);sim();c.itens[0].valor=60;c.pagamentos=[{forma:'Pix',valor:70,parcelas:1}];cmdFechar(c.id);return [rec(),c.status,avisos.some(a=>/já foi fechado/.test(a))]}),[100,'Aberta',true],'caixa fechado não diminui sozinho');
  /* Itens 7, 8 e 9 */
  ok(await no(async()=>{base();S.agendamentos.push({id:'a1',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Ana',status:'Agendado'},{id:'a2',pacienteId:'c1',data:todayISO(),hora:'10:00',duracao:30,profissional:'Bia',bfPor:'Ana',status:'Agendado'});nova(50,[]);
    S.config.perfis=[{id:'px',nome:'P',telas:['agenda'],extras:{soMinhaAgenda:true}}];entrar({perfil:'px',profissional:'Ana'},'admin');
    let pub={clinica_id:'z',slug:'t',ativo:true,atualizado_em:'1',config:{profissionais:['Ana','Bia'],ajustes:{Ana:{Corte:{preco:70}}},quem:{Corte:['Ana','Bia']}}};
    NV.clinicaId='z';NV.sb={from:()=>{const f={select:()=>f,eq:()=>f,maybeSingle:async()=>({data:pub,error:null}),update:x=>{pub={...pub,...x};return f},then:r=>r({data:[{clinica_id:'z'}],error:null})};return f}};
    profForm('ana');document.querySelector('#mf [name=nome]').value='Ana Souza';document.querySelector('#mfSave').click();await new Promise(r=>setTimeout(r,60));
    const ag=[S.agendamentos[0].profissional,S.agendamentos[1].bfPor,S.comandas[0].itens[0].profissional,acessoDe('t@t').profissional];NV.papel='equipe';const vis=S.agendamentos.filter(agVisivel).length;NV.sb=null;NV.clinicaId=null;NV.ativa=false;
    return [ag,vis,pub.config.profissionais,Object.keys(pub.config.ajustes),pub.config.quem.Corte,!!S.config.bfAgendaNomes]}),[['Ana Souza','Ana Souza','Ana Souza','Ana Souza'],1,['Ana Souza','Bia'],['Ana Souza'],['Ana Souza','Bia'],false],'troca de nome');
  ok(await no(async()=>{base();entrar(null,'admin');NV.clinicaId='z';NV.sb={from:()=>{const f={select:()=>f,eq:()=>f,maybeSingle:async()=>({data:null,error:{message:'x'}})};return f}};S.profissionais[0].nome='Ana Souza';bfProfRenomear(S.profissionais[0],'Ana');await new Promise(r=>setTimeout(r,30));const n=(S.config.bfAgendaNomes||[]).length;NV.sb=null;NV.clinicaId=null;NV.ativa=false;return n}),1,'sem internet a troca espera na fila');
  /* Itens 10 e 12 */
  for(const [q,ac] of [['sem perfil',null],['perfil apagado','sumiu'],['sem nome ligado',{perfil:'px'}]]){
   ok(await no(ac=>{base();S.config.perfis=[{id:'px',nome:'P',telas:['agenda','pacientes'],extras:{soMinhaAgenda:true}}];S.agendamentos.push({id:'a1',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Bia',status:'Agendado'},{id:'a2',pacienteId:'c1',data:todayISO(),hora:'10:00',duracao:30,profissional:'',status:'Agendado'});entrar(ac);UI.view='agenda';UI.agDate=todayISO();render();
     const r=[S.agendamentos.filter(agVisivel).length,/Cliente Teste/.test(document.querySelector('#app').innerText),!!agAvisoLimite()];agForm();r.push(/Ainda não dá para marcar/i.test(document.querySelector('#modalRoot').innerText),!!document.querySelector('#mf'));closeModal();atendForm();r.push(/Ainda não dá para marcar/i.test(document.querySelector('#modalRoot').innerText));closeModal();return r},ac),[0,false,true,true,false,true],q);
  }
  ok(await no(()=>{base();S.agendamentos.push({id:'a1',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Bia',status:'Agendado'});entrar(null,'admin');const a=S.agendamentos.filter(agVisivel).length;agForm();const f=!!document.querySelector('#mf');closeModal();S.config.perfis=[{id:'r',nome:'Recepção',telas:['agenda'],extras:{}}];entrar('r');return [a,f,S.agendamentos.filter(agVisivel).length]}),[1,true,1],'administradora e recepção continuam vendo');
  /* Item 11 */
  const combos=['beleza','barbearia'].includes(seg);
  const comb=()=>S.combos.push({id:'cb',nome:'Dupla',ativo:true,itens:[{servicoId:'s1',valor:50,duracao:25},{servicoId:'s2',valor:'',duracao:''}]});
  ok(await no(c=>{base();eval('('+c+')()');const k=nova(10,[]);k.itens=[];comandaModal(k.id);const o=[...document.querySelectorAll('#cmdServ option')].find(x=>x.value==='combo:cb');if(!o)return false;document.querySelector('#cmdServ').value='combo:cb';document.querySelector('#cmdProf').value='Ana';cmdAddServ(k.id);return [o.textContent.replace(/\s/g,' '),k.itens.map(i=>[i.refId,i.valor,i.profissional,i.combo]),comandaTotal(k)]},comb.toString()),combos?['Dupla · R$ 90,00',[['s1',50,'Ana','Dupla'],['s2',40,'Ana','Dupla']],90]:false,'combo na comanda');
  if(combos){
   ok(await no(c=>{base();eval('('+c+')()');atendForm('Cliente Teste',todayISO());UI.atend.itens[0].hora='14:00';UI.atend.itens[0].profissional='Bia';bfAtendCombo('cb');atendSalvar();const L=S.agendamentos.map(a=>[a.hora,a.duracao,a.profissional,a.procedimento,a.comboNome,a.valor]);comandaDoAgendamento(S.agendamentos[0].id);return [L,S.comandas[0].itens.map(i=>[i.descricao,i.valor,i.combo])]},comb.toString()),[[['14:00',25,'Bia','Corte','Dupla',50],['14:25',20,'Bia','Barba','Dupla',40]],[['Corte (combo Dupla)',50,'Dupla'],['Barba (combo Dupla)',40,'Dupla']]],'combo na agenda e a comanda que nasce dela');
   ok(await no(c=>{base();eval('('+c+')()');atendForm('Cliente Teste',todayISO());bfAtendCombo('cb');UI.atend.itens.splice(1,1);atendModal();atendSalvar();return [S.agendamentos.length,S.agendamentos[0].comboNome??null,S.agendamentos[0].valor??null]},comb.toString()),[1,null,null],'combo pela metade perde o preço fechado');
   ok(await no(c=>{base();eval('('+c+')()');agForm(null,'c1',{data:todayISO(),hora:'16:00',profissional:'Ana'});document.querySelector('#bfIrCombo').click();return [UI.atend.cliente,UI.atend.itens[0].hora,UI.atend.itens[0].profissional,!!document.querySelector('#atCombo')]},comb.toString()),['Cliente Teste','16:00','Ana',true],'do horário vago para o combo');
  }
  /* Telas no celular */
  await page.setViewportSize({width:390,height:844});
  ok(await no(c=>{base();eval('('+c+')()');const k=nova(100,[{forma:'Pix',valor:100,parcelas:1}]),R=[];comandaModal(k.id);R.push(document.documentElement.scrollWidth<=390);atendForm('Cliente Teste');R.push(document.documentElement.scrollWidth<=390);closeModal();entrar(null);UI.view='agenda';render();R.push(document.documentElement.scrollWidth<=390);return R},comb.toString()),[true,true,true],'rolagem lateral no celular');
  ok(erros,[],'erro no console');
 }catch(e){falhas.push(nome+': parou. '+String(e.message).slice(0,300))}finally{await page.close()}
}
const fila=[...casos];await Promise.all(Array.from({length:4},async()=>{while(fila.length)await um(fila.shift())}));
await browser.close();srv.close();
if(falhas.length){console.error(falhas.join('\n'));console.error(`FALHA ${falhas.length}`);process.exit(1)}
console.log(`PASS equipe, comanda e combos em ${casos.length} portas (seis segmentos, entrada comum e aplicativos)`);
