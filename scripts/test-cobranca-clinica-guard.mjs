/* Ensaio dos handlers exatos: Deno, banco e Asaas em memória, rede proibida. */
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const base=new URL('../supabase/functions/', import.meta.url);
const clinic='11111111-1111-4111-8111-111111111111', outra='22222222-2222-4222-8222-222222222222';
let cb, seed, modoOS010='', pixQA='', clinicasPixQA='', baseAsaas='https://asaas.invalid/v3', chaveQa='ficticio-sem-acesso-e-sem-chave-real';
const tokenClinico='mock-token-sem-uso-fora-do-teste-0001', hashClinico=createHash('sha256').update(tokenClinico).digest('hex');
const titularFicticio={documento:'52998224725',cep:'00000000',numero:'1',cartao:{numero:'4111111111111111',mes:'12',ano:'2099',ccv:'123',titular:'Pessoa de Ensaio'}};
globalThis.Deno={env:{get:k=>k==='BF_OS010_VENDAS'?modoOS010:k==='ASAAS_WEBHOOK_TOKEN'&&modoOS010?tokenClinico:k==='BF_OS010_PIX_CLINICO'?pixQA:k==='BF_OS010_PIX_CLINICAS_QA'?clinicasPixQA:k==='ASAAS_CHAVE'?chaveQa:k==='ASAAS_BASE'?baseAsaas:'fixture'},serve:f=>{cb=f}};
globalThis.fixtureSupabase=()=>({auth:{getUser:async()=>({data:{user:{id:'ficticio',email:'pessoa@example.test'}}})},rpc:async(n,x)=>{
 if(seed.rpcErro)return {data:null,error:{message:'mock indisponível'}};
 if(n==='bf_cobranca_clinica_reservar'||n==='bs_os010_checkout_reservar'){
  if(seed.reserva)return {data:null,error:null};
  seed.reserva=crypto.randomUUID();return {data:seed.reserva,error:null};
 }
 if(n==='bf_cobranca_clinica_prorrogar'||n==='bs_os010_checkout_prorrogar'){
  if(seed.suspenderAntesDoPost)seed.db.clinicas[0].ativa=false;
  return {data:seed.reserva===x.p_token&&!seed.expirou,error:null};
 }
 if(n==='bf_cobranca_clinica_liberar'){
  const ok=seed.reserva===x.p_token;if(ok)seed.reserva=null;return {data:ok,error:null};
 }
 if(n==='bs_os010_confirmar_cartao'){
  seed.cartaoRPC??=[];seed.cartaoRPC.push({...x});
  const a=seed.db.bs_assinaturas.find(y=>y.clinica_id===x.p_clinica);
  if(!a||a.asaas_assinatura!==x.p_assinatura||a.asaas_cliente!==x.p_cliente||a.valor!==x.p_valor||a.forma!=='cartao')return {data:{estado:'sem_vinculo'}};
  if(seed.cartaoRPC.length>1)return {data:{estado:'ja_aplicado',valido_ate:'2099-01-01'}};
  return {data:{estado:'aplicado',valido_ate:'2099-01-01'}};
 }
 throw Error('unexpected RPC '+n);
},from:t=>{
 let filtro={},op='select',payload;const q={eq(k,v){filtro[k]=v;return q},is(k,v){filtro[k]=v;return q},select(){return q},
  update(x){op='update';payload=x;return q},insert(x){op='insert';payload=x;return q},upsert(x){op='upsert';payload=x;return q},
  limit(){return q},maybeSingle(){return exec(true)},then(resolve,reject){return exec(false).then(resolve,reject)}};
 async function exec(one){
  const rows=seed.db[t]??=([]);const hit=rows.filter(r=>Object.entries(filtro).every(([k,v])=>r[k]===v));
  if(op==='update'){for(const x of hit)Object.assign(x,payload);seed.writes.push([t,op,payload]);return {data:one?hit[0]??null:hit,error:null};}
  if(op==='insert'){rows.push(payload);seed.writes.push([t,op,payload]);return {data:null,error:null};}
  if(op==='upsert'){if(seed.falhaVinculo&&t==='bs_assinaturas')return {data:null,error:{message:'falha fictícia de registro'}};const x=rows.find(x=>x.clinica_id===payload.clinica_id);if(x)Object.assign(x,payload);else rows.push(payload);seed.writes.push([t,op,payload]);return {data:null,error:null};}
  return {data:one?hit[0]??null:hit,error:null};
 }return q;
}});
globalThis.fetch=async (input,opts={})=>{
 const uri=new URL(String(input)),method=opts.method||'GET';a.equal(uri.origin,new URL(baseAsaas).origin);a.equal(opts.redirect,'error');
 seed.calls.push([method,uri.pathname,opts.body?JSON.parse(opts.body):null]);
 let out;
 if(uri.pathname==='/v3/customers'&&method==='GET')out={data:[{id:'cus_good'}]};
 if(uri.pathname==='/v3/subscriptions'&&method==='GET')out={data:seed.lista,hasMore:false};
 if(uri.pathname==='/v3/subscriptions'&&method==='POST'){
  const p=JSON.parse(opts.body);a.equal(p.externalReference,clinic);a.equal(p.value,seed.sub.value);
  if(seed.falhaPOST)throw Error('provider timeout');
  if(seed.aguardarPOST)await seed.aguardarPOST;
  out=seed.sub;
 }
 if(uri.pathname==='/v3/subscriptions/sub_good'&&method==='GET')out=seed.sub;
 if(uri.pathname==='/v3/subscriptions/sub_good/payments')out={data:[seed.pay]};
 if(uri.pathname==='/v3/payments/pay_good')out=seed.pay;
 if(uri.pathname==='/v3/payments/pay_good/pixQrCode') {
  if(seed.qrError)return Response.json({errors:[{description:'detalhe fornecedor ficticio'}]},{status:400});
  out=seed.qr??{payload:'fixture-qr',encodedImage:'fixture-image'};
 }
 if(uri.pathname==='/v3/subscriptions/sub_good'&&method==='DELETE')out={deleted:true};
 if(out===undefined)throw Error('unexpected fixture provider path: '+method+' '+uri.pathname);
 return new Response(JSON.stringify(out),{status:200});
};
const load=async name=>{
 let s=readFileSync(new URL(name+'/index.ts',base),'utf8').replace(/^import .*from "jsr:[^"]+";$/m,'const createClient=globalThis.fixtureSupabase;').replace(/^import "jsr:[^"]+";$/m,'');
 for(const nome of ['bf-cobranca-clinica.ts','bf-catalogo-assinatura.ts'])
  s=s.replace('../_shared/'+nome,new URL('_shared/'+nome,base).href);
 await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(s)).toString('base64')+'#'+encodeURIComponent([modoOS010,pixQA,clinicasPixQA,baseAsaas,chaveQa].join('|')));return cb;
};
const internal=await load('bf-assinatura'),webhook=await load('bf-assinatura-webhook');
const setup=(seg='biomedicina')=>{
 const valor=seg==='odontologia'?114.9:104.9;
 const now=new Date().toISOString().slice(0,10);
 const sub={id:'sub_good',customer:'cus_good',externalReference:clinic,cycle:'MONTHLY',status:'ACTIVE',value:valor,billingType:'CREDIT_CARD'};
 const pay={id:'pay_good',customer:'cus_good',subscription:'sub_good',externalReference:clinic,value:valor,status:'CONFIRMED',dueDate:now,originalDueDate:now};
 seed={db:{bf_cobranca_clinica_config:[{id:1,checkout_cartao:true,webhook_token_sha:hashClinico}],clinicas:[{id:clinic,nome:'QA',segmento:seg,plano:'teste',ativa:true,valido_ate:now}],membros:[{clinica_id:clinic,user_id:'ficticio',papel:'admin'}],bs_assinaturas:[{clinica_id:clinic,asaas_cliente:'cus_good',asaas_assinatura:'sub_good',asaas_cobranca:'pay_good',plano:seg,valor}]},sub,pay,lista:[sub],calls:[],writes:[]};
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

/* OS010: ciclo comercial com clínica e paciente sintéticos, sem acessar rede.
   O êxito deste ensaio NÃO valida Sandbox, entrega, bloqueio, exportação
   ou estorno. As afirmações aqui só cobrem o que o handler realmente faz. */
const aceito = (estado, detalhe) => console.log(new Date().toISOString(), 'OS010 SIMULADO', estado, detalhe);
setup('podologia');
seed.sub.value = seed.pay.value = 29.9;
seed.sub.billingType = 'PIX';
seed.pay.billingType = 'PIX';
seed.pay.status = 'PENDING';
seed.lista = [];
seed.db.clinicas[0].cpf_responsavel = titularFicticio.documento;
seed.db.bs_assinaturas = [];
seed.db.registros = [{ id: 'registro-ficticio', clinica_id: clinic }];
const dados = structuredClone(seed.db.registros);
const estadoInicial = (await charge('estado', 'agenda'))[1];
a.equal(estadoInicial.configurado, true);
a.equal(estadoInicial.planos.agenda.valor, 29.9);
a.equal(estadoInicial.assinatura, null);
aceito('01 ASSINA', 'Só Agenda selecionado; ação Pix da aba Assinante');
const aberta = await charge('pix', 'agenda');
a.equal(aberta[0], 200);
a.equal(aberta[1].copia_e_cola, 'fixture-qr');
a.equal(aberta[1].valor, 29.9);
a.equal(seed.db.bs_assinaturas[0].plano, 'agenda');
a.equal(seed.db.clinicas[0].plano, 'teste');
aceito('02 COBRA', 'handler criou cobrança e retornou QR em memória; entrega não verificada');
const pendente = await charge('conferir', 'agenda');
a.equal(pendente[1].pago, false);
a.equal(seed.db.clinicas[0].plano, 'teste');
seed.pay.status = 'RECEIVED';
aceito('03 PAGA', 'prestador simulado mudou PENDING para RECEIVED; sem pagamento real');
const pagamento = await notify('PAYMENT_RECEIVED');
a.equal(pagamento[0], 200);
a.equal(pagamento[1].liberado, true);
a.equal(seed.db.bs_assinaturas[0].status, 'PAGA');
aceito('04 CONFIRMA', 'webhook acessou mock autenticado do prestador');
a.equal(seed.db.clinicas[0].plano, 'agenda');
const validade = seed.db.clinicas[0].valido_ate;
a.equal((await notify('PAYMENT_RECEIVED'))[1].liberado, false);
a.equal(seed.db.clinicas[0].valido_ate, validade);
aceito('05 LIBERA', 'plano Só Agenda no cadastro sintético; repetição não altera validade');
seed.pay.status = 'OVERDUE';
a.equal((await notify('PAYMENT_OVERDUE'))[1].marcado, 'EM_ATRASO');
a.equal(seed.db.bs_assinaturas[0].status, 'EM_ATRASO');
a.equal(seed.db.clinicas[0].valido_ate, validade);
a.deepEqual(seed.db.registros, dados);
aceito('06 ATRASA', 'marcou status sem alterar a validade nem os registros');
console.log('OS010 NÃO HOMOLOGADO: 07 aviso e prazo, 08 bloqueio e exportação em conta bloqueada.');
const cancelada = await charge('cancelar', 'agenda');
a.equal(cancelada[0], 200);
a.equal(cancelada[1].cancelada, true);
a(seed.calls.some(x => x[0] === 'DELETE' && x[1] === '/v3/subscriptions/sub_good'));
a.equal(seed.db.bs_assinaturas[0].status, 'CANCELADA');
a.deepEqual(seed.db.registros, dados);
aceito('09 CANCELA', 'cancelou no mock; devolução não homologada');

for(const q of [null,{}, {payload:'qr-sem-imagem'}, {payload:'  ',encodedImage:'imagem'}]){
 setup('podologia');
 seed.sub.value=seed.pay.value=29.9;seed.sub.billingType='PIX';seed.pay.billingType='BOLETO';seed.pay.status='PENDING';seed.db.bs_assinaturas[0].plano='agenda';
 if(q===null)seed.qrError=true;else seed.qr=q;
 const [status,body]=await charge('pix','agenda');
 a.equal(status,503);a.equal(body.codigo,'PIX_QR_INDISPONIVEL');a.equal(body.copia_e_cola,undefined);
 a.equal(seed.writes.length,0);
}
setup('podologia');seed.sub.value=seed.pay.value=29.9;seed.sub.billingType='PIX';seed.pay.billingType='BOLETO';seed.pay.status='PENDING';seed.db.bs_assinaturas[0].plano='agenda';
const [pixStatus,pixBody]=await charge('pix','agenda');
a.equal(pixStatus,200);a.equal(pixBody.copia_e_cola,'fixture-qr');a.equal(pixBody.imagem,'fixture-image');a.equal(pixBody.pago,undefined);
console.log('PASS Pix OS010: sem QR utilizável não confirma checkout; boleto da assinatura com QR Pix válido é aceito.');

modoOS010='cartao';
const cardOnly=await load('bf-assinatura'),hookCardOnly=await load('bf-assinatura-webhook');
const order=(acao,body={})=>run(cardOnly,{acao,clinica:clinic,plano:'agenda',...titularFicticio,...body},tokenClinico);
function prepararCartaoPiloto(){
 setup('podologia');seed.sub.value=29.9;seed.pay.value=29.9;seed.pay.billingType='CREDIT_CARD';
 seed.db.bs_assinaturas=[{clinica_id:clinic,asaas_cliente:'cus_good',plano:'agenda'}];
}
prepararCartaoPiloto();
a.deepEqual((await order('estado'))[1].formas,['cartao']);
a.equal((await order('pix'))[0],503);a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);
prepararCartaoPiloto();
a.equal((await order('cartao',{forcar:true}))[0],409);a(!seed.calls.some(x=>x[0]==='POST'));a.equal(seed.writes.length,0);
prepararCartaoPiloto();seed.lista=[{...seed.sub,externalReference:outra}];
a.equal((await order('cartao'))[0],502);a(!seed.calls.some(x=>x[0]==='POST'));a.equal(seed.writes.length,0);
prepararCartaoPiloto();seed.lista=[];let liberarPiloto;seed.aguardarPOST=new Promise(res=>liberarPiloto=res);
const primeiroPiloto=order('cartao');
while(!seed.calls.some(x=>x[0]==='POST'))await new Promise(r=>setImmediate(r));
a.equal((await order('cartao'))[0],409);
liberarPiloto();
const [cardStatus,cardBody]=await primeiroPiloto;
a.equal(cardStatus,200);a.equal(cardBody.pago,true);a.equal(seed.cartaoRPC.length,1);
a.equal(seed.calls.filter(x=>x[0]==='POST').length,1);
a.equal(seed.writes.filter(x=>x[0]==='clinicas').length,0);
a.equal(seed.reserva,null);
const hookBody={event:'PAYMENT_CONFIRMED',payment:{id:seed.pay.id,externalReference:clinic}};
a.equal((await run(hookCardOnly,hookBody,'incorreto'))[0],401);
const hookRet=await run(hookCardOnly,hookBody,tokenClinico);
a.equal(hookRet[0],200);a.equal(hookRet[1].liberado,false);a.equal(seed.cartaoRPC.length,2);
seed.pay.billingType='BOLETO';a.equal((await run(hookCardOnly,hookBody,tokenClinico))[1].liberado,false);a.equal(seed.cartaoRPC.length,2);
modoOS010='pausado';const pausado=await load('bf-assinatura');
prepararCartaoPiloto();const pause=await run(pausado,{acao:'estado',clinica:clinic,plano:'agenda'},tokenClinico);
a.deepEqual(pause[1].formas,[]);
a.equal((await run(pausado,{acao:'cartao',clinica:clinic,plano:'agenda',...titularFicticio},tokenClinico))[0],503);
a.deepEqual(seed.calls,[]);
console.log('PASS piloto: cartão anunciado, Pix/pausa recusados antes do prestador, uma criação, mesma transação para checkout e webhook, nenhum corte ou escrita direta de validade.');

