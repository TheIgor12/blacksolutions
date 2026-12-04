/* Ensaio dos handlers exatos: Deno, banco e Asaas em memória, rede proibida. */
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
const base=new URL('../supabase/functions/', import.meta.url);
const clinic='11111111-1111-4111-8111-111111111111', outra='22222222-2222-4222-8222-222222222222';
let cb, seed;
let habilitarHomologado=false, habilitarPixClinico=false;
const tokenClinico='mock-token-sem-uso-fora-do-teste-0001', hashClinico=createHash('sha256').update(tokenClinico).digest('hex');
const titularFicticio={documento:'52998224725',cep:'00000000',numero:'1',cartao:{numero:'4111111111111111',mes:'12',ano:'2099',ccv:'123',titular:'Pessoa de Ensaio'}};
globalThis.Deno={env:{get:k=>k==='ASAAS_PIX_CLINICO_HOMOLOGADO'?(habilitarPixClinico?'true':''):k==='ASAAS_CHECKOUT_ORDINARIO_HOMOLOGADO'?(habilitarHomologado?'true':''):k==='ASAAS_CHAVE'?'ficticio-sem-acesso-e-sem-chave-real':k==='ASAAS_BASE'?'https://api-sandbox.asaas.com/v3':k==='ASAAS_AMBIENTE'?'sandbox':'fixture'},serve:f=>{cb=f}};
globalThis.fixtureSupabase=()=>({auth:{getUser:async()=>({data:{user:{id:'ficticio',email:'pessoa@example.test'}}})},rpc:async(n,x)=>{
 if(seed.rpcErro)return {data:null,error:{message:'mock indisponível'}};
 if(n==='bf_checkout_clinico_confirmar_pix'){
   const b=seed.db.bs_assinaturas[0], c=seed.db.clinicas[0];
   if (!b || b.status==='CANCELADA' || b.cancelado_em || b.forma!=='pix'|| b.valor!==x.p_valor ||
       c.segmento!==x.p_segmento || b.plano!==x.p_segmento || b.asaas_cliente!==x.p_cliente || b.asaas_assinatura!==x.p_assinatura)
     return {data:null,error:null};
   const fim=c.valido_ate>x.p_fim?c.valido_ate:x.p_fim;
   if(c.plano!==x.p_segmento||c.valido_ate!==fim||!c.ativa){
     Object.assign(c,{plano:x.p_segmento,valido_ate:fim,ativa:true});seed.writes.push(['clinicas','rpc',{}]);
   }
   Object.assign(b,{status:'PAGA',proximo_vencimento:fim});return {data:fim,error:null};
 }
 if(n==='bf_checkout_ordinario_reservar'||n==='bf_checkout_clinico_reservar'){
  if(seed.ordinaria)return {data:null,error:null};
  seed.ordinaria=crypto.randomUUID();return {data:{token:seed.ordinaria,pendencia:seed.pendente || null},error:null};
 }
 if(n==='bf_checkout_ordinario_marcar'||n==='bf_checkout_clinico_marcar'){
  const ok=seed.ordinaria===x.p_token&&!seed.expirou&&(!x.p_pendencia||!seed.pendente);
  if(ok)seed.pendente=x.p_pendencia;return {data:ok,error:null};
 }
 if(n==='bf_checkout_ordinario_sair'||n==='bf_checkout_clinico_sair'){
  const ok=seed.ordinaria===x.p_token;if(ok)seed.ordinaria=null;return {data:ok,error:null};
 }
 if(n==='bf_cobranca_clinica_reservar'){
  if(seed.reserva)return {data:null,error:null};
  seed.reserva=crypto.randomUUID();return {data:seed.reserva,error:null};
 }
 if(n==='bf_cobranca_clinica_prorrogar')return {data:seed.reserva===x.p_token&&!seed.expirou,error:null};
 if(n==='bf_cobranca_clinica_liberar'){
  const ok=seed.reserva===x.p_token;if(ok)seed.reserva=null;return {data:ok,error:null};
 }
 throw Error('unexpected RPC '+n);
},from:t=>{
 let filtro={},op='select',payload;const q={eq(k,v){filtro[k]=v;return q},is(k,v){filtro[k]=v;return q},select(){return q},
  update(x){op='update';payload=x;return q},insert(x){op='insert';payload=x;return q},upsert(x){op='upsert';payload=x;return q},
  limit(){return q},maybeSingle(){return exec(true)},then(resolve,reject){return exec(false).then(resolve,reject)}};
 async function exec(one){
  const rows=seed.db[t]??=([]);const hit=rows.filter(r=>Object.entries(filtro).every(([k,v])=>r[k]===v));
  if(op==='update'){for(const x of hit)Object.assign(x,payload);seed.writes.push([t,op,payload]);return {data:hit,error:null};}
  if(op==='insert'){rows.push(payload);seed.writes.push([t,op,payload]);return {data:null,error:null};}
  if(op==='upsert'){const x=rows.find(x=>x.clinica_id===payload.clinica_id);if(x)Object.assign(x,payload);else rows.push(payload);seed.writes.push([t,op,payload]);return {data:null,error:null};}
  return {data:one?hit[0]??null:hit,error:null};
 }return q;
}});
globalThis.fetch=async (input,opts={})=>{
 const uri=new URL(String(input)),method=opts.method||'GET';a(['https://api-sandbox.asaas.com','https://api.asaas.com'].includes(uri.origin),'somente host oficial simulado');
 seed.calls.push([method,uri.pathname,opts.body?JSON.parse(opts.body):null]);
 let out;
 if(uri.pathname==='/v3/subscriptions'&&method==='GET')out={data:seed.lista,hasMore:!!seed.mais};
 if(uri.pathname==='/v3/customers/cus_good'&&method==='GET')out=seed.customer;
 if(uri.pathname==='/v3/customers'&&method==='GET')out={data:[seed.customer],hasMore:false};
 if(uri.pathname==='/v3/subscriptions'&&method==='POST'){
  const p=JSON.parse(opts.body);a.equal(p.externalReference,seed.sub.externalReference);a.equal(p.value,seed.sub.value);
  if(seed.postAplicado)seed.lista=[seed.sub];
  if(seed.falhaPOST)throw Error('provider timeout');
  if(seed.aguardarPOST)await seed.aguardarPOST;
  out=seed.sub;
 }
 if(uri.pathname==='/v3/subscriptions/sub_good'&&method==='GET')out=seed.sub;
 if(uri.pathname==='/v3/payments'&&uri.searchParams.get('subscription')==='sub_good'){
  const offset=Number(uri.searchParams.get('offset'));
  out=seed.pages?.[offset]||{data:[seed.pay],hasMore:false};
 }
 if(uri.pathname==='/v3/subscriptions/sub_good/payments')out={data:[seed.pay]};
 if(uri.pathname==='/v3/payments/pay_good')out=seed.pay;
 if(uri.pathname==='/v3/payments/pay_new')out=seed.nova;
 if(uri.pathname==='/v3/payments/pay_good/pixQrCode'){if(seed.falhaQR)throw Error('QR indisponível');out={payload:'fixture-qr',encodedImage:'fixture-img'};}
 if(uri.pathname==='/v3/subscriptions/sub_good'&&method==='DELETE')out={deleted:true};
 if(out===undefined)throw Error('unexpected fixture provider path: '+method+' '+uri.pathname);
 return new Response(JSON.stringify(out),{status:200});
};
let numeroInstancia=0;
const load=async name=>{
 let s=readFileSync(new URL(name+'/index.ts',base),'utf8').replace(/^import .*from "jsr:[^"]+";$/m,'const createClient=globalThis.fixtureSupabase;').replace(/^import "jsr:[^"]+";$/m,'');
 s=s.replace(/\.\.\/_shared\/(bf-cobranca-[a-z]+\.ts)/g, (_m,file)=>new URL('_shared/'+file,base).href);
 await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(s)+'\n// fixture '+(++numeroInstancia)).toString('base64'));return cb;
};
const internal=await load('bf-assinatura'),webhook=await load('bf-assinatura-webhook');
const setup=(seg='biomedicina')=>{
 const valor=seg==='odontologia'?114.9:104.9;
 const now=new Date().toISOString().slice(0,10);
 const sub={id:'sub_good',customer:'cus_good',externalReference:clinic,cycle:'MONTHLY',status:'ACTIVE',value:valor,billingType:'CREDIT_CARD'};
 const pay={id:'pay_good',customer:'cus_good',subscription:'sub_good',externalReference:clinic,value:valor,status:'CONFIRMED',dueDate:now,originalDueDate:now};
 seed={customer:{id:'cus_good',externalReference:clinic,cpfCnpj:titularFicticio.documento},db:{bf_cobranca_clinica_config:[{id:1,checkout_cartao:true,webhook_token_sha:hashClinico}],clinicas:[{id:clinic,nome:'QA',segmento:seg,plano:'teste',ativa:true,valido_ate:now}],membros:[{clinica_id:clinic,user_id:'ficticio',papel:'admin'}],bs_assinaturas:[{clinica_id:clinic,asaas_cliente:'cus_good',asaas_assinatura:'sub_good',asaas_cobranca:'pay_good',plano:seg,valor}]},sub,pay,lista:[sub],calls:[],writes:[]};
 return valor;
};
async function run(handler,body,token='fixture'){
 const r=await handler(new Request('http://local',{method:'POST',headers:{authorization:'Bearer ficticio','asaas-access-token':token},body:JSON.stringify(body)}));return [r.status,await r.json()];
}
const charge=(acao,plano)=>run(internal,{acao,clinica:clinic,plano,...(acao==='cartao'?titularFicticio:{})});
const notify=(tipo='PAYMENT_CONFIRMED',token=tokenClinico)=>run(webhook,{event:tipo,payment:{id:'pay_good',externalReference:clinic,status:'CONFIRMED',value:104.9}},token);
for(const seg of ['biomedicina','odontologia']){
 const valor=setup(seg);let estado=(await charge('estado'))[1];a.equal(estado.checkoutHabilitado,true);a.deepEqual(estado.formas,['cartao']);
 a.equal((await charge('pix',seg))[0],503);
 setup(seg);seed.db.bf_cobranca_clinica_config[0].checkout_cartao=false;
 estado=(await charge('estado'))[1];a.equal(estado.checkoutHabilitado,false);a.deepEqual(estado.formas,[]);
 a.equal((await charge('cartao',seg))[0],503);a.deepEqual(seed.calls,[]);
 setup(seg);seed.db.bf_cobranca_clinica_config=[];
 estado=(await charge('estado'))[1];a.equal(estado.checkoutHabilitado,false);a.deepEqual(estado.formas,[]);
 a.equal((await charge('cartao',seg))[0],503);a.deepEqual(seed.calls,[]);
 setup(seg);seed.db.bf_cobranca_clinica_config[0].webhook_token_sha='incorreto';
 a.equal((await charge('cartao',seg))[0],503);a.deepEqual(seed.calls,[]);
 setup(seg);a.equal((await charge('cartao','completo'))[0],400);a.deepEqual(seed.calls,[]);
 seed.db.membros[0].papel='usuario';a.equal((await charge('cartao'))[0],403);a.deepEqual(seed.calls,[]);
 setup(seg);seed.lista=[{...seed.sub,externalReference:outra}];a.equal((await charge('cartao'))[0],502);a(!seed.calls.some(x=>x[0]==='POST'));a.deepEqual(seed.writes,[]);
 setup(seg);seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;seed.pay.status='PENDING';
 const novo=await charge('cartao',seg);a.equal(novo[0],200);a.equal(novo[1].pago,false);a.equal(seed.calls.find(x=>x[0]==='POST')[2].value,valor);
 a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);a.equal(seed.db.bs_assinaturas[0].asaas_cobranca,'pay_good');
 setup(seg);a.equal((await charge('cartao',seg))[0],409);
 a.equal((await run(internal,{acao:'cartao',clinica:clinic,plano:seg,forcar:true,...titularFicticio}))[0],409);
 a(!seed.calls.some(x=>x[0]==='POST'));
 for (const invalido of ['', 'fixture', 'mock-token-sem-uso-fora-do-teste-0002']) {
  setup(seg);a.equal((await notify('PAYMENT_CONFIRMED',invalido))[0],401);a.equal(seed.writes.length,0);
 }
 for(const mods of [{externalReference:outra},{externalReference:null},{subscription:'sub_other'},{customer:'cus_other'},{value:79.9},{id:'pay_wrong'}]){
  setup(seg);Object.assign(seed.pay,mods);a.equal((await charge('conferir'))[0],502);
  const check=await notify();a.notEqual(check[1].liberado,true);a(!seed.writes.some(x=>x[0]==='clinicas'));
 }
 setup(seg);seed.sub.value=79.9;a.equal((await charge('conferir'))[0],502);a.equal((await notify())[1].liberado,false);
 setup(seg);seed.pay.status='RECEIVED_IN_CASH';a.equal((await charge('conferir'))[1].pago,false);a.equal((await notify())[1].liberado,false);
 setup(seg);a.equal((await charge('conferir'))[1].pago,true);const fim=seed.db.clinicas[0].valido_ate;
 a.equal((await notify())[1].valido_ate,fim);a.equal((await notify('PAYMENT_RECEIVED'))[1].valido_ate,fim);
 a.equal(seed.writes.filter(x=>x[0]==='clinicas').length,1);a.equal(seed.db.clinicas[0].plano,seg);
 setup(seg);seed.sub.externalReference=outra;a.equal((await charge('historico'))[0],502);a.equal((await charge('cancelar'))[0],502);a(!seed.calls.some(x=>x[0]==='DELETE'));
 setup(seg);seed.pay.originalDueDate='2000-01-01';a.equal((await charge('conferir'))[1].pago,false);a.equal((await notify())[1].liberado,false);
 setup(seg);seed.db.clinicas[0].valido_ate='2099-01-01';a.equal((await charge('conferir'))[1].pago,true);a.equal(seed.db.clinicas[0].valido_ate,'2099-01-01');
 setup(seg);seed.pay.externalReference=null;a.equal((await notify())[1].liberado,false);a.equal(seed.writes.length,0);
 console.log('PASS',seg,'card-only gated by flag/hash, unsigned or wrong webhook denied, exact contracts, staff denied, foreign customer subscription not reused, canonical amount/reference/IDs, status, deterministic repeat, no unrelated cancellation/history');
}
setup('podologia');a.equal((await charge('pix','odontologia'))[0],400);a.equal((await charge('estado','podologia'))[0],200);
console.log('PASS nonclinical path rejects clinical plan while preserving state request.');

