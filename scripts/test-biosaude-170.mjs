/* Dono: Biomedicina, saúde integrada (1.70.0). Prova que a tela abre só no
   segmento biomedicina, que a faixa do laudo prevalece sobre a biblioteca, que
   a leitura do laudo acha os exames e converte "mil por microlitro", que lote
   vencido é recusado, que a aplicação baixa o estoque e guarda o lado, e que
   as coleções novas estão no estado, na sincronia e no grupo clínico.
   Dados inventados. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const alvo='http://127.0.0.1:8099/';
const browser=await chromium.launch({headless:true,channel:'chrome'});
let falhas=0;
const caso=async(n,f)=>{try{await f();console.log('  ok   '+n)}catch(e){falhas++;console.log('  FALHA '+n+': '+e.message)}};
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',r=>r.request().url().startsWith(alvo)?r.continue():r.abort());
 const erros=[];page.on('pageerror',e=>erros.push(e.message));
 await page.goto(alvo);
 await page.waitForFunction(()=>typeof window.BFBS==='object'&&typeof window.BFBS_CATALOGO==='object');
 const prepara=()=>page.evaluate(()=>{save=function(){};UI.auth=null;NV.ativa=true;NV.papel='admin';S=defaultState();S.config.clinica='T';S.config.segmento='biomedicina';
  S.pacientes=[{id:'p1',nome:'Pessoa Inventada',sexo:'Feminino'}];S.produtos=[{id:'pr1',nome:'Ativo inventado'}];
  S.movEstoque=[{id:'m1',produtoId:'pr1',data:'2026-12-01',qtd:10,tipo:'Entrada',lote:'L1',validade:'2099-12-31'},{id:'m2',produtoId:'pr1',data:'2026-12-01',qtd:5,tipo:'Entrada',lote:'LV',validade:'2020-01-01'}]});
 await caso('coleções novas no estado, na sincronia e no grupo clínico',async()=>{
  const r=await page.evaluate(()=>{const c=['bioExames','bioMetricas','bioAvaliacoes','bioReceitas','bioModelos','bioAplicacoes'];const d=defaultState();
   return c.every(x=>Array.isArray(d[x])&&COLS.includes(x)&&BF_COLECOES_CLINICAS.has(x))&&TELAS_CLINICAS.includes('biosaude')});
  assert.equal(r,true);
 });
 await caso('menu só no segmento biomedicina',async()=>{
  await prepara();
  const r=await page.evaluate(()=>{const bio=menuItens().some(x=>x[0]==='biosaude');S.config.segmento='odontologia';const odo=menuItens().some(x=>x[0]==='biosaude');S.config.segmento='biomedicina';return [bio,odo]});
  assert.deepEqual(r,[true,false]);
 });
 await caso('faixa do laudo prevalece e a situação é só abaixo, dentro ou acima',async()=>{
  const r=await page.evaluate(()=>{const p={sexo:'Feminino'},c=BFBS_CATALOGO.classe;
   return [c({k:'hemoglobina',valor:'11,5'},p),c({k:'hemoglobina',valor:'13'},p),c({k:'hemoglobina',valor:'11,5',refMin:'11',refMax:'15'},p),c({k:'vit_d',valor:'18'},p),c({k:'estradiol',valor:'50'},p)]});
  assert.deepEqual(r,['abaixo','dentro','dentro','abaixo',null]);
 });
 await caso('leitura do laudo acha os exames e converte mil por microlitro',async()=>{
  const r=await page.evaluate(()=>BFBS_CATALOGO.extrair(['Hemoglobina 12,8 g/dL 12,0 a 15,5','Plaquetas 245 mil/mm3 150 a 450','TSH 2,31 uUI/mL','Colesterol total 212 mg/dL']).map(x=>[x.k,x.valor,x.refMin,x.refMax]));
  assert.deepEqual(r,[['hemoglobina','12,8','12','15,5'],['plaquetas','245.000','150.000','450.000'],['tsh','2,31','',''],['col_total','212','','']]);
 });
 await caso('aplicação: lote vencido recusado, lado guardado e estoque baixado',async()=>{
  await prepara();
  const r=await page.evaluate(()=>{go('biosaude');BFBS.paciente('p1','aplicacoes');const v=id=>document.getElementById('bfbs-'+id);
   v('aprod').value='pr1';v('alote').value='LV';v('abaixa').value='1';BFBS.salvarAplicacao();const recusou=S.bioAplicacoes.length===0;
   v('alote').value='L1';v('aval').value='';v('abaixa').value='2';BFBS.local('gluteo','esquerdo');BFBS.salvarAplicacao();
   const a=S.bioAplicacoes[0];const saldo=S.movEstoque.reduce((t,m)=>t+m.qtd,0);
   window.confirm=()=>true;BFBS.estornar(a.id);const depois=S.movEstoque.reduce((t,m)=>t+m.qtd,0);
   return [recusou,a.local,a.lado,saldo,depois]});
  assert.deepEqual(r,[true,'gluteo','esquerdo',13,15]);
 });
 await caso('1.71: agenda abre o atendimento e a aplicação conclui pelo caminho da agenda',async()=>{
  await prepara();
  const r=await page.evaluate(async()=>{const H=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
   S.agendamentos=[{id:'a1',pacienteId:'p1',data:H,hora:'10:00',procedimento:'Procedimento inventado',status:'Confirmado'}];
   S.termos=[{id:'t1',pacienteId:'p1',tipo:'consentimento',data:H,assinatura:'x'}];window.confirm=()=>true;
   go('agenda');agModal('a1');const botao=!!document.querySelector('#modalRoot [data-bfbs]');document.querySelector('#modalRoot [data-bfbs]').click();
   BFBS.aba('aplicacoes');const pre=document.getElementById('bfbs-aproc').value;
   const v=id=>document.getElementById('bfbs-'+id);v('aprod').value='pr1';v('alote').value='L1';BFBS.salvarAplicacao();
   await new Promise(r=>setTimeout(r,500));closeModal();
   const a=S.bioAplicacoes[0];return [botao,UI.view,pre,a.agendamentoId,a.termoId,stAg(S.agendamentos[0])]});
  assert.deepEqual(r,[true,'biosaude','Procedimento inventado','a1','t1','Atendido']);
 });
 await caso('1.71: registros entram no prontuário, peso vai para Avaliação e a ficha tem a aba',async()=>{
  await prepara();
  const r=await page.evaluate(()=>{window.confirm=()=>false;go('biosaude');BFBS.paciente('p1','exames');BFBS.novaLinha();BFBS.linha(0,'nome','Hemoglobina');BFBS.linha(0,'valor','11');BFBS.salvarExames();
   BFBS.aba('metricas');document.getElementById('bfbs-mpeso').value='70';BFBS.salvarMetrica();
   const tit=prontEventos(S.pacientes[0]).map(e=>e.tit);const abas=abasCliente().map(x=>x[0]);
   go('paciente','p1');UI.pacTab='biosaude';render();
   return [tit.includes('Resultados de exames lançados'),tit.includes('Peso e acompanhamento'),S.avaliacoes.length,S.avaliacoes[0].peso,abas.includes('biosaude'),abas.includes('avaliacao'),UI.view]});
  assert.deepEqual(r,[true,true,1,70,true,true,'biosaude']);
 });
 await caso('todas as abas abrem sem erro e sem rolagem lateral em 390 pixels',async()=>{
  await page.setViewportSize({width:390,height:844});await prepara();
  const r=await page.evaluate(async()=>{go('biosaude');BFBS.paciente('p1');const ruim=[];
   for(const a of ['geral','exames','metricas','bioimpedancia','biorressonancia','receitas','aplicacoes','evolucao']){BFBS.aba(a);await new Promise(r=>setTimeout(r,50));if(document.documentElement.scrollWidth>innerWidth+1)ruim.push(a)}return ruim});
  assert.deepEqual(r,[]);assert.deepEqual(erros,[]);
 });
}finally{await browser.close()}
process.exit(falhas?1:0);
