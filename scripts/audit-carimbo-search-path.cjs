// BF_PGLITE=/path/to/@electric-sql/pglite node scripts/audit-carimbo-search-path.cjs
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {PGlite}=require(process.env.BF_PGLITE||'@electric-sql/pglite');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const tag='20261204161500_bf_fixar_search_path_carimbo.sql';
const forward=read('supabase/migrations/'+tag), reverse=read('ops/rollback/'+tag);
const user='00000000-0000-4000-8000-000000000042';
(async()=>{
 const db=new PGlite();
 try {
  await db.exec(`
   create role authenticated;
   create schema auth;
   create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated;
   create sequence public.registros_seq;
   grant usage on sequence public.registros_seq to authenticated;
   create table public.registros(id integer primary key, payload text, seq bigint, atualizado_em timestamptz, atualizado_por uuid);
   grant select,insert,update on public.registros to authenticated;
   create function public.registros_carimbo() returns trigger language plpgsql as $$
begin
  new.seq := nextval('public.registros_seq');
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end $$;
   create trigger registros_carimbo before insert or update on public.registros for each row execute function public.registros_carimbo();
  `);
  const cfg=async()=> (await db.query(`select oid::regprocedure::text sig, proacl::text acl, prosrc, prosecdef, proconfig
   from pg_proc where oid = 'public.registros_carimbo()'::regprocedure order by 1`)).rows;
  const before=await cfg();
  await db.exec(forward); await db.exec(forward);
  const after=await cfg();
  assert.deepEqual(after.map(v=>v.proconfig),[['search_path=pg_catalog, pg_temp']]);
  assert.deepEqual(after.map((v,i)=>({...v,proconfig:before[i].proconfig})),before);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  const created=(await db.query("insert into public.registros(id,payload) values (1,'Exemplo fictício') returning *")).rows[0];
  const updated=(await db.query("update public.registros set payload='Revisado' where id=1 returning *")).rows[0];
  assert.equal(created.atualizado_por,user);
  assert.equal(updated.atualizado_por,user);
  assert.ok(created.atualizado_em instanceof Date && updated.atualizado_em >= created.atualizado_em);
  assert.equal(Number(updated.seq),Number(created.seq)+1);
  await db.exec('reset role');
  await db.exec(reverse);
  assert.deepEqual(await cfg(),before);
  await db.exec('alter function public.registros_carimbo() set search_path=public');
  await assert.rejects(()=>db.exec(forward),/Definição diferente/);
  await db.exec('rollback');
  assert.deepEqual((await cfg())[0].proconfig,['search_path=public']);
  console.log('PASS: carimbo em inserção/edição; privilégios preservados; reaplicação, reversão e proteção contra divergência.');
 } finally { await db.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