// Dois pedidos reais do handler, com o primeiro parado na criação remota.
setup();seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;seed.pay.status='PENDING';
let terminar;seed.aguardarPOST=new Promise(r=>terminar=r);
const primeiro=charge('cartao','biomedicina');
while(!seed.calls.some(x=>x[0]==='POST'))await new Promise(r=>setImmediate(r));
a.equal((await charge('cartao','biomedicina'))[0],409);
a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);
terminar();a.equal((await primeiro)[0],200);a.equal(seed.ordinaria,null);

setup();seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;seed.pay.status='PENDING';seed.falhaPOST=true;
a.equal((await charge('cartao','biomedicina'))[0],502);a(seed.pendente);
a.equal((await charge('cartao','biomedicina'))[0],502);a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);

setup();seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;seed.pay.status='PENDING';seed.expirou=true;
a.equal((await charge('cartao','biomedicina'))[0],502);a(!seed.calls.some(x=>x[0]==='POST'));
setup();seed.rpcErro=true;a.equal((await charge('cartao','biomedicina'))[0],503);a.deepEqual(seed.calls,[]);
console.log('PASS clinical checkout lease: parallel request blocked, successful link releases, uncertain creation retains, expiry and database failure deny provider write.');

function comum(seg, plano, valor, forma='PIX'){
 setup(seg);
 const ref='blackflow:'+clinic+':'+plano;
 Object.assign(seed.sub,{externalReference:ref,value:valor,billingType:forma});
 Object.assign(seed.pay,{externalReference:ref,value:valor,billingType:forma,status:'PENDING'});
 Object.assign(seed.db.bs_assinaturas[0],{plano,valor,status:'ACTIVE'});
 return () => charge(forma==='PIX'?'pix':'cartao',plano);
}
for(const [seg,plano,valor] of [
 ['podologia','podologia',79.9],['estetica','completo',79.9],['beleza','completo',79.9],['barbearia','barbearia',34.9],['podologia','agenda',29.9]
]){
 for(const forma of ['PIX','CREDIT_CARD']){
  habilitarHomologado=false;
  const chamada=comum(seg,plano,valor,forma);
  a.equal((await charge('estado',plano))[1].checkoutHabilitado,false);
  a.equal((await chamada())[0],503);
  a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);
  habilitarHomologado=true;
  const certo=await chamada();a.equal(certo[0],200);
  a(!certo[1].pago);a(!seed.calls.some(x=>x[0]==='POST'));
  if(forma==='PIX')a.equal(certo[1].copia_e_cola,'fixture-qr');
  seed.pay.status='CONFIRMED';seed.pay.externalReference=null;
  let r=await charge('conferir',plano);a.equal(r[1].pago,true);
  const limite=seed.db.clinicas[0].valido_ate;
  r=await notify();a.equal(r[1].valido_ate,limite);
  a.equal(seed.writes.filter(x=>x[0]==='clinicas').length,1);
  comum(seg,plano,valor,forma);seed.sub.externalReference='blackflow:'+clinic+':incompatível';
  a.equal((await chamada())[0],502);a.deepEqual(seed.writes,[]);a(!seed.calls.some(x=>x[0]==='POST'));
  comum(seg,plano,valor,forma);seed.customer.externalReference=outra;
  a.equal((await chamada())[0],502);a.deepEqual(seed.writes,[]);
  comum(seg,plano,valor,forma);seed.pay.value=1;
  a.equal((await chamada())[0],502);a.deepEqual(seed.writes,[]);a(!seed.calls.some(x=>x[1].endsWith('/pixQrCode')));
  a.equal((await notify())[1].liberado,false);a.deepEqual(seed.writes,[]);
  comum(seg,plano,valor,forma);seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;
  a.equal((await chamada())[0],200);a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);a.equal(seed.db.bs_assinaturas[0].asaas_assinatura,'sub_good');
 }
 console.log('PASS ordinary',seg,plano,'disabled by default, authenticated owner, exact plan and payment, Pix/card pending, deterministic access confirmed');
}


