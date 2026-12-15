/* Dono: sincronização (1.69.0). Um registro recusado não pode prender a fila,
   e o que foi relançado em outro aparelho não pode subir em dobro. */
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
 await page.waitForFunction(()=>typeof enviar==='function'&&typeof bfRepetidoDecidir==='function');
 const rodar=(recusar,preparar)=>page.evaluate(async([recusar,preparar])=>{
  const gravados=[];
  const q=()=>{const o={select:()=>o,eq:()=>o,maybeSingle:async()=>({data:null,error:null}),
   insert:r=>({select:async()=>{if(r.id===recusar)return {data:null,error:{code:'23514',message:'recusado no teste'}};gravados.push(r.colecao+':'+r.id);return {data:[{seq:1}],error:null}}})};return o};
  NV.ativa=true;NV.sb={from:q,rpc:async()=>({data:null,error:null})};NV.clinicaId='c';NV.papel='admin';NV.offline=false;NV.ocupado=false;
  NV.sessao={user:{id:'u'}};NV.conflitos={};NV.hashes={};NV.falhas=[];UI.auth=null;
  S=defaultState();NV.hashes['config:config']=JSON.stringify(S.config);
  S.pacientes=[{id:'p1',nome:'Paciente Teste'},{id:'p2',nome:'Paciente Teste'}];
  NV.hashes['pacientes:p1']=JSON.stringify(S.pacientes[0]);NV.hashes['pacientes:p2']=JSON.stringify(S.pacientes[1]);
  if(preparar==='repetido'){
   S.agendamentos=[{id:'nuvem',pacienteId:'p1',data:'2026-12-17',hora:'10:00'},{id:'preso',pacienteId:'p2',data:'2026-12-17',hora:'10:00'}];
   NV.hashes['agendamentos:nuvem']=JSON.stringify(S.agendamentos[0]);
  }else S.agendamentos=['a','b','c'].map((id,i)=>({id,pacienteId:'p1',data:'2026-12-17',hora:'1'+i+':00'}));
  for(let i=0;i<30;i++)S.servicos.push({id:'s'+i,nome:'S'+i});
  await enviar();
  return {gravados,status:NV.status,falhas:NV.falhas.length,conflitos:NV.conflitos};
 },[recusar,preparar]);
 await caso('os demais sobem quando um é recusado',async()=>{
  const r=await rodar('a','');
  assert.ok(r.gravados.includes('agendamentos:b')&&r.gravados.includes('agendamentos:c'),'a fila parou');
  assert.equal(r.status,'err');assert.equal(r.falhas,1,'o motivo não foi anotado');
 });
 await caso('passa de vinte registros na mesma rodada',async()=>{
  const r=await rodar('','');assert.equal(r.gravados.length,33);assert.equal(r.status,'ok');
 });
 await caso('relançado em outro aparelho espera decisão',async()=>{
  const r=await rodar('','repetido');
  assert.ok(!r.gravados.includes('agendamentos:preso'),'subiu em dobro');
  assert.equal(r.conflitos['agendamentos:preso'].motivo,'repetido');
 });
 await caso('descartar a cópia tira só a repetida',async()=>{
  const n=await page.evaluate(async()=>{await bfRepetidoDecidir('agendamentos:preso',false);return S.agendamentos.map(a=>a.id)});
  assert.deepEqual(n,['nuvem']);
 });
}finally{await browser.close()}
process.exit(falhas?1:0);
