import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const caminho=process.env.BF_OS010_PGLITE;
assert(caminho,'Use o módulo PGlite versionado de QA.');
const {PGlite}=await import(caminho);
const sql=globalThis.__BF_AVISO_SQL??readFileSync(new URL('../sql/bs_os010_fila_aviso_privada.sql',import.meta.url),'utf8');
let db=new PGlite();
const Q='bf_os010_aviso_privado.';
const admin='11111111-1111-4111-8111-111111111111';
const outra='22222222-2222-4222-8222-222222222222';
const suspensa='33333333-3333-4333-8333-333333333333';
const sub='sub_ensaio_principal',sub2='sub_ensaio_outra',sub3='sub_ensaio_suspensa';
const cobranca='pay_ensaio_001',late='pay_ensaio_002',fallback='pay_ensaio_003';
const destino='1'.repeat(64),remoto='2'.repeat(64),recibo='3'.repeat(64);
const chama=async (fn,...p)=>(await db.query('select '+Q+fn+'('+p.map((_,i)=>'$'+(i+1)).join(',')+') as r',p)).rows[0].r;
try {
 await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE TABLE public.clinicas(id uuid PRIMARY KEY,ativa boolean NOT NULL,plano text NOT NULL,valido_ate date);
  CREATE TABLE public.bs_assinaturas(clinica_id uuid PRIMARY KEY,asaas_assinatura text,status text,cancelado_em timestamptz);
 `);
 for(const [id,active,assinatura] of [[admin,true,sub],[outra,true,sub2],[suspensa,false,sub3]]){
  await db.query("insert into clinicas values($1,$2,'agenda','2035-01-15')",[id,active]);
  await db.query("insert into bs_assinaturas values($1,$2,'PAGA',null)",[id,assinatura]);
 }
 const clinicasAntes=(await db.query('select * from clinicas order by id')).rows;
 await db.exec(sql);
 const priv=(await db.query(`select
   has_schema_privilege('anon','bf_os010_aviso_privado','usage') as anon_esquema,
   has_schema_privilege('authenticated','bf_os010_aviso_privado','usage') as auth_esquema,
   has_function_privilege('public','bf_os010_aviso_privado.reivindicar(integer)','execute') as public_executa,
   has_function_privilege('service_role','bf_os010_aviso_privado.reivindicar(integer)','execute') as svc_executa,
   has_table_privilege('service_role','bf_os010_aviso_privado.fila','select,insert,update,delete') as svc_tabela`)).rows[0];
 assert.deepEqual(priv,{anon_esquema:false,auth_esquema:false,public_executa:false,svc_executa:true,svc_tabela:false});
 await db.exec('set role authenticated');
 await assert.rejects(chama('reivindicar',60),/permission denied/);
 await db.exec('reset role; set role service_role');
 await assert.rejects(db.query('select * from '+Q+'fila'),/permission denied/);
 const agora=Date.now(),antes=new Date(agora-60000).toISOString(),fim=new Date(agora+600000).toISOString();
 const cria=(c=admin,s=sub,k=cobranca,d=destino)=>chama('enfileirar',c,s,k,'canal-qa',d,antes,fim);
 assert.equal(await cria(outra,sub),null); assert.equal(await cria(suspensa,sub3),null);
 const enqueue=await Promise.all([cria(),cria()]);
 assert.equal(enqueue[0],enqueue[1]); assert(enqueue[0]);
 const id=enqueue[0];
 assert.equal(await cria(admin,sub,cobranca,'4'.repeat(64)),null);
 await db.exec('begin');
 assert(await cria(admin,sub,'pay_reverter'));
 await db.exec('rollback');
 assert.equal(await chama('consultar',id,outra,cobranca),null);
 const claims=await Promise.all([chama('reivindicar',60),chama('reivindicar',60)]);
 const dono=claims.find(Boolean);assert.equal(claims.filter(Boolean).length,1);assert.equal(dono.id,id);
 assert.equal(await chama('marcar_enviado',id,outra,remoto),false);
 assert.equal(await chama('marcar_enviado',id,dono.token,remoto),true);
 assert.equal(await chama('marcar_enviado',id,dono.token,remoto),true);
 assert.equal((await chama('consultar',id,admin,cobranca)).prova_no_prazo,false);
 const tf=new Date(agora+3600000).toISOString();
 assert.equal(await chama('registrar_recibo',id,'canal-qa',destino,remoto,recibo,tf),false);
 const quando=(await db.query('select clock_timestamp()::text as t')).rows[0].t;
 assert.equal(await chama('registrar_recibo',id,'canal-qa','4'.repeat(64),remoto,recibo,quando),false);
 assert.equal(await chama('registrar_recibo',id,'canal-qa',destino,'4'.repeat(64),recibo,quando),false);
 const proofs=await Promise.all([
  chama('registrar_recibo',id,'canal-qa',destino,remoto,recibo,quando),
  chama('registrar_recibo',id,'canal-qa',destino,remoto,recibo,quando),
 ]);
 assert.deepEqual(proofs,[true,true]);
 assert.equal((await chama('consultar',id,admin,cobranca)).prova_no_prazo,true);

 const id2=await cria(admin,sub,late); const a2=await chama('reivindicar',60);assert.equal(a2.id,id2);
 const id3=await cria(admin,sub,fallback);const a3=await chama('reivindicar',60);assert.equal(a3.id,id3);
 assert.equal(await chama('marcar_enviado',id3,a3.token,remoto),false); // referência duplicada
 await db.exec('reset role');
 await db.query(`update ${Q}fila set avisar_de=clock_timestamp()-interval '90 seconds',
   tentativa_em=clock_timestamp()-interval '80 seconds', receber_ate=clock_timestamp()-interval '45 seconds',
   lease_ate=clock_timestamp()-interval '30 seconds' where id=$1`,[id2]);
 assert.equal((await db.query(`select count(*)::integer as n from ${Q}fila where cobranca='pay_reverter'`)).rows[0].n,0);
 assert.deepEqual((await db.query('select * from clinicas order by id')).rows,clinicasAntes);
 await db.exec('set role service_role');
 assert.equal(await chama('marcar_incertos',50),1);
 const reconciliar=(await db.query('select '+Q+'listar_conciliacao(100) as r')).rows.map(x=>x.r);
 assert.equal(reconciliar.length,1);assert.equal(reconciliar[0].id,id2);
 assert.equal(reconciliar[0].estado,'incerto');assert.equal('token' in reconciliar[0],false);
 assert.equal((await db.query('select '+Q+'listar_conciliacao($1,$2,$3) as r',
   [100,reconciliar[0].tentativa_em,reconciliar[0].id])).rows.length,0);
 assert.equal(await chama('reivindicar',60),null);
 assert.equal(await chama('marcar_enviado',id2,a2.token,'5'.repeat(64)),false);
 const actual=(await db.query('select clock_timestamp()::text as t')).rows[0].t;
 assert.equal(await chama('registrar_recibo',id2,'canal-qa',destino,'5'.repeat(64),recibo,actual),false);
 assert.equal(await chama('registrar_recibo',id2,'canal-qa',destino,'5'.repeat(64),'6'.repeat(64),actual),true);
 assert.equal((await chama('consultar',id2,admin,late)).prova_no_prazo,false);
 await db.exec('reset role');
 const trace=(await db.query('select tipo from '+Q+'evento where aviso=$1 order by seq',[id])).rows.map(x=>x.tipo);
 assert.deepEqual(trace,['fila','reclamado','enviado','entregue']);
 const snapshot=await db.dumpDataDir();await db.close();
 db=new PGlite({loadDataDir:snapshot});
 await db.exec('set role service_role');
 assert.equal((await chama('consultar',id,admin,cobranca)).prova_no_prazo,true);
 assert.deepEqual((await chama('consultar',id2,admin,late)).estado,'entregue');
 assert.equal(await chama('reivindicar',60),null);
 console.log(new Date().toISOString(),'OS010 Postgres QA: ACL privada, concorrência via UNIQUE/claim/CAS, rollback, recibos idempotentes e prova durável após restauração.');
}finally{await db?.close();}
