import assert from 'node:assert/strict';
import { criarWorkerAvisos } from './worker-aviso-inadimplencia-os010.mjs';
const H=3600000, expira=Date.parse('2026-12-16T00:00:00Z');
const escopo={clinica:'qa-clinica-a',cobranca:'pay_sintetico'};
const dest='destino-fixture';
function fixture(op={}) {
 let t=expira-48*H, estado=null, status='PENDING', p=null, n=0;
 const enviados=[];
 const rodar=criarWorkerAvisos({
   buscarConta:async e=>{n++;return {conta:{...e,status:op.pagaNaRevalidacao&&n===2?'RECEIVED':status},expira,
     destinoVerificado:!op.semConsentimento,destinoRef:dest};},
   obterFila:async()=>estado,
   reservar:async({chave})=>{if(estado!==null)return false;estado={chave,estado:'enfileirado'};return true;},
   marcar:async({chave,de,para})=>{if(estado?.chave!==chave || estado?.estado!==de)return false;estado=para;return true;},
   enviarAviso:async req=>{enviados.push(req);if(op.timeout)throw new Error('timeout');return {aceito:true,remoto:'sandbox-avisou'};},
   consultarRecibo:async()=>p,
   agora:()=>t,config:{avisoAntecedenciaMs:48*H,prazoAposEntregaMs:24*H},
 });
 return {rodar:()=>rodar(escopo),enviados,avancar:x=>{t=x;},situacao:x=>{status=x;},recibo:x=>{p=x;},ver:()=>estado};
}
const f=fixture();
const x=await Promise.all([f.rodar(),f.rodar()]);
assert(x.every(y=>y.acao==='aguardar-recibo'));
assert.equal(f.enviados.length,1);
f.avancar(expira-24*H);
assert.equal((await f.rodar()).acao,'aguardar-recibo');
f.recibo({...f.ver(),destinoRef:'outro',entregue:true,entregaEm:expira-24*H});
assert.equal((await f.rodar()).acao,'aguardar-recibo');
f.recibo({...f.ver(),entregue:true,entregaEm:expira-24*H});
assert.equal((await f.rodar()).acao,'aguardar');
f.situacao('OVERDUE');f.avancar(expira);
assert.equal((await f.rodar()).acao,'cumpre-requisitos-de-aviso');
assert.equal(f.enviados.length,1);
f.situacao('RECEIVED');assert.equal((await f.rodar()).acao,'nenhuma');
const b=fixture({timeout:true});
assert.equal((await b.rodar()).acao,'revisar-sem-corte');
b.avancar(expira);assert.equal((await b.rodar()).acao,'revisar-sem-corte');
assert.equal(b.enviados.length,1);
const c=fixture();
await c.rodar();
c.avancar(expira);c.situacao('OVERDUE');
assert.equal((await c.rodar()).acao,'revisar-sem-corte');
const d=fixture({pagaNaRevalidacao:true});
assert.equal((await d.rodar()).acao,'nenhuma');assert.equal(d.enviados.length,0);
const e=fixture({semConsentimento:true});
assert.equal((await e.rodar()).acao,'nenhuma');assert.equal(e.enviados.length,0);
console.log(new Date().toISOString(),'OS010 worker com canal fictício: envio idempotente; só recibo do destino aprovado comprova; timeout e falta de recibo exigem revisão. Não altera o corte.');
