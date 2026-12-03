/* OS 010 — adaptadores server-only candidatos. Não aplicar a produção. */
import {createHash} from 'node:crypto';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HEX=/^[0-9a-f]{64}$/;
const TZ=/^\d{4}-\d\d-\d\dT/;
const WORD=/^[a-zA-Z0-9_.-]+$/;
const STR=new Set(['token','senha','password','refreshtoken','accesstoken','authorization','secret','servicekey','servicerole','apikey','iachave','asasschave','asaaschave','nfsesecret','bfexportsecret','hashcodigo','storagepath','signedurl','chaveprivada','clientsecret','encryptionkey']);
const assert=(x)=>{if(!x)throw new Error('Portabilidade recusada: cobertura, autorização ou integridade insuficiente.')};
const asRows=r=>{assert(Array.isArray(r?.rows));return r.rows};
const timestamp=s=>{if(s instanceof Date)return s.toISOString();assert(typeof s==='string'&&TZ.test(s)&&Number.isFinite(Date.parse(s)));return new Date(s).toISOString()};
export const COLECOES=Object.freeze('orcamentos receitasDocs combos vouchers documentos pacientes lancamentos tratamentos anamneses agendamentos contasPagar evolucoes profissionais importacoes servicos produtos movEstoque comandas caixas avaliacoes fotos contratos termos fichas protocolos equipamentos pesMapas registrosFaciais'.split(' '));
const nome=x=>x.replace(/[A-Z]/g,m=>'_'+m.toLowerCase());
export const FONTES=Object.freeze([...COLECOES.map(nome),'agenda_online','prontuarios','anexos_clinicos','acessos_prontuario','consentimentos_e_provas','registro_facial','estetica_registros','documentos_fiscais']);
const BUCKETS=new Set(['fotos','bf-prontuarios','bf-receituarios','bf-nfse-documentos','bf-registro-facial']);
const ambiente=raw=>{const u=new URL(raw);assert(u.protocol==='https:'&&/^[a-z0-9]+\.supabase\.co$/.test(u.hostname)&&u.origin===u.href.slice(0,-1)&&!u.port);return u.origin};
const keyOk=k=>typeof k==='string'&&/^[A-Za-z0-9_.-]{18,4096}$/.test(k);
const scopeOK=e=>e&&UUID.test(e.clinica)&&UUID.test(e.usuario)&&UUID.test(e.sessao);
const equal=(a,e)=>a?.id===e.usuario&&a?.sessao===e.sessao;