// Dois checkouts normais concorrentes: se o prestador aplicar o POST antes de
// perder a resposta, a próxima tentativa encontra a assinatura em vez de recriar.
{
 const iniciar=comum('podologia','agenda',29.9);
 seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;
 let responder;
 seed.aguardarPOST=new Promise(resolve=>responder=resolve);
 seed.postAplicado=true;seed.falhaQR=true;
 const primeira=iniciar();
 while(!seed.calls.some(([m])=>m==='POST'))await new Promise(resolve=>setImmediate(resolve));
 a.equal((await iniciar())[0],409);
 responder();a.equal((await primeira)[0],502);
 a.equal(seed.db.bs_assinaturas[0].asaas_cobranca,'pay_good');
 a.equal((await charge('conferir'))[1].status,'PENDING');
 seed.falhaQR=false;
 a.equal((await iniciar())[1].copia_e_cola,'fixture-qr');
 a.equal(seed.calls.filter(([m])=>m==='POST').length,1);
 const cancelada=await charge('cancelar');a.equal(cancelada[1].cancelada,true);a.match(cancelada[1].aviso,/não confirma estorno/);
 a.equal(seed.calls.filter(([m])=>m==='DELETE').length,1);
 console.log('PASS vínculo Pix antes do QR, concorrência e cancelamento sem promessa de reembolso');
}
{
 const iniciar=comum('podologia','agenda',29.9);
 seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;
 seed.postAplicado=true;seed.falhaPOST=true;
 a.equal((await iniciar())[0],502);a.equal(seed.pendente.tipo,'assinatura');
 // Eventual consistência: não ver na primeira consulta não autoriza repostar.
 seed.lista=[];a.equal((await iniciar())[0],502);a.equal((await charge('cancelar'))[0],502);
 a.equal(seed.calls.filter(([m])=>m==='POST').length,1);
 seed.lista=[seed.sub];
 a.equal((await iniciar())[0],200);
 a.equal(seed.pendente,null);a.equal(seed.calls.filter(([m])=>m==='POST').length,1);
 console.log('PASS resposta perdida: reprocessamento somente por consulta, pela referência persistida');
}
{
 const iniciar=comum('podologia','agenda',29.9);
 seed.pages={0:{data:[{...seed.pay,id:'pay_old',status:'CONFIRMED',dueDate:'2020-01-01'}],hasMore:true},
   1:{data:[seed.pay],hasMore:false}};
 a.equal((await iniciar())[1].cobranca,'pay_good');
 a.equal((await charge('historico'))[1].cobrancas.length,2);
 seed.pages[1]={data:[seed.pages[0].data[0]],hasMore:false};
 a.equal((await charge('historico'))[0],502);
 seed.db.bs_assinaturas[0].asaas_assinatura=null;
 a.equal((await charge('cancelar'))[1].cancelada,false);
 console.log('PASS paginação completa, divergência de página e cancelamento sem vínculo');
}

