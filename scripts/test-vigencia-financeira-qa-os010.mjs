import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { abrirAvisoQa } from './integracao-aviso-corte-qa-os010.mjs';
import { abrirVigenciaFinanceiraQa } from './integracao-vigencia-financeira-qa-os010.mjs';
const H=3600000,V=Date.parse('2026-12-20T00:00:00.000Z');
const base='2026-12-19', extensao='2026-12-21';
function fixture({plano='agenda',ativa=true,habilitado=true,t=V-48*H}={}) {
 let prova,agora=t;
 const uri='file:os010-qa-'+randomUUID()+'?mode=memory&cache=shared';
 const id='qa-clinica-a', escopo={clinica:id,cobranca:'pay_aviso'};
 const config={avisoAntecedenciaMs:48*H,prazoAposEntregaMs:24*H,maxIdadeLeituraMs:H,
   defereAteRevisao:habilitado,maxRevisaoAprovada:extensao};
 const a=abrirAvisoQa(uri,{agora:()=>agora,config,canal:{
   enviar:async()=>({aceito:true,remoto:'msg-qa'}),consultar:async()=>prova,
 }});
 const v=abrirVigenciaFinanceiraQa(uri,{agora:()=>agora,config});
 const sync=status=>a.sincronizarQa({...escopo,status,expira:V,destino:'qa-destino',confirmado:true,verificada:agora});
 const evento=(opts={})=>v.eventoManualQa({id,plano,ativa,valido_ate:base,...opts});
 evento();sync('PENDING');
 return {a,v,id,sync,evento,escopo,avancar:x=>agora=x,atualizar:(opts={})=>v.atualiza({...escopo,revisaoAprovada:extensao,...opts}),
  receber:()=>{prova={...a.prova(escopo),entregue:true,entregaEm:agora};},
  fechar:()=>{v.fechar();a.fechar();}};
}
{
 const c=fixture();
 assert.equal(c.atualizar(),'validade-operacional-provisoria');
 assert.deepEqual(c.v.estado(c.id),{ativa:true,cancelada:false,valido_ate:extensao,contratual:base});
 await c.a.rodar(c.escopo);
 c.avancar(V);c.sync('OVERDUE');
 assert.equal(c.a.aplicarCorte(c.escopo).bloqueou,false);
 c.atualizar();assert.equal(c.v.liberada(c.id),true);
 c.fechar();
}
{
 const c=fixture();
 c.atualizar();await c.a.rodar(c.escopo);
 c.avancar(V-24*H);c.sync('PENDING');c.receber();await c.a.rodar(c.escopo);
 c.avancar(V);c.sync('OVERDUE');
 assert.equal(c.a.aplicarCorte(c.escopo).bloqueou,true);
 assert.equal(c.atualizar(),'vencimento-contratual-restaurado');
 assert.equal(c.v.liberada(c.id),false);
 assert.equal(c.v.estado(c.id).ativa,true); // não confundir atraso com suspensão
 c.fechar();
}
{
 const c=fixture();
 c.atualizar();c.evento({ativa:false,valido_ate:extensao});c.avancar(V);c.sync('OVERDUE');
 assert.equal(c.atualizar(),'sem-acesso-financeiro-elegivel');
 assert.deepEqual(c.v.estado(c.id),{ativa:false,cancelada:false,valido_ate:base,contratual:base});
 assert.equal(c.v.liberada(c.id),false);c.fechar();
}
{
 const c=fixture();
 c.atualizar();c.avancar(V);c.sync('CANCELADA');
 assert.equal(c.atualizar(),'protecao-removida-por-cancelamento');
 assert.equal(c.v.liberada(c.id),false);c.fechar();
}
{
 const c=fixture();
 c.atualizar();await c.a.rodar(c.escopo);
 c.avancar(V-24*H);c.sync('PENDING');c.receber();await c.a.rodar(c.escopo);
 c.avancar(V);c.sync('OVERDUE');assert.equal(c.a.aplicarCorte(c.escopo).bloqueou,true);
 c.sync('RECEIVED');c.evento({valido_ate:'2027-01-19'});
 assert.equal(c.atualizar(),'sem-mudanca-pagamento-ou-cancelamento');
 assert.equal(c.v.estado(c.id).valido_ate,'2027-01-19');
 assert.equal(c.v.liberada(c.id),true);c.fechar();
}
for(const [fixtureArgs,expected] of [
 [{ativa:false},'sem-acesso-financeiro-elegivel'],[{plano:'teste'},'sem-acesso-financeiro-elegivel'],
 [{habilitado:false},'sem-limite-operacional-aprovado'],[{t:V},'ja-vencida-nao-reativar'],
]){
 const c=fixture(fixtureArgs);assert.equal(c.atualizar(),expected);assert.equal(c.v.estado(c.id).valido_ate,base);c.fechar();
}
{
 const c=fixture();
 assert.equal(c.atualizar({revisaoAprovada:'2026-12-22'}),'sem-limite-operacional-aprovado');
 assert.equal(c.atualizar({cobranca:'pay_outro'}),'sem-cobranca-canonica-recente');c.fechar();
}
console.log(new Date().toISOString(),'OS010 vigência QA: prova real de fila simulada controla corte financeiro; sem reativação de suspensão, cancelamento ou vencida; renovação e prazo contratual preservados.');