/* Nova cobrança: o cadastro vinculado, não o corpo da tela, define os módulos. */
const modulos = {
 barbearia:['barbearia',34.9], podologia:['podologia',79.9],
 estetica:['completo',79.9], beleza:['completo',79.9],
 biomedicina:['biomedicina',104.9], odontologia:['odontologia',114.9]
};
const todos = ['agenda','barbearia','podologia','completo','biomedicina','odontologia'];
let aceites = 0, recusas = 0;
for(const [seg,[p,valorModulo]] of Object.entries(modulos)){
 const opcoes = ['biomedicina','odontologia'].includes(seg) ? [p] : ['agenda',p];
 for(const plano of [...todos,'fora-do-catalogo',{chave:'inválida'}]){
  setup(seg);
  const valor = plano==='agenda' ? 29.9 : valorModulo;
  seed.sub.value=valor;seed.pay.value=valor;seed.pay.billingType='CREDIT_CARD';
  seed.pay.status='PENDING';seed.lista=[];
  seed.db.bs_assinaturas=[{clinica_id:clinic,asaas_cliente:'cus_good',plano:'teste'}];
  const estados=(await order('estado',{plano}))[1];
  a.deepEqual(Object.keys(estados.planos),opcoes,seg);
  a.equal(estados.planos[p].valor,valorModulo);
  if(opcoes.includes('agenda'))a.equal(estados.planos.agenda.valor,29.9);
  if(!opcoes.includes(plano)){
   const rec = await order('cartao',{plano,segmento:plano,valorCentavos:1});
   a.equal(rec[0],400,[seg,plano].join(':'));a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);recusas++;
   continue;
  }
  const cot = await order('cartao',{plano,segmento:'outro',valor:0.01});
  a.equal(cot[0],200,[seg,plano].join(':'));a.equal(cot[1].pago,false);
  a.equal(seed.calls.find(x=>x[0]==='POST')[2].value,valor);
  a.equal(seed.db.bs_assinaturas[0].plano,plano);
  a.equal(seed.db.clinicas[0].plano,'teste');
  aceites++;
 }
 // Um legado não precisa pedir de novo o preço/plano do contrato para consultar.
 setup(seg);a.equal((await order('estado',{plano:'fora-do-catalogo'}))[0],200);
}
for(const seg of [null,'', 'outro', 'constructor']){
 setup(seg);a.deepEqual((await order('estado'))[1].planos,{});
 a.equal((await order('cartao',{plano:'completo'}))[0],400);
 a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);
 recusas++;
}
a.equal(aceites,10);a.equal(recusas,42);
console.log('PASS catálogo e autoridade: '+aceites+' pares aceitos com valor exato; '+recusas+' recusados sem provedor nem gravação; módulo não liberado em cobrança pendente.');


