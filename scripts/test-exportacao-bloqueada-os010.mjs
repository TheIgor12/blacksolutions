import assert from 'node:assert/strict';
import { criarExportadorDeRegistros } from './lib-exportacao-bloqueada-os010.mjs';
const clinica='11111111-1111-4111-8111-111111111111';
const outra='22222222-2222-4222-8222-222222222222';
const usuario='33333333-3333-4333-8333-333333333333';
const token='Bearer token-ficticio-para-o-ensaio';
const ficticio={clinica_id:clinica,excluido:false,id:'synthetic-a',colecao:'pacientes',dados:{nome:'Pessoa Fictícia A'}};
const call = async (opts={}) => {
 let autent=0, acesso=0, leituras=0;
 const trilha=[];
 const handle=criarExportadorDeRegistros({
   verificarSessao: async (auth)=>{
     autent++;
     if(auth !== token || opts.invalida || (opts.retirarSessao && autent>1)) return null;
     return {id:usuario};
   },
   consultarAcesso: async (q)=>{
     acesso++;
     if(q.clinica !== clinica || (opts.revogar && acesso>1)) return null;
     return {...q,papel:opts.papel||'admin',estado:opts.estado||'bloqueada_por_inadimplencia'};
   },
   lerSnapshot: async (q, limite)=>{
     leituras++;
     assert.deepEqual(q,{clinica,usuario});
     assert.equal(Object.isFrozen(q),true);
     assert.equal(limite,5001);
     return {linhas:opts.rows||[ficticio],limiteExcedido:opts.limiteExcedido};
   },
   auditarEntrega: async (evento)=>{trilha.push(evento);return !opts.falhaTrilha;},
 });
 const req=new Request('http://fixture.invalid/',{method:'POST',
   ...(opts.semToken?{}:{headers:{authorization:token}}),
   body:JSON.stringify({clinica:opts.clinica||clinica}),
 });
 const res=await handle(req);
 return {status:res.status,headers:res.headers,body:await res.json(),acesso,leituras,trilha};
};
const ok=await call();
assert.equal(ok.status,200);
assert.match(ok.headers.get('content-disposition'),/attachment.*parcial/);
assert.match(ok.headers.get('cache-control'),/no-store/);
assert.equal(ok.body.completo,false);
assert.deepEqual(ok.body.registros,[{id:ficticio.id,colecao:ficticio.colecao,dados:ficticio.dados}]);
assert.deepEqual(ok.trilha,[{clinica,usuario,tipo:'exportacao_estruturada_parcial',total:1}]);
assert.equal(ok.acesso,2);
for(const [opts,status] of [
  [{semToken:true},401], [{invalida:true},401], [{papel:'recepcao'},403],
  [{clinica:outra},403], [{estado:'suspensao_seguranca'},403], [{estado:'ativa'},403],
]) {
 const denied = await call(opts);
 assert.equal(denied.status,status);
 assert.equal(denied.leituras,0);
 assert.equal(denied.trilha.length,0);
 assert.equal('registros' in denied.body,false);
}
for(const [opts,status] of [
  [{revogar:true},403], [{retirarSessao:true},401], [{falhaTrilha:true},503],
  [{rows:[ficticio,{...ficticio,clinica_id:outra}]},503],
  [{rows:[{...ficticio,excluido:true}]},503], [{limiteExcedido:true},413],
  [{rows:[{...ficticio,dados:{v:'a'.repeat(6*1024*1024)}}]},413],
]) {
 const denied = await call(opts);
 assert.equal(denied.status,status);
 assert.equal('registros' in denied.body,false);
}
console.log('OS010 exportação parcial simulada: admin da mesma clínica inadimplente; nega papel/conta indevida, sessão revogada, inconsistência, limite e falha de trilha. Não valida mídia ou produção.');
