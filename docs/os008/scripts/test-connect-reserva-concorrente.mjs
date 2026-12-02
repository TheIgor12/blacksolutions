/** OS 008: somente Postgres descartável local, dados inventados, sem rede pública. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const u=new URL(process.env.CONNECT_QA_URL || 'postgresql://localhost/connect_qa_descartavel');
assert.equal(u.protocol,'postgresql:');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(u.hostname));
assert.match(u.pathname,/^\/connect_qa_[a-z0-9_]+$/);
assert.equal(u.search,'','Não use parâmetros de rede extras.');
const {Client}=await import(process.env.PG_MODULE || 'pg');
const ps=Array.from({length:3},()=>new Client({connectionString:u.href,statement_timeout:15000}));
const [setup,a,b]=ps;
const cfg=JSON.stringify({
 titulo:'QA Sintética',diasMax:30,antecedenciaHoras:0,
 servicos:[{nome:'Demo A',duracao:30},{nome:'Demo B',duracao:45}],profissionais:['Prof A'],
 horarios:Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['09:00','17:30']]]))
});
const qr=(p,slug,key='')=>key
 ?p.query("select public.connect_reservar_v1($1,$2,'Pessoa QA','47900000001', '[\"Demo A\",\"Demo B\"]'::jsonb,'Prof A',((now() at time zone 'America/Sao_Paulo')::date+1),'10:00') as r",[key,slug])
 :p.query("select public.agendar_online($1,'Pessoa QA','47900000002','Demo A','Prof A',((now() at time zone 'America/Sao_Paulo')::date+1),'10:00') as r",[slug]);
const balc=(p,c)=>p.query("insert into public.registros values ($1,'agendamentos','balcao',jsonb_build_object('data',(now() at time zone 'America/Sao_Paulo')::date+1,'hora','10:00','duracao',30,'profissional','Prof A','status','Agendado'),false)",[c]);
const ler=(arq)=>readFileSync(new URL('../'+arq,import.meta.url),'utf8');
const counts={publico_publico:0,publico_balcao:0,multi_balcao:0};
const medirOrigem=process.env.CONNECT_TEST_ORIGEM==='1';
const publicarFixture=async c=>{
 if(!medirOrigem)return;
 await setup.query("update public.clinicas set segmento='podologia' where id=$1",[c]);
 await setup.query("insert into public.connect_perfis(clinica_id,titulo,cidade,publicado) values($1,'Perfil QA','Jaraguá do Sul',true)",[c]);
 await setup.query('insert into bf_connect_interno.pilotos values($1,true)',[c]);
};

try {
 await Promise.all(ps.map(p=>p.connect()));
 const vazio=(await setup.query("select count(*)::int as n from pg_tables where schemaname='public'")).rows[0].n;
 assert.equal(vazio,0,'Banco descartável deve começar vazio.');
 await setup.query(ler('tests/schema-ficticio.sql'));
 await setup.query(ler('sql/connect_00_resgate_funcoes_existentes.sql'));
 await setup.query(ler('sql/connect_00_guardas_candidato.sql'));
 if(medirOrigem){
  await setup.query(`create schema auth;create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
  create schema storage;create table storage.objects(bucket_id text,name text);
  create table public.membros(clinica_id uuid,user_id uuid,papel text);alter table public.clinicas add column segmento text;`);
  await setup.query(ler('fase2/connect_01_perfis_candidato.sql'));
  await setup.query(ler('fase4/connect_04_origem_candidato.sql'));
  await setup.query(ler('fase4/connect_07_piloto_candidato.sql'));
 }

 for(let i=0;i<100;i++){
   const c=randomUUID(), slug='qa-'+i;
   await setup.query('insert into public.clinicas values ($1,$2)',[c,'QA Sintética']);
   await setup.query('insert into public.agenda_online values ($1,$2,$3::jsonb,true)',[c,slug,cfg]);
   await publicarFixture(c);
   const modo=i<40?'publico_publico':i<70?'publico_balcao':'multi_balcao';
   const resultados=await Promise.allSettled([
     qr(a,slug,modo==='multi_balcao'?randomUUID():''),
     modo==='publico_publico'?qr(b,slug):balc(b,c)
   ]);
   assert.equal(resultados.filter(r=>r.status==='fulfilled').length,1,'Um vencedor na rodada '+i);
   const recusada=resultados.find(r=>r.status==='rejected');
   assert.match(recusada.reason.message,/horário acabou de ser ocupado/i,'Recusa clara na rodada '+i);
   const n=(await setup.query("select count(*)::int as n from public.registros where clinica_id=$1 and dados->>'hora'='10:00' and not excluido",[c])).rows[0].n;
   assert.equal(n,1,'Só um horário inicial registrado na rodada '+i);
   const total=(await setup.query("select count(*)::int as n from public.registros where clinica_id=$1 and not excluido",[c])).rows[0].n;
   assert.equal(total,modo==='multi_balcao'&&resultados[0].status==='fulfilled'?2:1,'Combo completo ou nenhuma linha de combo na rodada '+i);
   if(medirOrigem){
     const origem=(await setup.query("select origem,count(*)::int as n from public.connect_origem where clinica_id=$1 group by origem",[c])).rows;
     const esperado=modo==='publico_publico'?[{origem:'link',n:1}]:resultados[0].status!=='fulfilled'?[]:modo==='publico_balcao'?[{origem:'link',n:1}]:[{origem:'connect',n:2}];
     assert.deepEqual(origem,esperado,'Atribuição na mesma transação '+i);
   }
   counts[modo]++;
 }
 const c=randomUUID(),slug='qa-replay',k=randomUUID();
 await setup.query('insert into public.clinicas values ($1,$2)',[c,'QA Sintética']);
 await setup.query('insert into public.agenda_online values ($1,$2,$3::jsonb,true)',[c,slug,cfg]);
 await publicarFixture(c);
 const replay=await Promise.all([qr(a,slug,k),qr(b,slug,k)]);
 assert.deepEqual(replay[0].rows,replay[1].rows);
 const replayCount=(await setup.query('select count(*)::int as n from public.registros where clinica_id=$1',[c])).rows[0].n;
 assert.equal(replayCount,2,'Somente os dois serviços do pedido original.');
 console.log(JSON.stringify({estado:'ok',rodadas:counts,replay:true,atribuicao:medirOrigem}));
} finally {
 await Promise.allSettled(ps.map(p=>p.end()));
}
