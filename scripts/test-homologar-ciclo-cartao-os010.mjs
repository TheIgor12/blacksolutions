import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';

const m={
  "cardguard": {
    "ref": "e131ed90e765ae29e439ffd8d2b258fee9669ec2",
    "path": "scripts/test-cobranca-clinica-guard.mjs",
    "blob": "d91e4930f274024906a42c3dd98d3bf197819c05"
  },
  "checkout": {
    "ref": "e131ed90e765ae29e439ffd8d2b258fee9669ec2",
    "path": "supabase/functions/bf-assinatura/index.ts",
    "blob": "a14d4138bad6aa8362af3aa8ca8981c0060f12a3"
  },
  "hook": {
    "ref": "e131ed90e765ae29e439ffd8d2b258fee9669ec2",
    "path": "supabase/functions/bf-assinatura-webhook/index.ts",
    "blob": "8176a745902893746bb932dcba599793ae4a0de8"
  },
  "shared": {
    "ref": "e131ed90e765ae29e439ffd8d2b258fee9669ec2",
    "path": "supabase/functions/_shared/bf-cobranca-clinica.ts",
    "blob": "0e1000c2460c045325a5c2b77fd0e02e9456b586"
  },
  "sqllease": {
    "ref": "e131ed90e765ae29e439ffd8d2b258fee9669ec2",
    "path": "sql/bf_cobranca_clinica_lease_20261130.sql",
    "blob": "38251cf441fa8410ab0c13497d599e558ad717d4"
  },
  "sqlcard": {
    "ref": "e131ed90e765ae29e439ffd8d2b258fee9669ec2",
    "path": "sql/bs_os010_checkout_card_pilot.sql",
    "blob": "b7fc7e3d8b38b35637fa87fc2cece3a1c76677d8"
  },
  "qaPlanner": {
    "ref": "12a26129c9be46467e1db21b83dbb144a5a76930",
    "path": "scripts/lib-aviso-inadimplencia-os010.mjs",
    "blob": "2f9e4fb065602bad7635ed21622dcf3f96017430"
  },
  "qaWorker": {
    "ref": "12a26129c9be46467e1db21b83dbb144a5a76930",
    "path": "scripts/worker-aviso-inadimplencia-os010.mjs",
    "blob": "501f0fded9aa8979cc201eb7bdc2d8a798b4f0f7"
  },
  "qaAviso": {
    "ref": "12a26129c9be46467e1db21b83dbb144a5a76930",
    "path": "scripts/integracao-aviso-corte-qa-os010.mjs",
    "blob": "423ee73b60b7feb2ca50071f6b2a41a6fb959693"
  },
  "qaVigencia": {
    "ref": "12a26129c9be46467e1db21b83dbb144a5a76930",
    "path": "scripts/integracao-vigencia-financeira-qa-os010.mjs",
    "blob": "70172bd6a4becba87a1f17383dbee9dfa27db81a"
  },
  "refund": {"ref":"feba411848eeb0a9726452105a2acc2938093f3b","path":"scripts/lib-estorno-conciliado-os010.mjs","blob":"c8e3dddda886eec2a2fc97ded8e646a607bf8a47"},
  "exportIntegrity": {
    "ref": "7b319268a1b9b541abc0657c0c901e7685184872",
    "path": "scripts/lib-exportacao-integral-os010.mjs",
    "blob": "60a4187d410888cbdd6309070aaf5057f0df8061"
  }
};
const injetado=process.env.BF_OS010_TESTE_BUNDLE==='1'?JSON.parse(readFileSync(0,'utf8')):null;
function fonte(k){
  const {path,ref,blob}=m[k];
  const raw=injetado?.[k]??execFileSync('git',['show',ref+':'+path],{encoding:'utf8'});
  const bytes=Buffer.from(raw);
  // Mesmos blobs efetivamente auditados em cada PR, mesmo que a branch avance.
  const h=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(h,blob,'Fonte divergente para '+k);
  return raw;
}
const uri=(s)=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const dep=(s,where,url)=>{
  const found="'"+where+"'";
  assert(s.includes(found),where);return s.replace(found,JSON.stringify(url));
};
const plano=uri(fonte('qaPlanner'));
const worker=uri(dep(fonte('qaWorker'),'./lib-aviso-inadimplencia-os010.mjs',plano));
const avisos=dep(dep(fonte('qaAviso'),'./lib-aviso-inadimplencia-os010.mjs',plano),'./worker-aviso-inadimplencia-os010.mjs',worker);
const {abrirAvisoQa}=await import(uri(avisos));
const {abrirVigenciaFinanceiraQa}=await import(uri(fonte('qaVigencia')));
const {criarExportacaoIntegral}=await import(uri(fonte('exportIntegrity')));
const {prepararEstornoConciliado}=await import(uri(fonte('refund')));
const pglite=process.env.BF_OS010_PGLITE;
assert(pglite,'Configure BF_OS010_PGLITE para o módulo PGlite local homologado.');
const {PGlite}=await import(pglite);
const lib=process.env.BF_OS010_TESTE_BUNDLE==='1'
  ? await import(uri(injetado.lib))
  : await import('./lib-homologar-ciclo-cartao-os010.mjs');

