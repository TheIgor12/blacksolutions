/* WhatsApp automático, 1.74.9: as funções do banco de verdade, com dados fictícios. */
import {PGlite} from '@electric-sql/pglite';import assert from 'node:assert/strict';import fs from 'node:fs';
const ler=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'),MIG=ler('supabase/migrations/20261225160000_bf_whatsapp_1749.sql');
const novo=async()=>{const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create schema bf_agenda_interna;
create table clinicas(id uuid primary key,nome text);
create table registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean default false,seq bigserial,primary key(clinica_id,colecao,id));
create table agenda_online(clinica_id uuid primary key,slug text,ativo boolean,config jsonb);
create table agenda_online_pedidos(clinica_id uuid,telefone text,criado_em timestamptz default now());
create function clinica_liberada(c uuid) returns boolean language sql as 'select true';
create function agenda_ocupados(c uuid,a date,b date) returns table(data date,ini int,fim int,profissional text) language sql as $$select (dados->>'data')::date,split_part(dados->>'hora',':',1)::int*60+split_part(dados->>'hora',':',2)::int,split_part(dados->>'hora',':',1)::int*60+split_part(dados->>'hora',':',2)::int+(dados->>'duracao')::int,dados->>'profissional' from public.registros where clinica_id=c and colecao='agendamentos' and (dados->>'data')::date between a and b$$;
create table bf_whats_config(clinica_id uuid primary key,ativo boolean default false);create table bf_whats_conexao(clinica_id uuid primary key,token text);
create table bf_whats_envios(id uuid primary key default gen_random_uuid(),clinica_id uuid,telefone_hash text,status text,atualizado_em timestamptz default now());`);
 await db.exec(ler('sql/bf_agenda_quem_faz_174.sql'));return db};
/* Se a agenda em uso não for a conhecida, nada é aplicado. */
{const db=await novo();await db.exec("create or replace function bf_agenda_interna.agendar_item(p_slug text, p_nome text, p_telefone text, p_servico text, p_profissional text, p_data date, p_hora text, p_contar_pedido boolean, p_combo jsonb default null, p_grupo text default null) returns json language plpgsql as $$begin return null; end$$");
 await assert.rejects(db.transaction(t=>t.exec(MIG)),/Nada foi aplicado/);assert.equal((await db.query("select to_regclass('bf_whats_contatos') x")).rows[0].x,null)}
const db=await novo(),A='00000000-0000-0000-0000-0000000000c1',B='00000000-0000-0000-0000-0000000000c2';await db.exec(MIG);
const v=async(s,p=[])=>Object.values((await db.query(s,p)).rows[0])[0];
const {telefone,chaveTelefone}=await import('../supabase/functions/_shared/bf-whatsapp-regras.ts');
for(const n of ['47 99999-1234','+55 (47) 99999-1234','554799991234','5547999991234','047999991234','(55) 99999-1234','+1 555 123 4567','(11) 3000-0000'])assert.equal(await v('select bf_whats_chave($1)',[n]),chaveTelefone(telefone(n)),'banco e servidor discordam: '+n);
assert.equal(await v("select bf_whats_chave('123')"),null);
await db.query("insert into clinicas values($1,'A'),($2,'B')",[A,B]);
const poe=(c,id,d,x=false)=>db.query("insert into registros(clinica_id,colecao,id,dados,excluido) values($1,'pacientes',$2,$3,$4)",[c,id,JSON.stringify(d),x]);
await poe(A,'mae',{nome:'Mãe',celular:'(47) 99999-1234',obs:'fica'});await poe(A,'filho',{telefone:'47 9999-1234'});await poe(A,'outro',{celular:'(48) 99999-1234'});await poe(A,'apagada',{celular:'(47) 99999-1234'},true);await poe(A,'vazia',{});await poe(B,'mae',{celular:'47999991234'});
const h=await v('select bf_whats_hash($1,$2)',[A,'554799991234']);
assert.equal(h,Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(A+'554799991234'))).toString('hex'),'mesmo código no banco e no servidor');
const seq=await v("select max(seq) from registros");
assert.equal(await v('select bf_whats_parar($1,$2)',[A,h]),2);assert.equal(await v('select bf_whats_parar($1,$2)',[A,h]),0,'repetir não mexe de novo');
const F=(await db.query("select clinica_id c,id,dados from registros order by 1,2")).rows,b=(c,i)=>F.find(x=>x.c===c&&x.id===i).dados;
assert.deepEqual([b(A,'mae').waBloqueado,b(A,'filho').waBloqueado,b(A,'outro').waBloqueado,b(A,'apagada').waBloqueado,b(B,'mae').waBloqueado],[true,true,undefined,undefined,undefined]);
assert.equal(b(A,'mae').obs,'fica');assert.ok(Date.parse(b(A,'mae').waBloqueadoEm)>Date.now()-6e4);
assert.deepEqual((await db.query('select paciente_id from bf_whats_parados($1) order by 1',[A])).rows.map(r=>r.paciente_id),['filho','mae']);assert.equal((await db.query('select * from bf_whats_parados($1)',[B])).rows.length,0);
assert.equal(await v('select bf_whats_pode_responder($1,$2)',[A,'x']),true);assert.equal(await v('select bf_whats_pode_responder($1,$2)',[A,'x']),false);await db.exec("update bf_whats_contatos set respondido_em=now()-interval '25 hours'");assert.equal(await v('select bf_whats_pode_responder($1,$2)',[A,'x']),true);
await db.query("insert into bf_whats_envios(clinica_id,telefone_hash,status,atualizado_em) values($1,'a','lido',now()),($1,'a','enviado',now()),($1,'b','falhou',now()),($1,'c','lido',now()-interval '2 days'),($2,'d','lido',now())",[A,B]);assert.equal(await v('select bf_whats_pessoas_24h($1)',[A]),1);
/* Agendamento pela internet: com e sem a caixa marcada, e pela página antiga. */
const dias=Object.fromEntries([0,1,2,3,4,5,6].map(d=>[d,[['08:00','20:00']]]));await db.query("insert into agenda_online values($1,'a',true,$2)",[A,JSON.stringify({servicos:[{nome:'Corte',duracao:30},{nome:'Barba',duracao:30}],diasMax:30,horarios:dias})]);
const marca=(n,s,hora)=>db.query("select agendar_online_multi('a',$1,'47999990000',$2,'',current_date+3,$3) x",[n,JSON.stringify(s),hora]).then(r=>r.rows[0].x);
const r=await marca('Maria Exemplo',[{servico:'Corte',aceiteWhats:true},{servico:'Barba'}],'10:00');assert.equal(r.itens.length,2);assert.ok(!('waAceiteOnline' in r));await marca('Ana Exemplo',[{servico:'Corte'}],'12:00');await marca('Bia Exemplo',[{servico:'Corte',aceiteWhats:'sim'}],'14:00');
assert.deepEqual((await db.query("select dados->>'hora' h,dados->'waAceiteOnline' a from registros where colecao='agendamentos' order by 1")).rows.map(x=>[x.h,x.a]),[['10:00',true],['10:30',true],['12:00',null],['14:00',null]]);
/* Ninguém de fora chama essas funções nem lê essas tabelas. */
for(const papel of ['anon','authenticated'])for(const s of [`select bf_whats_parar('${A}','x')`,`select * from bf_whats_parados('${A}')`,`select bf_whats_pode_responder('${A}','x')`,`select bf_whats_pessoas_24h('${A}')`,`select * from bf_whats_fichas('${A}',array['x'])`,'select * from bf_whats_contatos','select * from bf_whats_precos']){await db.exec('set role '+papel);await assert.rejects(db.query(s),/permission denied/,papel+': '+s);await db.exec('reset role')}
console.log('WhatsApp 1.74.9: banco passou.');
