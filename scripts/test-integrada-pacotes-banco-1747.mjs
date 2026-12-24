import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
/* Clínica Integrada, 1.74.7: pacote vendido por uma colega. Roda as funções do
   banco de verdade, com as regras de acesso da 1.74.5 e dados fictícios. */
const db=new PGlite(),sql=f=>fs.readFileSync(new URL('../sql/'+f,import.meta.url),'utf8');
await db.exec(`create role authenticated;create role anon;create role service_role;
create schema auth;create schema bf_guard;create schema storage;
grant usage on schema auth,bf_guard,storage to authenticated;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('x.u',true),'')::uuid$$;
create table public.clinicas(id uuid primary key,nome text,segmento text);
create table public.membros(clinica_id uuid,user_id uuid,papel text);
create table public.registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean default false,seq bigserial,primary key(clinica_id,colecao,id));
create table storage.objects(bucket_id text,name text,owner_id text,primary key(bucket_id,name));
create function public.clinica_liberada(c uuid) returns boolean language sql as 'select true';
create function public.minhas_clinicas() returns setof uuid language sql stable security definer as 'select clinica_id from public.membros where user_id=auth.uid()';
create function bf_guard.perfil_clinico(c uuid) returns boolean language sql stable as 'select true';
alter table public.registros enable row level security;alter table storage.objects enable row level security;
grant select,insert,update on public.registros to authenticated;grant usage on all sequences in schema public to authenticated;
create policy ler on public.registros for select to authenticated using (clinica_id in (select public.minhas_clinicas()));
create policy alt on public.registros for update to authenticated using (clinica_id in (select public.minhas_clinicas()));`);
await db.exec(sql('bf_integrada_perfil_174.sql'));await db.exec(sql('bf_integrada_clinico_1745.sql'));
await db.exec(sql('bf_integrada_pacotes_1747.sql'));await db.exec(sql('bf_integrada_pacotes_1747.sql'));
const I='00000000-0000-0000-0000-0000000000c1',P='00000000-0000-0000-0000-0000000000c2',O='00000000-0000-0000-0000-0000000000c3',u=n=>'00000000-0000-0000-0000-00000000000'+n;
await db.query("insert into clinicas values($1,'I','beleza'),($2,'P','podologia'),($3,'Outra','beleza')",[I,P,O]);
for(const [n,e,p] of [[1,'dona','admin'],[2,'ana','usuario'],[3,'bia','usuario'],[4,'recep','usuario'],[5,'semperfil','usuario'],[6,'semnome','usuario'],[7,'carla','usuario']]){await db.query('insert into auth.users values($1,$2)',[u(n),e+'@qa.test']);await db.query('insert into membros values($1,$2,$3),($4,$2,$5)',[I,u(n),p,P,'usuario'])}
const cfg={perfis:[{id:'profissional',telas:['agenda'],extras:{soMinhaAgenda:true,valores:true}},{id:'recepcao',telas:['agenda'],extras:{}}],
 acessos:{'ana@qa.test':{perfil:'profissional',profissional:'Ana'},'bia@qa.test':{perfil:'profissional',profissional:'Bia'},'carla@qa.test':{perfil:'profissional',profissional:'Carla'},'recep@qa.test':'recepcao','semnome@qa.test':'profissional'}};
const por=(c,col,id,d,x=false)=>db.query('insert into registros(clinica_id,colecao,id,dados,excluido) values($1,$2,$3,$4,$5)',[c,col,id,JSON.stringify(d),x]);
const pct=x=>({pacienteId:'c1',procedimento:'Drenagem',profissional:'Ana',sessoesTotal:2,sessoesRealizadas:0,valor:987.65,statusOrig:'Aprovado',pacote:true,obs:'PARTICULAR',...x});
for(const c of [I,P,O]){await por(c,'config','config',cfg);await por(c,'pacientes','c1',{nome:'Cliente'});await por(c,'tratamentos','t',pct())}
for(const [id,x,ex] of [['fim',{sessoesRealizadas:2}],['orc',{statusOrig:'Em aberto'}],['conc',{statusOrig:'Concluído'}],['avulso',{sessoesTotal:1,pacote:false}],['daBia',{profissional:'Bia'}],['apagado',{},true],['texto',{sessoesTotal:'10',sessoesRealizadas:'9',data:'2026-01-01'}],['torto',{sessoesTotal:'abc',pacote:false}]])await por(I,'tratamentos',id,pct(x),ex);
for(const [id,x] of [['g1',{}],['g2',{}],['g3',{}],['gOutra',{pacienteId:'c2'}],['gCarla',{profissional:'Carla'}]])await por(I,'agendamentos',id,{pacienteId:'c1',profissional:'Bia',...x});
const como=async(n,f)=>{await db.exec(`set x.u='${u(n)}';set role authenticated`);try{return await f()}finally{await db.exec('reset role')}};
const lista=(n,c=I)=>como(n,()=>db.query('select bf_integrada_pacotes($1) x',[c])).then(r=>r.rows[0].x,e=>e.code);
const usa=(n,ag,t='t',des=false,c=I)=>como(n,()=>db.query('select bf_integrada_pacote_sessao($1,$2,$3,$4) x',[c,t,ag,des])).then(r=>r.rows[0].x,e=>e.code+' '+e.message);
const reg=async(t='t',c=I)=>(await db.query("select dados from registros where clinica_id=$1 and colecao='tratamentos' and id=$2",[c,t])).rows[0].dados;

