import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { PGlite } = await import(process.env.BF_PGLITE || "@electric-sql/pglite");
const pg = new PGlite();
try {
  await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.clinicas (id uuid primary key, segmento text not null);
    grant select on public.clinicas to service_role;
    insert into public.clinicas values
      ('11111111-1111-4111-8111-111111111111', 'podologia'),
      ('22222222-2222-4222-8222-222222222222', 'odontologia');`);
  const sql = readFileSync(new URL("../supabase/migrations/20261204153000_bf_checkout_ordinario_reserva.sql",import.meta.url),"utf8");
  await pg.exec(sql);
  await pg.exec(sql);
  const clinic = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  await pg.exec("set role anon");
  await assert.rejects(pg.query("select bf_checkout_ordinario_reservar($1,$2)", [clinic,"podologia"]), /permission denied/i);
  await pg.exec("set role authenticated");
  await assert.rejects(pg.query("select * from bf_checkout_ordinario_reservas"), /permission denied/i);
  await pg.exec("set role service_role");
  const scalar = async (expr, p) => (await pg.query("select " + expr + " as r", p)).rows[0].r;
  const reservar = (id = clinic, segmento = "podologia") => scalar("bf_checkout_ordinario_reservar($1,$2)",[id,segmento]);
  const marcar = (token, p) => scalar("bf_checkout_ordinario_marcar($1,$2,$3::jsonb)",[clinic,token,p && JSON.stringify(p)]);
  const sair = token => scalar("bf_checkout_ordinario_sair($1,$2)",[clinic,token]);
  assert.equal(await reservar(other,"odontologia"), null);
  assert.equal(await reservar(clinic,"barbearia"), null);
  const simultaneas = await Promise.all([reservar(), reservar()]);
  assert.equal(simultaneas.filter(Boolean).length, 1);
  const primeira = simultaneas.find(Boolean);
  const p = {tipo:"assinatura",referencia:"blackflow:" + clinic + ":agenda",plano:"agenda",forma:"PIX",cliente:"cus_fixture"};
  assert.equal(await marcar(primeira.token,p),true);
  assert.equal(await marcar(primeira.token,{...p,forma:"CREDIT_CARD"}),false);
  assert.equal(await sair(primeira.token),true);
  const segunda = await reservar();
  assert.notEqual(segunda.token,primeira.token);
  assert.deepEqual(segunda.pendencia,p);
  assert.equal(await sair(primeira.token),false);
  assert.equal(await marcar(primeira.token,null),false);
  assert.equal(await marcar(segunda.token,null),true);
  assert.equal(await sair(segunda.token),true);
  assert.equal((await reservar()).pendencia,null);
  console.log("PASS PostgreSQL: migração reaplicável, sem privilégios de usuário, posse exclusiva, pendência durável, token antigo sem efeito");
} finally { await pg.close(); }
