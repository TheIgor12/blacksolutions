import assert from 'node:assert/strict';
import {deflateSync,crc32} from 'node:zlib';
import {photoHandler} from '../supabase/functions/bf-foto-clinica/handler.mjs';
import {verifyPng,maxFotoPixels} from '../supabase/functions/bf-foto-clinica/png.mjs';
import {readFileSync} from 'node:fs';
const magic=Buffer.from([137,80,78,71,13,10,26,10]);
function chunk(s,b){const a=Buffer.concat([Buffer.from(s),b]);const h=Buffer.alloc(4),c=Buffer.alloc(4);h.writeUInt32BE(b.length);c.writeUInt32BE(crc32(a));return Buffer.concat([h,a,c]);}
function png(w,h,meta=false){
 const hd=Buffer.alloc(13);hd.writeUInt32BE(w,0);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=2;
 return Buffer.concat([magic,chunk('IHDR',hd),...(meta?[chunk('tEXt',Buffer.from('Synthetic\0test'))]:[]),
  chunk('IDAT',deflateSync(Buffer.alloc((w*3+1)*h))),chunk('IEND',Buffer.alloc(0))]);
}
const base='https://example.test', anon='anon',secret='synthetic-secret',origin='https://blackflow.app.br';
const c='20000000-0000-0000-0000-000000000001',p='30000000-0000-0000-0000-000000000001',u='10000000-0000-0000-0000-000000000001';
const headers={'Origin':origin,'Authorization':'Bearer teste','Content-Type':'image/png','x-bf-clinica':c,'x-bf-ficha':p,'x-bf-paciente':'P1','x-bf-vista':'frontal','x-bf-expressao':'repouso','x-bf-fonte-sha':'b'.repeat(64)};
const foto=png(4032,3024);const calls=[];let allow=true,f,bytes;
const h=photoHandler({base,anon,secret,origin,fetcher:async(url,init)=>{
 calls.push(url);
 if(url.endsWith('/auth/v1/user'))return Response.json({id:u});
 if(url.endsWith('/bf_foto_clinica_pode_gravar')){assert.deepEqual(JSON.parse(init.body),{c,p,u,r:'P1'});return Response.json(allow);}
 if(url.includes('/storage/v1/object/bf-prontuarios/')){
  assert.match(url,new RegExp(c+'/'+p+'/foto-clinica/[a-f0-9-]+\\.png$'));
  assert.equal(init.headers['x-upsert'],'false');f=url.split('/').at(-1).split('.')[0];bytes=Buffer.from(init.body);return Response.json({});
 }
 if(url.endsWith('/bf_foto_clinica_registrada')){
  const b=JSON.parse(init.body);assert.equal(b.w,4032);assert.equal(b.a,3024);assert.equal(b.f,f);return Response.json(f);
 }
 throw Error(url);
}});
const send=(body,hs=headers)=>h(new Request(base,{method:'POST',headers:hs,body}));
assert.equal((await send(foto,{...headers,Origin:'https://other.test'})).status,403);assert.equal(calls.length,0);
allow=false;assert.equal((await send(foto)).status,403);assert.equal(calls.length,2);
allow=true;assert.equal((await send(png(80,50,true))).status,400);assert.equal(calls.length,4);
const r=await send(foto);assert.equal(r.status,201);assert.equal((await r.json()).id,f);
assert.deepEqual(bytes,foto);
assert.deepEqual(await verifyPng(foto),{w:4032,h:3024});
await assert.rejects(verifyPng(png(8193,2)));
await assert.rejects(verifyPng(png(6000,4001)));
assert.equal(maxFotoPixels,24000000);
assert.equal(readFileSync(new URL('../foto-clinica/api/png.mjs',import.meta.url),'utf8'),readFileSync(new URL('../supabase/functions/bf-foto-clinica/png.mjs',import.meta.url),'utf8'));
console.log('Foto clínica 4032×3024: arquivo preservado no Storage, metadados/conta incorreta bloqueados, vínculo conferido.');
