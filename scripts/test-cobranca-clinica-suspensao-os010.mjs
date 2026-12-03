import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const s=readFileSync(new URL('../supabase/functions/_shared/bf-cobranca-clinica.ts',import.meta.url),'utf8');
const { aplicarCicloClinico }=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(s)).toString('base64'));

const id='11111111-1111-4111-8111-111111111111';
const hoje=new Date().toISOString().slice(0,10);
const pagamento={status:'RECEIVED',dueDate:hoje};
function qa(segmento, ativa, suspenderNaEscrita=false){
 const linha={id,segmento,ativa,plano:'teste',valido_ate:hoje};
 const escritas=[];
 const db={from(t){
  assert.equal(t,'clinicas');
  let update,dados,filtros=[];
  const cmd={select:()=>cmd,eq:(k,v)=>{filtros.push([k,v]);return cmd;},is:(k,v)=>{filtros.push([k,v]);return cmd;},
   update:x=>{update=true;dados=x;return cmd;},maybeSingle:async()=>({data:{...linha},error:null}),
   then:async(r)=>{assert.equal(update,true);
    if(suspenderNaEscrita)linha.ativa=false;
    assert(filtros.some(([k,v])=>k==='ativa'&&v===true), 'escrita precisa conferir suspensão atomicamente');
    assert.equal(Object.hasOwn(dados,'ativa'),false);
    if(!filtros.every(([k,v])=>linha[k]===v))return r({data:[],error:null});
    Object.assign(linha,dados);escritas.push(dados);return r({data:[{id}],error:null});
   }};
  return cmd;
 }};
 return {db,linha,escritas};
}
for(const seg of ['biomedicina','odontologia']){
 const f=qa(seg,true);
 const fim=await aplicarCicloClinico(f.db,id,seg,pagamento);
 assert(fim>hoje);assert.equal(f.linha.plano,seg);
 assert.equal(await aplicarCicloClinico(f.db,id,seg,pagamento),fim);
 assert.equal(f.escritas.length,1);
 const desab=qa(seg,false);
 assert.equal(await aplicarCicloClinico(desab.db,id,seg,pagamento),null);
 assert.equal(desab.escritas.length,0);
 assert.deepEqual([desab.linha.ativa,desab.linha.plano,desab.linha.valido_ate],[false,'teste',hoje]);
 const corrida=qa(seg,true,true);
 assert.equal(await aplicarCicloClinico(corrida.db,id,seg,pagamento),null);
 assert.equal(corrida.escritas.length,0);
 assert.deepEqual([corrida.linha.ativa,corrida.linha.plano,corrida.linha.valido_ate],[false,'teste',hoje]);
}
console.log('PASS: ciclo clínico válido uma vez; suspensão anterior ou concorrente prevalece (dois módulos).');
