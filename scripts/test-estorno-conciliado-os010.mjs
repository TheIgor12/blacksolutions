import assert from 'node:assert/strict';
import { prepararEstornoConciliado } from './lib-estorno-conciliado-os010.mjs';
const clinica='clinica-sintetica-a', cobranca='pay_sintetica_a', centavos=2990;
const c={clinica,cobranca};
const key=new Set();
function montar(op={}) {
 const chamadas=[];
 const p0={id:cobranca,customer:'cus_ensaio',subscription:'sub_ensaio',externalReference:clinica,value:29.9,billingType:'PIX',status:'RECEIVED',refunds:[],...op.original};
 let pediu=false, verificou=0;
 const f=prepararEstornoConciliado({
   autorizar:async()=>({operadorValido: !op.proibido && !(op.revogar && ++verificou>1), elegivel:!op.inelegivel, clinica,cobranca,centavos}),
   vinculoCancelado:async()=>({clinica,cobranca,cancelada:!op.aindaAtiva,assinatura:'sub_ensaio',cliente:'cus_ensaio',centavos}),
   consultar:async()=>pediu?{...p0,...op.resposta}:p0,
   reservarUmaVez:async({cobranca})=>{if(key.has(cobranca))return false;key.add(cobranca);return true;},
   solicitar:async(args)=>{pediu=true;chamadas.push(args);if(op.timeout)throw new Error('resultado incerto');},
   registrar:async(e)=>{assert.equal(e.clinica,clinica);return !op.falhaTrilha;},
 });
 return {f,chamadas};
}
for(const x of [
 [{proibido:true},'negado'],[{inelegivel:true},'negado'],
 [{aindaAtiva:true},'negado'],[{original:{externalReference:'outra'}},'negado'],
 [{original:{subscription:'sub_outra'}},'negado'],[{original:{value:79.9}},'negado'],
 [{original:{status:'PENDING'}},'nao-confirmado'],
 [{original:{refunds:[{status:'DONE',value:1}]}},'revisao-manual'],
 [{original:{status:'REFUND_IN_PROGRESS'}},'conciliar'],
]) {
  const p=montar(x[0]);assert.equal((await p.f(c)).estado,x[1]);assert.equal(p.chamadas.length,0);
}
const revogado=montar({revogar:true});
assert.equal((await revogado.f(c)).estado,'revisao-manual');
assert.equal(revogado.chamadas.length,0);
key.clear();
const inconcluso=montar({timeout:true});
const a=await Promise.all([inconcluso.f(c),inconcluso.f(c)]);
assert.deepEqual(a,[{estado:'conciliar'},{estado:'conciliar'}]);
assert.deepEqual(inconcluso.chamadas,[{cobranca,centavos}]);
assert.equal((await inconcluso.f(c)).estado,'conciliar');
assert.equal(inconcluso.chamadas.length,1);
for(const [op,esperado] of [
 [{resposta:{status:'REFUND_IN_PROGRESS',refunds:[{status:'PENDING',value:29.9}]}},'conciliar'],
 [{resposta:{status:'REFUNDED',refunds:[]}},'conciliar'],
 [{resposta:{status:'REFUNDED',refunds:[{status:'DONE',value:29.9}]}},'devolvido'],
 [{resposta:{status:'REFUNDED',refunds:[{status:'DONE',value:29.9}]},falhaTrilha:true},'conciliar'],
]) {
  key.clear();const p=montar(op);assert.equal((await p.f(c)).estado,esperado);assert.equal(p.chamadas.length,1);
}
console.log(new Date().toISOString(),'OS010 estorno simulado: autorização e cobrança exatas, duplicação impedida mesmo após timeout, conciliação com recibo integral concluído.');
