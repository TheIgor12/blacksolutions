import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
/* O acesso gravado como objeto {perfil,profissional} precisa valer igual ao
   texto antigo, e a recepção precisa continuar fora do prontuário. */
const db=new PGlite();
await db.exec(`create schema auth;create schema bf_guard;create schema bf_rf;create schema bf_auditoria_interna;
create table auth.users(id uuid primary key,email text,deleted_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('x.u',true),'')::uuid$$;
create table public.membros(clinica_id uuid,user_id uuid,papel text);
create table public.registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean default false);`);
await db.exec(fs.readFileSync(new URL('../sql/bf_acesso_com_profissional_174.sql',import.meta.url),'utf8'));
const c='00000000-0000-0000-0000-0000000000c1',u=n=>'00000000-0000-0000-0000-00000000000'+n;
const casos=[[1,'dona@qa.test','admin',true,false],[2,'Objeto@qa.test','membro',true,true],[3,'texto@qa.test','membro',true,true],[4,'recepcao@qa.test','membro',false,false],[5,'recepobj@qa.test','membro',false,false],[6,'semperfil@qa.test','membro',false,false],[7,'quebrado@qa.test','membro',false,false]];
for(const [n,e,p] of casos){await db.query('insert into auth.users values($1,$2)',[u(n),e]);await db.query('insert into membros values($1,$2,$3)',[c,u(n),p])}
await db.query("insert into registros values($1,'config','config',$2)",[c,JSON.stringify({perfis:[{id:'profissional',telas:['pacientes'],extras:{clinico:true}},{id:'recepcao',telas:['pacientes'],extras:{}}],
 acessos:{'objeto@qa.test':{perfil:'profissional',profissional:'Ana'},'texto@qa.test':'profissional','recepcao@qa.test':'recepcao','recepobj@qa.test':{perfil:'recepcao',profissional:'Bia'},'quebrado@qa.test':{profissional:'Ana'}}})]);
for(const [n,e,,clin,oper] of casos){
 await db.exec(`set x.u='${u(n)}'`);
 const r=(await db.query('select bf_guard.perfil_clinico($1) a,bf_auditoria_interna.perfil_legacy_os007($1,$2,true) b,bf_rf.perfil_operador_clinico($1,$2) c',[c,u(n)])).rows[0];
 assert.deepEqual(r,{a:clin,b:clin,c:oper},e);
}
const outra='00000000-0000-0000-0000-0000000000c2';await db.exec(`set x.u='${u(2)}'`);
assert.equal((await db.query('select bf_guard.perfil_clinico($1) a',[outra])).rows[0].a,false,'outra clínica');
console.log('PASS acesso com profissional: texto e objeto valem, recepção e outra clínica continuam fora');