// Mensagens externas não são texto para o usuário e podem incluir dados recebidos.
{
 const marcador='BF_MARCADOR_INERTE_ERRO_PRESTADOR';
 const cenarios=[
  ['GET','/v3/customers/cus_good',()=>comum('estetica','completo',79.9,'CREDIT_CARD')()],
  ['GET','/v3/subscriptions/sub_good',()=>{comum('estetica','completo',79.9,'CREDIT_CARD');return charge('conferir','completo')}],
  ['DELETE','/v3/subscriptions/sub_good',()=>{comum('estetica','completo',79.9,'CREDIT_CARD');return charge('cancelar','completo')}],
  ['POST','/v3/subscriptions',()=>{setup('odontologia');seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;return charge('cartao','odontologia')}],
 ];
 habilitarHomologado=true;
 for(const [method,path,chamar] of cenarios)for(const transporte of [false,true]){
  const original=globalThis.fetch;let usado=0;
  globalThis.fetch=async (url,opt)=>{
   if(new URL(url).pathname!==path || (opt.method||'GET')!==method)return original(url,opt);
   usado++;
   if(transporte)throw Error(marcador);
   return new Response(JSON.stringify({errors:[{description:marcador}],message:marcador}),{status:400});
  };
  try{
   const [status,body]=await chamar();
   a.equal(usado,1);a.equal(status,502);
   a(!JSON.stringify(body).includes(marcador));
   a(!seed.writes.some(x=>x[0]==='clinicas'||x[2].status==='CANCELADA'));
  }finally{globalThis.fetch=original;}
 }
 console.log('PASS erros do prestador e do transporte: 8 casos, sem eco de mensagem ou efeitos indevidos.');
}

