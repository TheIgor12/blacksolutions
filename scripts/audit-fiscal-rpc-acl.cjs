/* Teste sem rede, com funções do repositório e dados sintéticos. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { PGlite } = require(process.env.BF_PGLITE || '@electric-sql/pglite');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const tag = '20261204151500_bf_restringir_rpc_configuracao.sql';
const migration = read('supabase/migrations/' + tag);
const rollback = read('ops/rollback/' + tag);
const a = '00000000-0000-4000-8000-000000000001', b = '00000000-0000-4000-8000-000000000002';
const alice = '00000000-0000-4000-8000-000000000003', bob = '00000000-0000-4000-8000-000000000004';
const ref = '00000000-0000-4000-8000-000000000005';
(async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.clinicas(id uuid primary key);
      create table public.membros(clinica_id uuid, user_id uuid, papel text);
      create table public.bf_fiscal_notas(id uuid, integracao_referencia text);
      create function public.lm_e_mestre() returns boolean language sql stable as $$select auth.uid() is not distinct from '${ref}'::uuid$$;
      create function public.agenda_publica(text) returns text language sql security definer as $$select 'agenda'$$;
      create function public.bf_connect_diretorio_v2() returns text language sql security definer as $$select 'connect'$$;
      insert into clinicas values ('${a}'),('${b}');
      insert into membros values ('${a}','${alice}','admin'),('${b}','${bob}','admin');
    `);
    await db.exec(read('sql/bf_fiscal_token_por_clinica.sql'));
    await db.exec(read('sql/bs_nfse_emissao.sql'));
    const acl = async () => (await db.query(`select p.oid::regprocedure::text signature, p.proacl::text acl,
      has_function_privilege('anon',p.oid,'EXECUTE') anon, has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
      has_function_privilege('service_role',p.oid,'EXECUTE') service
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
      and p.proname ~ '^(bf_fiscal_token|bs_fiscal)_(situacao|gravar|apagar)$' order by 1`)).rows;
    const before = await acl();
    assert.equal(before.length, 6);
    assert.ok(before.every(a => a.anon && a.authenticated && a.service));
    await db.exec(migration); await db.exec(migration);
    assert.ok((await acl()).every(a => !a.anon && a.authenticated && a.service));
    await db.exec('set role anon');
    assert.equal((await db.query("select agenda_publica('demo') result")).rows[0].result, 'agenda');
    assert.equal((await db.query('select bf_connect_diretorio_v2() result')).rows[0].result, 'connect');
    await db.exec('reset role');
    const login = async u => {await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)", [u]);};
    await login(alice);
    const saved = (await db.query("select bf_fiscal_token_gravar($1,'ficticio-fiscal-000001') result", [a])).rows[0].result;
    assert.equal(saved.final, '000001');
    await login(bob);
    await assert.rejects(() => db.query('select bf_fiscal_token_situacao($1)',[a]), /Sem acesso/);
    await login(ref);
    assert.equal((await db.query("select bs_fiscal_gravar('ficticio-central-000002') result")).rows[0].result.final, '000002');
    await db.exec('reset role');
    await db.exec(rollback);
    for (const after of await acl()) {
      const prior = before.find(v => v.signature === after.signature);
      assert.deepEqual({...after, acl: after.acl.slice(1,-1).split(',').sort()}, {...prior, acl: prior.acl.slice(1,-1).split(',').sort()});
    }
    console.log('PASS: seis ACLs fiscais, duas aplicações, dois tenants fictícios, agenda/Connect e reversão dos grants.');
  } finally { await db.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
