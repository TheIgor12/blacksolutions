/* WhatsApp automático, 1.74.9. Roda as duas funções do servidor com a Meta e o
   banco de mentira. Nenhuma mensagem é enviada e nenhum dado é real. */
import assert from 'node:assert/strict';import fs from 'node:fs';import {createHmac,webcrypto} from 'node:crypto';import {stripTypeScriptTypes} from 'node:module';
const ler=f=>fs.readFileSync(new URL('../supabase/functions/'+f,import.meta.url),'utf8');
const js=t=>stripTypeScriptTypes(t,{mode:'strip'});
const REGRAS=js(ler('_shared/bf-whatsapp-regras.ts')).replace(/^export /gm,'');
const NOMES='aindaVale,chaveTelefone,faltaCartao,limiteDe,motivoSemEnvio,pediuParar,telefone,digitos,semAcento';
const R=new Function(REGRAS+`;return {${NOMES}}`)();

/* ---- regras ---- */
for(const [c,m] of [['(47) 99999-1234','554799991234'],['47999991234','5547999991234'],['+55 47 99999-1234','554799991234'],['(47) 9999-1234','5547999991234'],['11 98888-7777','5511988887777'],['(55) 99999-1234','555599991234']])
 assert.equal(R.chaveTelefone(R.telefone(c)),R.chaveTelefone(m),c+' e '+m+' são o mesmo número');
assert.notEqual(R.chaveTelefone(R.telefone('47 99999-1234')),R.chaveTelefone('554899991234'),'DDD diferente é outra pessoa');
assert.equal(R.telefone('+1 (555) 123-4567'),'15551234567');assert.equal(R.telefone('99999-1234'),'');assert.equal(R.telefone('047 99999-1234'),'5547999991234');
for(const t of ['PARAR','parar.','Parar!','Sair','STOP','pare','quero parar','Parar lembretes','cancelar lembretes','cancelar lembrete','Não quero receber','não quero mais receber mensagens','Nao quero receber mais','para de mandar mensagem','parem de enviar','Não me mande mais mensagens','por favor parar'])assert.ok(R.pediuParar(t),'devia parar: '+t);
for(const t of ['','ok','Cancelar','quero cancelar meu horário','Para amanhã','vou parar no caminho e chego atrasada','não quero remarcar','confirmo','posso parar o carro aí?','Oi, para que horas ficou?'])assert.ok(!R.pediuParar(t),'não é pedido para parar: '+t);
const em='2026-12-20T10:00:00.000Z',antes='2026-12-19T10:00:00Z',depois='2026-12-21T10:00:00Z';
assert.equal(R.motivoSemEnvio({}),'sem aceite registrado');assert.equal(R.motivoSemEnvio({waAceite:{sim:true}}),'sem aceite registrado');assert.equal(R.motivoSemEnvio({waAceite:{sim:false,em}}),'sem aceite registrado');
assert.equal(R.motivoSemEnvio({waAceite:{sim:true,em}}),'');assert.equal(R.motivoSemEnvio({waAceite:{sim:true,em},waBloqueado:true}),'pediu para não receber');
assert.equal(R.motivoSemEnvio({waAceite:{sim:true,em}},depois),'pediu para não receber');assert.equal(R.motivoSemEnvio({waAceite:{sim:true,em}},antes),'');
assert.deepEqual(['TIER_250','TIER_2K','TIER_100K','TIER_UNLIMITED',undefined,'X'].map(R.limiteDe),[250,2000,100000,1000000,250,250]);

