/* Clínica Integrada: repasse, aluguel, prontuário por profissional, limpeza do
   aparelho, número provisório e página de agendamento (versão 1.74.0). */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
const erros=[];page.on('pageerror',e=>erros.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8099')?r.continue():r.abort());
await page.goto('http://127.0.0.1:8099/');await page.waitForFunction(()=>!!window.__bfIntegradaNuvem);
await page.evaluate(()=>{window.avisos=[];const t0=toast;window.toast=m=>{avisos.push(String(m));return t0(m)};
 window.base=(modelo='clinica',seg='beleza')=>{closeModal();NV.ativa=false;NV.sb=null;NV.clinicaId=null;NV.plano='completo';NV.sessao=null;NV.hashes={};UI.auth=null;avisos.length=0;S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'T',modeloEquipe:modelo});
  S.profissionais.push({id:'ana',nome:'Ana',ativo:true,comServ:50},{id:'bia',nome:'Bia',ativo:true,comServ:40});S.pacientes.push({id:'c1',nome:'Cliente Teste',ativo:true});UI.view='inicio';render()};
 window.entrar=(perfil,prof)=>{NV.ativa=true;NV.offline=false;NV.papel='usuario';NV.sessao={user:{id:'u1',email:'t@t'}};S.config.acessos={'t@t':prof?{perfil,profissional:prof}:perfil}};
 window.vende=(prof,valor,dia)=>{const n=S.comandas.length+1,c={id:'k'+n,numero:n,clienteId:'c1',data:dia,abertaEm:dia+'T10:00:00Z',status:'Aberta',itens:[{id:'i',tipo:'servico',qtd:1,descricao:'S',profissional:prof,valor}],pagamentos:[{forma:'Pix',valor,parcelas:1}],desconto:0,agendamentos:[]};S.comandas.push(c);cmdFechar(c.id);S.lancamentos.filter(l=>l.comandaId===c.id).forEach(l=>{l.vencimento=l.pagamento=dia;lancMigra(l).pagamentos.forEach(p=>p.data=dia)});return c}});
const no=(f,a)=>page.evaluate(f,a);
/* Repasse */
assert.deepEqual(await no(()=>{base();const h=todayISO(),d=n=>addDays(h,-n);vende('Ana',100,d(20));vende('Ana',60,d(3));bfRepasseFechar('ana',d(30),d(10),h);bfRepasseFechar('ana',d(30),d(10),h);
 const a=[S.repasses.length,S.repasses[0].valor,S.contasPagar[0].valor];
 S.profissionais[0].comServ=90;const c=S.comandas[0];S.lancamentos[0].parcelas=null;parcMigra(S.lancamentos[0]);S.lancamentos[0].parcelas[0].valor=80;S.lancamentos[0].valor=80;lancRecalc(S.lancamentos[0]);
 const x=bfRepassePrevia('ana',d(30),h);const fechado=S.repasses[0].valor;bfRepasseFechar('ana',d(30),h,h);Object.assign(S.contasPagar[1],{statusOrig:'Pago',pagamento:h,valorPago:20});save();
 return [...a,x.de===d(9),x.periodo,x.ajuste,fechado,S.repasses[1].valor,S.repasses[1].status,S.repasses[0].status]}),[1,50,50,true,3000,-1000,50,20,'Pago','A pagar']);
assert.deepEqual(await no(()=>{entrar('profissional','Ana');UI.view='repasses';render();const t=document.querySelector('#app').innerText;UI.view='repasses';S.config.acessos={'t@t':{perfil:'profissional',profissional:'Bia'}};render();const o=document.querySelector('#app').innerText;bfRepasseFechar('bia','2020-01-01',todayISO());return [/Meus repasses/.test(t),/50,00/.test(t),/50,00/.test(o),S.repasses.length]}),[true,true,false,2]);
assert.deepEqual(await no(()=>{base('clinica','podologia');UI.view='repasses';render();return [UI.view,menuItens().some(m=>m[0]==='repasses')]}),['inicio',false]);
console.log('PASS repasse: período fechado não muda, diferença vai para o seguinte');
/* Aluguel */
assert.deepEqual(await no(()=>{base('espaco');Object.assign(S.profissionais[0],{aluguelValor:300,aluguelDia:10});bfAluguelGerar();bfAluguelGerar();S.profissionais[0].aluguelMeses={};bfAluguelGerar();
 const l=S.lancamentos[0],c=S.contasPagar[0];const a=[S.lancamentos.length,S.contasPagar.length,l.valor,l.profissional,c.profissional];Object.assign(parcL(l)[0],{status:'Recebido',data:todayISO(),receb:todayISO(),forma:'Pix'});lancRecalc(l);save();
 UI.view='financeiro';render();return [...a,stConta(c)]}),[1,1,300,'','Ana','Pago']);