// A própria interface de cobrança (raiz e /app) seleciona as mesmas
// opções que aparecem no estado vindo do handler acima.
for(const arquivo of ['../bf-cobranca-138.js','../app/bf-cobranca-138.js']){
 const source=readFileSync(new URL(arquivo,import.meta.url),'utf8');
 for(const [segmento,[certo]] of Object.entries(modulos)){
  const ctx={window:{},NV:{segmento,clinicaId:clinic,plano:'teste',sessao:{user:{id:'ficticio'}}},UI:{auth:null},S:{config:{segmento:'outro'}}};
  vm.runInNewContext(source,ctx);
  setup(segmento);const [,estado]=await order('estado');
  a.equal(ctx.window.bfCobrancaPlanoAtual(),certo);
  a.deepEqual(Array.from(ctx.window.bfCobrancaFormas(estado)),['cartao']);
  ctx.window.bfCobrancaSelecionarPlano('agenda');
  if(['biomedicina','odontologia'].includes(segmento)){
   a.equal(ctx.window.bfCobrancaPlanoAtual(),certo);
   a.equal(ctx.window.bfCobrancaPlanoDoLink('agenda'),undefined);
  }else{
   a.equal(ctx.window.bfCobrancaPlanoAtual(),'agenda');
   a.equal(ctx.window.bfCobrancaPlanoDoLink('agenda'),'agenda');
  }
 }
}
console.log('PASS paridade Assinante (raiz e /app): os seis módulos e a elegibilidade de Só Agenda coincidem com o servidor.');


