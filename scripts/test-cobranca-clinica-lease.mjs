/* Postgres local em memória, sem credenciais ou serviço externo. Rode com
   BF_PGLITE=/path/to/@electric-sql/pglite/dist/index.js se não estiver instalado. */
import a from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.BF_PGLITE||'@electric-sql/pglite');
const db=new PGlite();
const bio='10000000-0000-4000-8000-000000000001', od='10000000-0000-4000-8000-000000000002', outro='10000000-0000-4000-8000-000000000003', falso='10000000-0000-4000-8000-000000000004';
try{
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create table public.clinicas(id uuid primary key,segmento text not null); grant select on public.clinicas to service_role;
insert into public.clinicas values ('${bio}','biomedicina'),('${od}','odontologia'),('${outro}','podologia');`);
await db.exec(readFileSync(new URL('../sql/bf_cobranca_clinica_lease_20261130.sql',import.meta.url),'utf8'));
const valor=async(sql,args=[])=> (await db.query(sql,args)).rows[0]?.v;
for(const papel of ['anon','authenticated']){
 for(const rotina of ['reservar(uuid)','prorrogar(uuid,uuid,text)','liberar(uuid,uuid)']){
  a.equal(await valor(`select has_function_privilege($1,'public.bf_cobranca_clinica_'||$2,'EXECUTE') v`,[papel,rotina]),false);
 }
 a.equal(await valor(`select has_table_privilege($1,'public.bf_cobranca_clinica_leases','SELECT') v`,[papel]),false);
}
const reservar=c=>valor('select public.bf_cobranca_clinica_reservar($1) v',[c]);
const prorrogar=(c,k,p)=>valor('select public.bf_cobranca_clinica_prorrogar($1,$2,$3) v',[c,k,p]);
const liberar=(c,k)=>valor('select public.bf_cobranca_clinica_liberar($1,$2) v',[c,k]);
await db.exec('begin; set local role service_role;');
const um=await reservar(bio);a(um);a.equal(await reservar(bio),null);
const dois=await reservar(od);a(dois);a.notEqual(um,dois);
a.equal(await reservar(outro),null);a.equal(await liberar(bio,falso),false);
a.equal(await prorrogar(bio,um,'odontologia'),false);
a.equal(await prorrogar(bio,falso,'biomedicina'),false);
a.equal(await prorrogar(bio,um,'biomedicina'),true);
a(await valor(`select expira>clock_timestamp()+ interval '14 minutes' v from public.bf_cobranca_clinica_leases where clinica_id=$1`,[bio]));
await db.query(`update public.bf_cobranca_clinica_leases set expira=clock_timestamp()-interval '1 second' where clinica_id=$1`,[bio]);
a.equal(await prorrogar(bio,um,'biomedicina'),false);
const tres=await reservar(bio);a(tres);a.notEqual(um,tres);
a.equal(await liberar(bio,um),false);a.equal(await reservar(bio),null);a.equal(await liberar(bio,tres),true);
a.equal(await liberar(od,dois),true);
await db.exec('rollback;');a.equal(await valor('select count(*)::int v from public.bf_cobranca_clinica_leases'),0);
console.log('PASS real PostgreSQL: migration, RLS grants, per-clinic exclusion, token-specific renew/release, expiry takeover, clinical segment and transaction rollback.');
}finally{await db.close()}
