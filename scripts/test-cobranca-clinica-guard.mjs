/* Ensaio dos handlers exatos: Deno, banco e Asaas em memória, rede proibida. */
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
const base=new URL('../supabase/functions/', import.meta.url);
const clinic='11111111-1111-4111-8111-111111111111', outra='22222222-2222-4222-8222-222222222222';
let cb, seed;
let habilitarHomologado=false;
const tokenClinico='mock-token-sem-uso-fora-do-teste-0001', hashClinico=createHash('sha256').update(tokenClinico).digest('hex');
const titularFicticio={documento:'52998224725',cep:'00000000',numero:'1',cartao:{numero:'4111111111111111',mes:'12',ano:'2099',ccv:'123',titular:'Pessoa de Ensaio'}};
globalThis.Deno={env:{get:k=>k==='ASAAS_CHECKOUT_ORDINARIO_HOMOLOGADO'?(habilitarHomologado?'true':''):k==='ASAAS_CHAVE'?'ficticio-sem-acesso-e-sem-chave-real':k==='ASAAS_BASE'?'https://asaas.invalid/v3':'fixture'},serve:f=>{cb=f}};
globalThis.fixtureSupabase=()=>({auth:{getUser:async()=>({data:{user:{id:'ficticio',email:'pessoa@example.test'}}})},rpc:async(n,x)=>{
 if(seed.rpcErro)return {data:null,error:{message:'mock indisponível'}};
 if(n==='bf_cobranca_clinica_reservar'){
  if(seed.reserva)return {data:null,error:null};
  a(['biomedicina','odontologia','podologia','barbearia','estetica','beleza'].includes(seed.db.clinicas[0].segmento));
  seed.reserva=crypto.randomUUID();return {data:seed.reserva,error:null};
 }
 if(n==='bf_cobranca_clinica_prorrogar')return {data:seed.reserva===x.p_token&&x.p_segmento===seed.db.clinicas[0].segmento&&!seed.expirou,error:null};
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
 const uri=new URL(String(input)),method=opts.method||'GET';a.equal(uri.origin,'https://asaas.invalid');
 seed.calls.push([method,uri.pathname,opts.body?JSON.parse(opts.body):null]);
 let out;
 if(uri.pathname==='/v3/subscriptions'&&method==='GET')out={data:seed.lista,hasMore:!!seed.mais};
 if(uri.pathname==='/v3/customers/cus_good'&&method==='GET')out=seed.customer;
 if(uri.pathname==='/v3/customers'&&method==='GET')out={data:[seed.customer],hasMore:false};
 if(uri.pathname==='/v3/subscriptions'&&method==='POST'){
  const p=JSON.parse(opts.body);a.equal(p.externalReference,seed.sub.externalReference);a.equal(p.value,seed.sub.value);
  if(seed.falhaPOST)throw Error('provider timeout');
  if(seed.recusaPOST)return new Response(JSON.stringify({errors:[{description:'Transação não autorizada'}]}),{status:seed.recusaPOST});
  if(seed.aguardarPOST)await seed.aguardarPOST;
  out=seed.sub;
 }
 if(uri.pathname==='/v3/subscriptions/sub_good'&&method==='GET')out=seed.sub;
 if(uri.pathname==='/v3/subscriptions/sub_good/payments')out={data:[seed.pay]};
 if(uri.pathname==='/v3/payments/pay_good')out=seed.pay;
 if(uri.pathname==='/v3/payments/pay_good/pixQrCode'){if(seed.falhaQR)throw Error('qr timeout');out={payload:'fixture-qr'};}
 if(uri.pathname==='/v3/subscriptions/sub_good'&&method==='DELETE'){seed.lista=[];out={deleted:true};}
 if(out===undefined)throw Error('unexpected fixture provider path: '+method+' '+uri.pathname);
 return new Response(JSON.stringify(out),{status:200});
};
const load=async name=>{
 let s=readFileSync(new URL(name+'/index.ts',base),'utf8').replace(/^import .*from "jsr:[^"]+";$/m,'const createClient=globalThis.fixtureSupabase;').replace(/^import "jsr:[^"]+";$/m,'');
 s=s.replace(/\.\.\/_shared\/(bf-cobranca-[a-z]+\.ts)/g, (_m,file)=>new URL('_shared/'+file,base).href);
 await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(s)).toString('base64'));return cb;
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
terminar();a.equal((await primeiro)[0],200);a.equal(seed.reserva,null);

setup();seed.lista=[];seed.db.bs_assinaturas[0].asaas_assinatura=null;seed.pay.status='PENDING';seed.falhaPOST=true;
a.equal((await charge('cartao','biomedicina'))[0],502);a(seed.reserva);
a.equal((await charge('cartao','biomedicina'))[0],409);a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);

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
  a.equal(seed.db.bs_assinaturas[0].status,'PAGA');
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