// A UI recebe o preço contratado, não o preço de catálogo, para a assinatura
// existente. Uma seleção diferente não recria nem altera esse vínculo.
setup('estetica');
const ativo = seed.db.bs_assinaturas[0];
ativo.plano='completo';ativo.valor=69.90;ativo.status='PAGA';
const snapshot=structuredClone(ativo);
const exibido=(await order('estado',{plano:'agenda'}))[1];
a.equal(exibido.assinatura.valor,69.90);
a.equal(exibido.planos.completo.valor,79.90);
a.equal((await order('cartao',{plano:'agenda'}))[0],409);
a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);a.deepEqual(ativo,snapshot);
console.log('PASS legado: Assinante conserva valor contratado sem nova cobrança, reativação ou escrita ao consultar o catálogo.');

// Um reajuste só no Asaas não autoriza o acesso; sem alterar o vínculo não
// inicia nova cobrança, não grava e não entra na transação de confirmação.
prepararCartaoPiloto();
Object.assign(seed.db.bs_assinaturas[0],{
 os010_piloto_cartao:true, forma:'cartao', asaas_assinatura:'sub_good',
 asaas_cobranca:'pay_good', valor:29.90,status:'PAGA'
});
seed.pay.value=31.90;
a.equal((await order('conferir'))[1].pago,false);
a.equal(seed.cartaoRPC,undefined);
a.deepEqual(seed.writes,[]);
seed.db.bs_assinaturas[0].valor=31.90; // vínculo conciliado em processo autorizado
a.equal((await order('conferir'))[1].pago,true);
a.equal(seed.cartaoRPC[0].p_valor,31.90);
a(seed.calls.every(x=>x[0]==='GET'));
console.log('PASS renovação: diferença apenas no provedor não libera; valor conciliado chega à validação transacional, sem iniciar cobrança.');


