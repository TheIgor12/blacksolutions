import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
/* Clínica Integrada no banco: cada pessoa recebe só o que o perfil permite, e
   os outros segmentos leem e gravam como antes. Também confere o número da
   comanda, o cashback e a agenda pública (quem faz, tempo e combo). */
const db=new PGlite(),sql=f=>fs.readFileSync(new URL('../sql/'+f,import.meta.url),'utf8');
await db.exec(`create role authenticated;create role anon;create role service_role;
create schema auth;create schema bf_guard;create schema bf_agenda_interna;create schema extensions;
grant usage on schema auth,bf_guard to authenticated;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('x.u',true),'')::uuid$$;
create table public.clinicas(id uuid primary key,nome text,segmento text);
create table public.membros(clinica_id uuid,user_id uuid,papel text);
create table public.registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean default false,seq bigserial,primary key(clinica_id,colecao,id));
create table public.agenda_online(clinica_id uuid,slug text,ativo boolean,config jsonb);
create table public.agenda_online_pedidos(clinica_id uuid,telefone text,criado_em timestamptz default now());
create function public.clinica_liberada(c uuid) returns boolean language sql as 'select true';
create function public.minhas_clinicas() returns setof uuid language sql stable security definer as 'select clinica_id from public.membros where user_id=auth.uid()';
alter table public.registros enable row level security;grant select,insert,update on public.registros to authenticated;grant usage on all sequences in schema public to authenticated;
create policy ler on public.registros for select to authenticated using (clinica_id in (select public.minhas_clinicas()));
create policy ins on public.registros for insert to authenticated with check (clinica_id in (select public.minhas_clinicas()));
create policy alt on public.registros for update to authenticated using (clinica_id in (select public.minhas_clinicas()));
create function public.agenda_ocupados(p_clinica uuid,p_de date,p_ate date) returns table(data date,ini integer,fim integer,profissional text) language sql stable as $$
 select (r.dados->>'data')::date,split_part(r.dados->>'hora',':',1)::int*60+split_part(r.dados->>'hora',':',2)::int,split_part(r.dados->>'hora',':',1)::int*60+split_part(r.dados->>'hora',':',2)::int+(r.dados->>'duracao')::int,coalesce(r.dados->>'profissional','')
 from public.registros r where r.clinica_id=p_clinica and r.colecao='agendamentos' and (r.dados->>'data')::date between p_de and p_ate$$;`);
await db.exec(sql('bf_integrada_perfil_174.sql'));await db.exec(sql('bf_agenda_quem_faz_174.sql'));
await db.exec(sql('bf_integrada_perfil_174.sql'));
const I='00000000-0000-0000-0000-0000000000c1',P='00000000-0000-0000-0000-0000000000c2',u=n=>'00000000-0000-0000-0000-00000000000'+n;
await db.query("insert into clinicas values($1,'Integrada','beleza'),($2,'Podo','podologia')",[I,P]);
const gente=[[1,'dona','admin'],[2,'ana','usuario'],[3,'caixa','usuario'],[4,'recep','usuario'],[5,'semperfil','usuario'],[6,'semnome','usuario'],[7,'fin','usuario'],[8,'porcodigo','usuario']];
for(const [n,e,p] of gente){await db.query('insert into auth.users values($1,$2)',[u(n),e+'@QA.test']);await db.query('insert into membros values($1,$2,$3),($4,$2,$5)',[I,u(n),p,P,'usuario'])}
const perfis=[{id:'profissional',telas:['agenda','financeiro'],extras:{soMinhaAgenda:true,valores:true}},{id:'caixa',telas:['caixa'],extras:{valores:true}},{id:'recepcao',telas:['agenda'],extras:{}},{id:'financeiro',telas:['financeiro'],extras:{valores:true}}];
const acessos={'ana@qa.test':{perfil:'profissional',profissional:'Ána'},'caixa@qa.test':'caixa','recep@qa.test':'recepcao','semnome@qa.test':'profissional','fin@qa.test':'financeiro','porcodigo@qa.test':{perfil:'profissional',profissional:'Nome Antigo',profissionalId:'pb'}};
const por=async(c,col,id,d)=>db.query('insert into registros(clinica_id,colecao,id,dados) values($1,$2,$3,$4)',[c,col,id,JSON.stringify(d)]);
for(const c of [I,P]){await por(c,'config','config',{perfis,acessos});await por(c,'profissionais','pb',{nome:'Bia'});
 for(const col of ['lancamentos','agendamentos','contasPagar','repasses'])for(const [id,d] of [['a',{profissional:'Ana'}],['b',{profissional:'Bia'}],['casa',{profissional:''}]])await por(c,col,id,d);
 await por(c,'comandas','a',{itens:[{profissional:'Ana'},{profissional:'Bia'}],clienteId:'x',status:'Fechada',cashbackGerado:12,numero:4});await por(c,'comandas','b',{itens:[{profissional:'Bia'}],clienteId:'x',status:'Fechada',pagamentos:[{forma:'Cashback',valor:5}],numero:7})}
