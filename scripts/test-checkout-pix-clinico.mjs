
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.BF_PGLITE || '@electric-sql/pglite');
const db=new PGlite();
const cli='11111111-1111-4111-8111-111111111111', ent='22222222-2222-4222-8222-222222222222';
try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create table public.clinicas(id uuid primary key, segmento text not null, valido_ate date, plano text, ativa bool);
 create table public.bs_assinaturas(clinica_id uuid primary key references clinicas(id),plano text,valor numeric,forma text,
 asaas_cliente text,asaas_assinatura text,status text,cancelado_em timestamptz,proximo_vencimento date,atualizado_em timestamptz);
 grant select,insert,update,delete on clinicas,bs_assinaturas to service_role;
 insert into clinicas values ('${cli}','biomedicina',current_date,'teste',false),('${ent}','odontologia',current_date,'teste',false);
 insert into bs_assinaturas(clinica_id,plano,valor,forma,asaas_cliente,asaas_assinatura,status) values
 ('${cli}','biomedicina',104.90,'pix','cus_qa','sub_qa','PENDING'),('${ent}','odontologia',114.90,'pix','cus_other','sub_other','PENDING');
 `);
 await db.exec(readFileSync(new URL('../sql/bf_cobranca_clinica_lease_20261130.sql',import.meta.url),'utf8'));
 const m=readFileSync(new URL('../supabase/migrations/20261204160000_bf_checkout_pix_clinico.sql',import.meta.url),'utf8');
 await db.exec(m); await db.exec(m);
 const reserva=()=>db.query("select bf_checkout_clinico_reservar($1,'biomedicina') as t",[cli]);
 const legado=()=>db.query('select bf_cobranca_clinica_reservar($1) as t',[cli]);
 const confirma=({cliente='cus_qa',assinatura='sub_qa',valor=104.90,dias=31}={})=>
   db.query("select bf_checkout_clinico_confirmar_pix($1,'biomedicina',$2,$3,'pay_qa',$4,current_date+$5::int) as t",[cli,cliente,assinatura,valor,dias]);
 await db.exec('set role authenticated;');await a.rejects(reserva,/permission denied/);await a.rejects(confirma,/permission denied/);
 await db.exec('reset role;set role service_role;');
 a.equal((await db.query("select bf_checkout_clinico_reservar($1,'odontologia') as t",[cli])).rows[0].t,null);
 const antigo=(await legado()).rows[0].t;a(antigo);
 a.equal((await reserva()).rows[0].t,null);
 await db.query('select bf_cobranca_clinica_liberar($1,$2)',[cli,antigo]);
 const r=(await reserva()).rows[0].t;a(r.token);a.equal(r.pendencia,null);
 a.equal((await legado()).rows[0].t,null);
 const pendencia={tipo:'assinatura',referencia:cli,cliente:'cus_qa',plano:'biomedicina',forma:'PIX'};
 const marca=(token,v)=>db.query('select bf_checkout_clinico_marcar($1,$2,$3::jsonb) as t',[cli,token,v?JSON.stringify(v):null]);
 a.equal((await marca(r.token,pendencia)).rows[0].t,true);
 await db.query('select bf_checkout_clinico_sair($1,$2)',[cli,r.token]);
 a.equal((await legado()).rows[0].t,null);
 const novo=(await reserva()).rows[0].t;a.deepEqual(novo.pendencia,pendencia);a.notEqual(r.token,novo.token);
 a.equal((await marca(r.token,null)).rows[0].t,false);
 a.equal((await marca(novo.token,null)).rows[0].t,true);
 a.equal((await confirma({cliente:'cus_other'})).rows[0].t,null);
 a.equal((await confirma({assinatura:'sub_other'})).rows[0].t,null);
 a.equal((await confirma({valor:114.90})).rows[0].t,null);
 a.equal((await confirma({dias:-1})).rows[0].t,null);
 const fim=(await confirma()).rows[0].t;a(fim);
 a.deepEqual((await confirma()).rows[0].t,fim);
 a.deepEqual((await confirma({dias:15})).rows[0].t,fim);
 a.equal((await db.query('select ativa from clinicas where id=$1',[cli])).rows[0].ativa,true);
 a.equal((await db.query('select ativa from clinicas where id=$1',[ent])).rows[0].ativa,false);
 await db.query("update bs_assinaturas set status='CANCELADA',cancelado_em=now() where clinica_id=$1",[cli]);
 a.equal((await confirma({dias:60})).rows[0].t,null);
 a.equal((await db.query('select status from bs_assinaturas where clinica_id=$1',[cli])).rows[0].status,'CANCELADA');
 console.log('PASS SQL Pix clínico: reexecução, ACL, exclusão mútua com o legado, pendência durável, evento repetido ou atrasado, clínica isolada e cancelamento.');
}finally{await db.close()}

