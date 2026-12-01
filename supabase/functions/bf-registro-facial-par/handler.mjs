/* Pareamento por QR Code. Funcao SEPARADA da bf-registro-facial, de proposito:
   a funcao original so atende com token de usuario e NAO foi tocada.

   O que esta funcao pode fazer:
     resgatar  troca o codigo do QR, de uso unico, por um bilhete de captura
     gravar    recebe as fotografias de um bilhete valido

   O que esta funcao NAO pode fazer, por construcao:
     nao le registro nenhum, nao devolve byte de foto antiga
     nao exclui nada
     nao lista nada
     nao aceita escolher a clinica, a ficha ou o paciente pelo cabecalho:
       tudo isso vem do pareamento guardado no banco

   A gravacao corre pelo caminho ja existente, bf_rf_operar, no nome do
   profissional que gerou o QR. A auditoria registra esse profissional,
   que e quem responde pelo atendimento. */
import {TAM_MAX,separar} from '../../../registro-facial/arquivo.mjs';

/* parear e cancelar exigem o token do profissional, igual a funcao original.
   resgatar e gravar valem pelo codigo e pelo bilhete, porque o celular que
   leu o QR nao tem sessao do BlackFlow e nao deve ter. */
const comToken=new Set(['parear','cancelar']);
const porBilhete=new Set(['resgatar','gravar']);
const acoes=new Set([...comToken,...porBilhete]);
const BUCKET='bf-registro-facial';
const permitidos='authorization, apikey, content-type, x-bf-par-acao, x-bf-par-codigo, x-bf-par-ticket, x-bf-par-registro, x-bf-clinica, x-bf-ficha, x-bf-paciente';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

async function coletar(req){
 if(!req.body||Number(req.headers.get('content-length')||0)>TAM_MAX)throw Error();
 const rd=req.body.getReader(),partes=[];let n=0;
 try{while(true){const {done,value}=await rd.read();if(done)break;if((n+=value.length)>TAM_MAX)throw Error();partes.push(value);}}
 finally{await rd.cancel().catch(()=>{});}
 const b=new Uint8Array(n);let i=0;for(const x of partes){b.set(x,i);i+=x.length;}return b;
}