const como=async(n,f)=>{await db.exec(`set x.u='${u(n)}';set role authenticated`);try{return await f()}finally{await db.exec('reset role')}};
const ve=(n,c)=>como(n,async()=>Object.fromEntries((await db.query("select colecao,string_agg(id,',' order by id) ids from registros where clinica_id=$1 and colecao in ('lancamentos','agendamentos','contasPagar','repasses','comandas') group by 1",[c])).rows.map(r=>[r.colecao,r.ids])));
const tudo={lancamentos:'a,b,casa',agendamentos:'a,b,casa',contasPagar:'a,b,casa',repasses:'a,b,casa',comandas:'a,b'};
const soA={lancamentos:'a',agendamentos:'a',contasPagar:'a',repasses:'a',comandas:'a'},soB={...Object.fromEntries(Object.keys(soA).map(k=>[k,'b'])),comandas:'a,b'};
const esperado={1:tudo,2:soA,3:{lancamentos:tudo.lancamentos,agendamentos:tudo.agendamentos,comandas:'a,b'},4:{agendamentos:tudo.agendamentos},5:{},6:{},7:tudo,8:soB};
for(const [n,e] of gente){assert.deepEqual(await ve(n,I),esperado[n],e);assert.deepEqual(await ve(n,P),tudo,'podologia não muda para '+e)}
/* Ramo vazio na tabela: vale o da configuração, como no aplicativo. */
await db.query("update clinicas set segmento='' where id=$1",[I]);assert.deepEqual(await ve(2,I),tudo);
await db.query("update registros set dados=dados||'{\"segmento\":\"beleza\"}' where colecao='config'");assert.deepEqual(await ve(2,I),soA);assert.deepEqual(await ve(2,P),tudo);
console.log('PASS leitura por perfil; podologia igual para todos');
const grava=(n,c,id,d)=>como(n,()=>db.query("insert into registros(clinica_id,colecao,id,dados) values($1,'lancamentos',$2,$3) returning seq",[c,id,JSON.stringify(d)]).then(()=>true,()=>false));
assert.equal(await grava(2,I,'n1',{profissional:'Ana'}),true);assert.equal(await grava(2,I,'n2',{profissional:'Bia'}),false);assert.equal(await grava(2,I,'n3',{profissional:'Bia',bfPor:'Ana'}),true);assert.equal(await grava(4,I,'n4',{}),false);assert.equal(await grava(4,P,'n5',{}),true);
assert.equal((await como(2,()=>db.query("update registros set dados='{}' where clinica_id=$1 and colecao='lancamentos' and id='b' returning id",[I]))).rows.length,0);
const num=(n,c,k)=>como(n,()=>db.query('select bf_integrada_comanda_numero($1,$2) x',[c,k]).then(r=>r.rows[0].x,()=>'negado'));
assert.deepEqual([await num(2,I,'k1'),await num(3,I,'k2'),await num(2,I,'k1'),await num(2,P,'k1')],[8,9,8,'negado']);
const cb=n=>como(n,()=>db.query("select bf_integrada_cashback($1,'x') x",[I]).then(r=>Number(r.rows[0].x),()=>'negado'));
assert.deepEqual([await cb(1),await cb(2),await cb(4)],[7,7,'negado']);
console.log('PASS gravação, número da comanda sem repetir e cashback');