assert.equal(await no(()=>{base('clinica','biomedicina');S.profissionais[0].aluguelValor=300;return bfAluguelGerar()}),0);
console.log('PASS aluguel: uma cobrança por mês, casa recebe e a conta da profissional acompanha');
/* Prontuário */
assert.deepEqual(await no(()=>{base();S.evolucoes.push({id:'e1',pacienteId:'c1',data:todayISO(),texto:'SEGREDO-BIA',profissional:'Bia'},{id:'e2',pacienteId:'c1',data:todayISO(),texto:'MINHA-ANA',profissional:'Ana'});
 const q=S.config.anamPerguntas||[];S.anamneses.push({id:'n1',pacienteId:'c1',data:todayISO(),bfAutor:'Bia',respostas:[{q:'Tem alergia a algum medicamento?',a:'Sim',alerta:true,obs:'DIPIRONA'},{q:'Observa algo?',a:'PARTICULAR-BIA'}]});
 const ver=()=>{const p=S.pacientes[0],t=[pGeral(p),pPront(p),pEvo(p),pAna(p)].join(' ');return [/SEGREDO-BIA/.test(t),/MINHA-ANA/.test(t),/PARTICULAR-BIA/.test(t),anaAlertas('c1').length]};
 entrar('profissional','Ana');const a=ver();S.pacientes[0].bfLiberado=[{de:'Bia',para:'Ana'}];const b=ver();S.pacientes[0].bfLiberado=[];
 S.fotos.push({id:'f1',pacienteId:'c1',data:todayISO()});save();return [a,b,S.evolucoes.length,S.fotos[0].bfAutor]}),[[false,true,false,1],[true,true,true,1],2,'Ana']);
assert.deepEqual(await no(()=>{base('clinica','podologia');S.evolucoes.push({id:'e1',pacienteId:'c1',data:todayISO(),texto:'VER',profissional:'Bia'});S.config.perfis=[{id:'profissional',nome:'P',telas:['agenda','pacientes'],extras:{clinico:true}}];entrar('profissional','Ana');const t=/VER/.test(pEvo(S.pacientes[0]));S.fotos.push({id:'f',pacienteId:'c1'});save();return [t,'bfAutor' in S.fotos[0]]}),[true,false]);
console.log('PASS prontuário separado, alergia para todas, liberação funciona, podologia igual');
/* Aparelho e nuvem */
assert.deepEqual(await no(()=>{base();S.lancamentos.push({id:'a',profissional:'Ana',valor:1},{id:'b',profissional:'Bia',valor:1},{id:'c',profissional:'Bia',valor:2},{id:'novo',profissional:'Bia',valor:3});['a','b','c'].forEach(id=>NV.hashes['lancamentos:'+id]=JSON.stringify(S.lancamentos.find(x=>x.id===id)));S.lancamentos[2].valor=9;entrar('profissional','Ana');bfLimparAparelho();return [S.lancamentos.map(l=>l.id),Object.keys(NV.hashes)]}),[['a','c','novo'],['lancamentos:a','lancamentos:c']]);
assert.deepEqual(await no(async()=>{base();entrar('profissional','Ana');NV.clinicaId='x';NV.sb=null;S.comandas.push({id:'z',numero:9,clienteId:'c1',status:'Aberta',itens:[{profissional:'Bia',valor:1}],pagamentos:[]});const c=abrirComandaPara('c1');comandaModal(c.id);const prov=!!document.querySelector('#bfProvisorio');NV.sb={rpc:async(n)=>({data:n.includes('numero')?41:0})};await bfNumerarComanda(c);const r=[c.id!=='z',prov,c.numero,'numeroProvisorio' in c];NV.ativa=false;NV.sb=null;NV.clinicaId=null;return r}),[true,true,41,false]);
console.log('PASS aparelho limpo sem perder o que não subiu; número provisório e confirmado');
/* 1.74.5: o registro clínico da colega sai do aparelho, e o alerta dela fica. */
assert.deepEqual(await no(async()=>{base();const P=S.pacientes[0];
 S.evolucoes.push({id:'a',pacienteId:'c1',profissional:'Ana'},{id:'b',pacienteId:'c1',bfAutor:'Bia'},{id:'velho',pacienteId:'c1'},{id:'mexido',pacienteId:'c1',bfAutor:'Bia',texto:'1'});S.fotos.push({id:'fb',pacienteId:'c1',bfAutor:'Bia'});
 for(const c of ['evolucoes','fotos'])S[c].forEach(x=>NV.hashes[c+':'+x.id]=JSON.stringify(x));S.evolucoes[3].texto='2';entrar('profissional','Ana');
 const apagados=[];const d0=FT.del;FT.del=async id=>{apagados.push(id)};bfLimparAparelho();FT.del=d0;
 const r=[S.evolucoes.map(x=>x.id),S.fotos.length,apagados,'evolucoes:b' in NV.hashes];
 const falta=/data-bf-falta-alerta/.test(anaFaixa('c1'));S.bfResumoClinico={alertas:{c1:[{q:'Tem alergia?',a:'Sim',det:'DIPIRONA'}]},fora:{c1:3},escopo:bfEscopoIntegrada()};
 const f=anaFaixa('c1');return [...r,falta,/DIPIRONA/.test(f),/data-bf-falta-alerta/.test(f),/registros de outras profissionais/.test(pPront(P))]}),
 [['a','velho','mexido'],0,['fb'],false,true,true,false,true]);