// Calendário da operação brasileira: a validade inclui o último minuto do mês.
{
 const DateReal=globalThis.Date;
 const cenarios=[
  ['2032-02-29T12:00:00.000Z','01','2032',false],
  ['2032-02-29T12:00:00.000Z','02','32',true],
  ['2032-03-01T02:59:59.999Z','02','2032',true],
  ['2032-03-01T03:00:00.000Z','02','2032',false],
  ['2032-03-01T03:00:00.000Z','03','2032',true],
  ['2032-01-01T03:00:00.000Z','12','2031',false],
  ['2032-01-01T03:00:00.000Z','01','2032',true],
 ];
 habilitarHomologado=true;
 for(const [instante,mes,ano,aceito] of cenarios){
  const ms=DateReal.parse(instante);
  globalThis.Date=class extends DateReal{
   constructor(...args){super(...(args.length?args:[ms]));}
   static now(){return ms;}
  };
  try{
   comum('estetica','completo',79.9,'CREDIT_CARD');
   seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;
   const [status,resposta]=await run(internal,{acao:'cartao',clinica:clinic,plano:'completo',
    ...titularFicticio,cartao:{...titularFicticio.cartao,mes,ano}});
   a.equal(status,aceito?200:400);
   a.equal(seed.calls.filter(([method])=>method==='POST').length,aceito?1:0);
   if(!aceito){a.match(resposta.erro,/vencido/);a.equal(seed.calls.length,0);a.equal(seed.writes.length,0);}
  }finally{globalThis.Date=DateReal;}
 }
 console.log('PASS validade cartão: sete casos, incluindo ano bissexto, virada do mês e virada do ano.');
}