/* Dia fechado: a nuvem segue a tela. MIG aplicada só aqui, para provar o antes. */
{const fecha=(n,c,id,prof)=>como(n,()=>db.query("insert into registros(clinica_id,colecao,id,dados) values($1,'agendaFechada',$2,$3)",[c,id,JSON.stringify({data:'2027-01-05',profissional:prof,fechado:true})]).then(()=>true,()=>false));
const muda=(n,c,id,prof)=>como(n,()=>db.query("update registros set dados=$3 where clinica_id=$1 and colecao='agendaFechada' and id=$2 returning id",[c,id,JSON.stringify({data:'2027-01-05',profissional:prof,fechado:false})]).then(r=>r.rows.length,()=>'negado'));
const cfg0=(await db.query("select dados from registros where colecao='config' and clinica_id=$1",[I])).rows[0].dados;
cfg0.acessos['caixa@qa.test']={perfil:'recepcao',profissional:'Carla'};/* ligada a um nome, sem a trava de agenda própria */
await db.query("update registros set dados=$2 where colecao='config' and clinica_id=$1",[I,JSON.stringify(cfg0)]);
assert.equal(await fecha(2,I,'antes','Bia'),true,'sem o reforço a brecha existe');
const M=fs.readFileSync(new URL('../supabase/migrations/20261226210000_bf_dia_fechado_integrada.sql',import.meta.url),'utf8');await db.exec(M);await db.exec(M);
const pode=[];for(const n of [1,2,3,4,5,6,7,8])pode.push(await Promise.resolve([await fecha(n,I,'p'+n,'Ana'),await fecha(n,I,'q'+n,'Bia'),await fecha(n,I,'r'+n,'')]));
const T=[true,true,true],N=[false,false,false];
assert.deepEqual(pode,[T,[true,false,false],T,T,N,N,T,[false,true,false]]);
for(const n of [1,2,5,6,8])for(const prof of ['Ana','Bia',''])assert.equal(await fecha(n,P,'z'+n+prof,prof),true,'podologia não muda');
assert.equal(await muda(2,I,'p1','Ana'),1,'abre a própria');assert.equal(await muda(2,I,'q1','Bia'),0,'não abre a da colega');assert.equal(await muda(2,I,'r1',''),0,'não abre a da clínica');
assert.equal(await muda(2,I,'q1','Ana'),0,'não toma a da colega');assert.equal(await muda(2,I,'p1','Bia'),'negado','não passa a sua para a colega');assert.equal(await muda(1,I,'q1','Bia'),1);
assert.equal(await como(2,()=>db.query("select count(*)::int n from registros where clinica_id=$1 and colecao='agendaFechada'",[I]).then(r=>r.rows[0].n)),(await db.query("select count(*)::int n from registros where clinica_id=$1 and colecao='agendaFechada'",[I])).rows[0].n,'continua vendo todos os dias fechados');
assert.equal(await grava(2,I,'n9',{profissional:'Ana'}),true);assert.equal(await grava(2,I,'n10',{profissional:'Bia'}),false);
await db.query("delete from registros where colecao='agendaFechada'");console.log('PASS dia fechado: cada uma só a própria; podologia igual')}

/* Agenda pública */
const dia=(await db.query("select ((now() at time zone 'America/Sao_Paulo')::date+3)::text d")).rows[0].d,dow=new Date(dia+'T12:00').getDay();
const cfg={servicos:[{nome:'Unha',duracao:30},{nome:'Corte',duracao:30}],profissionais:['Ana','Bia'],horarios:{[dow]:[['08:00','18:00']]}};
const pub=async(slug,x)=>db.query('insert into agenda_online values($1,$2,true,$3)',[I,slug,JSON.stringify({...cfg,...x})]);
await db.exec("delete from registros where colecao='agendamentos'");
await pub('velha',{ajustes:{Ana:{Unha:{duracao:50}}},combos:[{nome:'Dupla',itens:[{servico:'Unha',valor:45,duracao:null}]}]});await pub('nova',{quem:{Unha:['Bia'],Corte:['Ana','Bia']},ajustes:{Bia:{Unha:{duracao:50}}},combos:[{nome:'Dupla',itens:[{servico:'Unha',valor:45,duracao:null},{servico:'Corte',valor:55,duracao:20}]}]});
let tel=11900000000;const marca=(slug,serv,prof,hora)=>db.query('select agendar_online_multi($1,$2,$3,$4,$5,$6,$7) r',[slug,'Cliente Teste',String(++tel),JSON.stringify(serv),prof,dia,hora]).then(r=>r.rows[0].r,e=>e.message);
let r=await marca('velha',[{servico:'Unha',duracao:30,combo:'Dupla'}],'','08:00');assert.equal(r.itens[0].profissional,'Ana');assert.equal(r.duracao,30);
r=await marca('nova',[{servico:'Unha',duracao:30}],'','09:00');assert.deepEqual([r.itens[0].profissional,r.duracao],['Bia',50]);
assert.match(await marca('nova',[{servico:'Unha'}],'Ana','10:00'),/não faz este serviço/);
assert.match(await marca('nova',[{servico:'Unha'}],'Bia','09:40'),/acabou de ser ocupado/);
assert.match(await marca('nova',[{servico:'Unha'}],'Bia','17:30'),/fora do atendimento/);
r=await marca('nova',[{servico:'Unha',combo:'Dupla'},{servico:'Corte'}],'Bia','13:00');assert.deepEqual(r.itens.map(i=>[i.hora,i.duracao]),[['13:00',50],['13:50',20]]);
const ag=(await db.query("select dados from registros where dados->>'comboNome'='Dupla' order by dados->>'hora'")).rows.map(x=>x.dados);
assert.deepEqual(ag.map(x=>x.valor),[45,55]);assert.ok(ag[0].grupoId&&ag[0].grupoId===ag[1].grupoId);
assert.match(await marca('nova',[{servico:'Corte',combo:'Dupla'}],'Bia','15:00'),/combo mudou/);
assert.equal((await db.query("select count(*)::int n from registros where dados->>'hora'='08:00' and (dados ? 'grupoId' or dados ? 'valor')")).rows[0].n,0);
console.log('PASS agenda pública: quem faz, tempo da profissional, combo com valor, agenda antiga igual');
