import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

if (!process.env.PGLITE_MODULE) throw new Error('Defina PGLITE_MODULE para o módulo local PGlite (versão documentada).');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE));
const db=new PGlite();
const ler=(arq)=>readFileSync(new URL('../'+arq,import.meta.url),'utf8');
const c='10000000-0000-4000-8000-000000000001';
const cfg={
 titulo:'Clínica Fictícia QA',diasMax:30,antecedenciaHoras:0,
 servicos:[{nome:'Demo A',duracao:30},{nome:'Demo B',duracao:45}],
 profissionais:['Prof A','Prof B'],
 horarios:Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['09:00','17:30']]]))
};
const exec=async(sql,args=[])=>db.query(sql,args);
const reservar=(chave,{servicos=['Demo A'],prof='Prof A',hora='10:00',nome='Paciente Sintetico',tel='47900000001',slug='clinica-qa'}={})=>exec(
 "select public.connect_reservar_v1($1::uuid,$2,$3,$4,$5::jsonb,$6,((now() at time zone 'America/Sao_Paulo')::date+1),$7) as r",
 [chave,slug,nome,tel,JSON.stringify(servicos),prof,hora]
);
const k=(n)=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const registros=async()=>Number((await exec("select count(*) as n from public.registros where colecao='agendamentos' and not excluido")).rows[0].n);
const agenda=async(id,hora,prof)=>exec(
 "insert into public.registros values ($1,'agendamentos',$2,jsonb_build_object('data',(now() at time zone 'America/Sao_Paulo')::date+1,'hora',$3::text,'duracao',30,'profissional',$4::text,'status','Agendado'),false)",[c,id,hora,prof]
);
try {
 await db.exec(ler('tests/schema-ficticio.sql'));
 for (const sql of ['connect_00_resgate_funcoes_existentes.sql','connect_00_guardas_candidato.sql'])
   await db.exec(ler('sql/'+sql));
 await db.exec(ler('sql/connect_00_guardas_candidato.sql')); // reaplicação não altera contratos
 await exec('insert into public.clinicas values ($1,$2)',[c,'Clínica Fictícia QA']);
 await exec('insert into public.agenda_online values ($1,$2,$3::jsonb,true)',[c,'clinica-qa',JSON.stringify(cfg)]);
 const priv=await exec("select has_function_privilege('anon','public.agenda_publica(text)','execute') as a, has_function_privilege('anon','public.agenda_ocupados(uuid,date,date)','execute') as o, has_table_privilege('anon','bf_connect_interno.reserva_replay','select') as t");
 assert.deepEqual(priv.rows[0],{a:true,o:false,t:false});
 const antigo=await exec("select public.agendar_online('clinica-qa','Pessoa QA Legado','47900000009','Demo A','Prof B',(now() at time zone 'America/Sao_Paulo')::date+1,'10:00') as r");
 assert.equal(antigo.rows[0].r.ok,true);
 const primeiro=await reservar(k(1));
 assert.equal(primeiro.rows[0].r.ok,true);
 assert.deepEqual((await reservar(k(1))).rows,primeiro.rows);
 assert.equal(await registros(),2);
 await assert.rejects(reservar(k(1),{hora:'11:00'}),/nova reserva/);
 await assert.rejects(agenda('balcao-1','10:15','Prof A'),e=>e.code==='PT409'&&e.detail==='BF_CONNECT_HORARIO_OCUPADO');
 await agenda('balcao-2','11:30','Prof A');
 await assert.rejects(reservar(k(2),{hora:'11:15'}),/foi ocupado|ser ocupado/);
 const multi=await reservar(k(3),{hora:'13:00',servicos:['Demo A','Demo B']});
 assert.equal(multi.rows[0].r.duracao,75);
 assert.equal(multi.rows[0].r.itens[1].hora,'13:30');
 assert.equal(await registros(),5);
 await agenda('balcao-3','15:30','Prof A');
 await assert.rejects(reservar(k(4),{hora:'15:00',tel:'47900000002',servicos:['Demo A','Demo B']}),/foi ocupado|ser ocupado/);
 assert.equal(await registros(),6); // rollback do serviço inicial
 await exec("update public.registros set excluido=true where id='balcao-3'");
 const remarcado=await reservar(k(4),{hora:'15:00',tel:'47900000002',servicos:['Demo A','Demo B']});
 assert.equal(remarcado.rows[0].r.ok,true);
 await assert.rejects(reservar(k(5),{hora:'16:40'}),/fez vários agendamentos/);
 await exec("update public.agenda_online set ativo=false where clinica_id=$1",[c]);
 await agenda('interno-1','16:30','Prof A');
 await agenda('interno-2','16:30','Prof A');
 await assert.rejects(reservar(k(9),{hora:'16:40'}),/indisponível/);
 console.log('Fase 0: reserva legada, replay, recusa distinguível, rollback, cancelamento, limite e clínica sem link público (Postgres WASM).');
} finally {await db.close();}
