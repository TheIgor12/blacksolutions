const acoes=Object.freeze({
 mestre_novo:'Confira o cadastro de mestres e encerre sessões desconhecidas.',
 permissao_funcao:'Revise a função, seus privilégios e a última migração.',
 permissao_tabela:'Revise RLS e políticas da tabela no painel.',
 definer_anon:'Compare permissões públicas com a linha de base.',
 base_inconsistente:'Compare a linha de base com a migração original.',
 admin_novo:'Confira se a promoção a administrador foi autorizada.',
 assinatura_alterada:'Confira o contrato e o histórico da assinatura.',
 leituras_volume:'Confira o volume de chamadas de leitura e sessões autorizadas.',
 login_rajada:'Confira os registros do Auth e as tentativas de login.',
 fotos_volume:'Confira os acessos ao armazenamento privado do Registro Facial.',
 telemetria_indisponivel:'Confira o acesso de leitura ao Logs API e a última amostra.',
 exclusoes_hora:'Confira o histórico de exclusões e o ponto de recuperação.',
 batida_diaria:'Se a batida não chegar amanhã, confira os agendamentos.',
 teste:'Alarme sintético. Nenhum dado do cliente foi usado.',
});
const niveis=new Set(['urgente','atencao','informativo']);
const resp=(status)=>new Response(null,{status});
async function eq(a,b){
 const enc=new TextEncoder();
 const x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a)));
 const y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));
 let z=0;for(let i=0;i<x.length;i++)z|=x[i]^y[i];return z===0;
}
const consulta=`select countIf(log_attributes['request.path']='/rest/v1/registros' AND log_attributes['request.method']='GET' AND toInt32OrZero(toString(log_attributes['response.status_code'])) BETWEEN 200 AND 299) AS leituras, countIf(startsWith(toString(log_attributes['request.path']),'/auth/v1/token') AND log_attributes['request.method']='POST' AND toInt32OrZero(toString(log_attributes['response.status_code'])) BETWEEN 400 AND 499) AS login_falhas, countIf(position(toString(log_attributes['request.path']),'/bf-registro-facial/')>0 AND log_attributes['request.method']='GET' AND toInt32OrZero(toString(log_attributes['response.status_code'])) BETWEEN 200 AND 299) AS fotos FROM logs WHERE source='edge_logs'`;
async function amostrar(get,fetcher){
 const token=get('BF_VIGIA_LOGS_READ_TOKEN')||'';
 let projeto='';
 try{projeto=new URL(get('SUPABASE_URL')).hostname.split('.')[0];}catch{return resp(503);}
 if(!/^[a-z0-9]{20}$/.test(projeto)||token.length<24)return resp(503);
 // Consultar a janela fechada anterior evita contar um minuto ainda em ingestão.
 const fim=Math.floor(Date.now()/300000)*300000-300000;
 const u=new URL('https://api.supabase.com/v1/projects/'+projeto+'/analytics/endpoints/logs');
 u.searchParams.set('sql',consulta);
 u.searchParams.set('iso_timestamp_start',new Date(fim-300000).toISOString());
 u.searchParams.set('iso_timestamp_end',new Date(fim).toISOString());
 try{
  const r=await fetcher(u.href,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(6500)});
  if(!r.ok)return resp(502);
  const j=await r.json(), counts=j?.result?.[0];
  if(!counts)return resp(502);
  const out={};
  for(const k of ['leituras','login_falhas','fotos']){
   const v=counts[k];
   if(!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v)))return resp(502);
   out[k]=Number(v);
  }
  return Response.json(out);
 }catch{return resp(502);}
}
export function makeHandler(get,fetcher=fetch){
 return async(req)=>{
  if(req.method!=='POST')return resp(405);
  const secret=get('BF_VIGIA_DISPATCH_SECRET')||'';
  const provided=req.headers.get('X-BF-Vigia')||'';
  if(secret.length<32||provided.length>256||!await eq(secret,provided))return resp(403);
  if(new URL(req.url).searchParams.get('modo')==='telemetria')return amostrar(get,fetcher);
  const token=get('BF_VIGIA_TELEGRAM_TOKEN')||'';
  const chat=get('BF_VIGIA_TELEGRAM_CHAT_ID')||'';
  if(!/^\d{5,15}:[A-Za-z0-9_-]{20,80}$/.test(token)||!/^[-]?\d{1,19}$/.test(chat))return resp(503);
  let x;try{const raw=await req.text();if(raw.length>1024)return resp(413);x=JSON.parse(raw);}catch{return resp(400);}
  if(!x||!Object.hasOwn(acoes,x.sinal)||!niveis.has(x.nivel)||!Number.isSafeInteger(x.id)||x.id<1||
    typeof x.quando!=='string'||!Number.isFinite(Date.parse(x.quando))||
    (x.quantidade!==null&&(!Number.isSafeInteger(x.quantidade)||x.quantidade<0)))return resp(400);
  const data=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'}).format(new Date(x.quando));
  const quantidade=x.quantidade===null?'':('\nContagem: '+x.quantidade);
  const texto='BlackFlow • '+x.nivel.toUpperCase()+'\n'+x.sinal.replaceAll('_',' ')+'\n'+data+' (Brasília) • evento '+x.id+quantidade+'\n'+acoes[x.sinal];
  try{
   const r=await fetcher('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({chat_id:chat,text:texto,disable_web_page_preview:true}),signal:AbortSignal.timeout(6500)});
   if(!r.ok)return resp(502);
   const j=await r.json();
   return resp(j.ok===true?204:502);
  }catch{return resp(502);}
 };
}
