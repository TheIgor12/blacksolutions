import assert from 'node:assert/strict';
import fs from 'node:fs';
const {PGlite}=await import(process.env.BF_PGLITE||'@electric-sql/pglite');
const db=new PGlite();
await db.exec(`
create role anon;create role authenticated;create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;
create table clinicas(id uuid primary key,segmento text,ativa boolean);
create table registros(clinica_id uuid,colecao text,id text,excluido boolean);
create table bf_profissionais(clinica_id uuid,user_id uuid,nome text,ativo bool,segmento text);
create table bf_prontuarios(id uuid primary key default gen_random_uuid(),clinica_id uuid,segmento text,paciente_ref text,anamnese jsonb,criado_por uuid,unique(clinica_id,segmento,paciente_ref));
create table bf_evolucoes(id uuid primary key default gen_random_uuid(),clinica_id uuid,prontuario_id uuid,conteudo text not null,intercorrencia bool not null default false,profissional_id uuid default auth.uid(),criado_em timestamptz default now());
create function clinica_liberada(c uuid) returns bool language sql as $$select exists(select 1 from public.clinicas where id=c and ativa)$$;
create function bf_e_clinico(c uuid) returns bool language sql security definer as $$select exists(select 1 from public.bf_profissionais where clinica_id=c and user_id=auth.uid() and ativo)$$;
alter table public.bf_evolucoes enable row level security;
grant select,insert on public.bf_evolucoes to authenticated;
create policy antigo_escrita on public.bf_evolucoes for insert to authenticated with check (public.bf_e_clinico(clinica_id));
create policy antigo_leitura on public.bf_evolucoes for select to authenticated using (public.bf_e_clinico(clinica_id));
`);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261204011000_bf_anotacao_clinica.sql',import.meta.url),'utf8'));
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
for(const [c,seg] of [[1,'biomedicina'],[2,'odontologia'],[3,'estetica']]){
 await db.query('insert into clinicas values($1,$2,true)',[id(c),seg]);
 await db.query("insert into registros values($1,'pacientes','paciente-qa',false),($1,'pacientes','removido',true)",[id(c)]);
 await db.query('insert into bf_profissionais values($1,$2,$3,true,$4)',[id(c),id(c+10),'Profissional QA '+c,seg]);
}
const user=async(n=0,role='authenticated')=>db.exec(`reset role;select set_config('request.jwt.claim.sub','${n?id(n):''}',false);set role ${role};`);
const op=async(c,s,acao='ler',t=null,r=null,p='paciente-qa')=>(await db.query('select bf_anotacoes_clinicas($1,$2,$3,$4,$5,$6) v',[id(c),p,s,acao,t,r])).rows[0].v;
for(const [c,seg] of [[1,'biomedicina'],[2,'odontologia']]){
 await user(c+10);
 assert.deepEqual((await op(c,seg)).notas,[]);
 await assert.rejects(op(c,seg,'salvar','   \n  ',id(100+c)),/Confira/);
 await assert.rejects(op(c,seg,'salvar','123',id(100+c),'removido'),/não permitido/);
 const x=await op(c,seg,'salvar','  Anotação fictícia  ',id(100+c));
 assert.equal(x.id,id(100+c));
 assert.deepEqual(await op(c,seg,'salvar','Anotação fictícia',id(100+c)),x);
 await assert.rejects(op(c,seg,'salvar','outro texto',id(100+c)),/confirmar/);
 const lista=(await op(c,seg)).notas;
 assert.equal(lista.length,1);assert.equal(lista[0].autor,'Profissional QA '+c);
 assert.equal(lista[0].texto,'Anotação fictícia');assert.equal(lista[0].data,x.data);
 const legacy=(await db.query("select count(*)::int n from public.bf_evolucoes where tipo_registro='anotacao'")).rows[0].n;
 assert.equal(legacy,0);
 assert.equal((await db.query("insert into public.bf_evolucoes(clinica_id,prontuario_id,conteudo) values($1,$2,'Evolução existente') returning tipo_registro",[id(c),id(990)])).rows[0].tipo_registro,'evolucao');
}
await db.exec(`reset role;insert into public.bf_evolucoes(id,clinica_id,prontuario_id,conteudo,intercorrencia,profissional_id,tipo_registro,autor_anotacao,criado_em)
 select (lpad(to_hex(g),8,'0')||'-0000-4000-8000-000000000000')::uuid,'${id(1)}'::uuid,f.id,'Histórico QA',false,'${id(11)}'::uuid,'anotacao','Profissional QA 1','2020-01-01 UTC'::timestamptz+g*interval '1 second'
 from generate_series(1,53) g cross join public.bf_prontuarios f where f.clinica_id='${id(1)}' and f.paciente_ref='paciente-qa';`);
await user(11);const lote=(await op(1,'biomedicina')).notas;
assert.equal(lote.length,51);
const resto=(await db.query("select bf_anotacoes_clinicas($1,'paciente-qa','biomedicina','ler',null,null,$2,$3) v",
 [id(1),lote[49].data,lote[49].id])).rows[0].v.notas;
assert.equal(resto.length,4);assert(resto.every(n=>!lote.slice(0,50).some(m=>m.id===n.id)));
await user(11);await assert.rejects(op(2,'odontologia'),/não permitido/);
await user(33);await assert.rejects(op(1,'biomedicina'),/não permitido/);
await user(13);await assert.rejects(op(3,'estetica'),/não permitido/);
await user(0,'anon');await assert.rejects(op(1,'biomedicina'),/permission denied/);
await db.exec(`reset role;update clinicas set ativa=false where id='${id(1)}';`);
await user(11);await assert.rejects(op(1,'biomedicina'),/não permitido/);
await db.close();console.log('PASS Bio/Odonto, autoria e data do servidor, retry único, histórico isolado, bloqueio de anon/recepção/segmento/clinica suspensa/paciente excluído, evolução preservada.');
