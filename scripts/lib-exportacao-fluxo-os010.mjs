/* Candidato OS010 de ZIP32 em fluxo. Sem rotas ou adaptadores de produção. */
import {createHash,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {chmod,mkdtemp,rm,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {crc32} from 'node:zlib';

const MiB=1024*1024, BLOCK=256*1024, MAX_ZIP=2*1024*MiB, TTL=600000;
const MAGIC=Buffer.from('BFZS2\0'), SHA=/^[a-f0-9]{64}$/, PATH=/^[a-z0-9_/.-]{1,100}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const LIMIT=()=>{const e=new Error('limite');e.code='BF_LIMIT';throw e};
const assert=v=>{if(!v)throw new Error('integridade')};
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=()=>createHash('sha256');
const json=o=>Buffer.from(JSON.stringify(o));
const headers={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const stamp=n=>String(n).padStart(5,'0');
async function boundedBody(req){
 const rd=req.body?.getReader();if(!rd)return null;
 const parts=[];let size=0;
 try{for(;;){const {value,done}=await rd.read();if(done)break;
  size+=value.length;if(size>4096){await rd.cancel();return null}parts.push(value)}
  const d=JSON.parse(Buffer.concat(parts).toString('utf8'));return d&&typeof d==='object'&&!Array.isArray(d)?d:null;
 }catch{return null}finally{rd.releaseLock()}
}
const ctrl=(signal)=>{if(signal?.aborted)throw new Error('cancelado')};

async function* makeZip(entries,manifesto,limit,signal){
 let offset=0;const cd=[];
 const counted=b=>{offset+=b.length;if(offset>limit)LIMIT();return b};
 async function* item(e){
  ctrl(signal);
  assert(PATH.test(e.path)&&!e.path.includes('..')&&cd.length<65535);
  const path=Buffer.from(e.path), start=offset, hd=Buffer.alloc(30);
  hd.writeUInt32LE(0x04034b50,0);hd.writeUInt16LE(20,4);hd.writeUInt16LE(8,6);hd.writeUInt16LE(0x21,12);hd.writeUInt16LE(path.length,26);
  yield counted(hd);yield counted(path);
  const md=digest();let crc=0,size=0;
  for await(const p of e.stream()){
   ctrl(signal);assert(p instanceof Uint8Array&&p.length<=MiB+1);
   if(!p.length)continue;
   size+=p.length;
   if(e.bytes!==undefined)assert(size<=e.bytes);
   md.update(p);crc=crc32(p,crc);yield counted(p);
  }
  const sha256=md.digest('hex');
  if(e.bytes!==undefined)assert(size===e.bytes&&sha256===e.sha256);
  e.done({sha256,bytes:size,arquivo:e.path});
  const dd=Buffer.alloc(16);dd.writeUInt32LE(0x08074b50,0);dd.writeUInt32LE(crc,4);dd.writeUInt32LE(size,8);dd.writeUInt32LE(size,12);yield counted(dd);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);
  c.writeUInt16LE(8,8);c.writeUInt16LE(0x21,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(size,20);c.writeUInt32LE(size,24);
  c.writeUInt16LE(path.length,28);c.writeUInt32LE(start,42);cd.push([c,path]);
 }
 for(const e of entries)yield* item(e);
 const m=json(manifesto);if(m.length>8*MiB)LIMIT();
 yield* item({path:'manifesto.json',async *stream(){for(let i=0;i<m.length;i+=BLOCK)yield m.subarray(i,i+BLOCK)},done(){}});
 const start=offset;for(const [c,p] of cd){yield counted(c);yield counted(p)}
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(cd.length,8);end.writeUInt16LE(cd.length,10);
 end.writeUInt32LE(offset-start,12);end.writeUInt32LE(start,16);yield counted(end);
}

function pack(s,e,catalogo,lerArquivo,maxBytes,signal){
 assert(s?.clinica===e.clinica&&s.consistente===true&&typeof s.corte==='string'&&!Number.isNaN(Date.parse(s.corte))&&
   Array.isArray(s.conjuntos)&&s.conjuntos.length===catalogo.size&&Array.isArray(s.arquivos)&&s.arquivos.length===s.totalArquivos);
 if(s.arquivos.length>10000)LIMIT();
 const manifesto={formato:'blackflow-portabilidade-os010-v2',clinica:e.clinica,corte:new Date(s.corte).toISOString(),conjuntos:[],anexos:[]};
 const entries=[], names=new Set(), refs=new Set();let total=0,declaredBytes=0;
 for(const c of s.conjuntos){
  assert(c&&catalogo.has(c.nome)&&!names.has(c.nome)&&typeof c.abrir==='function'&&c.completo===true&&Number.isSafeInteger(c.total)&&c.total>=0);
  names.add(c.nome);total+=c.total;if(total>100000)LIMIT();
  entries.push({path:'dados/'+c.nome+'.ndjson',async *stream(){
   let count=0,last='';
   for await(const r of c.abrir()){
    assert(r&&r.clinica_id===e.clinica&&r.excluido===false&&typeof r.id==='string'&&r.id.length<=256&&r.id>last&&Object.hasOwn(r,'dados')&&r.dados!==undefined);
    last=r.id;assert(++count<=c.total);
    const b=Buffer.from(JSON.stringify({id:r.id,dados:r.dados})+'\n');if(b.length>MiB)LIMIT();
    yield b;
   }
   assert(count===c.total);
  },done:r=>manifesto.conjuntos.push({nome:c.nome,total:c.total,...r})});
 }
 for(const a of s.arquivos){
  assert(a&&a.clinica_id===e.clinica&&typeof a.ref==='string'&&a.ref.length>0&&a.ref.length<=256&&
    !refs.has(a.ref)&&Number.isSafeInteger(a.bytes)&&a.bytes>=0&&typeof a.sha256==='string'&&SHA.test(a.sha256)&&a.exportavel===true);
  refs.add(a.ref);declaredBytes+=a.bytes;if(declaredBytes>maxBytes)LIMIT();
  entries.push({path:'anexos/'+stamp(refs.size)+'.bin',bytes:a.bytes,sha256:a.sha256,async *stream(){
   for await(const b of await lerArquivo(e,s,a,{maxBytes:a.bytes,chunkBytes:BLOCK,signal})){
    assert(b instanceof Uint8Array&&b.length<=BLOCK);yield b;
   }
  },done:r=>manifesto.anexos.push({ref:a.ref,...r})});
 }
 return {stream:makeZip(entries,manifesto,maxBytes,signal),linhas:total,anexos:refs.size};
}

function aad(id,scope,index,n){
 return Buffer.from(JSON.stringify([id,scope.clinica,scope.usuario,scope.sessao,index,n]));
}
async function* segmentar(input,size,signal){
 let buf=Buffer.allocUnsafe(size),i=0;
 for await(const raw of input){
  ctrl(signal);const b=Buffer.isBuffer(raw)?raw:Buffer.from(raw);
  for(let p=0;p<b.length;){const n=Math.min(b.length-p,size-i);b.copy(buf,i,p,p+n);p+=n;i+=n;
   if(i===size){yield buf;buf=Buffer.allocUnsafe(size);i=0}}
 }
 if(i)yield buf.subarray(0,i);
}
async function* cifrar(input,key,id,scope,meta,signal){
 yield MAGIC;
 let i=0;
 for await(const plain of segmentar(input,BLOCK,signal)){
  const n=plain.length,iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad(id,scope,i++,n));
  const enc=cipher.update(plain);cipher.final();const prefix=Buffer.alloc(32);
  prefix.writeUInt32LE(n);iv.copy(prefix,4);cipher.getAuthTag().copy(prefix,16);
  meta.sha.update(plain);meta.bytes+=n;
  yield prefix;yield enc;
 }
}
async function* decrypt(stream,key,row,signal){
 let look=Buffer.alloc(0),i=0,start=false,n=0;const sum=digest();
 for await(const b of stream){
  ctrl(signal);look=look.length?Buffer.concat([look,b]):b;
  if(!start){if(look.length<MAGIC.length)continue;assert(look.subarray(0,MAGIC.length).equals(MAGIC));look=look.subarray(MAGIC.length);start=true}
  while(look.length>=32){
   const z=look.readUInt32LE(0);assert(z>0&&z<=BLOCK);
   if(look.length<32+z)break;
   const dec=createDecipheriv('aes-256-gcm',key,look.subarray(4,16));dec.setAuthTag(look.subarray(16,32));dec.setAAD(aad(row.id,row,i++,z));
   // Não expõe bytes do bloco antes da autenticação GCM.
   const p=dec.update(look.subarray(32,32+z));dec.final();look=look.subarray(32+z);
   n+=p.length;assert(n<=row.bytes);sum.update(p);yield p;
  }
 }
 assert(start&&!look.length&&n===row.bytes&&sum.digest('hex')===row.sha256);
}

/**
 * Candidato Node, armazenamento local descartável. Use somente diretório
 * privado dedicado e fixtures. Adaptadores de autorização/inventário/trilha
 * de produção precisam de revisão e atestado separado.
 */
export async function criarExportacaoFluxo({
 diretorioIsolado,catalogo,verificarSessao,consultarAcesso,lerSnapshot,lerArquivo,auditarConsumo,
 maxBytes=MAX_ZIP,clock=Date.now,
}){
 assert(Array.isArray(catalogo)&&catalogo.length>0&&catalogo.length<=256&&
   catalogo.every(n=>/^[a-z][a-z0-9_]{0,47}$/.test(n))&&new Set(catalogo).size===catalogo.length&&
   Number.isSafeInteger(maxBytes)&&maxBytes>=MiB&&maxBytes<=MAX_ZIP);
 const root=await mkdtemp(join(diretorioIsolado,'bf-exp-fluxo-'));await chmod(root,0o700);
 const key=randomBytes(32), grants=new Map(), jobs=new Set(), downloads=new Map(), local=new Set(catalogo);
 const clear=async r=>{await unlink(r.path).catch(err=>{if(err.code!=='ENOENT')throw err})};
 const purge=async()=>{for(const [k,r] of grants)if(r.expira<=clock()&&!r.usando){grants.delete(k);await clear(r)}};
 const timer=setInterval(()=>void purge().catch(()=>{}),30000);timer.unref();
 const acl=async e=>{const a=await consultarAcesso(e);return a?.clinica===e.clinica&&a?.usuario===e.usuario&&a?.papel==='admin'&&a?.estado==='bloqueada_por_inadimplencia'};
 const same=(u,e)=>u?.id===e.usuario&&u?.sessao===e.sessao;
 const download=(r,signal)=>decrypt(createReadStream(r.path,{highWaterMark:BLOCK}),key,r,signal);
 const handle=async req=>{
  if(req.method!=='POST')return reply(405,{erro:'Método não permitido.'});
  const auth=req.headers.get('authorization');
  if(!auth||!/^Bearer [A-Za-z0-9_.-]{20,4096}$/.test(auth))return reply(401,{erro:'Sessão inválida.'});
  const x=await boundedBody(req);
  if(!x||typeof x.clinica!=='string'||!UUID.test(x.clinica)||!['gerar','baixar'].includes(x.acao)||
    (x.acao==='baixar'&&(typeof x.codigo!=='string'||!SHA.test(x.codigo))))return reply(400,{erro:'Solicitação inválida.'});
  const signal=req.signal;
  try{
   await purge();
   const u=await verificarSessao(auth);
   if(!u||typeof u.id!=='string'||!UUID.test(u.id)||typeof u.sessao!=='string'||!UUID.test(u.sessao))return reply(401,{erro:'Sessão inválida.'});
   const e=Object.freeze({clinica:x.clinica,usuario:u.id,sessao:u.sessao});
   if(!await acl(e))return reply(403,{erro:'Exportação não autorizada.'});
   if(x.acao==='gerar'){
    if(jobs.size+grants.size+downloads.size>=2||jobs.has(e.clinica)||downloads.has(e.clinica)||[...grants.values()].some(g=>g.clinica===e.clinica))return reply(429,{erro:'Há outra exportação em andamento.'});
    jobs.add(e.clinica);
    const id=randomBytes(20).toString('hex'),path=join(root,id+'.cif');
    let salvo=false;
    try{
     const s=await lerSnapshot(e,{limiteBytes:maxBytes,signal});
     if(s?.limiteExcedido===true)LIMIT();
     const p=pack(s,e,local,lerArquivo,maxBytes,signal);
     const meta={sha:digest(),bytes:0};
     await pipeline(cifrar(p.stream,key,id,e,meta,signal),createWriteStream(path,{flags:'wx',mode:0o600,highWaterMark:BLOCK}),{signal});
     const r={...e,id,path,bytes:meta.bytes,sha256:meta.sha.digest('hex'),linhas:p.linhas,anexos:p.anexos,expira:clock()+TTL,usando:false};
     if(!same(await verificarSessao(auth),e))return reply(401,{erro:'Sessão inválida.'});
     if(!await acl(e))return reply(403,{erro:'Exportação não autorizada.'});
     const codigo=randomBytes(32).toString('hex');grants.set(hash(codigo),r);salvo=true;
     return reply(201,{codigo,expiraEm:new Date(r.expira).toISOString(),sha256:r.sha256,bytes:r.bytes});
    }finally{jobs.delete(e.clinica);if(!salvo)await clear({path})}
   }
   const k=hash(x.codigo),r=grants.get(k);
   if(!r||r.usando||r.usuario!==e.usuario||r.sessao!==e.sessao||r.clinica!==e.clinica||r.expira<=clock())return reply(404,{erro:'Exportação indisponível, vencida ou utilizada.'});
   r.usando=true;
   let streaming=false;
   try {
    // Valida o ZIP cifrado inteiro uma vez sem manter qualquer byte no heap.
    for await(const _ of download(r,signal)){}
    if(r.expira<=clock())return reply(404,{erro:'Exportação expirada.'});
    if(!same(await verificarSessao(auth),e))return reply(401,{erro:'Sessão inválida.'});
    if(!await acl(e))return reply(403,{erro:'Exportação não autorizada.'});
    assert(await auditarConsumo({
     ...e,tipo:'exportacao_fluxo_inicio_entrega',codigoHash:k,sha256:r.sha256,bytes:r.bytes,
     linhas:r.linhas,anexos:r.anexos,expira:r.expira,
    })===true);
    if(!same(await verificarSessao(auth),e))return reply(401,{erro:'Sessão inválida.'});
    if(!await acl(e))return reply(403,{erro:'Exportação não autorizada.'});
    ctrl(signal);
    const cancel=new AbortController();
    const merged=AbortSignal.any([signal,cancel.signal]);
    const stream=Readable.from(download(r,merged),{highWaterMark:1});
    const maxDuration=setTimeout(()=>{cancel.abort();stream.destroy(new Error('tempo de entrega excedido'))},TTL);maxDuration.unref();
    downloads.set(e.clinica,{stream,cancel});
    const cleanup=async()=>{clearTimeout(maxDuration);downloads.delete(e.clinica);await clear(r)};
    stream.once('close',()=>void cleanup().catch(()=>{}));
    streaming=true;
    const body=Readable.toWeb(stream,{strategy:{highWaterMark:1}});
    return new Response(body,{status:200,headers:{...headers,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="blackflow-portabilidade.zip"','Content-Length':String(r.bytes),'X-Archive-Sha256':r.sha256}});
   }finally{grants.delete(k);if(!streaming)await clear(r)}
  }catch(e){return e?.code==='BF_LIMIT'?reply(413,{erro:'Exportação acima do limite, sem arquivo parcial.'}):reply(503,{erro:'Não foi possível preparar ou registrar a exportação.'})}
 };
 return {handle,purge,async close(){clearInterval(timer);for(const s of downloads.values()){s.cancel.abort();s.stream.destroy()}key.fill(0);grants.clear();await rm(root,{recursive:true,force:true})}};
}