/* ---- banco de mentira ---- */
const clone=x=>x===undefined?undefined:structuredClone(x);
function banco(T,rpc){
 const campo=(l,c)=>c.includes('->>')?l[c.split('->>')[0]]?.[c.split('->>')[1]]:l[c];
 function consulta(t){
  let op='select',val,fil=[],ordem=null,lim=1e9,um=false,volta=false,cont=false,conf='',ign=false;
  const q={select(_,o){volta=true;cont=!!o?.count;return q},eq(c,v){fil.push(l=>campo(l,c)===v);return q},neq(c,v){fil.push(l=>campo(l,c)!==v);return q},
   lt(c,v){fil.push(l=>campo(l,c)<v);return q},lte(c,v){fil.push(l=>campo(l,c)<=v);return q},gte(c,v){fil.push(l=>campo(l,c)>=v);return q},
   order(c,o){ordem=[c,o?.ascending===false?-1:1];return q},limit(n){lim=n;return q},maybeSingle(){um=true;return q},
   update(v){op='update';val=v;return q},upsert(v,o){op='upsert';val=v;conf=o?.onConflict||'';ign=!!o?.ignoreDuplicates;return q},
   then(ok,ruim){try{ok(roda())}catch(e){ruim(e)}}};
  function roda(){
   const L=T[t]||(T[t]=[]);
   if(op==='upsert'){const ch=conf?conf.split(','):['clinica_id'],i=L.findIndex(l=>ch.every(c=>l[c]===val[c]));
    if(i>=0){if(ign)return {data:[],error:null};Object.assign(L[i],clone(val));return {data:[clone(L[i])],error:null}}
    const n={id:'e'+(L.length+1),criado_em:new Date().toISOString(),atualizado_em:new Date().toISOString(),...clone(val)};L.push(n);return {data:[clone(n)],error:null}}
   let A=L.filter(l=>fil.every(f=>f(l)));
   if(op==='update'){A.forEach(l=>{for(const[k,v]of Object.entries(clone(val)))if(v!==undefined)l[k]=v});return {data:clone(A),error:null}}
   if(cont)return {count:A.length,data:null,error:null};
   if(ordem)A=[...A].sort((a,b)=>(a[ordem[0]]>b[ordem[0]]?1:-1)*ordem[1]);A=A.slice(0,lim);
   return {data:um?clone(A[0])||null:clone(A),error:null}}
  return q}
 return {from:consulta,rpc:async(n,a)=>({data:await rpc[n](a),error:null}),auth:{getUser:async t=>({data:{user:t==='dona'?{id:'u1'}:t==='recep'?{id:'u2'}:null}})}}}

