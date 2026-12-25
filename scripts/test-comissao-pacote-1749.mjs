/* Clínica Integrada, 1.74.9: a comissão da sessão de pacote é de quem atende.
   A parte da sessão é o valor pago do pacote dividido pelas sessões, e vale a
   porcentagem combinada com quem atendeu. Dados fictícios, sem nuvem. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,...(process.env.BF_SEM_CANAL?{}:{channel:'chrome'})});
try{
for(const [caminho,larg] of [['/',1440],['/app/',390],['/segmentos/clinica-integrada/',1440],['/segmentos/clinica-integrada/',390]]){
const page=await browser.newPage({viewport:{width:larg,height:860},serviceWorkers:'block'}),erros=[],janelas=[];page.on('pageerror',e=>erros.push(e.message));page.on('dialog',d=>{janelas.push(d.message());d.accept()});
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
await page.goto('http://127.0.0.1:8099'+caminho);await page.waitForFunction(()=>document.readyState==='complete'&&!!window.__bfIntegradaPacotes&&!!window.__bfCombosEscolher);
await page.evaluate(()=>{window.avisos=[];const t0=toast;window.toast=m=>{avisos.push(String(m));return t0(m)};
 window.base=(modelo='clinica',o={})=>{closeModal();UI.auth=null;NV.ativa=false;NV.sb=null;NV.clinicaId=null;NV.sessao=null;NV.hashes={};NV.papel='admin';NV.plano='completo';avisos.length=0;S=defaultState();Object.assign(S.config,{segmento:o.seg||'beleza',plano:'completo',clinica:'T',modeloEquipe:modelo});
  S.profissionais.push({id:'ana',nome:'Ana',ativo:true,comServ:50},{id:'bia',nome:'Bia',ativo:true,comServ:70});S.pacientes.push({id:'c1',nome:'Cliente Teste',ativo:true});
  S.servicos.push({id:'s',nome:'Drenagem',preco:120,duracao:30,ativo:true,comissao:''},{id:'s2',nome:'Corte',preco:55,duracao:30,ativo:true,comissao:''});
  S.tratamentos.push({id:'t',pacienteId:'c1',procedimento:'Drenagem',sessoesTotal:o.T||4,sessoesRealizadas:0,valor:o.V||400,statusOrig:'Aprovado',profissional:'Ana',pacote:true,data:todayISO()});
  if(!o.sem)S.lancamentos.push({id:'l',pacienteId:'c1',descricao:'Pacote: Drenagem',tratamentoId:o.antigo?undefined:'t',valor:o.V||400,valorPago:o.aberto?0:o.V||400,vencimento:o.pagoEm||todayISO(),pagamento:o.aberto?'':o.pagoEm||todayISO(),forma:o.forma||'',parcela:'',statusOrig:o.aberto?'Em aberto':'Pago',profissional:'Ana',origem:'manual'});
  UI.view='inicio'};
 window.dia=n=>addDays(todayISO(),n);
 window.sessao=(prof,id='g',data=todayISO())=>{S.agendamentos.push({id,pacienteId:'c1',data,hora:'09:00',duracao:30,profissional:prof,procedimento:'Drenagem',status:'Agendado'});setAgSt(id,'Atendido');sessExecutar(id);return S.agendamentos.find(x=>x.id===id)};
 window.com=(de='2000-01-01',ate=todayISO())=>Object.fromEntries(calcComissoes(de,ate).map(o=>[o.nome,o.com]));
 window.recebe=(v,d)=>{const l=lancMigra(S.lancamentos.find(x=>x.id==='l'));l.parcelas=null;l.pagamentos.push({valor:v,data:d,forma:'Pix'});l.valorPago=r2(l.pagamentos.reduce((a,x)=>a+x.valor,0));l.statusOrig=l.valorPago>=l.valor?'Pago':'Em aberto'};
 window.preenche=(o,f)=>{const fm=window.formModal;let v;window.formModal=(t,c,d,s)=>{v={t,c,d};$('#modalRoot').innerHTML='<form id="mf"></form>';s({...d,...o});closeModal()};try{f()}finally{window.formModal=fm}return v};
 window.modal=()=>document.querySelector('#modalRoot').innerText});
const no=(f,a)=>page.evaluate(f,a);
/* R$ 400 em 4 sessões: R$ 100 por sessão. Quem vendeu e atendeu, 50%; a colega que atendeu, 70%. */
assert.deepEqual(await no(()=>{base();sessao('Ana');return com()}),{Ana:50},'quem vendeu atende');
assert.deepEqual(await no(()=>{base();sessao('Bia');return com()}),{Bia:70},'a colega atende, e quem vendeu não ganha');
assert.deepEqual(await no(()=>{base('parceria');sessao('Bia');sessao('Ana','h');return com()}),{Bia:70,Ana:50},'salão-parceiro');
assert.deepEqual(await no(()=>{base('espaco');sessao('Bia');return [com(),'bfComissao' in S.agendamentos[0],bfPacoteAvisos('2000-01-01',todayISO())]}),[{},false,''],'independente não muda');
/* Comanda fechada, reaberta e fechada: uma comissão só; o serviço avulso conta como antes. */
assert.deepEqual(await no(()=>{base();sessao('Bia');comandaDoAgendamento('g');const c=S.comandas[0];cmdFechar(c.id);const r=[c.status,com().Bia];
 bfDinheiroComanda.reabrir(c);r.push(com().Bia);c.itens.push({id:'x',tipo:'servico',refId:'s2',descricao:'Corte',profissional:'Bia',qtd:1,valor:55});c.pagamentos.push({forma:'Pix',valor:55,parcelas:1});cmdFechar(c.id);r.push(com().Bia);
 bfDinheiroComanda.reabrir(c);cmdFechar(c.id);const o=calcComissoes('2000-01-01',todayISO())[0];return [...r,com().Bia,o.itens.length]}),['Fechada',70,70,108.5,108.5,2],'reabrir não dobra');
