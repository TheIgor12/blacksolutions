import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {chmod,mkdtemp,readdir,stat,open,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {execFileSync} from 'node:child_process';
import {criarExportacaoFluxo} from './lib-exportacao-fluxo-os010.mjs';

const MIB=1024*1024, B=256*1024;
const ids=[1,2,3,4,5,6].map(n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12));
const [A,OUTRA,U,V,S,T]=ids;
const key='Bearer sessao-fixture-clinica-principal', outra='Bearer sessao-fixture-clinica-vizinha';
const d=await mkdtemp(join(tmpdir(),'bf-fluxo-os010-'));await chmod(d,0o700);
const mark='FICHA_SINTETICA_NAO_E_PACIENTE_28_SEGMENTOS';
const faixa=await mkdtemp(join(d,'cofre-'));
const grande=join(d,'arquivo-grande-fixture.bin'), pequeno=join(d,'arquivo-pequeno-fixture.bin');
const output=join(d,'recebido-fixture.zip');
const tam=391*MIB;
let totalReads=0, track=[];
const hh=()=>createHash('sha256');
const h=async path=>{const hash=hh();let bytes=0;for await(const b of createReadStream(path,{highWaterMark:B})){hash.update(b);bytes+=b.length}
 return {bytes,sha256:hash.digest('hex')}};
