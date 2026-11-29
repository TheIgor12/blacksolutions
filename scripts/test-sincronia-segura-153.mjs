/* Testes fictícios; nenhuma conexão externa ou dado de clínica real. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sync=read('bf-sincronia-138.js'),html=read('index.html');
assert.match(read('bf-tati-help.js'),/Pergunte ao Flow/);
assert.match(read('bf-tutorial-136.js'),/Sou a Tati/);
assert.doesNotMatch(read('bf-tati-help.js'),/Pergunte à Tati/);
const store=new Map();let falhar=false,consultaFalha=false,remoto={dados:{id:'p',nome:'Versão remota'},excluido:false,seq:5},troca=false;
function db(){return {close(){},transaction(_table,mode){
 let put=false;let tx={error:null,abort(){tx.error=Error('abortou');queueMicrotask(()=>tx.onabort?.())}};
 tx.objectStore=()=>({
  get(k){const q={};queueMicrotask(()=>{q.result=structuredClone(store.get(k));q.onsuccess?.();if(!put&&!tx.error)queueMicrotask(()=>tx.oncomplete?.());});return q;},
  put(v,k){put=true;queueMicrotask(()=>{if(falhar){tx.error=Error('quota');tx.onerror?.();tx.onabort?.();}else{store.set(k,structuredClone(v));tx.oncomplete?.();}});}
 });return tx;
}}}
let enviados=0, leituras=0;
const c={console,JSON,Date,Error,DB:{open:async()=>db()},UI:{auth:null},S:{pacientes:[{id:'p',nome:'Versão local'}],config:{}},NV:{clinicaId:'A',sessao:{user:{id:'u'}},hashes:{'pacientes:p':JSON.stringify({id:'p',nome:'Base'})},conflitos:{'pacientes:p':{motivo:'edição concorrente'}}},document:{addEventListener(){}},setTimeout(){},toast(){},setSync(){},persistirNuvem(){},render(){},save(){},puxar:async()=>0,enviar:async()=>{enviados++},bfRegBase:(_k,v)=>v,bfRegMesmo:(a,b)=>JSON.stringify(a)===JSON.stringify(b)};
c.NV.sb={from(){return {select(){return this},eq(){return this},async maybeSingle(){leituras++;if(troca)c.NV.clinicaId='B';return consultaFalha?{error:Error('rede')}:{data:remoto}}}}};
c.window=c;vm.createContext(c);vm.runInContext(sync,c);
falhar=true;assert.equal(await c.bfConflitosResolverAuto(true),0);assert.equal(enviados,0);assert.ok(c.NV.conflitos['pacientes:p']);assert.match(c.NV.hashes['pacientes:p'],/Base/);
falhar=false;consultaFalha=true;assert.equal(await c.bfConflitosResolverAuto(true),0);assert.equal(enviados,0);assert.ok(c.NV.conflitos['pacientes:p']);
consultaFalha=false;assert.equal(await c.bfConflitosResolverAuto(true),1);assert.equal(enviados,1);assert.equal(store.get('conflitos_arq_A')[0].dados.nome,'Versão remota');assert.match(c.NV.hashes['pacientes:p'],/Versão remota/);
c.NV.conflitos['pacientes:p']={motivo:'concorrência'};remoto={...remoto,excluido:true,seq:6};assert.equal(await c.bfConflitosResolverAuto(true),0);assert.ok(c.NV.conflitos['pacientes:p']);assert.equal(enviados,1);
assert.equal(c.bfEstadoConflitos(),'rev');
assert.equal(c.bfConflitoEmConferencia('pacientes:p'),true);
const nDepoisDaExclusao=leituras;
assert.equal(await c.bfConflitosResolverAuto(true),0);
assert.equal(leituras,nDepoisDaExclusao);
assert.equal(c.S.pacientes[0].nome,'Versão local');
c.NV.conflitos['pacientes:p']={motivo:'teste de troca'};
remoto={...remoto,excluido:false,seq:7};troca=true;assert.equal(await c.bfConflitosResolverAuto(true),0);assert.equal(store.has('conflitos_arq_B'),false);
troca=false;c.NV.clinicaId='A';c.NV.conflitos={'lancamentos:l':{motivo:'revisão'}};c.S.lancamentos=[{id:'l',valorPago:0}];remoto={dados:{id:'l',valorPago:273,bfRevisaoFinanceira:'r1'},excluido:false,seq:10};
assert.equal(await c.bfConflitosResolverAuto(true),1);assert.equal(c.S.lancamentos[0].valorPago,273);assert.equal(c.S.lancamentos[0].bfRevisaoFinanceira,'r1');assert.equal(store.get('conflitos_arq_A')[0].dados.valorPago,0);assert.equal(c.NV.conflitos['lancamentos:l'],undefined);
c.NV.conflitos={'lancamentos:l':{motivo:'gravação financeira recusada pelo servidor'}};
c.S.lancamentos[0].valorPago=270;
assert.equal(await c.bfConflitosResolverAuto(true),0);
assert.equal(c.bfConflitoEmConferencia('lancamentos:l'),true);
assert.equal(c.S.lancamentos[0].valorPago,270);
c.NV.conflitos={'lancamentos:l':{motivo:'divergência'}};
c.S.lancamentos=[];
remoto={dados:{id:'l',valorPago:200},excluido:false,seq:11};
assert.equal(await c.bfConflitosResolverAuto(true),0);
assert.equal(c.bfConflitoEmConferencia('lancamentos:l'),true);

const chave='lancamentos:qa';
const bom={id:'qa',valorPago:273,pagamentos:[{valor:273}],bfRevisaoFinanceira:'r1'};
const velha={id:'qa',valorPago:0,pagamentos:[]};
const outra={id:'z',valorPago:55};
c.NV.conflitos={[chave]:{motivo:'revisão financeira na nuvem'}};
c.S.lancamentos=[structuredClone(bom),structuredClone(outra),structuredClone(velha)];
remoto={dados:bom,excluido:false,seq:12};
assert.equal(await c.bfConflitosResolverAuto(true),1);
assert.equal(JSON.stringify(c.S.lancamentos),JSON.stringify([bom,outra]));
assert.equal(c.NV.conflitos[chave],undefined);
assert.equal(store.get('conflitos_arq_A')[0].dados.valorPago,0);
c.NV.conflitos={[chave]:{motivo:'revisão financeira na nuvem'}};
c.S.lancamentos=[{...bom,valorPago:274},structuredClone(velha)];
assert.equal(await c.bfConflitosResolverAuto(true),0);
assert.equal(c.bfConflitoEmConferencia(chave),true);
assert.equal(c.S.lancamentos.length,2);
assert.equal(c.S.lancamentos[0].valorPago,274);
c.NV.conflitos={[chave]:{motivo:'revisão financeira na nuvem'}};
c.S.lancamentos=[structuredClone(bom),{...velha,origem:'extra'}];
falhar=true;
assert.equal(await c.bfConflitosResolverAuto(true),0);
assert.equal(c.S.lancamentos.length,2);
falhar=false;
const start=html.indexOf('async function enviar(){'),end=html.indexOf('function podeRedesenhar()',start);
assert.ok(start>=0&&end>start);
const send=html.slice(start,end);
let writes=0;
const base={id:'p',nome:'Base'},current={id:'p',nome:'Alterado'};
const ctx={console:{error(){}},JSON,Error,navigator:{onLine:true},UI:{auth:null},S:{pacientes:[current],config:{}},COLS:['pacientes'],pode:()=>true,BF_COLECOES_CLINICAS:new Set(['anamneses']),NV:{papel:'admin',clinicaId:'A',sessao:{user:{id:'u'}},hashes:{'pacientes:p':JSON.stringify(base),'config:config':'{}'},conflitos:{},ocupado:false},setSync(){},toast(){},persistirNuvem(){},agendarEnvio(){},bfRegistrarConflito(k,m){ctx.NV.conflitos[k]={motivo:m}},bfRegBase:(_k,v)=>v,bfRegMesmo:(a,b)=>JSON.stringify(a)===JSON.stringify(b)};
ctx.NV.sb={from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:null}},insert(){writes++;return {select:async()=>({error:{code:'23505'}})}}}}};
ctx.bfHashMesmo=(hash,obj)=>hash!=null&&JSON.stringify(JSON.parse(hash))===JSON.stringify(obj);
vm.createContext(ctx);vm.runInContext(send,ctx);await vm.runInContext('enviar()',ctx);
assert.equal(writes,1);assert.match(ctx.NV.hashes['pacientes:p'],/Base/);assert.ok(ctx.NV.conflitos['pacientes:p']);
ctx.NV.conflitos['pacientes:p'].conferencia='Exclusão concorrente';
ctx.bfConflitoEmConferencia=k=>!!ctx.NV.conflitos[k]?.conferencia;
ctx.bfEstadoConflitos=()=> 'rev';
let comQuem=[];
ctx.NV.sb={from(){return {select(){return this},eq(k,v){if(k==='id')comQuem.push(v);return this},async maybeSingle(){return {data:null}},insert(x){writes++;assert.equal(x.id,'q');return {select:async()=>({data:[{seq:11}]})}}}}};
ctx.S.pacientes.push({id:'q',nome:'Outro registro fictício'});
await vm.runInContext('enviar()',ctx);
await vm.runInContext('enviar()',ctx);
assert.deepEqual(comQuem,['q']);
assert.equal(writes,2);
assert.match(ctx.NV.hashes['pacientes:q'],/Outro registro fictício/);
assert.equal(ctx.S.pacientes[0].nome,'Alterado');
console.log('Flow e Tati separados; falhas de armazenamento e rede não liberam sobrescrita; exclusão concorrente preservada; troca de clínica isolada; inserção concorrente não confirmada.');

ctx.NV.papel='usuario';ctx.pode=()=>false;ctx.COLS=['pacientes','anamneses'];
ctx.S={config:{clinica:'sem tentativa de envio de config'},pacientes:[{...current,nome:'Atualizado na recepção'}],anamneses:[{id:'qa-clinico',texto:'não enviar'}]};
ctx.NV.hashes={'pacientes:p':JSON.stringify(current),'anamneses:antiga':JSON.stringify({id:'antiga'})};ctx.NV.conflitos={};
const chamadas=[];
ctx.NV.sb={
 from(){throw Error('Recepção não usa tabela direta para cadastro protegido')},
 async rpc(nome,payload){chamadas.push([nome,payload]);return {data:'ok',error:null}}
};
await vm.runInContext('enviar()',ctx);
assert.equal(chamadas.length,1);
assert.equal(chamadas[0][0],'bf_equipe_cadastro_salvar');
assert.equal(chamadas[0][1].p_id,'p');
assert.equal(chamadas[0][1].p_base.nome,'Alterado');
assert.equal(chamadas[0][1].p_dados.nome,'Atualizado na recepção');
assert.equal(JSON.parse(ctx.NV.hashes['pacientes:p']).nome,'Atualizado na recepção');
console.log('Recepção sincroniza cadastro administrativo sem enviar configuração ou coleções clínicas.');
