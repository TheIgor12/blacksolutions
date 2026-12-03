import { createServer } from 'node:http';
import { randomUUID,randomBytes,scryptSync,timingSafeEqual } from 'node:crypto';
import { readFile,realpath,stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const VERSION='OS010-1';
export const SEGMENTOS=Object.freeze({
  podologia:'Podologia', estetica:'Estética', beleza:'Salão de beleza',
  barbearia:'Barbearia', odontologia:'Odontologia', biomedicina:'Biomedicina'
});
const owns=(o,k)=>Object.hasOwn(o,k);
const loopback=a=>['::1','::ffff:127.0.0.1','127.0.0.1'].includes(a);
const check=(v,message)=>{if(!v)throw new Error(message)};
const hstr=(v,max)=>String(v??'').trim().slice(0,max);
const slugOk=s=>/^demo-[a-z0-9][a-z0-9-]{0,33}$/.test(s);
const hm=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');
const mins=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const moveDay=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);

export async function createDemo({ checkout, telefone=false }){
 const dir=await realpath(resolve(checkout));
 const [sourceApp,sourceAgenda,sourceVersion]=await Promise.all(['app/index.html','a/index.html','versao.json'].map(p=>readFile(resolve(dir,p),'utf8')));
 check(sourceApp.includes("const URL_AGENDAR='https://blackflow.app.br/a/';")&&sourceAgenda.includes('function carregar()'),'Checkout incompatível, nada iniciado.');
 const resetToken=randomBytes(24).toString('hex');
 let rodada=randomUUID(), seq=0;
 const users=new Map(), tokens=new Map(), clinicas=new Map(), agendas=new Map(), registros=new Map();
 const stats=()=>({rodada,contas:users.size,clinicas:clinicas.size,agendas:agendas.size,
  registros:[...registros.values()].filter(x=>!x.excluido&&x.colecao!=='config').length});
 const start=()=>{users.clear();tokens.clear();clinicas.clear();agendas.clear();registros.clear();rodada=randomUUID();seq=0};
 const expire=()=>({session:null});
 const login=u=>{const token=randomUUID()+randomUUID();tokens.set(token,u.id);return {session:{
  access_token:token,user:{id:u.id,email:u.email,user_metadata:{nome:u.nome,celular:u.celular}}}}};
 const getUser=req=>users.get(tokens.get(String(req.headers.authorization||'').slice(7)));
 const getClinic=u=>clinicas.get(u?.clinic);
 const agenda=(slug)=>[...agendas.values()].find(x=>x.slug===slug&&x.ativo);
 const occupied=a=>[...registros.values()].filter(r=>r.clinica_id===a.clinica_id&&r.colecao==='agendamentos'&&!r.excluido)
 .map(r=>r.dados).filter(x=>!['Cancelado','Cancelada','Desmarcado','Desmarcada','Faltou'].includes(x.status)&&x.data&&x.hora)
 .map(x=>({d:x.data,i:mins(x.hora),f:mins(x.hora)+(+x.duracao||30),p:x.profissional||''}));
 const put=r=>{r.seq=++seq;registros.set([r.clinica_id,r.colecao,r.id].join(':'),r);return {seq:r.seq}};
 async function json(req){
  check(req.headers['content-type']?.split(';')[0]==='application/json','Formato não aceito.');
  let len=0,out=[];for await(const b of req){len+=b.length;check(len<=256000,'Dados excedem o limite.');out.push(b)}
  return JSON.parse(Buffer.concat(out).toString());
 }
 const MIME={'.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.jpg':'image/jpeg','.json':'application/json','.woff2':'font/woff2'};
 const baseHeaders={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; worker-src 'none'; object-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
 const resetDoc=()=>'<h1>Rodada reiniciada</h1><p>Feche as abas do ensaio em todos os aparelhos e reabra a página inicial.</p><a href="/">Abrir início</a>';
 const layout=(title,content)=>'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+'</title><style>body{max-width:42em;margin:2rem auto;padding:0 1rem;font:17px system-ui;color:#211951}button,li,a{line-height:1.8}</style><main>'+content+'</main>';
 const links=()=>Object.entries(SEGMENTOS).map(([k,v])=>'<li><a href="/app/?ramo='+k+'">'+v+'</a> · use <code>'+k+'@os010.test</code></li>').join('');
 const linkRoot=()=>layout('BlackFlow | Ensaio OS 010',
  '<h1>BlackFlow | Ensaio OS 010</h1><p><b>Só dados fictícios.</b> Nenhuma cobrança, e-mail ou WhatsApp é enviado.</p>'+
  '<p>Escolha o segmento. Clique em <b>Criar conta</b> e use nome fictício, o e-mail de ensaio abaixo, celular <code>00000000000</code> e uma senha de teste que não usa em outro lugar. Selecione <b>Não possuo CNPJ</b> e use o CPF de teste <code>12345678909</code>. Comece o nome do negócio com <b>DEMO</b>.</p><ul>'+links()+'</ul>'+
  '<p>Ao receber o pagamento, use Dinheiro: representa apenas um lançamento simulado de caixa.</p>'+
  '<p>No formulário do celular, use <b>DEMO Cliente Online</b> e o número de ensaio <code>00000000001</code>.</p>'+
  '<p>No botão WhatsApp da agenda aparecerá uma caixa de envio local. O link dessa caixa é de ensaio. Para um telefone físico, use a URL LAN mostrada no terminal se o coordenador ativou essa opção.</p>');
 const pre=(isAgenda)=>'<script src="/__demo/client.js"></script>'+
  '<style>#os010-faixa{background:#392391;color:#fff;padding:9px;text-align:center;font:700 13px system-ui;position:relative;z-index:90}</style>'+
  '<script>addEventListener("DOMContentLoaded",()=>{const b=document.createElement("div");b.id="os010-faixa";b.textContent="DEMONSTRAÇÃO OS 010 • não insira dados reais • sem cobrança ou envio externo";document.body.prepend(b);});</script>';
 function renderPage(asset,isAgenda){
  let out=asset.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/gi,'')
   .replace(/<script\b[^>]*\bsrc="https?:\/\/[^>]+><\/script>/gi,'')
   .replace(/<link\b[^>]*(?:href="https?:\/\/|rel="preconnect")[^>]*>/gi,'')
   .replaceAll("'https://blackflow.app.br/a/'","(location.origin+'/a/')")
   .replaceAll('https://raw.githubusercontent.com/TheIgor12/blacksolutions/main/assinatura.json','/__demo/assinatura.json')
   .replaceAll('https://raw.githubusercontent.com/TheIgor12/blacksolutions/main/versao.json','/__demo/versao.json')
   .replace(/const NUVEM=\{url:'[^']*',chave:'[^']*'\}/,"const NUVEM={url:location.origin,chave:'somente-demo'}")
   .replace(/supabase\.createClient\('https:\/\/[^']+','[^']+'/, "supabase.createClient(location.origin,'somente-demo'")
   .replace(/(<head(?:\s[^>]*)?>)/i,'$1'+pre(isAgenda));
  if(isAgenda)out=out.replace("const slug=(", "const slug=(location.pathname.match(/^\\/a\\/(demo-[a-z0-9-]+)$/)?.[1]||");
  return out;
 }
 const server=createServer(async(req,res)=>{
  const send=(code,x,type='text/html; charset=utf-8',extra={})=>{res.writeHead(code,{...baseHeaders,'Content-Type':type,...extra});res.end(x)};
  const reply=(x,error=null)=>send(200,JSON.stringify({data:x,error}),'application/json');
  try{
   const u=new URL(req.url,'http://local.invalid'),p=u.pathname,isLocal=loopback(req.socket.remoteAddress);
   const host=String(req.headers.host||'');
   check(/^(localhost|127\.0\.0\.1|(?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2,3})(:\d+)?$/.test(host),'Host fora da rede de ensaio.');
   if(!isLocal&&!telefone)return send(403,'Acesso local somente.');
   if(!isLocal&&p!=='/a/'&&p!=='/a/index.html'&&!p.startsWith('/a/demo-')&&p!=='/__demo/client.js'&&p!=='/__demo/rpc')return send(403,'Somente a agenda de ensaio está disponível no telefone.');
   if(req.method==='POST'){
    check(req.headers.origin==='http://'+host,'Somente a origem local do ensaio.');
    if(p==='/__demo/reset'){
     check(isLocal&&u.searchParams.get('chave')===resetToken,'Reinício reservado ao coordenador.');start();
     return send(200,resetDoc(),'text/html; charset=utf-8',{'Clear-Site-Data':'"cache", "cookies", "storage"'});
    }
    const q=await json(req), user=getUser(req), cl=getClinic(user);
    if(p==='/__demo/auth'&&isLocal){
     const mail=hstr(q.email,100).toLowerCase(), key=mail.replace('@os010.test','');
     if(q.method==='signOut'){tokens.delete(String(req.headers.authorization||'').slice(7));return reply(expire())}
     if(q.method==='getSession'){
      if(!user)return reply(expire());
      return reply({session:{access_token:String(req.headers.authorization).slice(7),user:{id:user.id,email:user.email,user_metadata:{nome:user.nome,celular:user.celular}}}});
     }
     check(mail===key+'@os010.test'&&owns(SEGMENTOS,key),'Use o e-mail fictício do ramo exibido na abertura.');
     check(typeof q.password==='string'&&q.password.length>=8&&q.password.length<=120,'Use uma senha de teste entre 8 e 120 caracteres.');
     const previous=[...users.values()].find(x=>x.email===mail);
     if(q.method==='signInWithPassword'){
      check(previous&&timingSafeEqual(previous.pass,scryptSync(q.password,previous.salt,32)),'E-mail de ensaio ou senha inválida.');return reply(login(previous));
     }
     check(q.method==='signUp'&&!previous,'Já existe conta de ensaio para este ramo. Use Entrar ou peça ao coordenador para reiniciar.');
     const m=q.options?.data||{};
     check(m.celular==='00000000000','Use somente o número de ensaio 00000000000.');
     check(/^demo[\s-]/i.test(hstr(m.nome,60)),'Comece o nome fictício com DEMO; não use seu nome real.');
     const salt=randomBytes(16), record={id:randomUUID(),email:mail,ramo:key,nome:hstr(m.nome,60),celular:m.celular,salt,pass:scryptSync(q.password,salt,32)};
     users.set(record.id,record);return reply(login(record));
    }
    if(p==='/__demo/rpc'){
     const a=q.args||{}, pub=agenda(String(a.p_slug||''));
     if(q.name==='agenda_publica')return reply(pub?{clinica:pub.config.titulo,config:{...pub.config,whatsapp:''},hoje:day(),agora:'00:00',ocupados:occupied(pub)}:null);
     if(q.name==='agendar_online_multi'){
      check(pub,'Agenda de ensaio indisponível.');
      const n=hstr(a.p_nome,80), start=mins(a.p_hora), picked=hstr(a.p_profissional,100), data=hstr(a.p_data,10), dia=day();
      check(/^demo[\s-]/i.test(n)&&/^0000000000[01]$/.test(a.p_telefone),'Use um nome começando com DEMO e o WhatsApp fictício 00000000001.');
      check(/^\d{4}-\d{2}-\d{2}$/.test(data)&&data>=dia&&data<=moveDay(dia,pub.config.diasMax||30),'Data fora do ensaio.');
      check(Array.isArray(a.p_servicos)&&a.p_servicos.length>=1&&a.p_servicos.length<=8&&Number.isFinite(start),'Confira os horários e serviços.');
      const servs=a.p_servicos.map(x=>pub.config.servicos.find(y=>y.nome===x.servico));check(servs.every(Boolean),'Serviço indisponível.');
      const profs=pub.config.profissionais||[], options=picked?[picked]:profs.length?profs:[''];
      check(!picked||profs.includes(picked),'Profissional indisponível.');
      const ocup=occupied(pub), periodos=pub.config.horarios[new Date(data+'T12:00:00Z').getUTCDay()]||[];
      const ajustar=(x,p)=>pub.config.ajustes?.[p]?.[x.nome]||{};
      const final=p=>start+servs.reduce((t,x)=>t+(+ajustar(x,p).duracao||+x.duracao||30),0);
      const prof=options.find(p=>!(pub.config.bloqueios||[]).includes(data)&&periodos.some(([i,f])=>mins(i)<=start&&final(p)<=mins(f))
         &&!ocup.some(o=>o.d===data&&o.i<final(p)&&o.f>start&&(!o.p||!p||o.p===p)));
      check(prof!==undefined,'Horário indisponível. Escolha outro.');
      let cursor=start;
      const itens=servs.map(x=>{const aj=ajustar(x,prof), duracao=+aj.duracao||+x.duracao||30, hora=hm(cursor),id=randomUUID();
       cursor+=duracao;put({clinica_id:pub.clinica_id,colecao:'agendamentos',id,excluido:false,dados:{
        id,data,hora,duracao,profissional:prof,procedimento:x.nome,status:'Agendado',valor:aj.preco??x.preco??0,origem:'online',nomeOnline:n,telefoneOnline:a.p_telefone}});
       return {servico:x.nome,hora}
      });
      return reply({clinica:pub.config.titulo,endereco:'',whatsapp:'',itens});
     }
     check(isLocal&&user,'Entre na conta de ensaio.');
     if(q.name==='aceitar_convites')return reply(null);
     if(q.name==='lm_e_mestre')return reply(false);
     if(q.name==='criar_clinica'){
      check(!cl&&a.p_cpf==='12345678909'&&!a.p_cnpj,'Use somente o CPF de ensaio 12345678909, sem CNPJ.');
      const nome=hstr(a.p_nome,72);check(/^demo[\s-]/i.test(nome),'Comece o nome do negócio com DEMO.');
      const id=randomUUID();user.clinic=id;clinicas.set(id,{id,nome,ativa:true,valido_ate:moveDay(day(),7),plano:'teste',segmento:''});return reply(id);
     }
     if(q.name==='bs_segmento_definir_para'){
      check(cl&&a.p_clinica===cl.id&&a.p_segmento===user.ramo&&(!cl.segmento||cl.segmento===a.p_segmento),'Escolha o mesmo ramo do e-mail de ensaio.');
      cl.segmento=a.p_segmento;return reply({segmento:cl.segmento});
     }
     return reply(null,{message:'Esta função não faz parte do ambiente de ensaio.'});
    }
    if(p==='/__demo/table'&&isLocal){
     check(user,'Entre na conta de ensaio.');
     const filters=Array.isArray(q.filters)?q.filters:[];
     const match=x=>filters.every(([op,k,v])=>op==='eq'?x[k]===v:op==='gt'?x[k]>v:false);
     if(q.table==='membros'&&q.action==='select')return reply(cl?[{clinica_id:cl.id,papel:'admin',clinicas:cl}]:[]);
     check(cl,'Crie o negócio de ensaio primeiro.');
     if(q.table==='agenda_online'&&q.action==='upsert'){
      const a=q.payload;check(a?.clinica_id===cl.id&&slugOk(a.slug),'Use um endereço começando com demo-, com até 39 caracteres.');
      check(![...agendas.values()].some(x=>x.clinica_id!==cl.id&&x.slug===a.slug),'duplicate agenda');
      check(a.config&&Array.isArray(a.config.servicos)&&a.config.horarios,'Confira a agenda.');
      a.config={...a.config,whatsapp:'',endereco:''};agendas.set(cl.id,a);return reply(null);
     }
     check(q.table==='registros','Tabela não disponível no ensaio.');
     const rows=[...registros.values()].filter(x=>x.clinica_id===cl.id&&match(x)).sort((a,b)=>a.seq-b.seq);
     if(q.action==='select')return reply(q.single?(rows[0]||null):rows.slice(0,Math.min(q.limit||250,250)));
     if(q.action==='insert'){
      const r=q.payload;check(r?.clinica_id===cl.id&&/^[a-z0-9_]{1,35}$/i.test(r.colecao)&&typeof r.id==='string'&&r.id.length<100,'Registro fora da conta de ensaio.');
      if(rows.some(x=>x.colecao===r.colecao&&x.id===r.id))return reply(null,{message:'Registro já existe',code:'23505'});
      return reply([put(r)]);
     }
     if(q.action==='update'){
      if(rows.length!==1)return reply([]);
      const r=rows[0];return reply([put({...r,dados:q.payload.dados,excluido:!!q.payload.excluido})]);
     }
    }
    return send(404,'Operação não habilitada.');
   }
   if(req.method!=='GET'&&req.method!=='HEAD')return send(405,'Método não permitido.');
   if(p==='/')return send(200,linkRoot());
   if(p==='/__demo/stats'&&isLocal&&u.searchParams.get('chave')===resetToken)return send(200,JSON.stringify(stats()),'application/json');
   if(p==='/__demo/coordenar'&&isLocal&&u.searchParams.get('chave')===resetToken)
    return send(200,layout('Coordenador OS 010','<h1>Reiniciar ensaio OS 010</h1><p>Fecha a rodada e apaga só as seis contas de ensaio e seus lançamentos, em memória.</p><form method="post" action="/__demo/reset?chave='+resetToken+'"><button>Reiniciar rodada inteira</button></form>'));
   if(p==='/__demo/client.js')return send(200,'('+demoClient.toString()+')();','application/javascript; charset=utf-8');
   if(p==='/__demo/versao.json')return send(200,sourceVersion,'application/json');
   if(p==='/__demo/assinatura.json')return send(200,JSON.stringify({teste_dias:7,cartao_no_teste:false}),'application/json');
   if(p==='/__demo/whatsapp'&&isLocal){
    const pasted=String(u.searchParams.get('texto')||'');
    const match=pasted.match(/https?:\/\/[^\s]+\/a\/(demo-[a-z0-9-]{1,34})/)?.[1];
    if(!match||!agenda(match))return send(404,'Link fictício não encontrado.');
    return send(200,layout('WhatsApp simulado','<h1>WhatsApp simulado</h1><p>Nada foi enviado. Este é o link da agenda de ensaio:</p><p><a href="/a/'+match+'">/a/'+match+'</a></p><p>Para celular na mesma rede, use o endereço LAN mostrado no terminal e acrescente esse caminho.</p>'));
   }
   if(p==='/app/'||p==='/app/index.html')return send(200,renderPage(sourceApp,false));
   if(p==='/a/'||p==='/a/index.html'||slugOk(p.slice(3))&&p.startsWith('/a/'))return send(200,renderPage(sourceAgenda,true));
   const ext=extname(p),path=resolve(dir,'.'+p);
   if(!owns(MIME,ext)||!/^\/(app|vendor|ditado|brand|modelos-clinicos|img|registro-facial|estetmapa|pes)\//.test(p)||/\/(?:sw\.js|.*\.test\.mjs|\.{1,2})(?:\/|$)/.test(p)||!path.startsWith(dir+sep))return send(404,'Fora do ensaio.');
   const real=await realpath(path).catch(()=>null);
   if(!real||!real.startsWith(dir+sep)||!(await stat(real)).isFile())return send(404,'Arquivo indisponível.');
   return send(200,await readFile(real),MIME[ext]);
  }catch(e){if(req.method==='POST')return reply(null,{message:e.message});return send(400,'Solicitação recusada.')}
 });
 return {server,stats,resetToken};
}

function demoClient(){
 const key='blackflow-os010-demo-token';
 const ramo=new URLSearchParams(location.search).get('ramo');
 async function api(path,body){
  const r=await fetch('/__demo/'+path,{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+(sessionStorage.getItem(key)||'')},body:JSON.stringify(body)});
  return r.json();
 }
 function authCall(method){
  return async (args={})=>{
   const r=await api('auth',{...args,method});
   if(r.data?.session)sessionStorage.setItem(key,r.data.session.access_token);
   if(method==='signOut'||(!r.data?.session&&method==='getSession'))sessionStorage.removeItem(key);
   return r;
  };
 }
 function builder(table){
  const q={table,action:'select',filters:[]};
  const b={select(){return b},eq(k,v){q.filters.push(['eq',k,v]);return b},gt(k,v){q.filters.push(['gt',k,v]);return b},
   order(){return b},limit(n){q.limit=n;return b},maybeSingle(){q.single=true;return b},single(){q.single=true;return b},
   insert(x){q.action='insert';q.payload=x;return b},upsert(x){q.action='upsert';q.payload=x;return b},update(x){q.action='update';q.payload=x;return b},
   then(ok,err){return api('table',q).then(ok,err)}};
  return b;
 }
 const off=async()=>({data:null,error:{message:'Serviço externo desativado no ensaio.'}});
 window.supabase={createClient:()=>({auth:{
  signUp:authCall('signUp'),signInWithPassword:authCall('signInWithPassword'),getSession:authCall('getSession'),
  signOut:authCall('signOut'),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
  resetPasswordForEmail:off,verifyOtp:off,resend:off},
  rpc:(name,args)=>api('rpc',{name,args}),from:builder,functions:{invoke:off},channel:()=>({on(){return this},subscribe(){return this},unsubscribe(){return this}})})};
 const routeSafe=function(url){
  try{const u=new URL(url,location.href);
   if(u.origin===location.origin||u.protocol==='data:'||u.protocol==='blob:')return u.href;
   if(u.hostname==='wa.me')return '/__demo/whatsapp?texto='+encodeURIComponent(u.searchParams.get('text')||'');
  }catch{}
  return null;
 };
 const open=window.open.bind(window);
 window.open=(url,...args)=>{const safe=routeSafe(url);if(safe)return open(safe,...args);alert('Saída externa desativada nesta demonstração.');return null};
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href]');if(!a)return;
  const safe=routeSafe(a.href);
  if(!safe){e.preventDefault();e.stopImmediatePropagation();alert('Saída externa desativada nesta demonstração.');return;}
  if(a.hostname==='wa.me')a.href=safe;
 },true);
 if(ramo){
  const obs=new MutationObserver(()=>{
   const m=document.querySelector('#au_email');
   if(m&&!m.dataset.demoSugestao){m.dataset.demoSugestao='1';m.placeholder=ramo+'@os010.test'}
  });
  obs.observe(document.documentElement,{childList:true,subtree:true});
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [checkout,port='8780',mode]=process.argv.slice(2);
 check(checkout,'Uso: node scripts/ensaio-os010.mjs CAMINHO_DO_CHECKOUT [PORTA] [--telefone-lan]');
 const lan=mode==='--telefone-lan';
 const {server,resetToken}=await createDemo({checkout,telefone:lan});
 server.listen(Number(port),lan?'0.0.0.0':'127.0.0.1',()=>{
  const {port:n}=server.address();
  console.log('BlackFlow '+VERSION+' • sem acesso a banco, pacientes, e-mail ou pagamentos reais');
  console.log('Início: http://127.0.0.1:'+n+'/');
  console.log('Coordenador: http://127.0.0.1:'+n+'/__demo/coordenar?chave='+resetToken);
  if(lan)console.log('Celular: na rede privada, use http://IP_DO_COMPUTADOR:'+n+'/a/demo-NOME. Não abra a porta na internet.');
 });
}