/* Cancelada, faltou, desmarcada ou horário apagado: a comissão sai. */
assert.deepEqual(await no(()=>{const r=[];for(const st of ['Agendado','Faltou','Desmarcado']){base();sessao('Bia');setAgSt('g',st);r.push(com(),'bfComissao' in S.agendamentos[0],S.tratamentos[0].sessoesRealizadas)}base();sessao('Bia');estornarSessao(S.agendamentos[0]);S.agendamentos.length=0;r.push(com());return r}),[{},false,0,{},false,0,{},false,0,{}],'sessão cancelada');
/* Só conta o que a cliente pagou, no dia em que as duas coisas aconteceram. */
assert.deepEqual(await no(()=>{base('clinica',{aberto:true});sessao('Bia','g',dia(-10));const r=[com()];recebe(200,dia(-5));r.push(com(),com(dia(-10),dia(-6)),com(dia(-5),dia(-5)));recebe(200,dia(0));r.push(com(),com(dia(0),dia(0)));return r}),[{},{Bia:35},{},{Bia:35},{Bia:70},{Bia:35}],'pagamento em partes');
assert.deepEqual(await no(()=>{base('clinica',{pagoEm:dia(-30)});sessao('Bia','g',dia(-3));return [com(dia(-30),dia(-4)),com(dia(-3),dia(0))]}),[{},{Bia:70}],'pago antes conta no dia da sessão');
/* A divisão fecha no centavo, com a sobra na última. */
assert.deepEqual(await no(()=>{base('clinica',{V:100,T:3});['g','h','i'].forEach(x=>sessao('Bia',x));const o=calcComissoes('2000-01-01',todayISO())[0];return [o.itens.map(i=>i.base),r2(o.base),o.itens.map(i=>i.com)]}),[[33.33,33.33,33.34],100,[23.33,23.33,23.34]],'centavos');
/* Porcentagem: a do dia fica na sessão; a do serviço vale antes da do cadastro; sem ela, avisa. */
assert.deepEqual(await no(()=>{base();sessao('Bia');S.profissionais[1].comServ=60;const a=com();sessao('Bia','h');const b=com();base();S.servicos[0].comissao=40;sessao('Bia');const c=com();
 base();S.profissionais[1].comServ='';sessao('Bia');const f=calcComissoes('2000-01-01',todayISO())[0];S.profissionais[1].comServ=70;return [a,b,c,f.com,f.semPct,com()]}),[{Bia:70},{Bia:130},{Bia:40},0,true,{Bia:70}],'porcentagem combinada');
assert.deepEqual(await no(()=>{base();sessao('Bia');S.agendamentos[0].profissional='Ana';return com()}),{Ana:50},'trocou quem atendeu');
/* Taxa do cartão, quando a clínica desconta. */
assert.deepEqual(await no(()=>{base('clinica',{forma:'Cartão de crédito'});S.config.descontarTaxa=true;S.config.taxas={'Cartão de crédito':10};sessao('Bia');S.config.taxas={};return com()}),{Bia:63},'taxa do dia');
/* Sessão feita antes desta versão não é recalculada. */
assert.deepEqual(await no(()=>{base();sessao('Bia');delete S.agendamentos[0].bfComissao;return com()}),{},'sessão antiga');
/* Pacote antigo sem ligação: acha a única cobrança com o nome dele. */
assert.deepEqual(await no(()=>{base('clinica',{antigo:true});sessao('Bia');const a=com();S.lancamentos.push({...S.lancamentos[0],id:'l2'});return [a,com(),/fora da conta/.test(bfPacoteAvisos('2000-01-01',todayISO()))]}),[{Bia:70},{},true],'cobrança do pacote antigo');
/* Pacote pago em contrato: avisa, e a pessoa escolhe a cobrança. */
assert.deepEqual(await no(()=>{base('clinica',{sem:true});S.contratos=[{id:'k',numero:'2026/1',pacienteId:'c1'}];S.lancamentos.push({id:'a',pacienteId:'c1',contratoId:'k',valor:500,statusOrig:'Pago',vencimento:todayISO(),pagamentos:[{valor:500,data:todayISO(),forma:'Pix'}]},{id:'b',pacienteId:'c1',contratoId:'k',valor:500,statusOrig:'',vencimento:dia(30),pagamentos:[]});
 sessao('Bia');UI.de='2000-01-01';UI.ate=todayISO();UI.view='comissoes';render();const tela=document.querySelector('#app').innerText,r=[com(),/1 sessão de pacote fora da conta/.test(tela),/quem atendeu: Bia/.test(tela)];
 const v=preenche({},()=>bfPacoteLigar('t'));return [...r,v.c[0].opts,com(),bfPacoteAvisos('2000-01-01',todayISO())]}),[{},true,true,['Contrato 2026/1'],{Bia:35},''],'contrato meio pago');
