import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.BF_PGLITE||'@electric-sql/pglite');
const load=name=>readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
const db=new PGlite();
try{
 await db.exec(`
  create role anon;
  create role authenticated;
  create table public.clinicas(id uuid primary key, nome text, segmento text, ativa boolean);
  create table public.agenda_online(clinica_id uuid primary key, slug text not null unique, ativo boolean, config jsonb, atualizado_em timestamptz);
  create function public.clinica_liberada(c uuid) returns boolean stable language sql set search_path='' as $$ select ativa from public.clinicas c1 where c1.id=c $$;
  create function public.criar_clinica(text,text,text,text,jsonb,text) returns uuid language sql as $$select null::uuid$$;
 `);
 await db.exec(load('20261203144159_bf_connect_cadastro_e_agenda_automatica.sql'));
 await db.exec(load('20261204023600_bf_connect_diretorio_v2.sql'));
 const ad=(i)=>i.toString().padStart(12,'0');
 const lista=[
  {nome:'Com agenda',ativo:true,liberada:true,perfil:true,servicos:[{nome:' Podoprofilaxia ',preco:100},{nome:'Podoprofilaxia',preco:200},{nome:35},{nome:'Linha\nquebrada'},{nome:'x'.repeat(161)}],combos:[{nome:'Combo público',itens:[{servico:'Item da composição',valor:80}]}]},
  {nome:'Sem agenda',ativo:false,liberada:true,perfil:true,servicos:[{nome:'Privado sem agenda'}]},
  {nome:'Não liberada',ativo:true,liberada:false,perfil:true,servicos:[{nome:'Privado não liberado'}]},
  {nome:'Sem perfil',ativo:true,liberada:true,perfil:false,servicos:[{nome:'Privado sem perfil'}]},
  {nome:'Configuração vazia',ativo:true,liberada:true,perfil:true,servicos:{nome:'Não é uma lista'},combos:'inválido'}
 ];
 for(const [n,l] of lista.entries()){
  const id='10000000-0000-4000-8000-'+ad(n+1);
  await db.query("insert into public.clinicas values ($1,$2,'podologia',$3)",[id,l.nome,l.liberada]);
  await db.query('insert into public.agenda_online values ($1,$2,$3,$4,now())',[id,'agenda-'+n,l.ativo,{titulo:l.nome,servicos:l.servicos,combos:l.combos,horarios:{1:[['09:00','17:00']]},whatsapp:'não retorna',profissionais:['não retorna']}]);
  if(l.perfil)await db.query("insert into public.bf_connect_perfis values ($1,'Jaraguá do Sul','SC','Endereço fictício','podologia')",[id]);
 }
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  const v2=(await db.query('select * from public.bf_connect_diretorio_v2()')).rows;
  const v1=(await db.query('select * from public.bf_connect_diretorio()')).rows;
  assert.deepEqual(v2.map(x=>x.nome),['Com agenda','Configuração vazia']);
  assert.deepEqual(v2[0].servicos,['Combo público','Podoprofilaxia']);
  assert.deepEqual(v2[1].servicos,[]);
  assert.deepEqual(v2.map(({servicos,...legacy})=>legacy),v1);
  assert.deepEqual(Object.keys(v2[0]),['nome','cidade','uf','endereco','segmento','agenda','disponivel','servicos']);
  await assert.rejects(db.query('select config from public.agenda_online'),/permission denied/);
  await db.exec('reset role');
 }
 console.log('Diretório v2: somente nomes de menu público; v1 preservado; anon e authenticated sem leitura direta; agendas inativas e perfis não publicados excluídos.');
}finally{await db.close()}