let pixAceitos=0,pixRejeitados=0,pixModeBloqueados=0;
const pixModos=[{nome:'pix-completo',tipo:'PIX',passa:true},{nome:'boleto-com-qr',tipo:'BOLETO',passa:true},
 {nome:'ausente',qr:{},tipo:'PIX'},{nome:'parcial',qr:{payload:'fixture-code'},tipo:'PIX'},{nome:'erro-provedor',erro:true,tipo:'PIX'}];
for(const [seg,[modulo,valorModulo]] of Object.entries(modulos)){
 const clinico=['biomedicina','odontologia'].includes(seg);
 const planos=clinico?[modulo]:['agenda',modulo];
 setup(seg);
 const [es,estado]=await charge('estado',modulo);a.equal(es,200);
 const ctx={window:{},NV:{segmento:seg,clinicaId:clinic,plano:'teste',sessao:{user:{id:'ficticio'}}},UI:{auth:null},S:{config:{segmento:'outro'}}};
 vm.runInNewContext(readFileSync(new URL('../bf-cobranca-138.js',import.meta.url),'utf8'),ctx);
 a.equal(Array.from(ctx.window.bfCobrancaFormas(estado)).includes('pix'),!clinico);
 for(const plano of planos){
  setup(seg);a.equal((await run(cardOnly,{acao:'pix',clinica:clinic,plano},tokenClinico))[0],503);
  a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);pixModeBloqueados++;
  setup(seg);a.equal((await run(pausado,{acao:'pix',clinica:clinic,plano},tokenClinico))[0],503);
  a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);pixModeBloqueados++;
  if(clinico){
   setup(seg);a.equal((await charge('pix',plano))[0],503);
   a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);pixModeBloqueados++;
   continue;
  }
  const valor=plano==='agenda'?29.9:valorModulo;
  for(const q of pixModos){
   setup(seg);seed.sub.value=seed.pay.value=valor;seed.pay.status='PENDING';seed.pay.billingType=q.tipo;
   seed.sub.billingType='PIX';seed.lista=[];seed.db.bs_assinaturas=[];
   if(q.qr)seed.qr=q.qr;if(q.erro)seed.qrError=true;
   const audit=seg+'/'+plano+'/'+q.nome;
   const [r,b]=await run(internal,{acao:'pix',clinica:clinic,plano,valor:0.01,valorCentavos:1,segmento:'fora',documento:titularFicticio.documento});
   a.equal(seed.calls.filter(x=>x[0]==='POST').length,1,audit);
   a.equal(seed.calls.find(x=>x[0]==='POST')[2].value,valor,audit);
   a.equal(seed.calls.find(x=>x[0]==='POST')[2].billingType,'PIX',audit);
   a.equal(seed.db.clinicas[0].plano,'teste',audit);
   if(q.passa){
    a.equal(r,200,audit);a.equal(b.valor,valor,audit);a.equal(b.forma,'pix',audit);
    a.equal(b.copia_e_cola,'fixture-qr',audit);a.equal(b.imagem,'fixture-image',audit);a.equal(b.pago,undefined,audit);
    a.equal(seed.db.bs_assinaturas[0].valor,valor,audit);a.equal(seed.db.bs_assinaturas[0].status,'PENDING',audit);
    pixAceitos++;
   }else{
    a.equal(r,503,audit);a.equal(b.codigo,'PIX_QR_INDISPONIVEL',audit);a.equal(b.copia_e_cola,undefined,audit);a.equal(b.imagem,undefined,audit);
    a.deepEqual(seed.writes,[],audit);pixRejeitados++;
   }
  }
 }
 console.log('PIX QA',seg,'|',clinico?'bloqueado sem provedor em modo padrão':modulo+' '+valorModulo.toFixed(2)+' / Só Agenda 29.90; preço servidor e QR fixture OK','| piloto cartão e pausado: indisponível');
}
a.deepEqual([pixAceitos,pixRejeitados,pixModeBloqueados],[16,24,22]);
console.log('PASS PIX checkout: 8 combinações Pix elegíveis legadas; 16 retornos QR íntegros no contrato (representação simulada), 24 negativos sem imagem/código, 22 bloqueios antes do provedor.');

