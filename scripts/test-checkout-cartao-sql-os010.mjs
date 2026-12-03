import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const caminho=process.env.BF_OS010_PGLITE;
if (!caminho) throw new Error('Configure BF_OS010_PGLITE com o módulo PGlite fixado em QA.');
const {PGlite}=await import(caminho);
const db=new PGlite();
const sqlPath=(file)=>new URL('../sql/'+file,import.meta.url);
await db.exec(`
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE TABLE public.clinicas(id uuid PRIMARY KEY,segmento text NOT NULL,plano text,ativa boolean,valido_ate date);
CREATE TABLE public.bs_assinaturas(clinica_id uuid PRIMARY KEY,asaas_cliente text,asaas_assinatura text,asaas_cobranca text,plano text,forma text,valor numeric(10,2),status text,cancelado_em timestamptz,proximo_vencimento date,atualizado_em timestamptz);
CREATE TABLE public.bs_assinatura_eventos(clinica_id uuid,evento text,cobranca text,valor numeric(10,2),bruto jsonb,liberou boolean);
GRANT SELECT,UPDATE ON public.clinicas,public.bs_assinaturas TO service_role;
GRANT INSERT,SELECT ON public.bs_assinatura_eventos TO service_role;
`);
for(const f of ['bf_cobranca_clinica_lease_20261130.sql','bs_os010_checkout_card_pilot.sql']) await db.exec(readFileSync(sqlPath(f),'utf8'));
const day=(await db.query("select (now() at time zone 'America/Sao_Paulo')::date::text as hoje")).rows[0].hoje;
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333';
for(const [id,active,marca,end] of [[a,true,true,'2026-01-01'],[b,false,true,'2026-01-01'],[c,true,false,'2099-01-01']]){
 await db.query("insert into clinicas(id,segmento,plano,ativa,valido_ate) values($1,'podologia','teste',$2,$3)",[id,active,end]);
 await db.query("insert into bs_assinaturas(clinica_id,asaas_cliente,asaas_assinatura,plano,forma,valor,status,os010_piloto_cartao) values($1,'cus_ficticio','sub_ficticio','agenda','cartao',29.9,'PENDENTE',$2)",[id,marca]);
}
const secured=(await db.query(`
SELECT has_function_privilege('anon','public.bs_os010_confirmar_cartao(uuid,text,text,text,numeric,date)','execute') AS anon,
  has_function_privilege('authenticated','public.bs_os010_confirmar_cartao(uuid,text,text,text,numeric,date)','execute') AS usuario,
  has_function_privilege('service_role','public.bs_os010_confirmar_cartao(uuid,text,text,text,numeric,date)','execute') AS servidor`)).rows[0];
assert.deepEqual(secured,{anon:false,usuario:false,servidor:true});
await db.exec("set role service_role");
const run=async (id=a,charge='pay_7_ficticio_001',amount=29.9,date=day,sub='sub_ficticio',owner='cus_ficticio')=>
 (await db.query('select public.bs_os010_confirmar_cartao($1,$2,$3,$4,$5,$6) as r',[id,sub,owner,charge,amount,date])).rows[0].r;
