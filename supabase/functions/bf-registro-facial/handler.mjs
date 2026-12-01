import {TAM_MAX,separar} from '../../../registro-facial/arquivo.mjs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const BUCKET='bf-registro-facial';
const acaoes=new Set(['ultimo','ler','gravar','excluir','consentir']);
const permitidos='authorization, apikey, content-type, x-bf-acao, x-bf-clinica, x-bf-ficha, x-bf-paciente, x-bf-registro, x-bf-consentimento';
async function coletar(req){
 if(!req.body||Number(req.headers.get('content-length')||0)>TAM_MAX)throw Error();
 const rd=req.body.getReader(),chunks=[];let n=0;
 try{while(true){const {done,value}=await rd.read();if(done)break;if((n+=value.length)>TAM_MAX)throw Error();chunks.push(value);}}
 finally{await rd.cancel().catch(()=>{});}
 const b=new Uint8Array(n);let i=0;for(const x of chunks){b.set(x,i);i+=x.length;}return b;
}
export function handler({base,anon,secret,origin,fetcher=fetch}){
 const comum={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
 const json=(x,n=200)=>new Response(JSON.stringify(x),{status:n,headers:{...comum,'Content-Type':'application/json; charset=utf-8'}});
 const serv={apikey:secret,Authorization:'Bearer '+secret};
 const req=(path,opts={})=>fetcher(base+path,{...opts,signal:AbortSignal.timeout(14000)});
 const rpc=(body)=>req('/rest/v1/rpc/bf_rf_operar',{method:'POST',headers:{...serv,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const store='/storage/v1/object/'+BUCKET;
 return async (entrada)=>{
  const src=entrada.headers.get('origin');
  if(src&&src!==origin)return json({erro:'Origem não autorizada.'},403);
  if(entrada.method==='OPTIONS')return new Response(null,{status:204,headers:{...comum,'Access-Control-Allow-Headers':permitidos,'Access-Control-Allow-Methods':'POST, OPTIONS'}});
  if(entrada.method!=='POST')return json({erro:'Método não permitido.'},405);
  if(!base||!anon||!secret)return json({erro:'Registro Facial indisponível.'},503);
  const h=entrada.headers,bearer=h.get('authorization')||'';
  if(!/^Bearer [^ ]+$/.test(bearer))return json({erro:'Entre no BlackFlow.'},401);
  const a=h.get('x-bf-acao'),c=h.get('x-bf-clinica'),p=h.get('x-bf-ficha'),r=h.get('x-bf-paciente'),id=h.get('x-bf-registro');
  if(!acaoes.has(a)||!UUID.test(c||'')||!UUID.test(p||'')||!/^[A-Za-z0-9_-]{1,100}$/.test(r||'')||(['ultimo','consentir'].includes(a)?id!==null:!UUID.test(id||'')))return json({erro:'Confira o prontuário selecionado.'},400);
  try{
   const auth=await req('/auth/v1/user',{headers:{apikey:anon,Authorization:bearer}});
   if(!auth.ok)return json({erro:'Sessão não confirmada.'},401);
   const u=(await auth.json()).id;
   if(!UUID.test(u||''))return json({erro:'Sessão não confirmada.'},401);
   const cmd=async(op,sha=null,brutos=null,medidas=null)=>{
    const re=await rpc({op,c,p,u,r,i:id,sha,brutos,medidas});
    if(!re.ok){const er=await re.json().catch(()=>null);const e=Error();
     e.status=er?.code==='42501'||er?.code==='P0002'?404:er?.code==='23505'||er?.code==='55000'?409:503;throw e;}
    return re.json();
   };
   if(a==='ultimo')return json(await cmd(a));
   if(a==='consentir')return h.get('x-bf-consentimento')==='rf-v1'?json(await cmd(a)):json({erro:'Falta a confirmação de autorização.'},400);
   const key=c+'/'+p+'/'+id+'.bfrf';
   if(a==='ler'){
    await cmd('ler'); // O log precisa estar confirmado antes de ler bytes.
    const s=await req(store+'/'+key,{headers:serv});
    if(!s.ok)return json({erro:'O arquivo do registro não está disponível.'},s.status===404?404:503);
    return new Response(s.body,{headers:{...comum,'Content-Type':'application/octet-stream','Content-Disposition':'attachment'}});
   }
   if(a==='excluir'){
    await cmd('excluir');
    const d=await req(store,{method:'DELETE',headers:{...serv,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[key]})});
    if(!d.ok)return json({erro:'A exclusão não foi confirmada. Tente novamente.'},503);
    await cmd('excluido'); // Só completa quando o objeto não existe mais.
    return json({excluido:true});
   }
   if(h.get('x-bf-consentimento')!=='rf-v1'||h.get('content-type')!=='application/octet-stream')return json({erro:'Falta a confirmação de autorização ou o arquivo não é válido.'},400);
   await cmd('autorizar');
   let b,brutos,medidas;
   try{b=await coletar(entrada);const arquivo=separar(b);brutos=arquivo.brutos;medidas=arquivo.medidas;
       if(!medidas)throw Error('Nova captura exige medidas reais.');}
   catch{return json({erro:'Envie uma série válida de sete ou onze fotografias.'},400);}
   const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(i=>i.toString(16).padStart(2,'0')).join('');
   const pend=await cmd('reservar',sha);
   if(pend.pronto)return json({id},200);
   await cmd('enviar',sha);
   const s=await req(store+'/'+key,{method:'POST',headers:{...serv,'Content-Type':'application/octet-stream','x-upsert':'false','cache-control':'0'},body:b});
   if(!s.ok){
    // Confere bytes para reenvio após confirmação de Storage perdida.
    const existing=await req(store+'/'+key,{headers:serv});
    if(!existing.ok)return json({erro:'O armazenamento ainda não confirmou o arquivo. Tente novamente.'},503);
    const old=new Uint8Array(await existing.arrayBuffer());
    if(old.length!==b.length||!old.every((v,i)=>v===b[i]))return json({erro:'O arquivo existente não confere.'},409);
   }
   await cmd('confirmar',sha,brutos,medidas);return json({id},201);
  }catch(e){
   const n=e.status||503;
   return json({erro:n===404?'Registro não disponível para esta ficha.':n===409?'O registro está em outra operação. Tente de novo.':'O serviço não confirmou a operação. Tente de novo.'},n);
  }
 };
}
