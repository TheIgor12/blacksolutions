import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE));
const db=new PGlite();
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002';
const UA='20000000-0000-4000-8000-000000000001',UB='20000000-0000-4000-8000-000000000002';
const QA={titulo:'Estúdio QA',cidade:'Jaraguá do Sul',bairro:'Centro',descricao:'Avaliação fictícia',foto_capa:A+'/capa.webp',publicado:true};
const cfg={servicos:[{nome:'Avaliação podológica',interno:'QA_PRIVADO',preco:100}],profissionais:['Profissional QA'],horarios:{1:[['09:00','17:00']]},interno:'NAO_EXPOR'};
const q=(s,p=[])=>db.query(s,p);
const como=async(usuario)=>{await q("select set_config('request.jwt.claim.sub',$1,false)",[usuario]);};
const editar=async(p,d)=>(await q('select public.connect_editar_perfil_v1($1,$2::jsonb) as r',[p,JSON.stringify(d)])).rows[0].r;
const buscar=async(c=null,t=null,l=40)=>(await q("select public.connect_vitrine_exportar_v1($1,'podologia',$2,$3) as r",[c,t,l])).rows[0].r;
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema auth;create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.clinicas(id uuid primary key, segmento text, ativa boolean default true);
 create table public.membros(clinica_id uuid,user_id uuid,papel text);
 create table public.agenda_online(clinica_id uuid primary key,slug text unique,ativo boolean,config jsonb);
 create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated;
 grant select,insert,delete on storage.objects to authenticated;
 create function public.clinica_liberada(c uuid) returns boolean language sql stable as $$select coalesce((select ativa from public.clinicas where id=c),false)$$;
 `);
 const mig=readFileSync(new URL('./connect_01_perfis_candidato.sql',import.meta.url),'utf8');
 await db.exec(mig);await db.exec(mig);
 const migracaoFotos=readFileSync(new URL('./connect_02_fotos_candidato.sql',import.meta.url),'utf8');
 await db.exec(migracaoFotos);await db.exec(migracaoFotos);
 for (const [c,u,slug] of [[A,UA,'perfil-qa'],[B,UB,'perfil-dois']]){
   await q("insert into public.clinicas values ($1,'podologia',true)",[c]);
   await q("insert into public.membros values ($1,$2,'admin')",[c,u]);
   await q("insert into public.agenda_online values ($1,$2,true,$3::jsonb)",[c,slug,JSON.stringify(cfg)]);
   await q("insert into storage.objects values ('connect-fotos',$1)",[c+'/capa.webp']);
 }
 const perms=(await q(`select
  has_table_privilege('anon','public.connect_perfis','select') as anon_tabela,
  has_table_privilege('authenticated','public.connect_perfis','insert') as auth_bruto,
  has_function_privilege('anon','public.connect_editar_perfil_v1(uuid,jsonb)','execute') as anon_muda,
  has_function_privilege('anon','public.connect_vitrine_exportar_v1(text,text,text,integer)','execute') as anon_busca,
  has_function_privilege('service_role','public.connect_vitrine_exportar_v1(text,text,text,integer)','execute') as servidor_busca`)).rows[0];
 assert.deepEqual(perms,{anon_tabela:false,auth_bruto:false,anon_muda:false,anon_busca:false,servidor_busca:true});
 await como(UA);
 await q('set role authenticated');
 await q("insert into storage.objects values ('connect-fotos',$1)",[A+'/comercial.jpg']);
 await assert.rejects(q("insert into storage.objects values ('connect-fotos',$1)",[B+'/outra.jpg']),/row-level security/);
 await assert.rejects(q("insert into storage.objects values ('fotos-clinicas',$1)",[A+'/comercial.jpg']),/row-level security/);
 assert.deepEqual((await q("select name from storage.objects where name=$1",[B+'/capa.webp'])).rows,[]);
 await q('reset role');
 const perfil=await editar(A,QA);assert.equal(perfil.publicado,true);assert.equal(Object.hasOwn(perfil,'clinica_id'),false);
 await assert.rejects(editar(B,QA),/administrador/);
 await assert.rejects(q('select public.connect_ler_perfil_v1($1)',[B]),/administrador/);
 await assert.rejects(editar(A,{...QA,cpf:'QA_PRIVADO'}),/dados comerciais/);
 await assert.rejects(editar(A,{...QA,foto_capa:B+'/capa.webp'}),/imagem comercial/);
 const vitrine=await buscar('Jaragua do Sul','avaliacao',100);
 assert.equal(vitrine.length,1);assert.deepEqual(vitrine,await buscar('Jaraguá do Sul','avaliação',100));
 assert.equal(vitrine[0].slug,'perfil-qa');assert.deepEqual(vitrine[0].servicos,['Avaliação podológica']);
 assert.doesNotMatch(JSON.stringify(vitrine),/QA_PRIVADO|NAO_EXPOR|clinica_id/);
 await q('update public.agenda_online set ativo=false where clinica_id=$1',[A]);
 assert.deepEqual(await buscar(),[]);
 await assert.rejects(editar(A,QA),/Ative a agenda/);
 await q('update public.agenda_online set ativo=true where clinica_id=$1',[A]);
 await editar(A,{...QA,publicado:false});assert.deepEqual(await buscar(),[]);
 console.log('Vitrine isolada: duas clínicas, controle de administrador, campos clínicos excluídos, foto comercial, acentos e despublicação verificados.');
}finally{await db.close();}
