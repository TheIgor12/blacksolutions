import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {PGlite}=await import(pathToFileURL(process.env.BF_OS010_PGLITE).href);
const db=new PGlite();
const a='01000000-0000-4000-8000-000000000001',b='01000000-0000-4000-8000-000000000002';
const u='02000000-0000-4000-8000-000000000001',v='02000000-0000-4000-8000-000000000002';
const s='03000000-0000-4000-8000-000000000001',t='03000000-0000-4000-8000-000000000002';
try{
 await db.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth;
 CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
   'select nullif(current_setting(''qa.user'',true),'''')::uuid';
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS
   'select jsonb_build_object(''session_id'',current_setting(''qa.session'',true))';
 CREATE TABLE public.membros(clinica_id uuid,user_id uuid,papel text);
 CREATE TABLE public.bs_assinaturas(clinica_id uuid PRIMARY KEY,asaas_assinatura text,asaas_cobranca text,status text,cancelado_em timestamptz);
 INSERT INTO public.membros VALUES('${a}','${u}','admin'),('${a}','${v}','recepcao'),('${b}','${v}','admin');
 INSERT INTO auth.sessions VALUES('${s}','${u}',null),('${t}','${v}',null);
 INSERT INTO public.bs_assinaturas VALUES
   ('${a}','sub_qa_a','pay_qa_a','OVERDUE',null),('${b}','sub_qa_b','pay_qa_b','PAGA',null);
 `);
 await db.exec(get('sql/bs_os010_aviso_popup.sql'));
 const set=async(r,user,sess)=>{
    await db.exec('reset role');
    await db.query("select set_config('qa.user',$1,false),set_config('qa.session',$2,false)",[user,sess]);
    await db.exec('set role '+r);
 };
 const valor=async(q,p=[])=>(await db.query(q,p)).rows[0].r;
 const ler=(c,n=null,acao=n?'fechou':null)=>valor('select public.bs_os010_popup_meu($1,$2,$3) as r',[c,n,acao]);
 const preparar=(c,bill,d)=>valor('select public.bs_os010_popup_preparar($1,$2,$3,$4) as r',[c,'sub_qa_'+bill,'pay_qa_'+bill,d]);
 await set('service_role',u,s);
 assert.equal(await preparar(a,'a',null),null);
 assert.equal(await preparar(b,'b',5),null);
 const id=await preparar(a,'a',5);
 assert.match(id,/^[0-9a-f-]{36}$/);
 assert.equal(await preparar(a,'a',5),id);
 assert.equal(await preparar(a,'a',4),null);
 await assert.rejects(db.query('select * from bf_os010_popup_privado.aviso'),/permission denied/);
 await set('anon',u,s);
 await assert.rejects(ler(a),/permission denied/);
 await set('authenticated',v,t);
 assert.equal(await ler(a,id),null);
 assert.equal(await ler(b,id),null);
 await assert.rejects(preparar(a,'a',5),/permission denied/);
 await set('authenticated',u,t);
 assert.equal(await ler(a,id),null);
 await set('authenticated',u,s);
 assert.deepEqual(await ler(a),{id,dias:5,lido_em:null,acao:null,regularizar_ate:null});
 assert.equal(await ler(a,s),null);
 assert.equal(await ler(a,id,null),null);
 assert.equal(await ler(a,null,'fechou'),null);
 assert.equal((await ler(a)).lido_em,null);
 const confirmado=await ler(a,id);
 assert.equal(Date.parse(confirmado.regularizar_ate)-Date.parse(confirmado.lido_em),5*86400000);
 assert.equal(confirmado.acao,'fechou');
 assert.deepEqual(await ler(a,id,'confirmou'),confirmado);
 await db.exec('reset role; update bs_assinaturas set status=\'PAGA\' where clinica_id=\''+a+'\'');
 await set('authenticated',u,s);
 assert.equal(await ler(a,id),null);
 await db.exec("reset role; update auth.sessions set not_after=now()-interval '1 day' where id='"+s+"'");
 await set('authenticated',u,s);
 assert.equal(await ler(a,id),null);
 console.log('PASS banco: prazo depende de configuração; admin e sessão da própria clínica, cobrança atual, leitura sem recibo, confirmação explícita/idempotente, encerramento após pagamento. Sem alteração de acesso.');
}finally{await db.close()}

const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const code=get('bf-aviso-assinatura-os010.js');
assert.equal(code,get('app/bf-aviso-assinatura-os010.js'));
for(const x of ['index.html','app/index.html']){
 const h=get(x);
 assert.match(h,/queueMicrotask\(\(\)=>window\.bfAvisoAssinaturaVerificar/);
 assert.match(h,/<script src="\.\/bf-aviso-assinatura-os010\.js\?v=1"><\/script>/);
}
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850}});
  await page.route('**/*',r=>r.abort());
  const init=await page.evaluateHandle(({id})=>{
   window.ts=Date.now();window.isAdmin=false;window.calls=[];window.opened=0;window.closed=false;
   window.assinanteAcesso=()=>window.isAdmin;
   window.abrirAssinatura=()=>{window.opened++};
   window.NV={clinicaId:'qa',sessao:{user:{id:'teste'}},sb:{rpc:async(n,p)=>{
    window.calls.push({n,p});
    if(p.p_confirmar&&window.falhar)return {error:'fixture sem rede'};
    return {data:p.p_confirmar
     ?{id,dias:5,lido_em:'2026-12-03T15:00:00Z',regularizar_ate:'2026-12-08T15:00:00Z'}
     :{id,dias:5,lido_em:null,acao:null,regularizar_ate:null}};
   }}};
  },{id:a});await init.dispose();
  await page.addScriptTag({content:code});
  await page.evaluate(()=>window.bfAvisoAssinaturaVerificar());
  assert.deepEqual(await page.evaluate(()=>window.calls),[]);
  await page.evaluate(()=>{window.isAdmin=true;window.bfAvisoAssinaturaVerificar()});
  await page.getByRole('dialog',{name:'Mensalidade em atraso'}).waitFor();
  assert.equal((await page.evaluate(()=>window.calls)).filter(x=>x.p.p_confirmar).length,0);
  assert.ok((await page.getByRole('dialog').boundingBox()).width<width);
  await page.evaluate(()=>{window.falhar=true});
  await page.getByRole('button',{name:'Fechar'}).click();
  await page.getByRole('status').getByText(/não foi possível/i).waitFor();
  assert.equal(await page.getByRole('dialog').count(),1);
  await page.evaluate(()=>{window.falhar=false});
  if(width===390) await page.getByRole('button',{name:'Fechar'}).click();
  else await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>window.calls.filter(x=>x.p.p_confirmar).map(x=>x.p.p_acao)),['fechou','fechou']);
  assert.equal(await page.evaluate(()=>window.opened),0);
  await page.evaluate(()=>{window.dispatchEvent(new Event('bf-clinica-sessao-encerrada'));window.bfAvisoAssinaturaVerificar()});
  await page.getByRole('button',{name:'Confirmar leitura'}).click();
  await page.getByText('Leitura confirmada.',{exact:false}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.calls.filter(x=>x.p.p_confirmar).map(x=>x.p.p_acao)),['fechou','fechou','confirmou']);
  assert.equal(await page.evaluate(()=>window.opened),0);
  await page.getByRole('button',{name:'Abrir Assinante'}).click();
  assert.equal(await page.evaluate(()=>window.opened),1);
  await page.close();
 }
 console.log('PASS pop-up Chromium, 390 e 1280 px: só admin, fechar e Escape registram, falha de rede não fecha, e nenhuma ação de pagamento.');
}finally{await browser.close()}