export function handler({base,anon,secret,origin,fetcher=fetch}){
 const comum={'Access-Control-Allow-Origin':origin,'Vary':'Origin',
  'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
 const json=(x,n=200)=>new Response(JSON.stringify(x),{status:n,
  headers:{...comum,'Content-Type':'application/json; charset=utf-8'}});
 const serv={apikey:secret,Authorization:'Bearer '+secret};
 const req=(path,opts={})=>fetcher(base+path,{...opts,signal:AbortSignal.timeout(14000)});
 const rpcPar=(body)=>req('/rest/v1/rpc/bf_rf_par_operar',{method:'POST',
  headers:{...serv,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const rpcRf=(body)=>req('/rest/v1/rpc/bf_rf_operar',{method:'POST',
  headers:{...serv,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const store='/storage/v1/object/'+BUCKET;

 const erroDe=re=>{const e=Error();e.status=re?.code==='42501'||re?.code==='P0002'?404
  :re?.code==='23505'||re?.code==='55000'?409:503;return e;};

 return async (entrada)=>{
  const src=entrada.headers.get('origin');
  if(src&&src!==origin)return json({erro:'Origem não autorizada.'},403);
  if(entrada.method==='OPTIONS')return new Response(null,{status:204,
   headers:{...comum,'Access-Control-Allow-Headers':permitidos,'Access-Control-Allow-Methods':'POST, OPTIONS'}});
  if(entrada.method!=='POST')return json({erro:'Método não permitido.'},405);
  if(!base||!anon||!secret)return json({erro:'Registro Facial indisponível.'},503);

  const h=entrada.headers,a=h.get('x-bf-par-acao');
  if(!acoes.has(a))return json({erro:'Ação não reconhecida.'},400);

  try{
   if(comToken.has(a)){
    /* Mesma porta da funcao original: o usuario sai do token validado em Auth,
       nunca de cabecalho. A regra de acesso quem aplica e bf_rf_operar. */
    const bearer=h.get('authorization')||'';
    if(!/^Bearer [^ ]+$/.test(bearer))return json({erro:'Entre no BlackFlow.'},401);
    const c=h.get('x-bf-clinica'),p=h.get('x-bf-ficha'),r=h.get('x-bf-paciente');
    if(!UUID.test(c||'')||!UUID.test(p||'')||!/^[A-Za-z0-9_-]{1,100}$/.test(r||''))
     return json({erro:'Confira o prontuário selecionado.'},400);
    const auth=await req('/auth/v1/user',{headers:{apikey:anon,Authorization:bearer}});
    if(!auth.ok)return json({erro:'Sessão não confirmada.'},401);
    const u=(await auth.json()).id;
    if(!UUID.test(u||''))return json({erro:'Sessão não confirmada.'},401);
    const re=await rpcPar({op:a,c,p,u,r,cod:null});
    if(!re.ok)throw erroDe(await re.json().catch(()=>null));
    return json(await re.json());
   }

   if(a==='resgatar'){
    const cod=h.get('x-bf-par-codigo')||'';
    if(!UUID.test(cod))return json({erro:'Este código não é válido.'},400);
    const re=await rpcPar({op:'resgatar',c:null,p:null,u:null,r:null,cod});
    if(!re.ok)throw erroDe(await re.json().catch(()=>null));
    const d=await re.json();
    return json({ticket:d.ticket,segundos:d.segundos});
   }

   /* gravar */
   const tick=h.get('x-bf-par-ticket')||'',id=h.get('x-bf-par-registro')||'';
   if(!UUID.test(tick)||!UUID.test(id))return json({erro:'Sessão de captura inválida.'},400);
   if(h.get('content-type')!=='application/octet-stream')return json({erro:'O arquivo não é válido.'},400);

   const cre=await rpcPar({op:'conferir',c:null,p:null,u:null,r:null,cod:tick});
   if(!cre.ok)throw erroDe(await cre.json().catch(()=>null));
   const ctx=await cre.json();
   /* A clinica, a ficha, o paciente e o operador vêm do banco, nunca do celular. */
   const c=ctx.clinica,p=ctx.ficha,r=ctx.paciente,u=ctx.operador;
   if(!UUID.test(c||'')||!UUID.test(p||'')||!UUID.test(u||'')||!r)
    return json({erro:'Sessão de captura inválida.'},400);

   const cmd=async(op,sha=null,brutos=null,medidas=null)=>{
    const re=await rpcRf({op,c,p,u,r,i:id,sha,brutos,medidas});
    if(!re.ok)throw erroDe(await re.json().catch(()=>null));
    return re.json();
   };

   await cmd('autorizar');
   let b,brutos,medidas;
   try{b=await coletar(entrada);const arq=separar(b);brutos=arq.brutos;medidas=arq.medidas;
       if(!medidas)throw Error('Nova captura exige medidas reais.');}
   catch{return json({erro:'Envie uma série válida de sete ou onze fotografias.'},400);}

   const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))]
    .map(i=>i.toString(16).padStart(2,'0')).join('');
   const pend=await cmd('reservar',sha);
   if(pend.pronto){await rpcPar({op:'encerrar',c:null,p:null,u:null,r:null,cod:tick});return json({id},200);}
   await cmd('enviar',sha);

   const key=c+'/'+p+'/'+id+'.bfrf';
   const s=await req(store+'/'+key,{method:'POST',
    headers:{...serv,'Content-Type':'application/octet-stream','x-upsert':'false','cache-control':'0'},body:b});
   if(!s.ok){
    const existe=await req(store+'/'+key,{headers:serv});
    if(!existe.ok)return json({erro:'O armazenamento ainda não confirmou o arquivo. Tente novamente.'},503);
    const velho=new Uint8Array(await existe.arrayBuffer());
    if(velho.length!==b.length||!velho.every((v,i)=>v===b[i]))
     return json({erro:'O arquivo existente não confere.'},409);
   }
   await cmd('confirmar',sha,brutos,medidas);
   /* Bilhete gasto: a partir daqui o celular não grava mais nada. */
   await rpcPar({op:'encerrar',c:null,p:null,u:null,r:null,cod:tick});
   return json({id},201);
  }catch(e){
   const n=e.status||503;
   return json({erro:n===404?'Este código expirou ou já foi usado. Peça outro no computador.'
    :n===409?'A captura está em outra operação. Tente de novo.'
    :'O serviço não confirmou a operação. Tente de novo.'},n);
  }
 };
}