// IDs locais do fixture precisam do tamanho mínimo validado no PostgreSQL.
const guard=fonte('cardguard').replaceAll('_good','_ensaio');
const muda=(s,de,para)=>{assert(s.includes(de),'Fixture não corresponde ao adaptador: '+de);return s.replace(de,para);};
globalThis.__os010Fonte=(name)=>fonte(name==='bf-assinatura'?'checkout':'hook');
globalThis.__os010Shared=uri(stripTypeScriptTypes(fonte('shared')));
globalThis.__os010Compor=opts=>lib.comporCiclo({
  ...opts,PGlite,sql:[fonte('sqllease'),fonte('sqlcard')],abrirAvisoQa,abrirVigenciaFinanceiraQa,criarExportacaoIntegral,
});
globalThis.__os010Cancelar=opts=>lib.comporCancelamento({...opts,prepararEstornoConciliado});
let check=muda(guard,"readFileSync(new URL(name+'/index.ts',base),'utf8')","globalThis.__os010Fonte(name)");
check=muda(check,"const clinic=","let clinic=");
check=muda(check,"console.log('OS010 NÃO HOMOLOGADO: 07 aviso e prazo, 08 bloqueio e exportação em conta bloqueada.');",
 "console.log('BASE #51: cenários 07–08 ainda não faziam parte deste ensaio unitário; integração conjunta vem abaixo.');");
check=check.replaceAll("'/v3/subscriptions/sub_ensaio/payments'","('/v3/subscriptions/'+ (seed.routeSub||'sub_ensaio')+'/payments')")
 .replaceAll("'/v3/subscriptions/sub_ensaio'","('/v3/subscriptions/'+ (seed.routeSub||'sub_ensaio'))")
 .replaceAll("'/v3/payments/pay_ensaio/pixQrCode'","('/v3/payments/'+ (seed.routePay||'pay_ensaio')+'/pixQrCode')")
 .replaceAll("'/v3/payments/pay_ensaio'","('/v3/payments/'+ (seed.routePay||'pay_ensaio'))");
check=muda(check,"const base=new URL('../supabase/functions/', import.meta.url);","");
check=muda(check,"new URL('_shared/bf-cobranca-clinica.ts',base).href","globalThis.__os010Shared");
check=muda(check," if(n==='bs_os010_confirmar_cartao'){",` if(n==='bs_os010_confirmar_cartao'){
   if(globalThis.__os010SQL)return {data:await globalThis.__os010SQL(x,seed.db.bs_assinaturas[0]),error:null};`);
await import(uri(check+`
await globalThis.__os010Compor({clinic,outra,dispararCartao:async({hoje,confirmar})=>{
  prepararCartaoPiloto();seed.lista=[];seed.pay.dueDate=seed.pay.originalDueDate=hoje;
  globalThis.__os010SQL=confirmar;
  try{
    const [s,b]=await order('cartao');a.equal(s,200);a.equal(b.pago,true,JSON.stringify(b));
    const hook=await run(hookCardOnly,{event:'PAYMENT_CONFIRMED',payment:{id:seed.pay.id,externalReference:clinic}},tokenClinico);
    a.equal(hook[0],200);a.equal(hook[1].liberado,false);
    return {forma:b.forma,cobrancas:seed.calls.filter(x=>x[0]==='POST'&&x[1]==='/v3/subscriptions').length};
  }finally{delete globalThis.__os010SQL;}
}});

const clinicaCiclo=clinic;
clinic='77777777-7777-4777-8777-777777777777';
await globalThis.__os010Cancelar({clinicaCiclo,cancelar:async()=>{
  prepararCartaoPiloto();seed.lista=[];
  seed.sub.id=seed.routeSub='sub_cancelamento_qa';seed.pay.subscription=seed.sub.id;seed.pay.id=seed.routePay='pay_cancelamento_qa';
  const [sc,bc]=await order('cartao');a.equal(sc,200);a.equal(bc.pago,true);
  const [sx,bx]=await order('cancelar');a.equal(sx,200);a.equal(bx.cancelada,true);
  a.equal(seed.db.bs_assinaturas[0].status,'CANCELADA');
  return {clinica:clinic, pago:structuredClone(seed.pay),
    deletions:seed.calls.filter(x=>x[0]==='DELETE').length};
}});
`));
