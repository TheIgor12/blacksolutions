import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
/* Clínica Integrada, prontuário por profissional no banco (1.74.5): cada uma
   recebe só o que é dela, com três exceções: o que a colega liberou, os
   alertas da anamnese e o registro antigo sem autora. Dados fictícios. */
const db=new PGlite(),sql=f=>fs.readFileSync(new URL('../sql/'+f,import.meta.url),'utf8');
await db.exec(`create role authenticated;create role anon;create role service_role;
create schema auth;create schema bf_guard;create schema storage;
grant usage on schema auth,bf_guard,storage to authenticated;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('x.u',true),'')::uuid$$;
create table public.clinicas(id uuid primary key,nome text,segmento text);
create table public.membros(clinica_id uuid,user_id uuid,papel text);
create table public.registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean default false,seq bigserial,primary key(clinica_id,colecao,id));
create index registros_clinica_seq on public.registros(clinica_id,seq);
create table storage.objects(bucket_id text,name text,owner_id text,primary key(bucket_id,name));
create function public.clinica_liberada(c uuid) returns boolean language sql as 'select true';
create function public.minhas_clinicas() returns setof uuid language sql stable security definer as 'select clinica_id from public.membros where user_id=auth.uid()';
create function bf_guard.perfil_clinico(c uuid) returns boolean language sql stable security definer as $$select exists(select 1 from public.membros m join auth.users a on a.id=m.user_id where m.user_id=auth.uid() and m.clinica_id=c and (m.papel='admin' or a.email not like 'recep%'))$$;
alter table public.registros enable row level security;alter table storage.objects enable row level security;
grant select,insert,update on public.registros to authenticated;grant select,insert,update,delete on storage.objects to authenticated;grant usage on all sequences in schema public to authenticated;
create policy ler on public.registros for select to authenticated using (clinica_id in (select public.minhas_clinicas()));
create policy ins on public.registros for insert to authenticated with check (clinica_id in (select public.minhas_clinicas()));
create policy alt on public.registros for update to authenticated using (clinica_id in (select public.minhas_clinicas()));
create policy tudo on storage.objects for all to authenticated using (true) with check (true);`);
await db.exec(sql('bf_integrada_perfil_174.sql'));
const LISTAS=['evolucoes','anamneses','documentos','avaliacoes','fotos','termos','fichas','pesMapas','receitasDocs','bioExames','bioMetricas','bioAvaliacoes','bioReceitas','bioAplicacoes','orcamentos','contratos','tratamentos'];
const I='00000000-0000-0000-0000-0000000000c1',P='00000000-0000-0000-0000-0000000000c2',u=n=>'00000000-0000-0000-0000-00000000000'+n;
await db.query("insert into clinicas values($1,'Integrada','beleza'),($2,'Podo','podologia')",[I,P]);
const gente=[[1,'dona','admin'],[2,'ana','usuario'],[3,'bia','usuario'],[4,'recep','usuario'],[5,'semperfil','usuario'],[6,'semnome','usuario'],[7,'carla','usuario']];
for(const [n,e,p] of gente){await db.query('insert into auth.users values($1,$2)',[u(n),e+'@QA.test']);await db.query('insert into membros values($1,$2,$3),($4,$2,$5)',[I,u(n),p,P,'usuario'])}
const perfis=[{id:'profissional',telas:['agenda','pacientes'],extras:{soMinhaAgenda:true,clinico:true}},{id:'recepcao',telas:['agenda'],extras:{}}];
const acessos={'ana@qa.test':{perfil:'profissional',profissional:'Ána'},'bia@qa.test':{perfil:'profissional',profissional:'Nome Antigo',profissionalId:'pb'},'carla@qa.test':{perfil:'profissional',profissional:'Carla'},'recep@qa.test':'recepcao','semnome@qa.test':'profissional'};
const por=(c,col,id,d)=>db.query('insert into registros(clinica_id,colecao,id,dados) values($1,$2,$3,$4)',[c,col,id,JSON.stringify(d)]);
const al=(q,a,x)=>({q,a,alerta:true,...x});
for(const c of [I,P]){
 await por(c,'config','config',{perfis,acessos});await por(c,'profissionais','pb',{nome:'Bia'});await por(c,'profissionais','pa',{nome:'Ana'});
 await por(c,'pacientes','c1',{nome:'Cliente Um'});await por(c,'pacientes','c2',{nome:'Cliente Dois'});
 for(const col of LISTAS){await por(c,col,'a',{pacienteId:'c1',profissional:'Ana'});await por(c,col,'b',{pacienteId:'c1',profissional:'Outra',bfAutor:'Bia'});await por(c,col,'b2',{pacienteId:'c2',bfAutor:'Bia'});await por(c,col,'velho',{pacienteId:'c1'})}
 await por(c,'anamneses','n1',{pacienteId:'c1',bfAutor:'Bia',data:'2026-01-01',respostas:[al('Alergia antiga?','Sim')]});
 await por(c,'anamneses','n2',{pacienteId:'c1',bfAutor:'Bia',data:'2026-05-01',respostas:[al('Tem alergia?','SIM',{obs:'DIPIRONA'}),al('Usa remédio?','Não'),al('Qual?','PENICILINA',{tipo:'texto'}),al('Vazia?',' ',{tipo:'texto'}),{q:'Conte sobre você',a:'PARTICULAR'}]});
 await por(c,'anamneses','n3',{pacienteId:'c1',bfAutor:'Ana',data:'2026-05-01',respostas:[al('Da Ana?','Sim')]});
}
await db.query("insert into storage.objects values('fotos',$1,$5),('fotos',$2,$5),('fotos',$3,$5),('fotos',$4,$5),('outro',$2,$5)",[I+'/a.jpg',I+'/b.jpg',I+'/solta.jpg',P+'/b.jpg',u(3)]);
const como=async(n,f)=>{await db.exec(`set x.u='${u(n)}';set role authenticated`);try{return await f()}finally{await db.exec('reset role')}};
const ve=(n,c)=>como(n,async()=>Object.fromEntries((await db.query("select colecao,string_agg(id,',' order by id) ids from registros where clinica_id=$1 and colecao=any($2) and id not like 'n_' group by 1",[c,LISTAS])).rows.map(r=>[r.colecao,r.ids])));
const todos=v=>Object.fromEntries(LISTAS.map(k=>[k,v])),TUDO=todos('a,b,b2,velho');
/* Antes da regra a profissional recebia tudo: é a falha que esta versão fecha. */
assert.deepEqual(await ve(2,I),TUDO);
await db.exec(sql('bf_integrada_clinico_1745.sql'));await db.exec(sql('bf_integrada_clinico_1745.sql'));
const espera={1:TUDO,2:todos('a,velho'),3:todos('b,b2,velho'),4:TUDO,5:{},6:todos('velho'),7:todos('velho')};
for(const [n,,] of gente){assert.deepEqual(await ve(n,I),espera[n],'pessoa '+n);assert.deepEqual(await ve(n,P),TUDO,'podologia não muda: '+n)}
console.log('PASS cada uma vê o que é dela e o antigo sem autora; quem administra e a podologia veem tudo');