function jwt(auth,project,clock){
 if(typeof auth!=='string'||auth.length>4096)return null;
 const m=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(auth);
 if(!m)return null;
 try{
  const c=JSON.parse(Buffer.from(m[1].split('.')[1],'base64url').toString('utf8'));
  // Decodificação não valida assinatura: nenhuma decisão autoriza antes do GetUser.
  if(typeof c.sub!=='string'||!UUID.test(c.sub)||typeof c.session_id!=='string'||!UUID.test(c.session_id)||
    c.iss!==project+'/auth/v1'||c.role!=='authenticated'||c.aud!=='authenticated'||
    !Number.isSafeInteger(c.exp)||c.exp<=clock()/1000||c.is_anonymous===true)return null;
  return c;
 }catch{return null}
}
const SQL_SESSAO="SELECT s.id::text AS sessao FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id WHERE s.id=$1::uuid AND s.user_id=$2::uuid AND coalesce(u.is_anonymous,false)=false AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp()) AND u.deleted_at IS NULL AND (s.not_after IS NULL OR s.not_after>statement_timestamp()) AND s.created_at>=statement_timestamp()-($3::integer*interval '1 second') AND coalesce(s.refreshed_at,s.created_at)>=statement_timestamp()-($4::integer*interval '1 second')";
const SQL_VINCULO="SELECT m.clinica_id::text AS clinica,m.user_id::text AS usuario,m.papel,v.motivo,v.revisao::text AS revisao FROM public.membros m JOIN public.clinicas c ON c.id=m.clinica_id JOIN bf_os010_portabilidade_privada.cortes_vigentes v ON v.clinica_id=m.clinica_id WHERE m.clinica_id=$1::uuid AND m.user_id=$2::uuid AND m.papel='admin' AND v.motivo='bloqueada_por_inadimplencia' AND v.vigente IS TRUE AND c.plano IS NOT NULL AND c.plano<>'teste'";
const SQL_CONTAGENS="SELECT chave,esperado::text AS esperado,preparado::text AS preparado,revisado,restrito FROM bf_os010_portabilidade_privada.cobertura WHERE clinica_id=$1::uuid ORDER BY chave";
const SQL_ATIVOS="SELECT r.colecao,count(*)::text AS n FROM public.registros r WHERE r.clinica_id=$1::uuid AND r.excluido IS FALSE AND r.colecao<>'config' GROUP BY r.colecao";
const SQL_COBERTURA_ARQUIVOS="SELECT esperado::text AS esperado,preparado::text AS preparado,revisado,restrito FROM bf_os010_portabilidade_privada.cobertura_arquivos WHERE clinica_id=$1::uuid";
const SQL_ANEXOS="SELECT a.clinica_id::text AS clinica_id,a.ref,a.bucket,a.caminho,a.objeto_id::text AS objeto_id,a.etag,a.sha256,a.bytes::text AS bytes,a.exportavel FROM bf_os010_portabilidade_privada.manifesto_arquivos a WHERE a.clinica_id=$1::uuid ORDER BY a.ref LIMIT 10001";
const SQL_MEDIR_PROJECAO="SELECT count(*)::text AS n,coalesce(sum(octet_length(dados::text)),0)::text AS bytes FROM bf_os010_portabilidade_privada.projecao_exportavel WHERE clinica_id=$1::uuid";
const SQL_DADOS="SELECT clinica_id::text AS clinica_id,id,dados,fonte FROM bf_os010_portabilidade_privada.projecao_exportavel WHERE clinica_id=$1::uuid ORDER BY fonte COLLATE \"C\",id COLLATE \"C\" LIMIT 4097";
const SQL_CORTE="SELECT statement_timestamp() AS corte";

const canon=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
const plainObject=o=>o&&typeof o==='object'&&!Array.isArray(o)&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
function tipoSeguro(root){
 const walk=(o,depth)=>{
  assert(depth<=24);
  if(Array.isArray(o)){for(const item of o)walk(item,depth+1);return}
  if(o&&typeof o==='object'){
   assert(plainObject(o));for(const [k,v] of Object.entries(o)){
    assert(!STR.has(canon(k))&&!['__proto__','constructor','prototype'].includes(k));walk(v,depth+1);
   }return;
  }
  assert(o===null||typeof o==='string'||typeof o==='boolean'||(typeof o==='number'&&Number.isFinite(o)));
 };
 walk(root,0);
}
const int=n=>{assert(typeof n==='string'||typeof n==='number');assert(/^\d{1,15}$/.test(String(n)));const v=Number(n);assert(Number.isSafeInteger(v));return v};
function anexo(row,clinica,seen){
 assert(row&&row.clinica_id===clinica&&row.exportavel===true&&typeof row.ref==='string'&&row.ref.length>0&&row.ref.length<=256&&!seen.has(row.ref));
 assert(BUCKETS.has(row.bucket)&&typeof row.caminho==='string'&&row.caminho.length<=512&&typeof row.objeto_id==='string'&&UUID.test(row.objeto_id));
 const parts=row.caminho.split('/');
 assert(parts.length>=2&&parts[0]===clinica&&parts.every(x=>WORD.test(x)&&x!=='.'&&x!=='..'));
 assert(typeof row.sha256==='string'&&HEX.test(row.sha256)&&typeof row.etag==='string'&&/^"[a-zA-Z0-9._:-]{4,128}"$/.test(row.etag));
 return {...row,bytes:int(row.bytes),parts};
}

/* O chamador fornece SELECT parametrizado e uma transação READ ONLY
 REPEATABLE READ; credenciais SQL não entram no processo cliente. As relações
 privadas abaixo precisam ser criadas/revisadas em staging, não no Data API.
 config/payload cru e arquivos do cofre operacional nunca são exportáveis. */
