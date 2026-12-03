import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { abrirAvisoQa } from './integracao-aviso-corte-qa-os010.mjs';
const H=3600000,V=Date.parse('2026-12-20T10:00:00Z');
const config={avisoAntecedenciaMs:48*H,prazoAposEntregaMs:24*H,maxIdadeLeituraMs:H};
function caso(o={}) {
  let agora=V-48*H, receberam=null, enviaram=0;
  const uri='file:os010-qa-'+randomUUID()+'?mode=memory&cache=shared';
  const conta={clinica:'qa-clinica-a',cobranca:'pay_qa-aviso'};
  const canal={
    async enviar(req){enviaram++;if(o.timeout)throw Error('timeout');return {aceito:true,remoto:'aviso-qa'};},
    async consultar(){return receberam;},
  };
  const abrir=()=>abrirAvisoQa(uri,{agora:()=>agora,config,canal});
  const a=abrir(), b=abrir();
  const sync=(status,opts={})=>b.sincronizarQa({...conta,status,expira:V,destino:'destino-qa',
      confirmado:true,verificada:agora,...opts});
  sync('PENDING');
  return {a,b,conta,abrir,sync, avancar:t=>agora=t, recibo:r=>receberam=r, n:()=>enviaram, fechar:()=>{a.fechar();b.fechar();}};
}
async function produzirCaso() {
  const c=caso();
  const paralelo=await Promise.all([c.a.rodar(c.conta),c.b.rodar(c.conta)]);
  assert.equal(c.n(),1);assert(paralelo.every(x=>x.acao==='aguardar-recibo'));
  assert.equal(c.b.prova(c.conta).estado,'enviado');
  c.avancar(V-24*H);
  c.sync('PENDING');
  c.recibo({...c.a.prova(c.conta),entregue:true,entregaEm:V-24*H});
  assert.equal((await c.b.rodar(c.conta)).acao,'aguardar');
  assert.equal(c.a.prova(c.conta).estado,'entregue');
  c.avancar(V);c.sync('OVERDUE');
  return c;
}
{
 const c=caso();
 await c.a.rodar(c.conta);c.avancar(V);c.sync('OVERDUE');
 assert.equal(c.b.aplicarCorte(c.conta).motivo,'sem-aviso-entregue-no-prazo');
 assert.equal(c.a.estaBloqueada(c.conta),false);c.fechar();
}
{
 const c=await produzirCaso();
 assert.equal((await c.a.rodar(c.conta)).acao,'cumpre-requisitos-de-aviso');
 assert.deepEqual(c.a.aplicarCorte(c.conta),{bloqueou:true,novo:true});
 assert.deepEqual(c.b.aplicarCorte(c.conta),{bloqueou:true,novo:false});
 const novo=c.abrir();assert.equal(novo.estaBloqueada(c.conta),true);novo.fechar();
 c.sync('RECEIVED');assert.equal(c.a.estaBloqueada(c.conta),false);
 assert.equal(c.sync('OVERDUE'),0); // no mesmo instante a confirmação vence o atraso
 assert.equal(c.a.aplicarCorte(c.conta).bloqueou,false);c.fechar();
}
{
 const c=await produzirCaso();
 assert.equal((await c.a.rodar(c.conta)).acao,'cumpre-requisitos-de-aviso');
 c.sync('RECEIVED'); // pagamento por outra conexão depois da avaliação inicial
 assert.equal(c.a.aplicarCorte(c.conta).motivo,'sem-atraso-confirmado');
 c.fechar();
}
{
 const c=await produzirCaso();
 c.avancar(V+24*H);c.sync('OVERDUE',{expira:V+24*H});
 assert.equal(c.a.aplicarCorte(c.conta).motivo,'sem-aviso-entregue-no-prazo');
 c.sync('OVERDUE',{destino:'outro-verificado'});
 assert.equal(c.a.aplicarCorte(c.conta).motivo,'sem-aviso-entregue-no-prazo');
 c.avancar(V+48*H);
 assert.equal(c.a.aplicarCorte(c.conta).motivo,'sem-atraso-confirmado');c.fechar();
}
{
 const c=caso({timeout:true});
 assert.equal((await c.a.rodar(c.conta)).acao,'revisar-sem-corte');
 c.avancar(V);c.sync('OVERDUE');await c.b.rodar(c.conta);
 assert.equal(c.n(),1);assert.equal(c.b.aplicarCorte(c.conta).bloqueou,false);c.fechar();
}
console.log(new Date().toISOString(),'OS010 QA transacional: dois workers, uma saída, prova persistida, corte único após recibo válido; pagamento concorrente, leitura velha e prazo/destino alterados impedem corte.');