const reserve=async id=>(await db.query('select public.bs_os010_checkout_reservar($1) as token',[id])).rows[0].token;
const token = await reserve(a);assert.ok(token);assert.equal(await reserve(a),null);assert.equal(await reserve(b),null);
assert.equal((await db.query('select public.bs_os010_checkout_prorrogar($1,$2) as ok',[a,token])).rows[0].ok,true);
assert.equal((await db.query('select public.bf_cobranca_clinica_liberar($1,$2) as ok',[a,token])).rows[0].ok,true);
assert.equal((await run(b)).estado,'revisar');
assert.equal((await run(c)).estado,'sem_vinculo');
assert.equal((await run(a,'pay_7_ficticio_001',29.9,day,'sub_errada')).estado,'sem_vinculo');
assert.equal((await run(a,'pay_7_ficticio_001',29.9,day,'sub_ficticio','cus_errado')).estado,'sem_vinculo');
assert.equal((await run(a,'pay_7_ficticio_001',79.9)).estado,'sem_vinculo');
assert.equal((await run(a,'pay_7_ficticio_001',29.9,'2000-01-01')).estado,'invalido');
const together=await Promise.all([run(),run()]);
assert.deepEqual(together.map(i=>i.estado).sort(),['aplicado','ja_aplicado']);
assert.equal(together[0].valido_ate,together[1].valido_ate);
const history=(await db.query('select count(*)::int as n from bs_assinatura_eventos where liberou')).rows[0];
assert.equal(history.n,1);
const actual=(await db.query("select c.plano,c.ativa,s.status from clinicas c join bs_assinaturas s on s.clinica_id=c.id where c.id=$1",[a])).rows[0];
assert.deepEqual(actual,{plano:'agenda',ativa:true,status:'PAGA'});
await db.query('update bs_assinaturas set status=$1,cancelado_em=now() where clinica_id=$2',['CANCELADA',a]);
assert.equal((await run(a,'pay_7_ficticio_002')).estado,'sem_vinculo');
assert.equal((await db.query('select count(*)::int as n from bs_os010_cartao_ciclos')).rows[0].n,1);
// Verifica o efeito da confirmação na linha real do plano e nas opções de
// cada ramo, inclusive quando o segmento e o preço do vínculo divergem.
let caso=0, liberados=0, barrados=0;
const matrix={podologia:'podologia',barbearia:'barbearia',estetica:'completo',beleza:'completo'};
const precos={agenda:29.9,barbearia:34.9,completo:79.9,podologia:79.9};
for(const [segmento,modulo] of Object.entries({...matrix,odontologia:'odontologia',biomedicina:'biomedicina',outro:'nenhum'})){
 for(const [plano,preco] of Object.entries(precos)){
  await db.exec('reset role');
  const id='42000000-0000-4000-8000-'+String(++caso).padStart(12,'0');
  await db.query("insert into clinicas(id,segmento,plano,ativa,valido_ate) values($1,$2,'teste',true,'2026-01-01')",[id,segmento]);
  await db.query("insert into bs_assinaturas(clinica_id,asaas_cliente,asaas_assinatura,plano,forma,valor,status,os010_piloto_cartao) values($1,'cus_ficticio','sub_ficticio',$2,'cartao',$3,'PENDENTE',true)",[id,plano,preco]);
  await db.exec('set role service_role');
  const r=await run(id,'pay_catalogo_'+caso,preco);
  const esperado=Object.hasOwn(matrix,segmento)&&(plano==='agenda'||plano===modulo);
  const atual=(await db.query("select plano from clinicas where id=$1",[id])).rows[0].plano;
  assert.equal(atual,esperado?plano:'teste',segmento+':'+plano);
  assert.equal(r.estado==='aplicado',esperado,segmento+':'+plano);
  if(esperado)liberados++;else barrados++;
 }
}
assert.equal(liberados,8);assert.equal(barrados,20);
// Primeira cobrança no preço errado, renovação e replay de cobrança antiga.
const fresh='42000000-0000-4000-8000-999999999999';
await db.exec('reset role');
await db.query("insert into clinicas(id,segmento,plano,ativa,valido_ate) values($1,'podologia','teste',true,'2026-01-01')",[fresh]);
await db.query("insert into bs_assinaturas(clinica_id,asaas_cliente,asaas_assinatura,plano,forma,valor,status,os010_piloto_cartao) values($1,'cus_ficticio','sub_ficticio','agenda','cartao',34.90,'PENDENTE',true)",[fresh]);
await db.exec('set role service_role');
assert.equal((await run(fresh,'pay_catalogo_primeira',34.9)).estado,'sem_vinculo');
await db.query("update bs_assinaturas set status='PAGA',cancelado_em=null where clinica_id=$1",[a]);
const vigencia=async()=>(await db.query("select valido_ate::text as fim from clinicas where id=$1",[a])).rows[0].fim;
const inicial=await vigencia();
const diaNovo=new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
assert.equal((await run(a,'pay_catalogo_renovacao',31.9,diaNovo)).estado,'sem_vinculo');
assert.equal(await vigencia(),inicial);
await db.query("update bs_assinaturas set valor=31.90 where clinica_id=$1",[a]);
const nova=await run(a,'pay_catalogo_renovacao',31.9,diaNovo);
assert.equal(nova.estado,'aplicado');
assert.ok((await vigencia())>inicial);
assert.equal((await run(a,'pay_catalogo_renovacao',31.9,diaNovo)).estado,'ja_aplicado');
assert.equal((await run(a,'pay_7_ficticio_001',29.9,day)).estado,'sem_vinculo');
assert.equal(await vigencia(),nova.valido_ate);
assert.equal((await db.query('select count(*)::int as n from bs_os010_cartao_ciclos')).rows[0].n,2+liberados);
console.log('PASS matriz SQL: 8 módulos regulares liberados, 20 barrados. Primeiro ciclo exige catálogo; renovação divergente exige vínculo conciliado; replay antigo não estende a vigência.');
await db.close();
console.log('PASS Postgres isolado: reserva temporária, uma aplicação por cobrança, autorização exclusiva de serviço, recusa vínculo e valor divergentes, suspensa e cancelada preservadas.');