for(const [rotulo,ajustar,status] of [
 ['provedor não confirma referência',()=>{delete seed.pay.externalReference},502],
 ['cobrança canônica já não está em aberto',()=>{seed.pay.status='RECEIVED'},409],
 ['gravação interna do vínculo falhou',()=>{seed.falhaVinculo=true},502],
]){
 setup('podologia');seed.db.bs_assinaturas=[];seed.db.clinicas[0].cpf_responsavel=titularFicticio.documento;
 seed.lista=[];seed.sub.value=seed.pay.value=29.9;seed.sub.billingType=seed.pay.billingType='PIX';seed.pay.status='PENDING';
 ajustar();
 const [ret,b]=await charge('pix','agenda');
 a.equal(ret,status,rotulo);a.equal(b.copia_e_cola,undefined,rotulo);a.equal(b.imagem,undefined,rotulo);
 a.deepEqual(seed.writes,[],rotulo);a.equal(seed.db.clinicas[0].plano,'teste',rotulo);
}
console.log('PASS Pix defensivo: sem referência autenticada, sem cobrança em aberto ou sem gravação local não devolve QR.');

// A palavra "sandbox" a seguir só alimenta o mock de fetch acima: nenhuma rede.
pixQA='homologacao';modoOS010='';baseAsaas='https://api-sandbox.asaas.com/v3';chaveQa='$aact_hmlg_FICTICIA_SEM_ACESSO_000000';clinicasPixQA=clinic;
const pixClinicoQa=await load('bf-assinatura');
const webhookClinicoQa=await load('bf-assinatura-webhook');
const mensagem='0002010102125204000053039865802BR5907FIXTURE6006CIDADE6304';
function crc16(texto){
 let n=65535;
 for(const c of Buffer.from(texto,'utf8')){
  n^=c*256;
  for(let i=0;i<8;i++)n=(n*2)^((n&32768)?4129:0),n&=65535;
 }
 return n.toString(16).toUpperCase().padStart(4,'0');
}
a.equal(crc16('123456789'),'29B1');
const qrQa={payload:mensagem+crc16(mensagem),encodedImage:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yDuoAAAAASUVORK5CYII=',expirationDate:'2099-01-01 15:00:00'};
function pixPendente(seg){
 const valor=setup(seg);
 seed.db.bs_assinaturas[0].asaas_assinatura=null;
 seed.lista=[];seed.sub.billingType='PIX';seed.pay.billingType='PIX';seed.pay.status='PENDING';seed.qr=qrQa;
 return valor;
}
const pixFn=(acao,plano)=>run(pixClinicoQa,{acao,clinica:clinic,plano,valor:0.01});
for(const seg of ['biomedicina','odontologia']){
 const valor=pixPendente(seg);
 const e=(await pixFn('estado',seg))[1];a.deepEqual(e.formas,['cartao','pix']);
 a.equal(e.planos[seg].valor,valor);
 a.equal((await pixFn('pix',seg==='biomedicina'?'odontologia':'biomedicina'))[0],400);
 a.deepEqual(seed.calls,[]);
 const [http,r]=await pixFn('pix',seg);a.equal(http,200);a.equal(r.valor,valor);a.equal(r.copia_e_cola,qrQa.payload);
 a.equal(seed.calls.filter(x=>x[0]==='POST'&&x[1]==='/v3/subscriptions').length,1);
 a.equal(seed.calls.find(x=>x[0]==='POST'&&x[1]==='/v3/subscriptions')[2].value,valor);
 a.equal(seed.db.clinicas[0].plano,'teste');a.equal((await pixFn('conferir',seg))[1].pago,false);
 seed.pay.status='RECEIVED';seed.pay.billingType='CREDIT_CARD';
 a.equal((await pixFn('conferir',seg))[1].pago,false);
 const evento={event:'PAYMENT_RECEIVED',payment:{id:'pay_good',externalReference:clinic}};
 a.equal((await run(webhookClinicoQa,evento,tokenClinico))[1].liberado,false);
 a.equal(seed.db.clinicas[0].plano,'teste');
 seed.pay.billingType='PIX';
 a.equal((await run(webhookClinicoQa,evento,'inválido'))[0],401);
 a.equal((await run(webhookClinicoQa,evento,tokenClinico))[1].liberado,true);
 const fim=seed.db.clinicas[0].valido_ate;
 a.equal((await pixFn('conferir',seg))[1].pago,true);
 a.equal((await run(webhookClinicoQa,evento,tokenClinico))[1].valido_ate,fim);
 a.equal(seed.writes.filter(x=>x[0]==='clinicas').length,1);
 a.equal(seed.db.clinicas[0].plano,seg);
 for (const alteracao of [
  {expirationDate:'2000-01-01 00:00:00'}, {expirationDate:'inválida'},
  {payload:mensagem+'zzzz'}, {payload:mensagem+(crc16(mensagem)==='0000'?'0001':'0000')},
  {encodedImage:'não PNG ou base64'}
 ]) {
  pixPendente(seg);seed.qr={...qrQa,...alteracao};
  const [status,erro]=await pixFn('pix',seg);a.equal(status,503);a.equal(erro.imagem,undefined);a.equal(erro.copia_e_cola,undefined);
  a(!seed.writes.some(x=>x[0]==='clinicas'));
 }
}
for(const cfg of [
 {base:'https://api.asaas.com/v3'},
 {base:'https://asaas.invalid/v3'},
 {chave:'ficticio-sem-prefixo-homologacao-000000'},
 {clinicas:outra},
 {flag:''},
 {modo:'cartao'},
 {modo:'pausado'}
]){
 baseAsaas=cfg.base??'https://api-sandbox.asaas.com/v3';chaveQa=cfg.chave??'$aact_hmlg_FICTICIA_SEM_ACESSO_000000';
 clinicasPixQA=cfg.clinicas??clinic;pixQA=cfg.flag??'homologacao';modoOS010=cfg.modo??'';
 const bloqueado=await load('bf-assinatura');pixPendente('biomedicina');
 a.equal((await run(bloqueado,{acao:'pix',clinica:clinic,plano:'biomedicina',ambiente:'homologacao'}))[0],503);
 a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);
}
console.log('PASS Pix clínico: Biomedicina R$104,90 e Odontologia R$114,90, QR com integridade e validade; pendente não libera; confirmação canônica libera uma vez; sem caminho Pix clínico em produção/configuração incorreta.');