// Planos comuns: a mesma exclusão mútua, em todas as formas de pagamento.
const posts=()=>seed.calls.filter(x=>x[0]==='POST').length;
for(const [seg,plano,valor] of [['podologia','podologia',79.9],['barbearia','agenda',29.9],['beleza','completo',79.9],['estetica','completo',79.9]]){
 for(const forma of ['PIX','CREDIT_CARD']){
  habilitarHomologado=true;
  const nova=()=>{const f=comum(seg,plano,valor,forma);seed.lista=[];seed.db.bs_assinaturas=[];seed.db.clinicas[0].cpf_responsavel=titularFicticio.documento;return f};
  let chamada=nova(),soltar;seed.aguardarPOST=new Promise(x=>soltar=x);
  const um=chamada();for(let i=0;i<500&&!posts();i++)await new Promise(x=>setImmediate(x));a.equal(posts(),1);
  a.equal((await chamada())[0],409);a.equal(posts(),1);soltar();a.equal((await um)[0],200);a.equal(seed.reserva,null);

  chamada=nova();seed.falhaPOST=true;a.equal((await chamada())[0],502);a(seed.reserva);
  a.equal((await chamada())[0],409);a.equal(posts(),1);

  chamada=nova();seed.recusaPOST=500;a.equal((await chamada())[0],502);a(seed.reserva);a.equal((await chamada())[0],409);a.equal(posts(),1);

  // Recusa definitiva libera na hora e mostra o motivo; a nova tentativa funciona.
  chamada=nova();seed.recusaPOST=400;const negado=await chamada();
  a.equal(negado[0],502);a.equal(negado[1].erro,'Transação não autorizada');a.equal(seed.reserva,null);a.deepEqual(seed.writes,[]);
  seed.recusaPOST=0;a.equal((await chamada())[0],200);a.equal(seed.db.bs_assinaturas.length,1);

  chamada=nova();seed.expirou=true;a.equal((await chamada())[0],502);a.equal(posts(),0);
  chamada=nova();seed.rpcErro=true;a.equal((await chamada())[0],503);a.deepEqual(seed.calls,[]);

  if(forma==='PIX'){
   chamada=nova();seed.falhaQR=true;a.equal((await chamada())[0],502);a.equal(seed.reserva,null);
   a.equal(seed.db.bs_assinaturas[0].asaas_assinatura,'sub_good');
   seed.falhaQR=false;seed.lista=[seed.sub];const volta=await chamada();
   a.equal(volta[0],200);a.equal(volta[1].copia_e_cola,'fixture-qr');a.equal(posts(),1);
  }
 }
 // Pix aberto e não pago não prende quem muda de forma; Pix pago nunca é desfeito.
 const apagou=()=>seed.calls.some(x=>x[0]==='DELETE');
 comum(seg,plano,valor,'PIX');
 // O prestador de teste tem um registro só: a criação devolve a nova assinatura.
 const antiga={...seed.sub},nova={...seed.sub,billingType:'CREDIT_CARD'};seed.sub=antiga;
 const fetchAnterior=globalThis.fetch;globalThis.fetch=async(u,o={})=>{if(o.method==='POST'){seed.sub=nova;seed.pay={...seed.pay,billingType:'CREDIT_CARD',status:'CONFIRMED'}}return fetchAnterior(u,o)};
 const mudou=await charge('cartao',plano);a.equal(mudou[0],200);a.equal(mudou[1].pago,true);a(apagou());a.equal(posts(),1);
 a.equal(seed.db.bs_assinaturas[0].forma,'cartao');a.equal(seed.db.bs_assinaturas[0].status,'PAGA');a.equal(seed.db.bs_assinaturas[0].cancelado_em,null);
 globalThis.fetch=fetchAnterior;
 comum(seg,plano,valor,'PIX');seed.pay.status='RECEIVED';a.equal((await charge('cartao',plano))[0],409);a(!apagou());a.equal(posts(),0);
 comum(seg,plano,valor,'PIX');a.equal((await charge('pix',plano))[0],200);a(!apagou());a.equal(posts(),0);
 comum(seg,plano,valor,'CREDIT_CARD');a.notEqual((await charge('pix',plano))[0],200);a(!apagou());a.equal(posts(),0);
 comum(seg,plano,valor,'PIX');seed.sub.externalReference=outra;a.notEqual((await charge('cartao',plano))[0],200);a(!apagou());a.equal(posts(),0);
 console.log('PASS ordinary lease',seg,plano,'parallel blocked, timeout and 5xx retain, definitive refusal releases, expiry and database failure deny provider write, Pix retry reuses subscription, unpaid Pix can switch, paid or foreign never cancelled');
}