export function criarAdaptadoresPortabilidade({
 supabaseUrl,publicKey,storageKey,sql,fetchImpl=fetch,clock=Date.now,
 sessaoMaxSeg,ociosidadeMaxSeg,
}){
 const project=ambiente(supabaseUrl);
 assert(keyOk(publicKey)&&keyOk(storageKey)&&publicKey!==storageKey&&
   (publicKey.startsWith('sb_publishable_')||publicKey.split('.').length===3)&&
   (storageKey.startsWith('sb_secret_')||storageKey.split('.').length===3));
 assert(typeof sql?.query==='function'&&typeof sql?.readSnapshot==='function'&&
   [sessaoMaxSeg,ociosidadeMaxSeg].every(v=>Number.isSafeInteger(v)&&v>0&&v<=31536000));
 async function validDb(q,u){return asRows(await q.query(SQL_SESSAO,[u.sessao,u.id,sessaoMaxSeg,ociosidadeMaxSeg])).length===1}
 async function authReal(auth){
  const c=jwt(auth,project,clock);if(!c)return null;
  const r=await fetchImpl(project+'/auth/v1/user',{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{apikey:publicKey,authorization:auth,accept:'application/json'}});
  if(!r.ok)return null;
  const u=await r.json().catch(()=>null);
  if(u?.id!==c.sub||u.is_anonymous===true||u.deleted_at||
    (u.banned_until&&Date.parse(u.banned_until)>clock()))return null;
  const who={id:c.sub,sessao:c.session_id};
  return await validDb(sql,who)?who:null;
 }
 const outbound={apikey:storageKey};
 if(!storageKey.startsWith('sb_secret_'))outbound.authorization='Bearer '+storageKey;
 return {
  catalogo:FONTES, // todas obrigatórias; nenhum resultado pode se declarar completo por própria conta
  forRequest(auth){
   let u=null;const cache=new WeakMap();
   const verificarSessao=async presented=>{
    if(presented!==auth){u=null;return null}
    u=await authReal(auth);return u;
   };
   const consultar=async (q,e)=>{
    if(!scopeOK(e)||!equal(u,e)||!await validDb(q,u))return null;
    const r=asRows(await q.query(SQL_VINCULO,[e.clinica,e.usuario]));
    return r.length===1&&r[0].clinica===e.clinica&&r[0].usuario===e.usuario&&r[0].papel==='admin'&&r[0].motivo==='bloqueada_por_inadimplencia'&&UUID.test(r[0].revisao)
      ?{...e,papel:'admin',estado:r[0].motivo,revisao:r[0].revisao}:null;
   };
   const consultarAcesso=e=>consultar(sql,e);
   const lerSnapshot=async(e,{limiteBytes=512*1024*1024}={})=>sql.readSnapshot(async t=>{
    const signed=await consultar(t,e);assert(signed);
    const cobertura=asRows(await t.query(SQL_CONTAGENS,[e.clinica]));assert(cobertura.length===FONTES.length);
    const expected=new Map();let sum=0;
    for(const c of cobertura){assert(FONTES.includes(c.chave)&&!expected.has(c.chave)&&c.revisado===true&&c.restrito===false&&int(c.esperado)===int(c.preparado));
     const n=int(c.esperado);expected.set(c.chave,n);sum+=n}
    // Uma nova coleção não pode ser omitida silenciosamente.
    const atos=asRows(await t.query(SQL_ATIVOS,[e.clinica]));assert(atos.every(x=>COLECOES.includes(x.colecao)));
    const originais=new Map(atos.map(x=>[nome(x.colecao),int(x.n)]));
    assert(COLECOES.every(n=>expected.get(nome(n))===(originais.get(nome(n))||0)));
    if(sum>4096)return {limiteExcedido:true};
    const cm=asRows(await t.query(SQL_COBERTURA_ARQUIVOS,[e.clinica]));
    assert(cm.length===1&&cm[0].revisado===true&&cm[0].restrito===false&&int(cm[0].esperado)===int(cm[0].preparado));
    const af=asRows(await t.query(SQL_ANEXOS,[e.clinica]));assert(af.length===int(cm[0].esperado)&&af.length<=10000);
    const privateFiles=new Map();let declared=0;
    for(const raw of af){const obj=anexo(raw,e.clinica,privateFiles);privateFiles.set(obj.ref,obj);declared+=obj.bytes}
    if(declared>limiteBytes)return {limiteExcedido:true};
    const met=asRows(await t.query(SQL_MEDIR_PROJECAO,[e.clinica]));assert(met.length===1&&int(met[0].n)===sum);
    if(int(met[0].bytes)>8*1024*1024)return {limiteExcedido:true};
    const rs=asRows(await t.query(SQL_DADOS,[e.clinica]));assert(rs.length===sum);
    const group=new Map(FONTES.map(n=>[n,[]]));let jsonBytes=0;
    for(const r of rs){
     assert(r?.clinica_id===e.clinica&&typeof r.id==='string'&&r.id.length>0&&r.id.length<=256&&group.has(r.fonte));
     assert(plainObject(r.dados));tipoSeguro(r.dados);
     jsonBytes+=Buffer.byteLength(JSON.stringify(r.dados));if(jsonBytes>8*1024*1024)return {limiteExcedido:true};
     const g=group.get(r.fonte);assert(!g.length||g.at(-1).id<r.id);
     g.push(Object.freeze({clinica_id:r.clinica_id,id:r.id,dados:r.dados,excluido:false}));
    }
    const conjuntos=FONTES.map(n=>{
     const rows=group.get(n);assert(rows.length===expected.get(n));
     return {nome:n,total:rows.length,completo:true,async *abrir(){yield* rows}};
    });
    const corte=timestamp(asRows(await t.query(SQL_CORTE,[]))[0]?.corte);
    const arquivos=[...privateFiles.values()].map(({clinica_id,ref,sha256,bytes,exportavel})=>Object.freeze({clinica_id,ref,sha256,bytes,exportavel}));
    const snapshot={clinica:e.clinica,corte,consistente:true,conjuntos,arquivos,totalArquivos:arquivos.length};
    cache.set(snapshot,{signed,privateFiles});return snapshot;
   });
   const lerArquivo=async(e,s,a,{maxBytes,chunkBytes=256*1024,signal}={})=>{
    const meta=cache.get(s), m=meta?.privateFiles.get(a?.ref);
    assert(m&&meta.signed.clinica===e.clinica&&meta.signed.usuario===e.usuario&&meta.signed.sessao===e.sessao&&
      m.sha256===a.sha256&&m.bytes===a.bytes&&m.bytes===maxBytes&&Number.isSafeInteger(chunkBytes)&&chunkBytes>0&&chunkBytes<=256*1024);
    const ac=await consultarAcesso(e);assert(ac?.revisao===meta.signed.revisao);
    const url=project+'/storage/v1/object/authenticated/'+[m.bucket,...m.parts].map(encodeURIComponent).join('/');
    const r=await fetchImpl(url,{method:'GET',redirect:'error',cache:'no-store',signal,headers:{...outbound,'If-Match':m.etag}});
    if(!r.ok||r.status!==200||!r.body||r.headers.get('etag')!==m.etag||r.headers.get('content-length')!==String(m.bytes)){
     await r.body?.cancel().catch(()=>{});assert(false);
    }
    return (async function*(){
     const rd=r.body.getReader(),sha=createHash('sha256');let count=0;
     try{
      for(;;){const {value,done}=await rd.read();if(done)break;
       count+=value.byteLength;assert(count<=m.bytes);sha.update(value);
       for(let i=0;i<value.byteLength;i+=chunkBytes)yield value.subarray(i,i+chunkBytes);
      }
      assert(count===m.bytes&&sha.digest('hex')===m.sha256);
     }finally{await rd.cancel().catch(()=>{});rd.releaseLock()}
    })();
   };
   return {verificarSessao,consultarAcesso,lerSnapshot,lerArquivo};
  }
 };
}
