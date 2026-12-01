import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
// Point BF_PGLITE_MODULE to the installed @electric-sql/pglite module, version 0.6.1.
const {PGlite}=await import(process.env.BF_PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();const q=async s=>(await db.query(s)).rows;
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema bf_privado;create schema vault;create schema net;
 create table bf_privado.mestres(user_id uuid primary key,concedido_em timestamptz,expira_em timestamptz,revogado_em timestamptz);
 create table public.clinicas(id uuid primary key,plano text,valido_ate date,ativa boolean);
 create table public.membros(clinica_id uuid,user_id uuid,papel text);
 create table public.registros(excluido boolean,atualizado_em timestamptz);
 alter table public.clinicas enable row level security;
 alter table public.membros enable row level security;
 alter table public.registros enable row level security;
 alter table bf_privado.mestres enable row level security;
 create table vault.decrypted_secrets(name text,decrypted_secret text);
 create table net._http_response(id bigint primary key,status_code int,content text);
 create table net.fila(id bigint generated always as identity,url text,corpo jsonb);
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int)
 returns bigint language sql as $$insert into net.fila(url,corpo) values(url,body) returning id$$;
 insert into bf_privado.mestres values ('00000000-0000-4000-8000-000000000001',now(),null,null);
 insert into public.clinicas values ('00000000-0000-4000-8000-000000000002','original',current_date,true);
 `);
 await db.exec(await readFile(new URL('../sql/bf_vigia_os005.sql',import.meta.url),'utf8'));
 await db.exec(`
 insert into bf_privado.mestres values ('00000000-0000-4000-8000-000000000003',now(),null,null);
 insert into public.membros values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004','admin');
 update public.clinicas set plano='sintetico_alterado';
 insert into public.registros select true,now() from generate_series(1,25);
 create function public.funcao_teste() returns int language sql security definer set search_path='' as $$select 1$$;
 alter table public.membros disable row level security;
 select bf_vigia.verificar();
 `);
 const sinais=new Set((await q('select sinal from bf_vigia.diario')).map(x=>x.sinal));
 for(const s of ['mestre_novo','admin_novo','assinatura_alterada','exclusoes_hora','permissao_funcao','permissao_tabela','verificacao'])assert.ok(sinais.has(s),s);
 for(const papel of ['anon','authenticated','service_role']){
   await db.exec('set role '+papel);
   await assert.rejects(()=>db.exec('delete from bf_vigia.diario'),/permission denied/);
   await assert.rejects(()=>db.exec("update bf_vigia.diario set sinal='sintetico'"),/permission denied/);
   await db.exec('reset role');
 }
 await db.exec(`
 insert into vault.decrypted_secrets values ('bf_vigia_edge_url','https://abcdefghijklmnopqrst.supabase.co/functions/v1/bf-vigia-telegram'),
 ('bf_vigia_dispatch_secret',repeat('s',48));
 select bf_vigia.teste();select bf_vigia.teste();select bf_vigia.batida();select bf_vigia.despachar();
 `);
 const fila=await q("select corpo from net.fila where corpo->>'sinal'='teste'");
 assert.equal(fila.length,1);
 assert.deepEqual(Object.keys(fila[0].corpo).sort(),['id','nivel','quando','quantidade','sinal']);
 assert.equal((await q('select bf_vigia.despachar() as n'))[0].n,0);
 await db.exec(`
 select bf_vigia.telemetria();
 insert into net._http_response select id,200,'{"leituras":200,"login_falhas":30,"fotos":100}' from net.fila where url like '%?modo=telemetria';
 select bf_vigia.telemetria();
 `);
 for(const s of ['leituras_volume','login_rajada','fotos_volume'])assert.equal((await q("select count(*)::int n from bf_vigia.diario where sinal='"+s+"'"))[0].n,1);
 assert.equal((await q("select count(*)::int n from bf_vigia.diario where sinal='limpeza'"))[0].n,0);
 await db.exec("insert into bf_vigia.diario(visto,sinal,nivel) values(now()-interval '91 days','velho','informativo');select bf_vigia.reter();");
 assert.equal((await q("select count(*)::int n from bf_vigia.diario where sinal='velho'"))[0].n,0);
 assert.equal((await q("select count(*)::int n from bf_vigia.diario where sinal='limpeza'"))[0].n,1);
 console.log('OS005 SQL: fixture sem pacientes, mudanças, papéis sem DELETE/UPDATE, cooldown, contagens e retenção passaram.');
}finally{await db.close();}
