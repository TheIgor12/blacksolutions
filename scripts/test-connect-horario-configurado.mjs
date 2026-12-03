/* PostgreSQL local em memória; não usa credencial nem rede. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const driver=process.env.BF_CONNECT_PGLITE;
if(!driver)throw Error('Defina BF_CONNECT_PGLITE para o index.js do PGlite 0.3.14.');
const {PGlite}=await import(driver);
const sql=n=>fs.readFileSync(new URL('../supabase/migrations/'+n,import.meta.url),'utf8');
const db=new PGlite();
try {
await db.exec(`
create role anon; create role authenticated;
create table public.clinicas (id uuid primary key,nome text,segmento text,liberada bool not null default true);
create table public.agenda_online (clinica_id uuid unique not null references public.clinicas(id),slug text not null unique,ativo bool not null,config jsonb not null,atualizado_em timestamptz default now());
create function public.criar_clinica(text,text,text,text,jsonb,text) returns uuid language plpgsql as $$
declare cid uuid;
begin cid:=gen_random_uuid(); insert into public.clinicas(id,nome) values(cid,$1); return cid;end $$;
create function public.clinica_liberada(uuid) returns bool language sql stable as $$select liberada from public.clinicas where id=$1$$;
`);
await db.exec(sql('20261203144159_bf_connect_cadastro_e_agenda_automatica.sql'));
const one=async (q,p)=> (await db.query(q,p)).rows[0];
const matriz=['podologia','estetica','beleza','barbearia','biomedicina','odontologia'];
const ids=[];
await db.exec('set role authenticated');
for (const [i,seg] of matriz.entries()){
 const id=(await one('select public.bf_criar_clinica_connect($1,null,null,null,null,null,$2,$3,$4,$5) as id',['QA '+seg,'Cidade '+i,'SC','Rua de Exemplo, '+i,seg])).id;
 ids.push(id);
}
await db.exec('reset role');
const dir=async()=>{await db.exec('set role anon');try{return (await db.query('select * from public.bf_connect_diretorio()')).rows}finally{await db.exec('reset role')}};
const inicial=await dir(); assert.equal(inicial.length,6); assert.ok(inicial.every(x=>x.disponivel===false));
assert.deepEqual(Object.keys(inicial[0]).sort(),['agenda','cidade','disponivel','endereco','nome','segmento','uf']);
assert.equal(new Set(inicial.map(x=>x.agenda)).size,6);
assert.ok(inicial.every(x=>/^bf-[a-f0-9]{32}$/.test(x.agenda)));
const alvo=ids[0];
const config=async hor=>await db.query('update agenda_online set config=config||$1::jsonb where clinica_id=$2',[JSON.stringify({servicos:[{nome:'Avaliação de teste',duracao:30}],horarios:hor}),alvo]);
await config({'3':[['09:00','12:00']]});
assert.equal((await dir()).find(x=>x.segmento==='podologia').disponivel,true);
await db.query("update agenda_online set config=config||'{\"titulo\":\"QA renomeada\"}'::jsonb where clinica_id=$1",[alvo]);
assert.equal((await dir()).find(x=>x.segmento==='podologia').nome,'QA renomeada');
await db.query('update agenda_online set ativo=false where clinica_id=$1',[alvo]);assert.equal((await dir()).length,5);
await db.query('update agenda_online set ativo=true where clinica_id=$1',[alvo]);assert.equal((await dir()).length,6);
await db.query('update clinicas set liberada=false where id=$1',[alvo]);assert.equal((await dir()).length,5);
await db.query('update clinicas set liberada=true where id=$1',[alvo]);assert.equal((await dir()).length,6);
await db.exec('set role authenticated');
try{await assert.rejects(db.query("select public.bf_criar_clinica_connect('QA inválida',null,null,null,null,null,'Cidade','XX','Rua Fictícia','podologia')"),/Confira endereço/)}finally{await db.exec('reset role')}
assert.equal((await one('select count(*)::int n from public.clinicas')).n,6);
await config({'3':[]});
assert.equal((await dir()).find(x=>x.segmento==='podologia').disponivel,true,'reprodução no schema anterior');
await db.exec(sql('20261203203000_bf_connect_horario_configurado.sql'));
const pronto=async()=> (await dir()).find(x=>x.segmento==='podologia').disponivel;
for(const horarios of [null,{},[],{'3':[]},{'0':[],'3':[]},{'3':[],'4':'inválido'}]){
 await config(horarios);
 assert.equal(await pronto(),false,JSON.stringify(horarios));
 assert.equal((await dir()).length,6,'Agenda sem configuração não esconde perfil habilitado');
}
await config({'3':[],'4':[['09:00','12:00']]});
assert.equal(await pronto(),true);
await db.query("update agenda_online set config=config||'{\"bloqueios\":[\"2026-12-04\",\"2026-12-05\"],\"diasMax\":1}'::jsonb where clinica_id=$1",[alvo]);
assert.equal(await pronto(),true,'Agenda configurada, mesmo sem vaga no horizonte, deve encaminhar a consultar');
await db.query("update agenda_online set config=config||'{\"servicos\":[]}'::jsonb where clinica_id=$1",[alvo]);
assert.equal(await pronto(),false);
console.log('Connect: 6 cadastros fictícios, links distintos, dados comerciais somente, título sincronizado, perfil não ocultado sem horários, períodos vazios recusados, agenda configurada não promete vaga.');
}finally{await db.close()}
