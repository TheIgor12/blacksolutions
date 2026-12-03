import assert from 'node:assert/strict';
import { avaliarPendencia } from './lib-aviso-inadimplencia-os010.mjs';

const H = 3600000;
const expira = Date.parse('2026-12-15T12:00:00.000Z');
const base = {
  conta: { clinica:'ficticia-a', cobranca:'pay_ficticio', status:'PENDING' },
  expira, agora:expira - 48*H, avisoAntecedenciaMs:48*H, prazoAposEntregaMs:24*H,
};
const com = (ajustes) => avaliarPendencia({ ...base, ...ajustes });
const aviso = com({});
assert.equal(aviso.acao,'enfileirar-aviso');
assert.equal(com({}).chave, aviso.chave);
assert.notEqual(com({conta:{...base.conta, clinica:'ficticia-b'}}).chave, aviso.chave);
assert.equal(com({agora:base.agora - 1}).acao,'aguardar');
assert.equal(com({prazoAposEntregaMs:49*H}).acao,'conferir-configuracao');
assert.equal(com({aviso:{chave:aviso.chave,estado:'enfileirado'}}).acao,'aguardar-recibo');
assert.equal(com({aviso:{chave:aviso.chave,estado:'enviado'},agora:expira}).acao,'revisar-sem-corte');
assert.equal(com({aviso:{chave:aviso.chave,estado:'falhou'},agora:expira}).acao,'revisar-sem-corte');
assert.equal(com({agora:expira}).acao,'revisar-sem-corte');
assert.equal(com({conta:{...base.conta,status:'RECEIVED'},agora:expira}).acao,'nenhuma');
const atrasada = { ...base.conta, status:'OVERDUE' };
const entregue = { chave:aviso.chave, estado:'entregue', entregaEm:expira-24*H };
assert.equal(com({conta:atrasada,aviso:entregue,agora:expira-1}).acao,'aguardar');
assert.equal(com({conta:atrasada,aviso:entregue,agora:expira}).acao,'cumpre-requisitos-de-aviso');
assert.equal(com({conta:atrasada,aviso:{...entregue,entregaEm:expira-24*H+1},agora:expira}).acao,'revisar-sem-corte');
assert.equal(com({conta:atrasada,aviso:{...entregue,chave:'outra'},agora:expira}).acao,'revisar-sem-corte');
assert.equal(com({conta:atrasada,aviso:{...entregue,entregaEm:expira+1},agora:expira}).acao,'revisar-sem-corte');
console.log(new Date().toISOString(), 'OS010 AVISO SIMULADO: chave estável, recibo real exigido, prazo configurável, falha não classificada como aviso, pagamento evita aviso.');
