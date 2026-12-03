import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {criarAdaptadoresPortabilidade,COLECOES,FONTES} from './lib-adaptadores-portabilidade-os010.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(resolve(process.env.PGLITE_MODULE)).href:'@electric-sql/pglite');
const db=new PGlite();
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002',
 U='20000000-0000-4000-8000-000000000001',V='20000000-0000-4000-8000-000000000002',
 S='30000000-0000-4000-8000-000000000001',T='30000000-0000-4000-8000-000000000002',
 R='40000000-0000-4000-8000-000000000003', I='50000000-0000-4000-8000-000000000004';
const project='https://fixturesomente.supabase.co',pub='sb_publishable_SOMENTE_FIXTURE',priv='sb_secret_SOMENTE_FIXTURE';
const scope={clinica:A,usuario:U,sessao:S};
const now=Date.now();
const hash=b=>createHash('sha256').update(b).digest('hex');
const bytes=Buffer.from('Arquivo fictício Alfa; sem dados de pessoas');
const make=(uid,sid,over={})=>'Bearer '+Buffer.from('{"alg":"RS256"}').toString('base64url')+'.'+
 Buffer.from(JSON.stringify({sub:uid,session_id:sid,iss:project+'/auth/v1',aud:'authenticated',role:'authenticated',exp:Math.floor(now/1000)+1200,...over})).toString('base64url')+'.assinatura-fixture-nao-validada-por-esta-funcao';