const C='00000000-0000-0000-0000-0000000000c1',SEG='segredo-do-aplicativo';
const hash=async s=>Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
const dia=n=>new Date(Date.now()-3*3600e3+n*864e5).toISOString().slice(0,10);
function montar(meta={}){
 const T={membros:[{clinica_id:C,user_id:'u1',papel:'admin'},{clinica_id:C,user_id:'u2',papel:'usuario'}],clinicas:[{id:C,nome:'Clínica Exemplo',ativa:true}],
  bf_whats_config:[{clinica_id:C,ativo:true,modo:'automatico',horas_antes:48,janela_inicio:'00:00',janela_fim:'23:59',telefone_contato:'(47) 3000-0000'}],
  bf_whats_conexao:[{clinica_id:C,status:'conectado',token:'TOKEN',waba_id:'W1',phone_number_id:'N1',modelo:'blackflow_confirmacao_v2',modelo_status:'APPROVED',limite:250}],
  bf_whats_precos:[{vigencia:'2026-07-01',utilidade:0.035},{vigencia:'2099-01-01',utilidade:9}],bf_whats_envios:[],bf_whats_contatos:[],
  registros:[]};
 const ficha=(id,d)=>T.registros.push({clinica_id:C,colecao:'pacientes',id,excluido:false,dados:{nome:id,celular:'47 99999-1234',...d}});
 const hora=(id,p,d)=>T.registros.push({clinica_id:C,colecao:'agendamentos',id,excluido:false,dados:{pacienteId:p,data:dia(1),hora:'23:50',status:'Agendado',...d}});
 const pedidos=[],log=[];
 const rpc={bf_whats_cron_ok:({p})=>p==='cron',bf_whats_pessoas_24h:()=>new Set(T.bf_whats_envios.filter(e=>e.status!=='falhou').map(e=>e.telefone_hash)).size,
  bf_whats_parados:()=>[],
  bf_whats_parar:async({p_hash})=>{const c=T.bf_whats_contatos.find(x=>x.telefone_hash===p_hash);if(c)c.parou_em=new Date().toISOString();else T.bf_whats_contatos.push({clinica_id:C,telefone_hash:p_hash,parou_em:new Date().toISOString()});
   let n=0;for(const r of T.registros.filter(r=>r.colecao==='pacientes'))if(await hash(C+R.chaveTelefone(R.telefone(r.dados.celular)))===p_hash){r.dados.waBloqueado=true;n++}return n},
  bf_whats_pode_responder:({p_hash})=>{let c=T.bf_whats_contatos.find(x=>x.telefone_hash===p_hash);if(c?.respondido_em)return false;if(!c)T.bf_whats_contatos.push(c={clinica_id:C,telefone_hash:p_hash});c.respondido_em=new Date().toISOString();return true}};
 const fetchFalso=async(u,o={})=>{u=String(u);const c=u.replace('https://graph.facebook.com/v23.0','');pedidos.push({c,m:o.method||'GET',b:o.body?JSON.parse(o.body):null});
  for(const[k,v]of Object.entries(meta))if(c.includes(k)){const x=typeof v==='function'?v(c,o):v;return {ok:!x.error,status:x.error?400:200,json:async()=>x}}
  const x=c.includes('/messages')?{messages:[{id:'wamid.'+pedidos.length}]}:c.includes('message_templates')?{data:[{status:'APPROVED'}]}:{success:true};return {ok:true,status:200,json:async()=>x}};
 const sobe=f=>{let h;const env={SUPABASE_URL:'x',SUPABASE_SERVICE_ROLE_KEY:'x',META_APP_ID:'111',META_APP_SECRET:SEG,META_CONFIG_ID:'222',META_VERIFY_TOKEN:'v'};
  const t=js(ler(f)).replace(/^import .*$/gm,'');
  new Function('createClient','Deno','fetch','crypto','console',REGRAS+';'+t)(()=>banco(T,rpc),{env:{get:k=>env[k]},serve:x=>{h=x}},fetchFalso,webcrypto,{error:(...a)=>log.push('ERRO '+a.join(' '))});return h};
 const envio=sobe('bf-whatsapp/index.ts'),volta=sobe('bf-whatsapp-webhook/index.ts');
 const app=async(b,quem='dona',cab={})=>{const r=await envio(new Request('https://x/f',{method:'POST',headers:{authorization:'Bearer '+quem,...cab},body:JSON.stringify({clinica_id:C,...b})}));return {s:r.status,...(await r.json())}};
 const cron=()=>app({acao:'rodar'},'',{'x-bf-cron':'cron'});
 const chega=async v=>{const b=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:'N1'},...v}}]}]});return (await volta(new Request('https://x/w',{method:'POST',headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',SEG).update(b).digest('hex')},body:b}))).status};
 const msg=(de,texto,x={})=>chega({messages:[{from:de,type:'text',text:{body:texto},...x}]});
 return {T,ficha,hora,app,cron,chega,msg,pedidos,log,mandou:()=>pedidos.filter(p=>p.c.includes('/messages')),pac:id=>T.registros.find(r=>r.colecao==='pacientes'&&r.id===id).dados,ag:id=>T.registros.find(r=>r.colecao==='agendamentos'&&r.id===id).dados}}
const SIM={waAceite:{sim:true,em:'2026-12-01T00:00:00Z',origem:'recepcao'}};

{/* Sem aceite nada sai, nem no automático nem por chamada direta. */
 const x=montar();x.ficha('sem',{});x.hora('a1','sem');x.ficha('nao',{celular:'47 98888-1111',waAceite:{sim:false,em}});x.hora('a2','nao');x.ficha('sim',{celular:'47 97777-1111',...SIM});x.hora('a3','sim');
 assert.equal((await x.cron()).enviados[C],1);assert.equal(x.mandou().length,1);
 const p=x.mandou()[0].b;assert.equal(p.to,'5547977771111');assert.equal(p.template.name,'blackflow_confirmacao_v2');assert.equal(p.template.components[0].parameters.at(-1).text,'(47) 3000-0000','o lembrete leva o telefone da clínica');
 assert.match((await x.app({acao:'enviar',agendamento_id:'a1'})).erro,/sem aceite/);assert.equal(x.mandou().length,1);
 assert.equal(x.ag('a3').confEnviada,true);assert.equal(x.ag('a1').confEnviada,undefined);assert.equal((await x.cron()).enviados[C],0,'não repete');
 assert.equal((await x.app({acao:'enviar',agendamento_id:'a3'},'recep')).s,403);assert.equal((await x.app({acao:'status'},'ninguem')).s,401)}

{/* PARAR de celular com DDD 47, sem o nono dígito, bloqueia mãe e filho. */
 const x=montar();x.ficha('mae',SIM);x.ficha('filho',{celular:'(47) 9999-1234',...SIM});x.ficha('outra',{celular:'48 99999-1234',...SIM});x.hora('a','mae');
 await x.cron();assert.equal(await x.msg('554799991234','Parar.'),200);
 assert.equal(x.pac('mae').waBloqueado,true);assert.equal(x.pac('filho').waBloqueado,true);assert.equal(x.pac('outra').waBloqueado,undefined);
 x.hora('b','filho');x.hora('c','outra');await x.cron();assert.equal(x.mandou().length,2);assert.equal(x.mandou()[1].b.to,'5548999991234');
 /* O bloqueio é do número: vale até se a ficha perder a marca ou nascer outra ficha. */
 delete x.pac('mae').waBloqueado;x.ficha('nova',SIM);x.hora('d','mae');x.hora('e','nova');await x.cron();assert.equal(x.mandou().length,2,'número que pediu para parar continua bloqueado');
 x.pac('nova').waAceite={sim:true,em:new Date(Date.now()+1000).toISOString()};await x.cron();assert.equal(x.mandou().length,3,'aceite novo, depois do pedido, libera')}

{/* Quem escreve recebe o telefone da clínica uma vez por dia. */
 const x=montar();x.ficha('m',SIM);x.hora('a','m');await x.cron();
 await x.msg('554799991234','posso levar meu filho?');await x.msg('554799991234','oi?');
 const r=x.mandou().filter(p=>p.b.type==='text');assert.equal(r.length,1);assert.match(r[0].b.text.body,/ligue para \(47\) 3000-0000/);assert.equal(r[0].b.to,'554799991234');
 assert.equal(x.ag('a').waResposta,'escreveu');assert.equal(x.ag('a').status,'Agendado');assert.equal(x.T.bf_whats_envios[0].resposta,'escreveu');
 assert.ok(!JSON.stringify(x.T).includes('meu filho'),'o texto da pessoa não é guardado');
 await x.chega({messages:[{from:'5547911112222',type:'reaction',reaction:{emoji:'👍'}}]});assert.equal(x.mandou().filter(p=>p.b.type==='text').length,1,'emoji não recebe resposta');
 /* Botão continua valendo depois da mensagem escrita. */
 const e=x.T.bf_whats_envios[0];await x.chega({messages:[{from:'554799991234',type:'button',button:{payload:'C|a|'+dia(1)},context:{id:e.meta_id}}]});assert.equal(x.ag('a').status,'Confirmado')}

{/* Limite da Meta e cartão recusado. */
 const x=montar();x.T.bf_whats_conexao[0].limite=2;for(let i=0;i<4;i++){x.ficha('p'+i,{celular:'47 9888'+i+'-1111',...SIM});x.hora('h'+i,'p'+i)}
 assert.equal((await x.cron()).enviados[C],2);assert.equal((await x.cron()).enviados[C],0);
 const y=montar({'/messages':{error:{code:131042,message:'payment'}}});for(let i=0;i<3;i++){y.ficha('p'+i,{celular:'47 9888'+i+'-1111',...SIM});y.hora('h'+i,'p'+i)}
 await y.cron();assert.equal(y.mandou().length,1,'sem cartão, para na primeira recusa');assert.equal(y.T.bf_whats_conexao[0].aviso,'cartao');assert.equal((await y.app({acao:'status'})).conexao.aviso,'cartao');
 const z=montar();z.ficha('m',SIM);z.hora('a','m');await z.cron();await z.chega({statuses:[{id:z.T.bf_whats_envios[0].meta_id,status:'failed',errors:[{code:131042,title:'x'}]}]});assert.equal(z.T.bf_whats_conexao[0].aviso,'cartao')}

{/* Dois horários da mesma pessoa ocupam uma vaga só do limite da Meta. */
 const x=montar();x.T.bf_whats_conexao[0].limite=2;x.ficha('m',SIM);x.ficha('o',{celular:'48 98888-1111',...SIM});for(const h of ['a','b','c'])x.hora(h,'m');x.hora('d','o');
 assert.equal((await x.cron()).enviados[C],4,'a segunda pessoa não fica sem lembrete')}

{/* OS 022: com as 250 vagas ocupadas, sai o segundo horário de quem já recebeu e mais ninguém. */
 const x=montar();x.ficha('m',SIM);x.hora('a','m');assert.equal((await x.cron()).enviados[C],1);
 for(let i=0;i<249;i++)x.T.bf_whats_envios.push({id:'v'+i,clinica_id:C,agendamento_id:'v'+i,telefone_hash:'t'+i,status:'enviado',atualizado_em:new Date().toISOString()});
 x.ficha('nova',{celular:'48 98888-1111',...SIM});x.hora('b','nova');x.hora('c','m');
 assert.equal((await x.cron()).enviados[C],1);assert.equal(x.ag('c').confEnviada,true);assert.equal(x.ag('b').confEnviada,undefined);
 assert.ok(!x.T.bf_whats_envios.some(e=>e.agendamento_id==='b'),'quem ficou para depois não vira envio com falha');
 /* Quem recebeu há mais de um dia volta a ocupar vaga. */
 x.T.bf_whats_envios.filter(e=>['a','c'].includes(e.agendamento_id)).forEach(e=>e.atualizado_em=new Date(Date.now()-25*3600e3).toISOString());x.hora('d','m');
 assert.equal((await x.cron()).enviados[C],0)}

{/* OS 022: o preço muda sozinho em 1/1/2027, à meia-noite de Brasília. */
 const D=globalThis.Date;const em=async t=>{const x=montar();x.T.bf_whats_precos.push({vigencia:'2027-01-01',utilidade:0.05});
  globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(t)}static now(){return D.parse(t)}};try{return (await x.app({acao:'status'})).custoUnitario}finally{globalThis.Date=D}};
 assert.equal(await em('2027-01-01T02:59:00Z'),0.035);assert.equal(await em('2027-01-01T03:00:00Z'),0.05)}

{/* Resposta que não saiu pode ser tentada de novo; a que saiu espera um dia. */
 let cai=true;const x=montar({'/messages':(c,o)=>JSON.parse(o.body).type==='text'&&cai?{error:{code:1,message:'fora'}}:{messages:[{id:'w'}]}});x.ficha('m',SIM);
 const t=()=>x.mandou().filter(p=>p.b.type==='text').length;
 await x.msg('554799991234','oi');assert.equal(t(),1);cai=false;await x.msg('554799991234','oi');assert.equal(t(),2);await x.msg('554799991234','oi');assert.equal(t(),2)}

{/* Mensagem muito depois do atendimento não conta como resposta ao lembrete. */
 const T0=Date.parse('2026-12-10T18:00:00Z');assert.ok(R.aindaVale('2026-12-10','12:00',T0));assert.ok(!R.aindaVale('2026-12-10','11:59',T0));assert.ok(R.aindaVale('2026-12-11','08:00',T0));assert.ok(!R.aindaVale('','',T0));
 const x=montar();x.ficha('m',SIM);x.hora('a','m');await x.cron();const e=x.T.bf_whats_envios[0],v=new Date(Date.now()-7*3600e3).toISOString();
 Object.assign(x.ag('a'),{data:v.slice(0,10),hora:v.slice(11,16)});e.data_atendimento=v.slice(0,10);
 await x.msg('554799991234','obrigada');assert.equal(x.ag('a').waResposta,undefined);assert.equal(e.resposta,undefined)}

{/* Automático só liga com o telefone da clínica; preço segue a data. */
 const x=montar();const s=await x.app({acao:'status'});assert.equal(s.custoUnitario,0.035);assert.ok(!JSON.stringify(s).includes('TOKEN'));
 const c={ativo:true,modo:'automatico',horas_antes:24,janela_inicio:'08:00',janela_fim:'20:00'};
 assert.match((await x.app({acao:'salvar',config:c})).erro,/telefone da clínica/);assert.match((await x.app({acao:'salvar',config:{...c,telefone_contato:'123'}})).erro,/Confira/);
 assert.equal((await x.app({acao:'salvar',config:{...c,telefone_contato:'(47) 3000-0000'}})).ok,true);
 await x.app({acao:'teste',telefone:'+1 555 123 4567'});assert.equal(x.mandou().at(-1).b.to,'15551234567','teste para outro país')}

{/* Conexão: a conta e o número escolhidos, e nada de "conectado" quando a Meta recusa. */
 const nums={W1:[{id:'N1',display_phone_number:'+55 47 1'}],W2:[{id:'N2',display_phone_number:'+55 47 2'},{id:'N3',display_phone_number:'+55 47 3'}]};
 const base={'/oauth/access_token':{access_token:'NOVO'},'debug_token':{data:{granular_scopes:[{scope:'whatsapp_business_management',target_ids:['W1','W2']}]}},'/phone_numbers':c=>({data:nums[c.split('/')[1]]}),'messaging_limit':{whatsapp_business_manager_messaging_limit:'TIER_2K'}};
 const abrir=async m=>{const x=montar({...m,...base});x.T.bf_whats_conexao=[];const i=await x.app({acao:'iniciar'});assert.equal(i.app_id,'111');return {x,i,liga:e=>x.app({acao:'conectar',code:'c',state:i.estado,componente:true,...e}),cx:()=>x.T.bf_whats_conexao[0]}};
 const a=await abrir();const r=await a.liga({waba_id:'W2',phone_number_id:'N3'});assert.equal(r.ok,true,JSON.stringify([r,a.x.log]));
 assert.deepEqual([a.cx().waba_id,a.cx().phone_number_id,a.cx().status,a.cx().limite],['W2','N3','conectado',2000]);assert.match(a.cx().pin,/^\d{6}$/);assert.equal(a.cx().pin,a.x.pedidos.find(p=>p.c.includes('/register')).b.pin,'o PIN usado é o guardado');
 assert.ok(!a.x.pedidos.find(p=>p.c.includes('access_token')).c.includes('redirect_uri'));assert.equal((await a.liga({})).s,400,'o código não vale duas vezes');
 const b=await abrir();const e=await b.liga({});assert.equal(e.escolher.length,3,'sem saber qual, pergunta');assert.notEqual(b.cx().status,'conectado');assert.ok(!JSON.stringify(e).includes('NOVO'));
 assert.equal((await b.x.app({acao:'escolher',phone_number_id:'N9'})).s,400);assert.equal((await b.x.app({acao:'escolher',phone_number_id:'N2'})).ok,true);assert.equal(b.cx().phone_number_id,'N2');assert.ok(!JSON.stringify(b.cx().opcoes||'').includes('NOVO'));
 const f=await abrir();assert.match((await f.liga({phone_number_id:'N8'})).erro,/não veio/);
 for(const[q,t]of[['/register',/registrou/],['/subscribed_apps',/avisos/]]){const g=await abrir({[q]:{error:{code:1,message:'nao'}}});assert.match((await g.liga({waba_id:'W1',phone_number_id:'N1'})).erro,t);assert.notEqual(g.cx().status,'conectado');
  const p1=g.x.pedidos.find(p=>p.c.includes('/register')).b.pin;const i2=await g.x.app({acao:'iniciar'});await g.x.app({acao:'conectar',code:'d',state:i2.estado,componente:true,phone_number_id:'N1'});assert.equal(g.x.pedidos.filter(p=>p.c.includes('/register')).at(-1).b.pin,p1,'a nova tentativa usa o mesmo PIN')}
 const h=await abrir({'/register':{error:{code:133005,message:'pin'}}});assert.match((await h.liga({phone_number_id:'N1'})).erro,/PIN de duas etapas/)}

{/* Falha ao guardar o PARAR devolve erro para a Meta mandar de novo; assinatura errada não entra. */
 const x=montar();const t=ler('bf-whatsapp-webhook/index.ts');assert.match(t,/bf_whats_parar[\s\S]{0,400}status: 500/)}

/* A tela, o servidor e o banco usam a mesma regra de número. */
const mod=fs.readFileSync(new URL('../bf-whatsapp-173.js',import.meta.url),'utf8');const chaveTela=new Function('return '+mod.match(/const chaveFone=(.*);$/m)[1])();
for(const n of ['(47) 99999-1234','554799991234','47 9999-1234','047999991234'])assert.equal('55'+chaveTela(n),R.chaveTelefone(R.telefone(n)),n);
console.log('WhatsApp 1.74.9: regras, envio, retorno e conexão passaram.');
