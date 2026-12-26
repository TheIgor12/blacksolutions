/* Dia fechado, 1.75.0: as funções do banco de verdade, com dados fictícios. */
import {PGlite} from '@electric-sql/pglite';import assert from 'node:assert/strict';import fs from 'node:fs';
const ler=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'),MIG=ler('supabase/migrations/20261226190000_bf_dia_fechado_1750.sql');
const corpo=MIG.split('as $function$')[1].split('$function$')[0],antiga=corpo.split('  union all')[0];
const novo=async(src=antiga)=>{const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create schema bf_agenda_interna;create schema bf_integracao_monitor;
create table clinicas(id uuid primary key,nome text);
create table registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean default false,seq bigserial,primary key(clinica_id,colecao,id));
create table agenda_online(clinica_id uuid primary key,slug text,ativo boolean,config jsonb);
create table agenda_online_pedidos(clinica_id uuid,telefone text,criado_em timestamptz default now());
create function clinica_liberada(c uuid) returns boolean language sql as 'select true';
create function agenda_ocupados(p_clinica uuid,p_de date,p_ate date) returns table(data date,ini int,fim int,profissional text) language sql stable security definer set search_path to 'public' as $f$${src.replace(/\n/g,'\r\n')}$f$;
create function bf_integracao_monitor.inspecionar() returns jsonb language plpgsql stable as $f$
declare rr record;v_hoje date:=current_date;v_dias int:=30;v_esperado int;v_invalidos int;
begin select clinica_id into rr from public.clinicas c join public.agenda_online a on a.clinica_id=c.id where c.nome='A';
with dados as (select 1 as x from public.registros r where r.clinica_id=rr.clinica_id and r.colecao='agendamentos' and not r.excluido)
            select count(*),0
              into v_esperado,v_invalidos from dados;
return to_jsonb(v_esperado); end $f$;
create table bf_whats_config(clinica_id uuid primary key,ativo boolean default false);create table bf_whats_conexao(clinica_id uuid primary key,token text);
create table bf_whats_envios(id uuid primary key default gen_random_uuid(),clinica_id uuid,telefone_hash text,status text,atualizado_em timestamptz default now());`);
 await db.exec(ler('sql/bf_agenda_quem_faz_174.sql'));await db.exec(ler('supabase/migrations/20261225160000_bf_whatsapp_1749.sql'));return db};
/* Função diferente da conhecida: nada é aplicado. */
{const db=await novo("select current_date,0,1,''::text");await assert.rejects(db.exec(MIG),/Nada foi aplicado/);await db.exec('rollback');assert.ok(!(await db.query("select prosrc p from pg_proc where proname='agenda_ocupados'")).rows[0].p.includes('agendaFechada'))}
const db=await novo(),A='00000000-0000-0000-0000-0000000000c1',B='00000000-0000-0000-0000-0000000000c2';
await db.query("insert into clinicas values($1,'A'),($2,'B')",[A,B]);
const dias=Object.fromEntries([0,1,2,3,4,5,6].map(d=>[d,[['08:00','20:00']]]));
for(const [c,s] of [[A,'a'],[B,'b']])await db.query("insert into agenda_online values($1,$2,true,$3)",[c,s,JSON.stringify({servicos:[{nome:'Corte',duracao:30}],profissionais:['Ana','Bia'],diasMax:30,horarios:dias})]);
const dia=async n=>(await db.query("select (current_date+$1::int)::text d",[n])).rows[0].d;
let fone=47999990000;const marca=async(s,prof,n,hora)=>db.query("select agendar_online_multi($1,'Pessoa Exemplo',$6,$2,$3,$4::date,$5) x",[s,JSON.stringify([{servico:'Corte'}]),prof,await dia(n),hora,String(++fone)]).then(r=>r.rows[0].x);
const fecha=(c,id,d,prof,f=true,x=false)=>db.query("insert into registros(clinica_id,colecao,id,dados,excluido) values($1,'agendaFechada',$2,$3,$4) on conflict(clinica_id,colecao,id) do update set dados=excluded.dados,excluido=excluded.excluido",[c,id,JSON.stringify({id,data:d,profissional:prof,fechado:f}),x]);
const conta=async()=>[(await db.query('select count(*)::int n from agenda_ocupados($1,current_date,current_date+30)',[A])).rows[0].n,(await db.query('select bf_integracao_monitor.inspecionar() n')).rows[0].n];
await marca('a','Ana',3,'09:00');const antes=(await db.query('select * from agenda_ocupados($1,current_date,current_date+30)',[A])).rows;
const OCUPADO=/acabou de ser|ocupad|reservad|preenchid/i;
await db.exec(MIG);await db.exec(MIG);/* rodar duas vezes não estraga */
assert.deepEqual((await db.query('select * from agenda_ocupados($1,current_date,current_date+30)',[A])).rows,antes,'sem dia fechado, nada muda');
await fecha(A,'x',await dia(3),'');
for(const p of ['Ana','Bia',''])await assert.rejects(marca('a',p,3,'15:00'),OCUPADO,'fechado para '+p);
await marca('a','Ana',4,'15:00');await marca('b','Ana',3,'15:00');
await fecha(A,'y',await dia(5),'Bia');await assert.rejects(marca('a','Bia',5,'10:00'),OCUPADO);await marca('a','Ana',5,'10:00');
let [o,m]=await conta();assert.equal(o,m,'monitor conta igual');assert.equal(o,5);
await fecha(A,'x',await dia(3),'',false);await marca('a','Bia',3,'15:00');
await fecha(A,'z','2026-02-31','');await fecha(A,'w','ontem','');await fecha(A,'k',await dia(6),'',true,true);await marca('a','Ana',6,'10:00');
[o,m]=await conta();assert.equal(o,m);
for(const papel of ['anon','authenticated']){await db.exec('set role '+papel);await assert.rejects(db.query(`select * from agenda_ocupados('${A}',current_date,current_date)`),/permission denied/);await db.exec('reset role')}
console.log('Dia fechado 1.75.0: banco passou.');