const token=make(U,S),tokenB=make(V,T), calls=[];
let authTroca=false, authDenied=false, objectChanged=false;
const prep='bf_os010_portabilidade_privada';
try {
 await db.exec(
  'CREATE SCHEMA auth;CREATE SCHEMA storage;CREATE SCHEMA '+prep+';'+
  'CREATE TABLE auth.users(id uuid primary key,is_anonymous boolean DEFAULT false,banned_until timestamptz,deleted_at timestamptz);'+
  'CREATE TABLE auth.sessions(id uuid primary key,user_id uuid NOT NULL,created_at timestamptz DEFAULT statement_timestamp(),refreshed_at timestamptz,not_after timestamptz);'+
  'CREATE TABLE public.clinicas(id uuid primary key,plano text);'+
  'CREATE TABLE public.membros(clinica_id uuid,user_id uuid,papel text,PRIMARY KEY(clinica_id,user_id));'+
  'CREATE TABLE public.registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean,PRIMARY KEY(clinica_id,colecao,id));'+
  'CREATE TABLE storage.objects(id uuid PRIMARY KEY,bucket_id text,name text,etag text,sha256 text,bytes bigint);'+
  'CREATE TABLE '+prep+'.cortes_vigentes(clinica_id uuid,motivo text,revisao uuid,vigente boolean);'+
  'CREATE TABLE '+prep+'.projecao_exportavel(clinica_id uuid,id text,dados jsonb,fonte text);'+
  'CREATE TABLE '+prep+'.cobertura(clinica_id uuid,chave text,esperado bigint,preparado bigint,revisado boolean,restrito boolean);'+
  'CREATE TABLE '+prep+'.cobertura_arquivos(clinica_id uuid,esperado bigint,preparado bigint,revisado boolean,restrito boolean);'+
  'CREATE TABLE '+prep+'.vinculo_arquivos(clinica_id uuid,ref text,bucket text,caminho text,objeto_id uuid,exportavel boolean);'+
  'CREATE VIEW '+prep+'.manifesto_arquivos AS SELECT v.clinica_id,v.ref,v.bucket,v.caminho,v.objeto_id,o.etag,o.sha256,o.bytes,coalesce(v.exportavel AND o.id IS NOT NULL,false) AS exportavel FROM '+prep+'.vinculo_arquivos v LEFT JOIN storage.objects o ON (o.id,o.bucket_id,o.name)=(v.objeto_id,v.bucket,v.caminho);');
 for(const [clinica,usuario,sessao,marker] of [[A,U,S,'ALFA'],[B,V,T,'BETA']]){
  await db.query('INSERT INTO auth.users(id) VALUES($1)',[usuario]);
  await db.query('INSERT INTO auth.sessions(id,user_id) VALUES($1,$2)',[sessao,usuario]);
  await db.query("INSERT INTO public.clinicas VALUES($1,'agenda')",[clinica]);
  await db.query("INSERT INTO public.membros VALUES($1,$2,'admin')",[clinica,usuario]);
  await db.query("INSERT INTO "+prep+".cortes_vigentes VALUES($1,'bloqueada_por_inadimplencia',$2,true)",[clinica,R]);
  for(const n of COLECOES)await db.query("INSERT INTO public.registros VALUES($1,$2,'mesmo-id',$3,false)",[clinica,n,JSON.stringify({nome:marker,apiKey:'SEGREDO_NAO_EXPORTAR'})]);
  await db.query("INSERT INTO public.registros VALUES($1,'config','cfg',$2,false)",[clinica,JSON.stringify({chave:'SEGREDO_CONFIG'})]);
  for(const fonte of FONTES){
   await db.query("INSERT INTO "+prep+".cobertura VALUES($1,$2,1,1,true,false)",[clinica,fonte]);
   await db.query("INSERT INTO "+prep+".projecao_exportavel VALUES($1,'mesmo-id',$2,$3)",[clinica,JSON.stringify({nome:marker}),fonte]);
  }
 }
 const caminho=A+'/prontuario-ficticio/imagem-sintetica.png', etag='"versao-fixture-a1"';
 await db.query("INSERT INTO storage.objects VALUES($1,'bf-prontuarios',$2,$3,$4,$5)",[I,caminho,etag,hash(bytes),bytes.length]);
 await db.query("INSERT INTO "+prep+".vinculo_arquivos VALUES($1,'anexo-alfa','bf-prontuarios',$2,$3,true)",[A,caminho,I]);
 await db.query("INSERT INTO "+prep+".cobertura_arquivos VALUES($1,1,1,true,false),($2,0,0,true,false)",[A,B]);
 const sql={
  query:(s,p)=>db.query(s,p),
  readSnapshot:fn=>db.transaction(async tx=>{
   await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
   return await fn({query:(s,p)=>{calls.push(['sql',s]);return tx.query(s,p)}});
  })
 };
 const stub=async(url,o)=>{
  assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');
  if(url===project+'/auth/v1/user'){
   assert.equal(o.headers.apikey,pub);calls.push(['auth',o.method]);
   if(authDenied||![token,tokenB].includes(o.headers.authorization))return new Response('{}',{status:401});
   return Response.json({id:authTroca?V:o.headers.authorization===token?U:V,is_anonymous:false});
  }
  assert.equal(url,project+'/storage/v1/object/authenticated/bf-prontuarios/'+caminho);
  assert.equal(o.headers.apikey,priv);assert.equal(o.headers['If-Match'],etag);
  assert.equal(o.headers.authorization,undefined);calls.push(['storage',o.method]);
  return new Response(objectChanged==='conteudo'?Buffer.alloc(bytes.length,7):bytes,{headers:{etag:objectChanged===true?'"versao-fixture-b2"':etag,'content-length':String(bytes.length)}});
 };
 const gate=criarAdaptadoresPortabilidade({supabaseUrl:project,publicKey:pub,storageKey:priv,sql,fetchImpl:stub,clock:()=>now,sessaoMaxSeg:3600,ociosidadeMaxSeg:1800});
 assert.equal(gate.catalogo.length,36);
 const a=gate.forRequest(token);
 assert.equal(await a.consultarAcesso(scope),null);
 assert.equal(await gate.forRequest(make(U,S,{exp:1})).verificarSessao(make(U,S,{exp:1})),null);assert.equal(calls.length,0);
 assert.equal(await gate.forRequest(make(U,S,{iss:'https://outro.supabase.co/auth/v1'})).verificarSessao(make(U,S,{iss:'https://outro.supabase.co/auth/v1'})),null);
 assert.equal(calls.length,0);
 authDenied=true;assert.equal(await a.verificarSessao(token),null);authDenied=false;
 authTroca=true;assert.equal(await a.verificarSessao(token),null);authTroca=false;
 assert.deepEqual(await a.verificarSessao(token),{id:U,sessao:S});
 assert.equal((await a.consultarAcesso(scope)).estado,'bloqueada_por_inadimplencia');
 for(const e of [{...scope,clinica:B},{...scope,usuario:V},{...scope,sessao:T}]){
  assert.equal(await a.consultarAcesso(e),null);await assert.rejects(a.lerSnapshot(e));
 }
 const b=gate.forRequest(tokenB);assert.deepEqual(await b.verificarSessao(tokenB),{id:V,sessao:T});
 assert.equal(await b.consultarAcesso({...scope,usuario:V,sessao:T}),null);
 await db.query("UPDATE auth.sessions SET not_after=statement_timestamp()-interval '1 second' WHERE id=$1",[S]);
 assert.equal(await a.verificarSessao(token),null);
 await db.query('UPDATE auth.sessions SET not_after=NULL WHERE id=$1',[S]);
 await a.verificarSessao(token);await db.query("UPDATE "+prep+".cortes_vigentes SET motivo='suspensao_administrativa' WHERE clinica_id=$1",[A]);
 assert.equal(await a.consultarAcesso(scope),null);await assert.rejects(a.lerSnapshot(scope));
 await db.query("UPDATE "+prep+".cortes_vigentes SET motivo='bloqueada_por_inadimplencia' WHERE clinica_id=$1",[A]);
 await db.query("UPDATE public.membros SET papel='equipe' WHERE clinica_id=$1 AND user_id=$2",[A,U]);
 assert.equal(await a.consultarAcesso(scope),null);
 await db.query("UPDATE public.membros SET papel='admin' WHERE clinica_id=$1 AND user_id=$2",[A,U]);
 const beforeDados=()=>calls.filter(x=>x[0]==='sql'&&x[1].includes('projecao_exportavel')).length;
 let before=beforeDados();
 for(const [set,undo] of [
  ["UPDATE "+prep+".cobertura SET restrito=true WHERE chave='pacientes' AND clinica_id=$1","UPDATE "+prep+".cobertura SET restrito=false WHERE chave='pacientes' AND clinica_id=$1"],
  ["UPDATE "+prep+".cobertura SET preparado=0 WHERE chave='agenda_online' AND clinica_id=$1","UPDATE "+prep+".cobertura SET preparado=1 WHERE chave='agenda_online' AND clinica_id=$1"],
  ["UPDATE "+prep+".cobertura_arquivos SET preparado=0 WHERE clinica_id=$1","UPDATE "+prep+".cobertura_arquivos SET preparado=1 WHERE clinica_id=$1"],
  ["INSERT INTO public.registros VALUES($1,'colecao_nova','extra','{}',false)","DELETE FROM public.registros WHERE colecao='colecao_nova' AND clinica_id=$1"],
  ["UPDATE "+prep+".vinculo_arquivos SET caminho=replace(caminho,'"+A+"','"+B+"') WHERE clinica_id=$1","UPDATE "+prep+".vinculo_arquivos SET caminho=replace(caminho,'"+B+"','"+A+"') WHERE clinica_id=$1"],
 ]){
  await db.query(set,[A]);await assert.rejects(a.lerSnapshot(scope));await db.query(undo,[A]);
 }
 assert.equal(beforeDados(),before);
 await db.query("UPDATE "+prep+".projecao_exportavel SET dados='{\"apiKey\":\"dado-restrito\"}' WHERE fonte='pacientes' AND clinica_id=$1",[A]);
 await assert.rejects(a.lerSnapshot(scope));
 await db.query("UPDATE "+prep+".projecao_exportavel SET dados='{\"nome\":\"ALFA\"}' WHERE fonte='pacientes' AND clinica_id=$1",[A]);
 const snap=await a.lerSnapshot(scope);assert.equal(snap.conjuntos.length,36);assert.equal(snap.totalArquivos,1);
 for(const c of snap.conjuntos){
  const rs=[];for await(const x of c.abrir())rs.push(x);
  assert.deepEqual(rs,[{clinica_id:A,id:'mesmo-id',dados:{nome:'ALFA'},excluido:false}]);
 }
 const ar=snap.arquivos[0];assert.equal(Object.hasOwn(ar,'caminho'),false);
 await assert.rejects(a.lerArquivo(scope,snap,{...ar,ref:'outro'},{maxBytes:ar.bytes}));
 await assert.rejects(a.lerArquivo(scope,{...snap},ar,{maxBytes:ar.bytes}));
 objectChanged=true;await assert.rejects(a.lerArquivo(scope,snap,ar,{maxBytes:ar.bytes}));objectChanged=false;
 objectChanged='conteudo';await assert.rejects(async()=>{for await(const _ of await a.lerArquivo(scope,snap,ar,{maxBytes:ar.bytes})){} });objectChanged=false;
 const raw=[];for await(const b of await a.lerArquivo(scope,snap,ar,{maxBytes:ar.bytes,chunkBytes:12}))raw.push(b);
 assert.ok(raw.every(b=>b.length<=12));assert.equal(hash(Buffer.concat(raw)),ar.sha256);
 await db.query("UPDATE "+prep+".cortes_vigentes SET vigente=false WHERE clinica_id=$1",[A]);
 await assert.rejects(a.lerArquivo(scope,snap,ar,{maxBytes:ar.bytes}));assert.equal(await a.consultarAcesso(scope),null);
 console.log('PASS: Auth GetUser em transporte fictício, Auth/sessão PostgreSQL, tenant, papel e motivo; 36 fontes sintéticas, cobertura/restrições falham antes dos dados, projeção sem credencial, manifesto sem caminho e leitura por versão/digest.');
}finally{await db.close()}