/* Pacote e protocolo novos nascem ligados à cobrança. */
assert.deepEqual(await no(()=>{base();S.tratamentos.length=0;S.lancamentos.length=0;preenche({procedimento:'Massagem',sessoesTotal:2,valor:'200',profissional:'Ana',cobrar:'Sim, já pago'},()=>pacoteForm('c1'));const t=S.tratamentos[0];return [S.lancamentos.length,S.lancamentos[0].tratamentoId===t.id,S.lancamentos[0].profissional]}),[1,true,'Ana'],'pacote novo');
/* Sessão sem horário na agenda pergunta quem atendeu; corrigir para menos desfaz. */
assert.deepEqual(await no(()=>{base();const v=preenche({prof:'Bia'},()=>addSessao('t'));const r=[v.t,v.d.prof,com(),S.tratamentos[0].sessoesRealizadas,S.evolucoes[0].profissional];preenche({sessoesRealizadas:0,sessoesTotal:4},()=>tratForm('t','c1'));return [...r,com(),S.tratamentos[0].bfAvulsas.length]}),['Quem atendeu esta sessão?','Ana',{Bia:70},1,'Bia',{},0],'sessão sem horário');
/* Repasse: fecha com a sessão, guarda a origem, e a diferença vai para o seguinte. */
assert.deepEqual(await no(()=>{base('clinica',{pagoEm:dia(-20)});sessao('Bia','g',dia(-10));bfRepasseFechar('bia','2000-01-01',dia(-5),todayISO());const R=S.repasses[0],i=R.itens[0];sessao('Bia','h',dia(-1));const x=bfRepassePrevia('bia','2000-01-01',todayISO());setAgSt('g','Desmarcado');const y=bfRepassePrevia('bia','2000-01-01',todayISO());
 return [R.valor,i.sessao,i.comanda,x.periodo,x.ajuste,y.periodo,y.ajuste,R.valor]}),[70,'g','Pacote',7000,0,7000,-7000,70],'repasse');
assert.deepEqual(await no(()=>{base('clinica',{pagoEm:dia(-20)});sessao('Bia','g',dia(-10));bfRepasseFechar('bia','2000-01-01',dia(-5),todayISO());S.pacientes.length=0;S.agendamentos.length=0;S.tratamentos.length=0;S.lancamentos.length=0;return bfRepassePrevia('bia','2000-01-01',todayISO()).ajuste}),0,'ficha excluída não tira o que já foi repassado');
/* Cada profissional vê só a dela. Sem o valor do pacote da colega, diz onde aparece. */
assert.deepEqual(await no(()=>{base();sessao('Bia');sessao('Ana','h');const entra=n=>{NV.ativa=true;NV.offline=false;NV.papel='usuario';NV.sessao={user:{id:'u',email:'t@t'}};S.config.acessos={'t@t':{perfil:'profissional',profissional:n}}};entra('Ana');const a=com();entra('Bia');const b=com();
 S.tratamentos.length=0;S.lancamentos.length=0;return [a,b,com(),/Meus repasses/.test(bfPacoteAvisos('2000-01-01',todayISO()))]}),[{Ana:50},{Bia:70},{},true],'visão de cada uma');
/* Tela, e os outros segmentos como estavam. */
const tela=await no(()=>{base();sessao('Bia');UI.de='2000-01-01';UI.ate=todayISO();UI.view='comissoes';render();return [document.querySelector('#app').innerText,document.documentElement.scrollWidth<=innerWidth]});
assert.match(tela[0],/a comissão é de quem atendeu/);assert.match(tela[0],/Drenagem \(sessão 1 de 4\)/);assert.match(tela[0],/70,00/);assert.ok(!/Nº Pacote/.test(tela[0]));assert.ok(tela[1],'rolagem lateral');
if(process.env.BF_FOTOS)await page.screenshot({path:process.env.BF_FOTOS+'/comissao-'+larg+(caminho==='/'||caminho==='/app/'?'':'-seg')+'.png',fullPage:true});
if(caminho==='/')assert.deepEqual(await no(()=>{base('clinica',{seg:'estetica'});sessao('Bia');const r=[com(),'bfComissao' in S.agendamentos[0]];addSessao('t');return [...r,S.tratamentos[0].sessoesRealizadas,'bfAvulsas' in S.tratamentos[0]]}),[{},false,2,false],'estética igual');
assert.deepEqual([erros,janelas],[[],[]],caminho);await page.close();console.log('PASS comissão do pacote em '+caminho+' '+larg+' px');
}
}finally{await browser.close()}
