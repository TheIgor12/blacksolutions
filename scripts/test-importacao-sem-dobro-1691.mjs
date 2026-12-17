/* Dono: importação do Clinicorp (1.69.1). Auditoria de 17/12/2026: o mesmo
   registro vindo em duas partes do arquivo entrava duas vezes no aparelho, com
   o mesmo código. Aqui se prova que entra uma vez só e que a cópia idêntica já
   gravada sai ao abrir, sem tocar na cópia que tem conteúdo diferente.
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
 await page.goto(alvo);
 await page.waitForFunction(()=>typeof importarClinicorp==='function'&&typeof bfSemCopiasIdenticas==='function');
 await caso('registro repetido em duas partes entra uma vez',async()=>{
  const r=await page.evaluate(()=>{
   UI.auth=null;NV.ativa=true;S=defaultState();S.config.clinica='T';
   const n=c=>[S[c].length,new Set(S[c].map(x=>x.id)).size];
   const cab=['id','EntryType','Type','Amount','Open','CloseDate','Date','Description','Category'];
   const l=[1,2,3].map(i=>['900'+i,'ACCOUNT_TO_PAY','CREDIT','100','X','','2026-12-0'+i,'Conta inventada '+i,'Teste']);
   importarClinicorp([{ccp:'BookEntry',rows:[cab,...l]},{ccp:'BookEntry',rows:[cab,...l.slice(1)]}],'somar');
   const contas=n('contasPagar');
   importarClinicorp([{ccp:'BookEntry',rows:[cab,...l]}],'somar');
   const contasDeNovo=n('contasPagar');
   const ap=['id','date','PatientName','fromTime','toTime','DentistName','Status'];
   const a=[['77','2026-12-20','Pessoa Inventada','10:00','10:30','Profissional Inventado','']];
   importarClinicorp([{ccp:'Appointment',rows:[ap,...a]},{ccp:'Appointment',rows:[ap,...a]}],'somar');
   const ev=['id','PatientName','ProcedureDescription','Executed','ExecutedDate','DentistName','Notes'];
   const e=[['55','Pessoa Inventada','Limpeza','X','2026-12-10','Profissional Inventado','nota inventada']];
   importarClinicorp([{ccp:'TreatmentOperation',rows:[ev,...e]},{ccp:'TreatmentOperation',rows:[ev,...e]}],'somar');
   const pi=['id','Amount','PatientName','PayerName','DueDate','PaymentConfirmed'];
   const p=[['31','50','Pessoa Inventada','Pessoa Inventada','2026-12-05','X']];
   importarClinicorp([{ccp:'PaymentItem',rows:[pi,...p]},{ccp:'PaymentItem',rows:[pi,...p]}],'somar');
   return {contas,contasDeNovo,agenda:n('agendamentos'),evolucoes:n('evolucoes'),lancamentos:n('lancamentos')};
  });
  assert.deepEqual(r.contas,[3,3]);assert.deepEqual(r.contasDeNovo,[3,3]);
  assert.deepEqual(r.agenda,[1,1]);assert.deepEqual(r.evolucoes,[1,1]);assert.deepEqual(r.lancamentos,[1,1]);
 });
 await caso('ao abrir, só a cópia idêntica sai',async()=>{
  const r=await page.evaluate(async()=>{
   const x={id:'ccc1',descricao:'Conta inventada',valor:10};
   bfChaveCacheClinica=()=>'teste';
   DB.get=async()=>({S:{contasPagar:[x,{...x},{...x,valor:11}]},hashes:{'contasPagar:ccc1':JSON.stringify(x)},cursor:5,reconc:BF_RECONCILIAR});
   await carregarCache();
   return {contas:S.contasPagar.map(c=>c.valor),cursor:NV.cursor};
  });
  assert.deepEqual(r.contas,[10,11]);assert.equal(r.cursor,5);
 });
}finally{await browser.close()}
process.exit(falhas?1:0);