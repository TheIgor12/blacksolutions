import assert from 'node:assert/strict';
import {empacotar,separar} from '../registro-facial/arquivo.mjs';
import {handler as direto} from '../supabase/functions/bf-registro-facial/handler.mjs';
import {handler as celular} from '../supabase/functions/bf-registro-facial-par/handler.mjs';
// Cabeçalho JPEG reduzido de teste; não representa uma foto de paciente.
const jpg=new Uint8Array([255,216,255,224,0,12,74,70,73,70,0,0,0,0,0,0,255,192,0,8,8,2,208,2,208,1,255,218,0,4,0,0,0,255,217]);
const ordem=[4,3,2,5,6,9,10],atuais=ordem.map(indice=>({indice,bruto:indice===9?1:0,manual:indice===9,guinada:indice===9?null:0,inclinacao:indice===9?null:0,rolagem:indice===9?null:0}));
const fotos=n=>Array.from({length:n},()=>new Blob([jpg],{type:'image/jpeg'}));
const juntar=async(x,m)=>new Uint8Array(await (await empacotar(x,m)).arrayBuffer());
const bytes=await juntar(fotos(7),atuais);
const s=separar(bytes);
assert.equal(s.protocolo,5);assert.equal(s.total,7);assert.equal(s.filter(Boolean).length,7);
assert.deepEqual(s.medidas[9],[null,null,null]);assert.equal(s.medidas[7],null);assert.equal(s[0],undefined);
assert.deepEqual(s[3],jpg);
await assert.rejects(juntar(fotos(7),atuais.slice().reverse()));
await assert.rejects(juntar(fotos(7),atuais.map(m=>m.indice===9?{...m,inclinacao:0}:m)));
assert.throws(()=>{const b=bytes.slice();new DataView(b.buffer).setInt16(36+5*6,0);separar(b);});
assert.throws(()=>separar(bytes.slice(0,-1)));
assert.throws(()=>{const b=bytes.slice();b[35]|=1;separar(b);});
const bu=await juntar(fotos(11),Array.from({length:11},(_,indice)=>({indice,bruto:0,guinada:0,inclinacao:0,rolagem:0})));
assert.equal(separar(bu).total,11);
const ou=new Uint8Array(bu.length-66);ou.set(bu.slice(0,52));ou.set(bu.slice(118),52);ou[4]=3;
assert.equal(separar(ou).total,11);assert.equal(separar(ou).medidas,null);

const U=n=>n.toString(16).padStart(8,'0')+'-0000-4000-8000-000000000000';
const origin='https://homologacao.invalid',base='https://nuvem.invalid';
for(const [nome,h] of [['direto',direto],['QR',celular]]){
 const eventos=[];
 const reply=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
 const serve=h({origin,base,anon:'fake',secret:'fake',fetcher:async(url,o)=>{
  if(url.endsWith('/auth/v1/user'))return reply({id:U(4)});
  if(url.endsWith('/bf_rf_par_operar')){
   const v=JSON.parse(o.body);return v.op==='conferir'?reply({clinica:U(1),ficha:U(2),operador:U(4),paciente:'teste'}):reply({});
  }
  if(url.endsWith('/bf_rf_operar')){
   const v=JSON.parse(o.body);eventos.push(v);
   assert.equal(v.c,U(1));assert.equal(v.p,U(2));assert.equal(v.r,'teste');
   return reply(v.op==='reservar'?{pronto:false}:{});
  }
  if(url.includes('/storage/v1/object/')){
   assert.match(url,new RegExp(U(1)+'/'+U(2)+'/'+U(3)));
   assert.deepEqual(o.body,bytes);return reply({});
  }
  throw Error('Rota inesperada');
 }});
 const comum={origin,'content-type':'application/octet-stream'};
 const headers=nome==='direto'?{...comum,authorization:'Bearer ficticio','x-bf-acao':'gravar','x-bf-clinica':U(1),'x-bf-ficha':U(2),'x-bf-paciente':'teste','x-bf-registro':U(3),'x-bf-consentimento':'rf-v1'}:{...comum,'x-bf-par-acao':'gravar','x-bf-par-ticket':U(5),'x-bf-par-registro':U(3)};
 const res=await serve(new Request(origin+'/registro',{method:'POST',headers,body:bytes}));
 assert.equal(res.status,201,await res.text());
 assert.deepEqual(eventos.map(x=>x.op),['autorizar','reservar','enviar','confirmar']);
 assert.deepEqual(eventos.at(-1).medidas,s.medidas);
}
console.log('Protocolo 5, 7 fotos e uma leitura manual; formatos antigos 3/4 intactos; gravações direta e QR simuladas.');
