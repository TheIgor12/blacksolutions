// BF_PGLITE=/path/to/@electric-sql/pglite node scripts/audit-identidade-search-path.cjs
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { PGlite } = require(process.env.BF_PGLITE || '@electric-sql/pglite');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const tag = '20261204155200_bf_fixar_search_path_identidade.sql';
const getSamples = async db => (await db.query(`select normal,cod,cpf,cnpj, letras,cpf_falso,cnpj_falso,cpf_nulo,cnpj_nulo from (
  select public.bs_so_dig('ab.012 / 34') normal, public.bs_so_alnum('aB12 / - 34') cod,
         public.bs_cpf_valido('529.982.247-25') cpf, public.bs_cnpj_valido('04.252.011/0001-10') cnpj,
         public.bs_cnpj_valido('12.ABC.345/01DE-35') letras,
         public.bs_cpf_valido('000.000.000-00') cpf_falso, public.bs_cnpj_valido('12.ABC.345/01DE-00') cnpj_falso,
         public.bs_cpf_valido(null) cpf_nulo, public.bs_cnpj_valido(null) cnpj_nulo
) t`)).rows[0];
const getCfg = async db => (await db.query(`select p.oid::regprocedure::text sig,
       p.proconfig, p.proacl::text acl, p.prosrc, p.provolatile
       from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='public' and p.proname in ('bs_so_dig','bs_so_alnum','bs_cpf_valido','bs_cnpj_valido')
       order by 1`)).rows;
(async () => {
  const db = new PGlite();
  try {
    await db.exec('create role authenticated; create schema app_teste; set search_path = app_teste, public');
    // Só o trecho que define as funções de produção, sem políticas ou registros reais.
    await db.exec(read('sql/bs_identidade.sql').split('-- 1. Só dígitos e só alfanumérico')[1].split('-- 4.')[0].split('grant execute on function public.bs_cpf_valido(text) to authenticated;')[0]);
    await db.exec('grant execute on function public.bs_cpf_valido(text), public.bs_cnpj_valido(text) to authenticated');
    const initial = await getCfg(db);
    assert.equal(initial.length, 4);
    assert.ok(initial.every(v => v.proconfig === null));
    const expected = {normal:'01234',cod:'AB1234',cpf:true,cnpj:true,letras:true,cpf_falso:false,cnpj_falso:false,cpf_nulo:false,cnpj_nulo:false};
    assert.deepEqual(await getSamples(db),expected);
    await db.exec(read('supabase/migrations/'+tag));
    await db.exec(read('supabase/migrations/'+tag));
    const final = await getCfg(db);
    assert.deepEqual(final.map(v => v.proconfig), Array.from({length:4},()=>['search_path=pg_catalog, pg_temp']));
    assert.deepEqual(final.map(({proconfig,...v})=>v),initial.map(({proconfig,...v})=>v));
    await db.exec('set role authenticated');
    assert.deepEqual(await getSamples(db),expected);
    await db.exec('reset role');
    await db.exec(read('ops/rollback/'+tag));
    assert.deepEqual(await getCfg(db),initial);
    assert.deepEqual(await getSamples(db),expected);
    console.log('PASS: CPF/CNPJ, formato alfanumérico, nulos, grants intactos, reaplicação e rollback.');
  } finally { await db.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