const b=await lista(3);assert.deepEqual(Object.keys(b),['c1']);assert.deepEqual(b.c1.map(x=>x.id).sort(),['t','texto']);
assert.deepEqual(Object.keys(b.c1[0]).sort(),['data','id','procedimento','profissional','sessoesRealizadas','sessoesTotal','validade']);
assert.ok(!/987|PARTICULAR/.test(JSON.stringify(b)),'nem valor nem anotação');
assert.deepEqual((await lista(2)).c1.map(x=>x.id),['daBia'],'a Ana recebe só o que não é dela');
assert.deepEqual([await lista(1),await lista(4),await lista(5)],[{},{},{}]);
assert.equal((await lista(6)).c1.length,3,'sem nome ligado também precisa saber');
assert.deepEqual([await lista(3,P),await lista(3,O)],['42501','42501']);
console.log('PASS lista: só serviço, quem vendeu e sessões; outros segmentos e outras clínicas negados');

const antes=await reg();
assert.deepEqual(await usa(3,'g1'),{n:1,feitas:1,total:2,procedimento:'Drenagem'});
assert.deepEqual(await usa(3,'g1'),{n:1,feitas:1,total:2,procedimento:'Drenagem'});assert.equal((await reg()).sessoesRealizadas,1,'repetir não conta duas vezes');
assert.match(await usa(3,'gOutra'),/^P0001 Este atendimento/);assert.match(await usa(3,'gCarla'),/^P0001 Este atendimento/);
assert.equal((await usa(3,'g2')).n,2);assert.equal((await reg()).statusOrig,'Concluído');assert.equal((await lista(3)).c1.length,1);
assert.match(await usa(3,'g3'),/^P0001 Este pacote não tem mais/);assert.match(await usa(3,'g3','nada'),/^P0001/);assert.match(await usa(3,'g3','orc'),/^P0001/);
assert.match(await usa(3,'gNada','texto'),/^P0002/);assert.equal((await reg('texto')).sessoesRealizadas,'9','atendimento que não existe não gasta sessão');
/* Só devolve quem contou, e devolver de novo não muda nada. */
await usa(7,'g2','t',true);assert.equal((await reg()).sessoesRealizadas,2);
assert.deepEqual(await usa(3,'g2','t',true),{feitas:1,total:2});assert.deepEqual(await usa(3,'g2','t',true),{feitas:1,total:2});assert.equal((await reg()).statusOrig,'Aprovado');
await usa(3,'g1','t',true);const depois=await reg();assert.deepEqual(depois,{...antes,bfSessoes:[]},'o resto do pacote não muda');
assert.deepEqual(await usa(3,'g1','sumiu',true),{feitas:0,total:0});
for(const n of [1,4,5,6])assert.match(await usa(n,'g9'),/^42501/,'pessoa '+n);
assert.match(await usa(3,'g9','t',false,P),/^42501/);assert.match(await usa(3,'g9','t',false,O),/^42501/);
for(const c of [P,O])assert.equal((await reg('t',c)).sessoesRealizadas,0);
/* Continua sem alcançar o registro direto. */
assert.equal((await como(3,()=>db.query("select 1 from registros where clinica_id=$1 and colecao='tratamentos' and id='t'",[I]))).rows.length,0);
await db.exec('set role anon');await assert.rejects(db.query('select bf_integrada_pacotes($1)',[I]));await assert.rejects(db.query("select bf_integrada_pacote_sessao($1,'t','g')",[I]));await db.exec('reset role');
console.log('PASS sessão contada uma vez, devolvida só por quem contou, sem passar do total');