/* Bia libera: Ana relê a clínica na mesma rodada. Retira: sai do aparelho. */
assert.deepEqual(await no(async()=>{base();entrar('profissional','Ana');Object.assign(NV,{clinicaId:'cl',segmento:'beleza',plano:'completo',offline:false,cursor:0,conflitos:{},ocupado:false});localStorage.clear();
 S.pacientes=[];let seq=2,lib=[],lidas=[],resumos=0;const cfg=JSON.parse(JSON.stringify(S.config));
 const linhas=()=>[{colecao:'pacientes',id:'c1',dados:{nome:'Cliente Teste',bfLiberado:lib},excluido:false,seq},{colecao:'evolucoes',id:'a',dados:{pacienteId:'c1',profissional:'Ana'},excluido:false,seq:1},...(lib.length?[{colecao:'evolucoes',id:'b',dados:{pacienteId:'c1',bfAutor:'Bia'},excluido:false,seq:1}]:[])];
 NV.sb={from:()=>{const q={select:()=>q,eq:()=>q,gt:()=>q,order:()=>q,single:async()=>({data:{segmento:'beleza',plano:'completo'}}),maybeSingle:async()=>({data:null}),insert:()=>q,update:()=>q,then:(a,b)=>Promise.resolve({data:[{seq:9}],error:null}).then(a,b)};return q},
  rpc:async(n,p)=>{if(n==='bf_equipe_registros'){lidas.push(p.p_cursor);return {data:linhas().filter(x=>x.seq>p.p_cursor).sort((x,y)=>x.seq-y.seq)}}if(n==='bf_integrada_resumo_clinico'){resumos++;return {data:{alertas:{c1:[{q:'Alergia?',a:'Sim',det:'LATEX'}]},fora:{c1:1}}}}return {data:null}}};
 const ids=()=>S.evolucoes.map(x=>x.id).join();
 await sincronizar();const um=ids(),alerta=anaAlertas('c1').length;const p=S.pacientes[0].bfLiberado;S.pacientes[0].bfLiberado=[{de:'Bia',para:'Ana'}];const avisa=/data-bf-falta-alerta/.test(anaFaixa('c1'));S.pacientes[0].bfLiberado=p;lib=[{de:'Bia',para:'Ana'}];seq=5;await sincronizar();const dois=ids();lib=[];seq=6;await sincronizar();const tres=ids();
 S.config=cfg;NV.ativa=false;NV.sb=null;NV.clinicaId=null;return [um,alerta,avisa,dois,tres,resumos]}),['a',1,true,'a,b','a',3]);