for(const seg of ['biomedicina','odontologia']){
 pixPendente(seg);
 seed.db.clinicas[0].ativa=false;
 const [r,e]=await pixFn('estado',seg);
 a.equal(r,200);a.equal(e.checkoutHabilitado,false);a.deepEqual(e.formas,[]);
 for(const forma of ['pix','cartao']){
  const [bloqueado,b]=await pixFn(forma,seg);
  a.equal(bloqueado,403);a.equal(b.codigo,'CLINICA_SUSPENSA');
 }
 a.deepEqual(seed.calls,[]);a.deepEqual(seed.writes,[]);a.equal(seed.reserva,undefined);
 pixPendente(seg);seed.db.clinicas[0].valido_ate='2000-01-01';
 a.deepEqual((await pixFn('estado',seg))[1].formas,['cartao','pix']);
 a.equal((await pixFn('pix',seg))[0],200); // vencimento não vira suspensão
 pixPendente(seg);seed.db.bs_assinaturas[0].status='CANCELADA';
 seed.db.bs_assinaturas[0].cancelado_em='2026-11-01T00:00:00Z';
 a.deepEqual((await pixFn('estado',seg))[1].formas,['cartao','pix']);
 a.equal((await pixFn('pix',seg))[0],200); // cancelamento não vira suspensão
 pixPendente(seg);seed.suspenderAntesDoPost=true;
 a.equal((await pixFn('pix',seg))[0],502);
 a(!seed.calls.some(x=>x[0]==='POST'));
 a.deepEqual(seed.writes,[]);a.equal(seed.reserva,null);
}
console.log('PASS assinatura clínica: suspensão bloqueia antes do prestador, inclusive após reservar; trial vencido e cancelamento ativo continuam elegíveis.');

// Defensive regression on synthetic legacy fixtures: an explicit administrative
// suspension remains in place regardless of a provider's settled history.
{
  baseAsaas="https://asaas.invalid/v3";
  setup('podologia');
  seed.db.bs_assinaturas[0].plano='completo';
  seed.db.clinicas[0].ativa=false;
  const validity=seed.db.clinicas[0].valido_ate;
  const before=seed.calls.length;
  a.equal((await charge('cartao','completo'))[0],403);
  a.equal((await charge('pix','completo'))[0],403);
  a.equal(seed.calls.length,before);
  const result=await charge('conferir','completo');a.equal(result[1].pago,false,JSON.stringify(result));
  const answer=await notify('PAYMENT_CONFIRMED','fixture');
  a.equal(answer[1].liberado,false);
  a.equal(seed.db.clinicas[0].ativa,false);
  a.equal(seed.db.clinicas[0].valido_ate,validity);
  console.log('PASS suspensão também preservada no checkout e na conciliação legada.');
}