let app,server;
const local=async()=>{const list=await readdir(faixa);assert.equal(list.length,1);return join(faixa,list[0])};
const files=async()=>readdir(await local());
let deniedAudit=false, mode='pequeno', status='ativa', sessao=true, time=Date.parse('2026-12-03T03:02:00Z');
let largeInfo,smallInfo;
async function* gerar(){
 const block=Buffer.alloc(B,0x4a);block.write(mark,64,'utf8');
 for(let n=0;n<tam/B;n++){block.writeUInt32BE(n);yield Buffer.from(block)}
}
try{
 await pipeline(gerar(),createWriteStream(grande,{flags:'wx',mode:0o600,highWaterMark:B}));
 await writeFile(pequeno,Buffer.from(mark),{mode:0o600,flag:'wx'});
 largeInfo=await h(grande);smallInfo=await h(pequeno);
 const data=[{clinica_id:A,id:'001',excluido:false,dados:{nome:mark}},{clinica_id:A,id:'002',excluido:false,dados:{nome:'OUTRA FICHA FICTICIA'}}];
 app=await criarExportacaoFluxo({
  diretorioIsolado:faixa,catalogo:['pacientes','termos'],clock:()=>time,maxBytes:512*MIB,
  verificarSessao:async token=>token===key&&sessao?{id:U,sessao:S}:token===outra?{id:V,sessao:T}:null,
  consultarAcesso:async e=>(e.clinica===A&&e.usuario===U)?{...e,papel:'admin',estado:status}:
    (e.clinica===OUTRA&&e.usuario===V)?{...e,papel:'admin',estado:'bloqueada_por_inadimplencia'}:null,
  lerSnapshot:async({clinica})=>{
   assert.equal(clinica,A);
   const manifest=mode==='grande'?largeInfo:smallInfo;
   return {clinica,consistente:true,corte:new Date(time).toISOString(),totalArquivos:1,
    conjuntos:[{nome:'pacientes',total:2,completo:true,async *abrir(){yield* data}},{nome:'termos',total:0,completo:true,async *abrir(){}}],
    arquivos:[{clinica_id:A,ref:'arquivo-sintetico',exportavel:true,...manifest,...(mode==='alterado'?{sha256:'0'.repeat(64)}:mode==='excedente'?{bytes:513*MIB}:{})}]};
  },
  lerArquivo:async(e,_snap,arq,opts)=>{
   totalReads++;assert.equal(e.clinica,A);assert.equal(arq.clinica_id,A);assert.equal(arq.bytes,opts.maxBytes);
   assert.equal(opts.chunkBytes,B);
   return createReadStream(mode==='grande'?grande:pequeno,{highWaterMark:opts.chunkBytes,signal:opts.signal});
  },
  auditarConsumo:async e=>{if(deniedAudit)return false;track.push(e);return true},
 });
 server=createServer((req,res)=>{
  const abort=new AbortController();
  res.on('close',()=>{if(!res.writableFinished)abort.abort()});
  const request=new Request('http://127.0.0.1/exportar',{method:req.method,headers:req.headers,signal:abort.signal,
   ...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
  app.handle(request).then(async (response)=>{
   res.writeHead(response.status,Object.fromEntries(response.headers));
   if(!response.body){res.end();return}
   await pipeline(Readable.fromWeb(response.body),res,{signal:abort.signal});
  }).catch(()=>res.destroy());
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const post=(acao,codigo,token=key,clinica=A)=>fetch(base+'/exportar',{method:'POST',
  headers:{authorization:token,'content-type':'application/json'},body:JSON.stringify({acao,clinica,codigo})});
 assert.equal((await fetch(base+'/exportar')).status,405);
 assert.equal((await post('gerar')).status,403);assert.equal(totalReads,0);
 status='suspensao_seguranca';assert.equal((await post('gerar')).status,403);
 status='bloqueada_por_inadimplencia';
 assert.equal((await post('gerar',undefined,outra)).status,403);
 assert.equal((await post('gerar',undefined,'' )).status,401);
 mode='excedente';assert.equal((await post('gerar')).status,413);assert.equal(totalReads,0);assert.deepEqual(await files(),[]);
 mode='alterado';assert.equal((await post('gerar')).status,503);assert.deepEqual(await files(),[]);
 mode='grande';
 const t0=performance.now(), gen=await post('gerar');
 assert.equal(gen.status,201,gen.status===201?'':await gen.text());
 const g=await gen.json(), names=await files();
 assert.equal(names.length,1);assert.match(names[0],/^[a-f0-9]{40}\.cif$/);
 const cif=join(await local(),names[0]), cifN=(await stat(cif)).size;
 assert.ok(cifN>g.bytes);assert.match(gen.headers.get('cache-control'),/private, no-store/);assert.equal(gen.headers.get('location'),null);
 if(process.platform!=='win32')assert.equal((await stat(cif)).mode&0o777,0o600);
 const fd=await open(cif,'r'), initial=Buffer.alloc(512*1024);try{await fd.read(initial)}finally{await fd.close()}
 assert.notEqual(initial.indexOf(Buffer.from('BFZS2')), -1);
 assert.equal(initial.includes(mark),false);
 assert.equal(initial.includes(Buffer.from('504b0304','hex')),false);
 assert.equal((await post('baixar',g.codigo,outra,OUTRA)).status,404);
 assert.equal((await post('baixar',g.codigo,outra,A)).status,403);
 const races=await Promise.all([post('baixar',g.codigo),post('baixar',g.codigo)]);
 assert.deepEqual(races.map(r=>r.status).sort(),[200,404]);
 const received=races.find(r=>r.ok);
 assert.equal(received.headers.get('content-type'),'application/zip');
 assert.equal(received.headers.get('content-length'),String(g.bytes));
 assert.equal(received.headers.get('x-archive-sha256'),g.sha256);
 assert.match(received.headers.get('cache-control'),/private, no-store/);
 const streamSum=hh(); let bytes=0;
 await pipeline(Readable.fromWeb(received.body),(async function* (input){
  for await(const chunk of input){streamSum.update(chunk);bytes+=chunk.length;yield chunk}
 }),createWriteStream(output,{flags:'wx',mode:0o600,highWaterMark:B}));
 assert.equal(bytes,g.bytes);assert.equal(streamSum.digest('hex'),g.sha256);
 assert.equal(track.length,1);assert.equal(track[0].linhas,2);assert.equal(track[0].anexos,1);
 assert.equal(await (await post('baixar',g.codigo)).status,404);
 assert.deepEqual(await files(),[]);
 const verified=JSON.parse(execFileSync('python3',['-c',
  'import hashlib,json,sys,zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z:\n m=json.loads(z.read("manifesto.json"))\n assert m["formato"]=="blackflow-portabilidade-os010-v2"\n assert len(m["conjuntos"])==2 and len(m["anexos"])==1\n assert set(z.namelist())=={"anexos/00001.bin","dados/pacientes.ndjson","dados/termos.ndjson","manifesto.json"}\n for e in m["conjuntos"]+m["anexos"]:\n  s=hashlib.sha256(); n=0\n  with z.open(e["arquivo"]) as f:\n   for b in iter(lambda:f.read(262144),b""):\n    s.update(b); n+=len(b)\n  assert n==e["bytes"] and s.hexdigest()==e["sha256"]\n assert len(z.read("dados/pacientes.ndjson").splitlines())==2\n print(json.dumps(m["anexos"][0]))',
 output],{encoding:'utf8'}));
 assert.equal(verified.bytes,tam);assert.equal(verified.sha256,largeInfo.sha256);
 const elapsed=((performance.now()-t0)/1000).toFixed(2), maxRSSMiB=(process.resourceUsage().maxRSS/1024).toFixed(1);
 assert.ok(Number(maxRSSMiB)<180,'Pico de RSS incompatível com orçamento de fluxo: '+maxRSSMiB);
 console.log('PASS HTTP/ZIP: mídia='+tam+' bytes; ZIP='+g.bytes+' bytes; cofre GCM='+cifN+' bytes; SHA-256 mídia='+verified.sha256+'; SHA-256 ZIP='+g.sha256+'; RSS máx. Node='+maxRSSMiB+' MiB; '+elapsed+'s');
 mode='pequeno';
 const ticket=async()=>{const r=await post('gerar');assert.equal(r.status,201);return (await r.json()).codigo};
 let t=await ticket();
 const cipher=join(await local(),(await files())[0]); const handle=await open(cipher,'r+');
 try{const x=Buffer.alloc(1);await handle.read(x,0,1,128);x[0]^=0xff;await handle.write(x,0,1,128)}finally{await handle.close()}
 assert.equal((await post('baixar',t)).status,503); assert.equal(track.length,1);assert.deepEqual(await files(),[]);
 deniedAudit=true;t=await ticket();assert.equal((await post('baixar',t)).status,503);assert.deepEqual(await files(),[]);deniedAudit=false;
 t=await ticket();time+=600000;await app.purge();assert.deepEqual(await files(),[]);assert.equal((await post('baixar',t)).status,404);
 t=await ticket();status='ativa';assert.equal((await post('baixar',t)).status,403);status='bloqueada_por_inadimplencia';
 sessao=false;assert.equal((await post('baixar',t)).status,401);sessao=true;time+=600000;await app.purge();assert.deepEqual(await files(),[]);
 assert.equal(track.length,1);
 mode='grande';t=await ticket();
 const aborted=await post('baixar',t);assert.equal(aborted.status,200);
 const rd=aborted.body.getReader();assert.ok((await rd.read()).value.byteLength>0);
 assert.equal((await post('gerar')).status,429);
 await rd.cancel();
 for(let i=0;i<120&&(await files()).length;i++)await new Promise(r=>setTimeout(r,10));
 assert.deepEqual(await files(),[]);assert.equal((await post('baixar',t)).status,404);assert.equal(track.length,2);
 console.log('PASS cancelamento de transferência grande: arquivo cifrado apagado e bilhete sem replay.');
 console.log('PASS recusa: tenant/estado/sessão, colisão de download, adulteração de bloco, trilha obrigatória, expiração e limpeza.');
}finally{
 if(server){server.closeAllConnections();await new Promise(ok=>server.close(ok))}
 if(app)await app.close();
 await rm(d,{recursive:true,force:true});
}