/* Quem escreve em nome de outra continua vendo o que escreveu; quem administra não muda. */
assert.deepEqual(await no(()=>{base();entrar('profissional','Ana');S.evolucoes.push({id:'x',pacienteId:'c1',profissional:'Bia'});save();const a=[S.evolucoes[0].bfPor,bfVeClinico(S.evolucoes[0])];base();S.evolucoes.push({id:'x',pacienteId:'c1',profissional:'Bia'});NV.hashes['evolucoes:x']=JSON.stringify(S.evolucoes[0]);NV.ativa=true;NV.papel='admin';NV.sessao={user:{id:'u',email:'dona@t'}};bfLimparAparelho();const b=S.evolucoes.length;NV.ativa=false;return [...a,b]}),['Ana',true,1]);
console.log('PASS prontuário da colega sai do aparelho, alerta fica, liberação vale na hora');
/* Publicação da agenda e combo na comanda */
assert.deepEqual(await no(()=>{base('espaco');const sv=[{id:'1',nome:'Unha',profissional:'Ana',preco:80,duracao:50},{id:'2',nome:'unha',profissional:'Bia',preco:60,duracao:30},{id:'3',nome:'Corte',preco:90,duracao:30}];const p=bfPublicarQuem({mostrarPreco:true,ajustes:{},combos:[]},sv,S.profissionais);return [p.quem,p.servicos.length,p.ajustes.Bia.Unha.preco]}),[{Unha:['Ana','Bia'],Corte:['Ana','Bia']},2,60]);
assert.deepEqual(await no(()=>{base();['x','y'].forEach((k,n)=>S.agendamentos.push({id:k,pacienteId:'c1',data:todayISO(),hora:'0'+(8+n)+':00',duracao:30,profissional:'Ana',procedimento:k,status:'Agendado',grupoId:'g',comboNome:'Dupla',valor:45+n*10}));comandaDoAgendamento('x');return S.comandas[0].itens.map(i=>[i.valor,i.combo])}),[[45,'Dupla'],[55,'Dupla']]);
console.log('PASS combo e valor chegam na comanda');
/* Telas novas no celular */
await page.setViewportSize({width:390,height:844});
const larg=await no(()=>{base();vende('Ana',100,todayISO());bfRepasseFechar('ana',addDays(todayISO(),-5),todayISO());UI.view='repasses';render();return document.documentElement.scrollWidth});assert.ok(larg<=390,'rolagem lateral '+larg);
assert.deepEqual(erros,[]);

/* Página pública */
const pg=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});const e2=[];pg.on('pageerror',e=>e2.push(e.message));
await pg.route('**/*',r=>{const x=r.request().url();if(x.includes('supabase'))return r.fulfill({contentType:'text/javascript',body:'window.pedidos=[];window.supabase={createClient:()=>({rpc:async(n,p)=>{if(n==="agenda_publica")return {data:window.DADOS()};pedidos.push(p);return {data:{hora:p.p_hora,itens:p.p_servicos.map(s=>({servico:s.servico,hora:p.p_hora,duracao:30}))}}}})}'});return x.startsWith('http://127.0.0.1:8099')?r.continue():r.abort()});
const abre=async cfg=>{await pg.addInitScript(c=>{window.DADOS=()=>{const h=new Date().toLocaleDateString('sv');const horarios={};for(let i=0;i<7;i++)horarios[i]=[['08:00','12:00']];const am=new Date(Date.now()+864e5).toLocaleDateString('sv');return {clinica:'T',hoje:h,agora:'00:00',config:{escolherProfissional:true,diasMax:60,intervalo:30,horarios,...c},ocupados:[{d:am,i:480,f:720,p:'Ana'}]}}},cfg);await pg.goto('http://127.0.0.1:8099/a/?c=teste');await pg.waitForSelector('.op')};
await abre({profissionais:['Ana','Bia'],servicos:[{nome:'Unha',duracao:30},{nome:'Corte',duracao:30}],quem:{Unha:['Ana'],Corte:['Ana','Bia']},ajustes:{Bia:{Corte:{duracao:60}}},combos:[{nome:'Dupla',itens:[{servico:'Unha',valor:45,duracao:null},{servico:'Corte',valor:55,duracao:null}]}]});
const v=await pg.evaluate(()=>{const am=addD(E.dados.hoje,1),t0=performance.now();toggleServ('Unha');const a=[profsDaEscolha(),livres(am).length];toggleServ('Unha');toggleServ('Corte');const b=[profsDaEscolha(),livres(am)];escolherProf('Bia');toggleServ('Unha');const c=E.prof;toggleServ('Unha');escolherCombo('Dupla');return {a,b,c,ms:performance.now()-t0}});
assert.deepEqual(v.a,[['Ana'],0]);assert.deepEqual(v.b[0],['Ana','Bia']);assert.equal(v.b[1].at(-1),'11:00');assert.equal(v.c,'');assert.ok(v.ms<4000,'lenta: '+v.ms);
await pg.evaluate(()=>{E.dia=addD(E.dados.hoje,2);E.hora='08:00';E.nome='Cliente Teste';E.tel='47999999999';render();return confirmar()});
assert.deepEqual(await pg.evaluate(()=>pedidos[0].p_servicos.map(s=>s.combo)),['Dupla','Dupla']);
assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=390);
await abre({profissionais:['Ana','Bia'],servicos:[{nome:'Unha',duracao:30}]});
assert.deepEqual(await pg.evaluate(()=>[livres(addD(E.dados.hoje,1)).length,profs().length,document.querySelectorAll('.op').length]),[8,2,4]);
assert.deepEqual(e2,[]);console.log('PASS página pública: só quem faz, tempo certo, combo enviado, agenda antiga igual');
}finally{await browser.close()}