for (const [seg,valor] of [['biomedicina',104.9],['odontologia',114.9]]) {
  function prepararPix(){
    setup(seg); habilitarPixClinico=true;
    seed.db.bf_cobranca_clinica_config[0].checkout_cartao=false;
    seed.db.bs_assinaturas=[];
    seed.sub.billingType='PIX';seed.pay.billingType='PIX';seed.pay.status='PENDING';
    // O filho pode omitir a referência: assinatura, cliente, valor e método são conferidos.
    seed.pay.externalReference=null;seed.lista=[];seed.postAplicado=true;
    return () => run(internal,{acao:'pix',clinica:clinic,plano:seg,documento:titularFicticio.documento});
  }
  let iniciar=prepararPix(); habilitarPixClinico=false;
  a.equal((await iniciar())[0],503);a.deepEqual(seed.calls,[]);
  iniciar=prepararPix(); seed.db.bf_cobranca_clinica_config[0].webhook_token_sha='inválido';
  a.equal((await iniciar())[0],503);a.deepEqual(seed.calls,[]);
  iniciar=prepararPix();
  a.deepEqual((await charge('estado',seg))[1].formas,['pix']);
  seed.falhaQR=true;
  a.equal((await iniciar())[0],502);
  a.equal(seed.db.bs_assinaturas[0].asaas_assinatura,'sub_good');
  a.equal(seed.db.bs_assinaturas[0].forma,'pix');
  a.equal((await notify())[1].liberado,false);
  seed.falhaQR=false;
  a.equal((await iniciar())[1].valor,valor);
  a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);
  seed.pay.status='CONFIRMED'; seed.pay.billingType='CREDIT_CARD';
  a.equal((await notify())[1].liberado,false);
  seed.pay.billingType='PIX'; seed.customer.externalReference=outra;
  a.equal((await notify())[1].liberado,false);
  seed.customer.externalReference=clinic; seed.pay.value=1;
  a.equal((await notify())[1].liberado,false);
  seed.pay.value=valor; seed.pay.externalReference=outra;
  a.notEqual((await notify())[1].liberado,true);
  a.equal(seed.writes.filter(x=>x[0]==='clinicas').length,0);
  seed.pay.externalReference=null;
  const aviso=await notify();
  a.equal(aviso[0],200);a.equal(aviso[1].liberado,true);
  const fim=seed.db.clinicas[0].valido_ate;
  a.equal(seed.db.clinicas[0].plano,seg);
  a.equal((await notify('PAYMENT_RECEIVED'))[1].valido_ate,fim);
  a.equal(seed.writes.filter(x=>x[0]==='clinicas').length,1);
  iniciar=prepararPix(); seed.falhaPOST=true;
  a.equal((await iniciar())[0],502);a.equal(seed.pendente.forma,'PIX');
  seed.lista=[];a.equal((await iniciar())[0],502);
  seed.lista=[seed.sub];a.equal((await iniciar())[1].copia_e_cola,'fixture-qr');
  a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);a.equal(seed.pendente,null);
  a.equal((await charge('cancelar',seg))[1].cancelada,true);
  seed.pay.status='CONFIRMED';a.equal((await notify())[1].liberado,false);
  a.equal((await charge('conferir',seg))[1].pago,false);
  habilitarPixClinico=false;
  console.log('PASS PIX clínico: ',seg,'preço canônico, exclusão mútua, QR recuperável, confirmação assíncrona e cancelamento.');
}