const muda=(n,c,col,id,d)=>como(n,()=>db.query('update registros set dados=$4 where clinica_id=$1 and colecao=$2 and id=$3 returning dados',[c,col,id,JSON.stringify(d)])).then(r=>r.rows[0]?.dados??null,e=>e.message);
const cria=(n,c,col,id,d)=>como(n,()=>db.query('insert into registros(clinica_id,colecao,id,dados) values($1,$2,$3,$4) returning id',[c,col,id,JSON.stringify(d)])).then(()=>true,()=>false);
/* Ana não consegue liberar para si o que é da Bia; Bia consegue. */
const roubo=await muda(2,I,'pacientes','c1',{nome:'Cliente Um',tel:'1',bfLiberado:[{de:'Bia',para:'Ana'},{de:'Ana',para:'Carla'}]});
assert.deepEqual([roubo.tel,roubo.bfLiberado],['1',[{de:'Ana',para:'Carla'}]]);assert.deepEqual(await ve(2,I),espera[2]);
assert.deepEqual(await ve(7,I),todos('a,velho'));
await muda(3,I,'pacientes','c1',{nome:'Cliente Um',bfLiberado:[{de:'Bia',para:'Ana'}]});
let lib=(await db.query("select dados->'bfLiberado' l from registros where clinica_id=$1 and colecao='pacientes' and id='c1'",[I])).rows[0].l;
assert.deepEqual(lib,[{de:'Ana',para:'Carla'},{de:'Bia',para:'Ana'}],'a Bia não apaga a liberação da Ana');
assert.deepEqual(await ve(2,I),todos('a,b,velho'),'só a cliente liberada');
await muda(3,I,'pacientes','c1',{nome:'Cliente Um'});assert.deepEqual(await ve(2,I),espera[2],'liberação retirada');
await muda(3,I,'pacientes','c1',{nome:'Cliente Um',bfLiberado:[{de:'Bia',para:'todas'}]});assert.deepEqual([(await ve(2,I)).fotos,(await ve(7,I)).fotos],['a,b,velho','a,b,velho']);
await muda(3,I,'pacientes','c1',{nome:'Cliente Um',bfLiberado:[]});
/* Trocar o próprio nome pelo da colega não abre a porta. */
assert.equal((await muda(3,I,'profissionais','pb',{nome:'Ana',cor:'x'})).nome,'Bia');assert.deepEqual(await ve(3,I),espera[3]);
assert.equal((await muda(1,I,'profissionais','pa',{nome:'Ana Maria'})).nome,'Ana Maria');await muda(1,I,'profissionais','pa',{nome:'Ana'});
assert.equal((await muda(3,P,'profissionais','pb',{nome:'Zoe'})).nome,'Zoe','podologia grava como antes');
assert.deepEqual((await muda(3,P,'pacientes','c1',{nome:'C',bfLiberado:[{de:'Outra',para:'Bia'}]})).bfLiberado,[{de:'Outra',para:'Bia'}]);
console.log('PASS liberação por cliente, retirada, para todas, e ninguém libera para si');

