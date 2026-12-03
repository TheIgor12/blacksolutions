/* Exportação OS010 candidata. Não instalar sem adaptadores revisados. */
import { randomBytes, createHash } from 'node:crypto';

const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HEX=/^[0-9a-f]{64}$/;
const NAME=/^[a-z][a-z0-9_]{0,47}$/;
const AUTH=/^Bearer [A-Za-z0-9_.-]{20,4096}$/;
const TTL_MS=10*60*1000;
const MAX_ROWS=100000,MAX_FILES=10000,MAX_BYTES=64*1024*1024,MAX_INPUT=4096;
const headers={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const hash=x=>createHash('sha256').update(x).digest('hex');
const check=(v)=>{if(!v)throw new Error('integridade')};
const json=x=>Buffer.from(JSON.stringify(x));
const respond=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});

/* ZIP STORE determinístico, sem nomes oriundos de pacientes/caminhos de Storage.
   Hash SHA-256 fica no manifesto; CRC32 é exigido pelo formato ZIP. */
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0});
function crc32(b){let c=0xffffffff;for(const x of b)c=(c>>>8)^crcTable[(c^x)&255];return (c^0xffffffff)>>>0}
function zip(f){
 const out=[], central=[];let ofs=0, size=0;
 for(const [path,data] of f){
  const n=Buffer.from(path), m=Buffer.alloc(30), z=Buffer.alloc(46), crc=crc32(data), d=data.length;
  m.writeUInt32LE(0x04034b50,0);m.writeUInt16LE(20,4);m.writeUInt16LE(0x21,12);
  m.writeUInt32LE(crc,14);m.writeUInt32LE(d,18);m.writeUInt32LE(d,22);m.writeUInt16LE(n.length,26);
  z.writeUInt32LE(0x02014b50,0);z.writeUInt16LE(20,4);z.writeUInt16LE(20,6);z.writeUInt16LE(0x21,14);
  z.writeUInt32LE(crc,16);z.writeUInt32LE(d,20);z.writeUInt32LE(d,24);z.writeUInt16LE(n.length,28);z.writeUInt32LE(ofs,42);
  out.push(m,n,data);central.push(z,n);ofs+=m.length+n.length+d;size+=z.length+n.length;
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(f.length,8);end.writeUInt16LE(f.length,10);
 end.writeUInt32LE(size,12);end.writeUInt32LE(ofs,16);return Buffer.concat([...out,...central,end],ofs+size+22);
}

async function body(req){
 const len=req.headers.get('content-length');
 if(len&&Number(len)>MAX_INPUT)return null;
 const rd=req.body?.getReader();if(!rd)return null;
 try{
  let accum=0;const b=[];
  while(true){
   const {done,value}=await rd.read();if(done)break;
   accum+=value.length;if(accum>MAX_INPUT){await rd.cancel();return null}b.push(value);
  }
  const x=JSON.parse(Buffer.concat(b).toString('utf8'));
  return x&&typeof x==='object'&&!Array.isArray(x)?x:null;
 }catch{return null}finally{rd.releaseLock()}
}

async function montar(s,escopo,catalogo,lerArquivo,maxBytes){
 check(s&&s.clinica===escopo.clinica&&s.consistente===true&&typeof s.corte==='string'&&!Number.isNaN(Date.parse(s.corte)));
 const stamp=new Date(s.corte).toISOString();
 const cs=s.conjuntos,arqs=s.arquivos;
 check(Array.isArray(cs)&&cs.length===catalogo.size&&Array.isArray(arqs)&&arqs.length===s.totalArquivos&&arqs.length<=MAX_FILES);
 let total=0, enc=0; const entries=[],manifest={formato:'blackflow-portabilidade-os010-v1',clinica:escopo.clinica,corte:stamp,conjuntos:[],anexos:[]},it=new Set();
 const add=(path,b)=>{enc+=b.byteLength+76+Buffer.byteLength(path)*2;if(enc+22>maxBytes)throw new RangeError('limite');entries.push([path,b]);return hash(b)};
 for(const c of cs){
  check(c&&catalogo.has(c.nome)&&!it.has(c.nome)&&Array.isArray(c.linhas)&&c.linhas.length===c.total&&c.completo===true);
  it.add(c.nome);total+=c.total;if(total>MAX_ROWS)throw new RangeError('limite');
  const ids=new Set();
  for(const r of c.linhas){
   check(r&&r.clinica_id===escopo.clinica&&typeof r.id==='string'&&r.id.length>0&&r.id.length<=256&&
     !ids.has(r.id)&&Object.hasOwn(r,'dados')&&r.dados!==undefined&&r.excluido===false);
   ids.add(r.id);
  }
  const path='dados/'+c.nome+'.json';
  const bytes=json(c.linhas.map(({id,dados})=>({id,dados})));
  manifest.conjuntos.push({nome:c.nome,total:c.total,arquivo:path,bytes:bytes.length,sha256:add(path,bytes)});
 }
 const refs=new Set();
 for(const a of arqs){
  check(a&&a.clinica_id===escopo.clinica&&typeof a.ref==='string'&&a.ref.length>0&&a.ref.length<=256&&
    !refs.has(a.ref)&&Number.isSafeInteger(a.bytes)&&a.bytes>=0&&HEX.test(a.sha256)&&a.exportavel===true);
  refs.add(a.ref);
  if(enc+a.bytes+512>maxBytes)throw new RangeError('limite');
  const b=await lerArquivo(escopo,s,a,a.bytes);
  check(b instanceof Uint8Array&&b.byteLength===a.bytes&&hash(b)===a.sha256);
  const path='anexos/'+String(manifest.anexos.length+1).padStart(5,'0')+'.bin';
  const bytes=Buffer.from(b);
  manifest.anexos.push({ref:a.ref,arquivo:path,bytes:bytes.length,sha256:add(path,bytes)});
 }
 add('manifesto.json',json(manifest));
 return {bytes:zip(entries),linhas:total,anexos:arqs.length};
}

/**
 * Também não é endpoint direto. Adaptadores devem:
 *  - Auth validar usuário + sessão vigentes (não confiar em claims do cliente).
 *  - Consultar admin e motivo EXPLÍCITO de inadimplência da mesma clínica.
 *  - Ler todos os conjuntos aprovados/arquivos num único corte consistente,
 *    sem credenciais, sem caixas de terceiros, sem truncar páginas.
 *  - Guardar cifrado em área privada, nunca assinar URL; ticket só por hash,
 *    vinculado a clínica/usuário/sessão, purgado no prazo e após uso.
 *  - Em consumirComTrilha, validar vínculo e prazo e consumir + persistir a
 *    trilha em transação indivisível, sem devolver bytes em falha.
 */
export function criarExportacaoIntegral({catalogo,verificarSessao,consultarAcesso,lerSnapshot,lerArquivo,
 reservarPrivado,consumirComTrilha,clock=Date.now,limiteBytes=MAX_BYTES}){
 check(Array.isArray(catalogo)&&catalogo.length>0&&catalogo.every(k=>NAME.test(k))&&new Set(catalogo).size===catalogo.length&&
   Number.isSafeInteger(limiteBytes)&&limiteBytes>0&&limiteBytes<=MAX_BYTES);
 const conjunto=new Set(catalogo);
 const acl=async e=>{
  const a=await consultarAcesso(e);
  return a?.clinica===e.clinica&&a?.usuario===e.usuario&&a?.papel==='admin'&&a?.estado==='bloqueada_por_inadimplencia';
 };
 const iguais=(a,e)=>a?.id===e.usuario&&a?.sessao===e.sessao;
 return async(req)=>{
  if(req.method!=='POST')return respond(405,{erro:'Método não permitido.'});
  const auth=req.headers.get('authorization');
  if(!auth||!AUTH.test(auth))return respond(401,{erro:'Sessão inválida.'});
  const x=await body(req);
  if(!x||typeof x.clinica!=='string'||!UUID.test(x.clinica)||!['gerar','baixar'].includes(x.acao)||
    (x.acao==='baixar'&&(typeof x.codigo!=='string'||!HEX.test(x.codigo))))return respond(400,{erro:'Solicitação inválida.'});
  try{
   const user=await verificarSessao(auth);
   if(typeof user?.id!=='string'||!UUID.test(user.id)||typeof user?.sessao!=='string'||!UUID.test(user.sessao))return respond(401,{erro:'Sessão inválida.'});
   const e=Object.freeze({clinica:x.clinica,usuario:user.id,sessao:user.sessao});
   if(!await acl(e))return respond(403,{erro:'Exportação não autorizada.'});
   if(x.acao==='gerar'){
    const snap=await lerSnapshot(e,{limiteBytes,limiteLinhas:MAX_ROWS,limiteAnexos:MAX_FILES});
    if(snap?.limiteExcedido===true)throw new RangeError('limite');
    const pack=await montar(snap,e,conjunto,lerArquivo,limiteBytes);
    if(!iguais(await verificarSessao(auth),e))return respond(401,{erro:'Sessão inválida.'});
    if(!await acl(e))return respond(403,{erro:'Exportação não autorizada.'});
    const codigo=randomBytes(32).toString('hex'),expira=clock()+TTL_MS;
    const ok=await reservarPrivado({...e,codigoHash:hash(codigo),expira,arquivoHash:hash(pack.bytes),...pack});
    check(ok===true);
    return respond(201,{codigo,expiraEm:new Date(expira).toISOString()});
   }
   // Adaptador transacional recebe verificadores para nova consulta sob bloqueio.
   // Data/hora para prazo vem do banco no adaptador real, não do navegador.
   const resultado=await consumirComTrilha({
    ...e,codigoHash:hash(x.codigo),agora:clock(),
    revalidar:async()=>iguais(await verificarSessao(auth),e)&&await acl(e),
    evento:'exportacao_integral_inadimplencia_inicio_entrega',
   });
   if(!resultado)return respond(404,{erro:'Exportação indisponível, vencida ou já utilizada.'});
   const {bytes,arquivoHash,expira,auditada}=resultado;
   check(auditada===true&&resultado.clinica===e.clinica&&resultado.usuario===e.usuario&&resultado.sessao===e.sessao&&
     Number.isSafeInteger(expira)&&expira>clock()&&bytes instanceof Uint8Array&&bytes.length<=limiteBytes&&hash(bytes)===arquivoHash);
   if(!iguais(await verificarSessao(auth),e))return respond(401,{erro:'Sessão inválida.'});
   if(!await acl(e))return respond(403,{erro:'Exportação não autorizada.'});
   return new Response(bytes,{status:200,headers:{...headers,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="blackflow-portabilidade.zip"'}});
  }catch(e){
   if(e instanceof RangeError)return respond(413,{erro:'Exportação fora do limite seguro. Nenhum arquivo parcial foi entregue.'});
   return respond(503,{erro:'Não foi possível preparar ou registrar a exportação.'});
  }
 };
}