// A função deve recusar a configuração inválida ou ausente sem usar a rede.
{
 const getOriginal=globalThis.Deno.env.get;
 const fetchOriginal=globalThis.fetch;
 const abrir=(v,usarBanco=false,ambiente='sandbox')=>{
  globalThis.Deno.env.get=k=>k==='ASAAS_BASE'?v:k==='ASAAS_AMBIENTE'?ambiente:k==='ASAAS_CHAVE'&&usarBanco?undefined:getOriginal(k);
  return load('bf-assinatura');
 };
 const oculto='MARCADOR_INERTE_DA_CONFIGURACAO';
 const invalido=[
  undefined,'', 'http://api.asaas.com/v3',
  'https://api.asaas.com/v2', 'https://api.asaas.com/v3//',
  'https://api.asaas.com:443/v3',
  'https://api.asaas.com/v3?controle='+oculto,
  'https://api.asaas.com/v3#'+oculto,
  'https://usuario@api.asaas.com/v3',
  'https://api.asaas.com.invalid/v3',
  'https://api.asaas.com/v3\n',
 ];
 async function checkout(com,v,banco){
  comum('estetica','completo',79.9,'CREDIT_CARD');
  if(banco)seed.db.bs_config_pagamento=[{id:1,chave:'ficticio-sem-rede-fora-da-fixture',base:v}];
  return run(com,{acao:'cartao',clinica:clinic,plano:'completo',...titularFicticio});
 }
 habilitarHomologado=true;
 try{
  for(const base of invalido)for(const viaBanco of [false,true]){
   const com=await abrir(base,viaBanco);
   const [status,retorno]=await checkout(com,base,viaBanco);
   a.equal(status,503);a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);
   a(!JSON.stringify(retorno).includes(oculto));
  }
  const sandbox='https://api-sandbox.asaas.com/v3/', producao='https://api.asaas.com/v3';
  for(const [ambiente,base] of [['sandbox',producao],['producao',sandbox],['',sandbox],['qa',producao]])for(const viaBanco of [false,true]){
   const com=await abrir(base,viaBanco,ambiente);
   a.equal((await checkout(com,base,viaBanco))[0],503);a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);
  }
  for(const [ambiente,base] of [['producao',producao],['sandbox',sandbox]])for(const viaBanco of [false,true]){
   const com=await abrir(base,viaBanco,ambiente);let tentativas=0;
   globalThis.fetch=async (url,opt)=>{
    tentativas++;a.equal(opt.redirect,'error');a.equal(new URL(url).origin,new URL(base).origin);
    return fetchOriginal(url,opt);
   };
   try{a.equal((await checkout(com,base,viaBanco))[0],200);a(tentativas>0);}
   finally{globalThis.fetch=fetchOriginal;}
  }
  const com=await abrir('https://api-sandbox.asaas.com/v3');
  let redir=0;
  globalThis.fetch=async (url,opt)=>{
   redir++;a.equal(opt.redirect,'error');a.equal(new URL(url).origin,'https://api-sandbox.asaas.com');
   return new Response('',{status:302,headers:{location:'https://outro.invalid/'+oculto}});
  };
  const [status,retorno]=await checkout(com,null,false);
  a.equal(status,502);a.equal(redir,1);a(!JSON.stringify(retorno).includes(oculto));
  a.deepEqual(seed.writes,[]);
 }finally{globalThis.Deno.env.get=getOriginal;globalThis.fetch=fetchOriginal;}
 console.log('PASS egress: 30 configurações inválidas, 4 válidas e 1 redirecionamento recusado; nenhum acesso de rede.');
}

