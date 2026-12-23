/* Clínica Integrada: acesso, comanda, caixa, Pix e comissão (versão 1.74.0).
   Confere os itens 1 a 10, 12, 13, 15 e 17 da ordem de serviço, e que os
   outros segmentos continuam com o comportamento de antes. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
const erros=[];page.on('pageerror',e=>erros.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/BlackFlow|montar|Error/.test(m.text()))erros.push(m.text())});
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
await page.goto('http://127.0.0.1:8099/');
await page.waitForFunction(()=>!!window.bfIntegrada);
await page.evaluate(()=>{
 window.avisos=[];const t0=window.toast;window.toast=m=>{avisos.push(String(m));return t0(m)};
 window.base=(seg='beleza',modelo='espaco')=>{closeModal();NV.ativa=false;NV.sb=null;NV.clinicaId=null;NV.plano='completo';NV.sessao=null;NV.papel='';UI.auth=null;avisos.length=0;
  S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'T',modeloEquipe:modelo});
  S.profissionais.push({id:'ana',nome:'Ana',ativo:true,comServ:50,comProd:10},{id:'bia',nome:'Bia',ativo:true,comServ:40});
  S.pacientes.push({id:'c1',nome:'Cliente Teste',ativo:true});
  S.servicos.push({id:'sA',nome:'Unha',preco:80,duracao:40,profissional:'Ana',ativo:true},{id:'sB',nome:'Unha',preco:60,duracao:30,profissional:'Bia',ativo:true},{id:'sC',nome:'Corte',preco:100,duracao:30,ativo:true});
  UI.view='inicio';render()};
 window.entrar=(perfil,prof,papel='equipe')=>{NV.ativa=true;NV.offline=false;NV.papel=papel;NV.sessao={user:{id:'u1',email:'t@t'}};if(perfil)S.config.acessos={'t@t':prof?{perfil,profissional:prof}:perfil};else S.config.acessos={}};
 window.sair=()=>{NV.ativa=false;NV.sessao=null};
 window.comanda=(itens,pags,extra={})=>{const c={id:'k'+S.comandas.length,numero:S.comandas.length+1,clienteId:'c1',data:todayISO(),abertaEm:new Date().toISOString(),status:'Aberta',itens:itens.map((x,k)=>({id:'i'+k,tipo:'servico',qtd:1,descricao:'Item '+k,...x})),pagamentos:pags,desconto:0,agendamentos:[],...extra};S.comandas.push(c);return c};
 window.recebido=()=>r2(S.lancamentos.reduce((a,l)=>a+pagoEf(l),0));
 window.porDono=()=>{const g={};S.lancamentos.forEach(l=>{const v=pagoEf(l);if(v)g[l.profissional||'casa']=r2((g[l.profissional||'casa']||0)+v)});return g};
 window.sim=()=>$('#cfY').click();
});
const no=(f,a)=>page.evaluate(f,a);

/* ---- Etapa 1 ---- */
for(const [nome,f] of [['sem perfil',()=>entrar('')],['perfil apagado',()=>{entrar('profissional','Ana');perfis();perfilExcluir('profissional');sim()}],['sem nome ligado',()=>entrar('profissional','')]]){
 await no(()=>{base();S.agendamentos.push({id:'a1',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Bia',status:'Agendado'},{id:'a2',pacienteId:'c1',data:todayISO(),hora:'10:00',duracao:30,profissional:'',status:'Agendado'})});
 await no(f);
 const r=await no(()=>{UI.view='agenda';render();return {n:S.agendamentos.filter(agVisivel).length,aviso:agAvisoLimite(),acesso:Object.keys(S.config.acessos||{}).length}});
 assert.equal(r.n,0,nome+' não pode ver horário de colega');assert.ok(r.aviso,nome+' precisa de aviso');
 if(nome==='perfil apagado')assert.equal(r.acesso,0);
}
console.log('PASS acesso: três casos com zero horários de colegas');
assert.deepEqual(await no(()=>{base();entrar('profissional','Ana','admin');acessoGravar('t@t','profissional','Ana');S.produtos.push({id:'p1',nome:'Creme',dono:'Ana'});comanda([{profissional:'Ana',valor:10}],[]);
 profForm('ana');document.querySelector('#mf [name=nome]').value='Ana Souza';document.querySelector('#mfSave').click();
 return [S.config.acessos['t@t'].profissional,S.servicos[0].profissional,S.produtos[0].dono,S.comandas[0].itens[0].profissional,S.servicos[1].profissional]}),['Ana Souza','Ana Souza','Ana Souza','Ana Souza','Bia']);
assert.deepEqual(await no(()=>{base();entrar('profissional','Ana');servForm('sC');const tela=document.querySelector('#modalRoot').innerText;bfServCopiar('sC');const n=S.servicos.at(-1);
 return [/da casa/.test(tela),S.servicos.find(s=>s.id==='sC').profissional||'',n.nome,n.profissional,n.preco,bfPodeServico(S.servicos[1])]}),[true,'','Corte','Ana',100,false]);
console.log('PASS troca de nome e serviço da casa protegido');

/* ---- Preço da profissional certa ---- */
assert.deepEqual(await no(()=>{base();return [precoDoServico('Unha','Ana',todayISO(),'10:00'),precoDoServico('Unha','Bia',todayISO(),'10:00'),precoDoServico('Corte','Bia',todayISO(),'10:00'),servPorNome('Unha')===undefined,servPorNome('Unha','Carla')===undefined]}),[80,60,100,true,true]);
assert.deepEqual(await no(()=>{base();S.agendamentos.push({id:'a1',pacienteId:'c1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Bia',procedimento:'Unha',status:'Agendado'});comandaDoAgendamento('a1');const i=S.comandas[0].itens[0];return [i.valor,i.refId]}),[60,'sB']);
console.log('PASS preço da profissional certa, nunca o da colega');

/* ---- Fechar, reabrir e fechar três vezes ---- */
for(const modelo of ['espaco','parceria','clinica']){
 const r=await no(m=>{base('beleza',m);const c=comanda([{profissional:'Ana',valor:60},{profissional:'Bia',valor:30},{valor:10}],[{forma:'Dinheiro',valor:40,parcelas:1},{forma:'Pix',valor:60,parcelas:1}]);const v=[];
  for(let k=0;k<3;k++){cmdFechar(c.id);const ids=S.lancamentos.map(l=>l.id);v.push([recebido(),porDono(),new Set(ids).size===ids.length,Object.values(esperadoCaixa(todayISO())).reduce((a,x)=>a+x,0),S.comandas[0].status]);if(k<2){cmdReabrir(c.id);sim()}}
  return v},modelo);
 r.forEach(x=>assert.deepEqual(x,[100,{Ana:60,Bia:30,casa:10},true,100,'Fechada'],modelo));
}
console.log('PASS reabrir três vezes mantém R$ 100,00 no financeiro e no caixa, nos três modelos');
assert.deepEqual(await no(()=>{base();const c=comanda([{profissional:'Ana',valor:100}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);cmdReabrir(c.id);sim();c.itens[0].valor=70;c.pagamentos=[{forma:'Pix',valor:70,parcelas:1}];cmdFechar(c.id);
 const l=S.lancamentos[0];const a=[recebido(),S.lancamentos.length,!!(l.bfEstorno&&l.bfEstorno.motivo)];cmdReabrir(c.id);sim();c.itens[0].valor=120;c.pagamentos=[{forma:'Pix',valor:120,parcelas:1}];cmdFechar(c.id);return [...a,recebido()]}),[70,1,true,120]);
assert.deepEqual(await no(()=>{base();const c=comanda([{profissional:'Ana',valor:100}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);S.caixas.push({id:'cx',data:todayISO(),fechado:true});cmdReabrir(c.id);sim();c.itens[0].valor=70;c.pagamentos[0].valor=70;avisos.length=0;cmdFechar(c.id);return [recebido(),c.status,/já foi fechado/.test(avisos[0])]}),[100,'Aberta',true]);
/* Centavos: a soma dos lançamentos é sempre o total, com a sobra no fim. */
const cents=await no(()=>{const out=[];let s=7;const rnd=n=>(s=(s*1103515245+12345)%2147483648)%n;
 for(let k=0;k<300;k++){base.quieto=1;S.lancamentos=[];S.comandas=[];S.movEstoque=[];
  const it=Array.from({length:1+rnd(5)},()=>({profissional:['Ana','Bia',''][rnd(3)],valor:(1+rnd(30000))/100,qtd:1+rnd(2)}));const c=comanda(it,[]);
  c.desconto=r2(comandaTotal(c)*rnd(40)/100);const tot=Math.round(comandaLiquido(c)*100);let falta=tot;const F=['Dinheiro','Pix','Cartão de débito','Deixar em aberto'];
  const n=1+rnd(3);for(let j=0;j<n&&falta>0;j++){const v=j===n-1?falta:1+rnd(falta);c.pagamentos.push({forma:F[rnd(4)],valor:v/100,parcelas:1});falta-=v}
  cmdFechar(c.id);const soma=Math.round(S.lancamentos.reduce((a,l)=>a+l.valor,0)*100);if(soma!==tot||c.status!=='Fechada'||S.lancamentos.some(l=>l.valor<=0))out.push([soma,tot,c.status])}
 return out});
assert.deepEqual(cents,[]);console.log('PASS 300 comandas sorteadas: soma dos lançamentos igual ao total');
assert.deepEqual(await no(()=>{base();S.comandas.push({id:'v',clienteId:'c1',status:'Fechada',data:todayISO(),itens:[],pagamentos:[],cashbackGerado:15});const c=comanda([{profissional:'Ana',valor:50},{valor:10}],[{forma:'Cashback',valor:15,parcelas:1},{forma:'Pix',valor:45,parcelas:1}]);cmdFechar(c.id);
 const x=calcComissoes(todayISO(),todayISO()).find(o=>o.nome==='Ana');return [porDono(),x&&x.com]}),[{Ana:45},5]);
console.log('PASS cashback sai primeiro da parte da casa');

/* ---- Comissão ---- */
assert.deepEqual(await no(()=>{base('beleza','clinica');const c=comanda([{profissional:'Ana',valor:100}],[{forma:'Pix',valor:40,parcelas:1},{forma:'Deixar em aberto',valor:60,parcelas:1}]);cmdFechar(c.id);const h=todayISO(),am=addDays(h,1),a=calcComissoes(h,h)[0].com;
 S.profissionais[0].comServ=90;const l=S.lancamentos.find(x=>saldoL(x)>0);const p=parcL(l)[0];Object.assign(p,{status:'Recebido',data:am,receb:am,forma:'Pix'});lancRecalc(l);
 return [a,calcComissoes(h,h)[0].com,calcComissoes(am,am)[0].com]}),[20,20,30]);
assert.deepEqual(await no(()=>{base();const c=comanda([{profissional:'Ana',valor:100}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);return calcComissoes(todayISO(),todayISO()).length}),0);
assert.equal(await no(()=>{base('beleza','parceria');S.profissionais[0].comServ='';const c=comanda([{profissional:'Ana',valor:100}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);UI.de=UI.ate=todayISO();return /Falta a porcentagem de Ana/.test(vComissoes())}),true);
assert.deepEqual(await no(()=>{base('beleza','parceria');const c=comanda([{profissional:'Ana',valor:100}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);return [S.lancamentos[0].bfParteProfissional,S.lancamentos[0].bfParteCasa]}),[50,50]);
console.log('PASS comissão só do que foi pago, no dia do pagamento, com porcentagem guardada');

/* ---- Quem vê o quê ---- */
assert.deepEqual(await no(()=>{base();S.lancamentos.push({id:'l1',pacienteId:'c1',descricao:'DA-BIA',valor:77,valorPago:77,statusOrig:'Pago',pagamento:todayISO(),vencimento:todayISO(),forma:'Pix',profissional:'Bia'},{id:'l2',pacienteId:'c1',descricao:'DA-CASA',valor:33,valorPago:33,statusOrig:'Pago',pagamento:todayISO(),vencimento:todayISO(),forma:'Pix'});S.contasPagar.push({id:'cp',descricao:'CONTA-BIA',valor:5,vencimento:todayISO(),profissional:'Bia'});
 comanda([{profissional:'Bia',valor:20,descricao:'ITEM-BIA'}],[]);entrar('profissional','Ana');let tudo='';UI.param='c1';UI.de=UI.ate=todayISO();
 for(const v of ['inicio','financeiro','comandas','relatorios','dashboard','pacientes'])for(const t of [null]){UI.view=v;render();tudo+=document.querySelector('#app').innerText}
 for(const t of ['geral','financeiro','comandas']){UI.view='paciente';UI.param='c1';UI.pacTab=t;render();tudo+=document.querySelector('#app').innerText}
 const n=[S.lancamentos.length,S.comandas.length,S.contasPagar.length];sair();return [/DA-BIA|DA-CASA|CONTA-BIA|ITEM-BIA/.test(tudo),/77,00|33,00/.test(tudo),n]}),[false,false,[2,1,1]]);
assert.equal(await no(()=>{base();S.lancamentos.push({id:'l2',pacienteId:'c1',descricao:'x',valor:33,vencimento:todayISO(),statusOrig:'Em aberto'});entrar('recepcao','');UI.view='paciente';UI.param='c1';UI.pacTab='geral';render();const t=document.querySelector('#app').innerText;sair();return /Situação financeira|33,00/i.test(t)}),false);
assert.deepEqual(await no(()=>{base();const c=comanda([{profissional:'Ana',valor:50},{profissional:'Bia',valor:50}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);entrar('profissional','Ana');cmdReabrir(c.id);const a=c.status;S.caixas.push({id:'x',data:todayISO(),fechado:true});caixaReabrir(todayISO());const f=caixaDo(todayISO()).fechado;sair();return [a,f]}),['Fechada',true]);
console.log('PASS cada profissional vê só o que é dela e não mexe na comanda da colega');

/* ---- Dona do valor ---- */
assert.deepEqual(await no(()=>{base();entrar('profissional','Ana');lancForm(null,'c1');const q=n=>document.querySelector('#mf [name='+n+']');q('descricao').value='x';q('valor').value='10';if(q('vencimento'))q('vencimento').value=todayISO();const semCampo=!q('bfDono');document.querySelector('#mfSave').click();sair();
 lancForm(null,'c1');q('descricao').value='y';q('valor').value='10';if(q('vencimento'))q('vencimento').value=todayISO();const campo=!!q('bfDono');q('bfDono').value='Bia';document.querySelector('#mfSave').click();return [semCampo,campo,S.lancamentos.map(l=>l.profissional)]}),[true,true,['Ana','Bia']]);

/* ---- Pix ---- */
assert.deepEqual(await no(()=>{base();S.config.pixChave='casa@x.com';S.config.pixNome='CASA';S.config.pixCidade='SP';S.profissionais[0].pixChave='ana@x.com';
 S.lancamentos.push({id:'la',pacienteId:'c1',descricao:'a',valor:10,vencimento:todayISO(),statusOrig:'Em aberto',profissional:'Ana'},{id:'lb',pacienteId:'c1',descricao:'b',valor:10,vencimento:todayISO(),statusOrig:'Em aberto',profissional:'Bia'});
 const vistos=[],p0=window.pixCodigo;window.pixCodigo=(...a)=>{const r=p0(...a);vistos.push(/ana@x/.test(r)?'ana':/casa@x/.test(r)?'casa':'?');return r};
 pixAgora(10,'a','c1','la');pixAgora(10,'b','c1','lb');const falta=/ainda não cadastrou/.test(document.querySelector('#modalRoot').innerText);pixAgora(10,'c','c1','');
 window.pixCodigo=p0;return [vistos[0],falta,vistos.at(-1),S.config.pixChave]}),['ana',true,'casa','casa@x.com']);
assert.deepEqual(await no(()=>{base();S.config.pixChave='casa@x.com';S.config.pixNome='CASA';S.config.pixCidade='SP';S.profissionais[0].pixChave='ana@x.com';const c=comanda([{profissional:'Ana',valor:60},{valor:40}],[]);cmdAbrirPix(c.id);const partes=document.querySelectorAll('#modalRoot [data-k]').length;
 bfPixParte(c.id,'Ana');cmdConfirmarPix(PX.comanda,PX.valor);bfPixParte(c.id,'');cmdConfirmarPix(PX.comanda,PX.valor);cmdFechar(c.id);return [partes,porDono(),c.status]}),[2,{Ana:60,casa:40},'Fechada']);
console.log('PASS Pix com a chave da dona do dinheiro');

/* ---- Nos outros segmentos o dinheiro continua todo da casa ----
   Desde a 1.74.4 eles usam a mesma regra de reabrir (bf-comanda-174.js). */
for(const seg of ['podologia','biomedicina','estetica','barbearia','odontologia']){
 const r=await no(s=>{base(s);const c=comanda([{profissional:'Ana',valor:60},{valor:40}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);lancForm(null,'c1');const campo=!!document.querySelector('#mf [name=bfDono]');closeModal();return [S.lancamentos.map(l=>[l.id,l.valor,l.profissional]),servPorNome('Unha').id,campo,limiteProprio(),S.lancamentos.some(l=>'bfChave' in l)]},seg);
 assert.deepEqual(r,[[['cmd_k0_casa_Pix_1',100,'']],'sA',false,null,true],seg);
}
console.log('PASS outros segmentos com o financeiro de antes');
/* ---- Celular ---- */
await page.setViewportSize({width:390,height:844});
for(const v of ['caixa','comissoes','comandas','financeiro']){const x=await no(v=>{base();const c=comanda([{profissional:'Ana',valor:60},{valor:40}],[{forma:'Pix',valor:100,parcelas:1}]);cmdFechar(c.id);UI.view=v;render();return document.documentElement.scrollWidth},v);assert.ok(x<=390,v+' com rolagem lateral: '+x)}
assert.deepEqual(erros,[]);console.log('PASS Clínica Integrada 1.74.0: acesso, comanda, caixa, Pix e comissão');
}finally{await browser.close()}