assert.deepEqual([await cria(2,I,'evolucoes','x1',{pacienteId:'c1',bfAutor:'Ana'}),await cria(2,I,'evolucoes','x2',{pacienteId:'c1',bfAutor:'Bia'}),await cria(2,I,'evolucoes','x3',{pacienteId:'c1',profissional:'Bia',bfPor:'Ana'}),await cria(2,P,'evolucoes','x4',{pacienteId:'c1',bfAutor:'Bia'})],[true,false,true,true]);
assert.equal(await muda(2,I,'evolucoes','b',{pacienteId:'c1',bfAutor:'Ana'}),null,'não alcança o registro da Bia');
const arq=n=>como(n,()=>db.query("select bucket_id||':'||split_part(name,'/',2)||':'||right(split_part(name,'/',1),2) x from storage.objects order by 1").then(r=>r.rows.map(x=>x.x).join(' ')));
assert.equal(await arq(2),'fotos:a.jpg:c1 fotos:b.jpg:c2 outro:b.jpg:c1','arquivo sem ficha só para quem enviou');
assert.equal(await arq(3),'fotos:b.jpg:c1 fotos:b.jpg:c2 fotos:solta.jpg:c1 outro:b.jpg:c1');
assert.equal((await arq(1)).split(' ').length,5);
assert.equal((await como(2,()=>db.query("delete from storage.objects where name=$1 and bucket_id='fotos' returning name",[I+'/b.jpg']))).rows.length,0);
console.log('PASS gravação e arquivos de foto seguem a mesma regra');

const resumo=(n,c)=>como(n,()=>db.query('select bf_integrada_resumo_clinico($1) x',[c])).then(r=>r.rows[0].x,()=>'negado');
const ra=await resumo(2,I);
assert.deepEqual(ra.alertas,{c1:[{a:'PENICILINA',q:'Qual?',det:''},{a:'SIM',q:'Tem alergia?',det:'DIPIRONA'}].sort((x,y)=>ra.alertas.c1.findIndex(k=>k.q===x.q)-ra.alertas.c1.findIndex(k=>k.q===y.q))});
assert.ok(!/PARTICULAR|Bia|Alergia antiga/.test(JSON.stringify(ra)),'só o alerta, sem nome e sem conteúdo');
assert.deepEqual(ra.fora,{c1:19,c2:17});
assert.deepEqual(Object.keys((await resumo(3,I)).alertas),['c1']);
/* 1.74.6: sem nome ligado ao acesso, recebe os alertas de todas e continua sem ver os registros. */
const rs=await resumo(6,I);assert.deepEqual(rs.alertas.c1.map(x=>x.q).sort(),['Da Ana?','Qual?','Tem alergia?']);
assert.ok(!/PARTICULAR|Bia|"Ana"|Alergia antiga/.test(JSON.stringify(rs)));assert.deepEqual((await ve(6,I)),todos('velho'));
assert.deepEqual([await resumo(1,I),await resumo(4,I),await resumo(2,P)],[{fora:{},alertas:{}},'negado','negado']);
await db.exec("set role anon");await assert.rejects(db.query('select bf_integrada_resumo_clinico($1)',[I]));await db.exec('reset role');
console.log('PASS alergias chegam a todas sem mostrar o resto do prontuário');

/* Volume: 20 mil registros, tempo de leitura de uma página de sincronização. */
await db.query("insert into registros(clinica_id,colecao,id,dados) select $1,'evolucoes','v'||g,jsonb_build_object('pacienteId','c'||(g%300),'bfAutor',case when g%2=0 then 'Ana' else 'Bia' end,'texto',repeat('x',300)) from generate_series(1,20000) g",[I]);await db.exec('analyze');
const med=async n=>{const t=[];for(let i=0;i<7;i++)t.push(await como(n,async()=>{const a=performance.now();await db.query('select colecao,id,dados,excluido,seq from registros where clinica_id=$1 and seq>200 order by seq limit 250',[I]);return performance.now()-a}));return t.sort((a,b)=>a-b)[3]};
const com=await med(2);await db.exec('drop policy bf_registros_integrada_clinico on registros');const sem=await med(2);
console.log('Tempo de uma página de 250: '+sem.toFixed(1)+' ms antes, '+com.toFixed(1)+' ms com a regra');assert.ok(com<400,'lento: '+com);