const reconciliar = () => run(internal,{acao:'conferir',renovacao:true,clinica:clinic});
for (const [seg,forma] of [['podologia','pix'],['odontologia','cartao'],['biomedicina','pix']]) {
 const clinico=seg!=='podologia';
 if(clinico)setup(seg);else comum(seg,'agenda',29.9);
 const alvo=clinico?seg:'agenda';
 if(clinico&&forma==='pix'){
  seed.sub.billingType='PIX';seed.pay.billingType='PIX';seed.pay.externalReference=null;
  seed.db.bs_assinaturas[0].forma='pix';
 }
 const data=(delta)=>new Date(Date.now()+delta*86400000).toISOString().slice(0,10);
 seed.pay.dueDate=data(-29);seed.pay.originalDueDate=data(-29);seed.pay.status='CONFIRMED';
 if(!seed.pay.billingType)seed.pay.billingType=seed.sub.billingType;
 seed.nova={...seed.pay,id:'pay_new',status:'CONFIRMED',dueDate:data(0),originalDueDate:data(0)};
 const segunda = (...items) => {seed.pages={0:{data:[seed.pay],hasMore:true},1:{data:items,hasMore:false}};};
 segunda(seed.nova);
 // Polling não muda; sem webhook ainda vê só a cobrança salva.
 a.equal((await charge('conferir'))[1].pago,true);
 a.equal(seed.db.bs_assinaturas[0].asaas_cobranca,'pay_good');
 const antes=seed.db.clinicas[0].valido_ate;
 // O comando manual encontra a renovação na segunda página.
 const result=await reconciliar();a.equal(result[0],200);a.equal(result[1].pago,true);
 a.equal(seed.db.clinicas[0].plano,alvo);a(seed.db.clinicas[0].valido_ate>antes);
 a.equal(seed.db.bs_assinaturas[0].asaas_cobranca,'pay_new');
 const limite=seed.db.clinicas[0].valido_ate;
 a.equal((await reconciliar())[1].pago,false);a.equal(seed.db.clinicas[0].valido_ate,limite);
 a(!seed.calls.some(x=>x[0]==='POST'));
 seed.db.bs_assinaturas[0].asaas_cobranca='pay_good';
 const nova={...seed.nova};
 for(const [mudanca,esperado] of [
  [{status:'OVERDUE'},200], [{status:'REFUNDED'},200], [{customer:'cus_other'},502],
  [{value:1},502], [{originalDueDate:seed.pay.originalDueDate},200],
  [{originalDueDate:null,dueDate:null},502]
 ]){
  seed.nova={...nova,...mudanca};segunda(seed.nova);
  const r=await reconciliar();a.equal(r[0],esperado);a.notEqual(r[1].pago,true);
  a.equal(seed.db.bs_assinaturas[0].asaas_cobranca,'pay_good');
 }
 seed.nova={...nova,status:'REFUNDED'};segunda(nova);a.equal((await reconciliar())[0],502);
 seed.nova=nova;segunda(nova,{...nova,id:'pay_sameday'});a.equal((await reconciliar())[0],502);
 seed.db.bs_assinaturas[0].status='CANCELADA';seed.calls=[];
 a.equal((await reconciliar())[1].pago,false);a.equal(seed.calls.length,0);
 seed.db.membros[0].papel='usuario';a.equal((await reconciliar())[0],403);
 a.equal(seed.db.clinicas[0].valido_ate,limite);
 console.log('PASS renovação manual '+seg+'/'+forma+': segundo ciclo sem webhook, repetição, validação canônica e sem novo POST');
}
