import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const req=createRequire('/opt/npm-tools/node_modules/');
const {chromium}=req('playwright');
const {Client}=await import(process.env.PG_MODULE || 'pg');
const u=new URL(process.env.CONNECT_QA_URL || 'postgresql://localhost/connect_qa_descartavel');
assert.equal(u.protocol,'postgresql:');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(u.hostname));
assert.match(u.pathname,/^\/connect_qa_[a-z0-9_]+$/);
assert.equal(u.search,'');
const a=new Client({connectionString:u.href}),anon=new Client({connectionString:u.href});
const html=readFileSync(new URL('../baseline/a/index.html',import.meta.url),'utf8');
const sql={
 agenda_publica:['select public.agenda_publica($1) as r',['p_slug']],
 agendar_online_multi:['select public.agendar_online_multi($1,$2,$3,$4::jsonb,$5,$6::date,$7) as r',['p_slug','p_nome','p_telefone','p_servicos','p_profissional','p_data','p_hora']]
};
const cfg={
 titulo:'Clínica QA sem pacientes',diasMax:2,antecedenciaHoras:0,intervalo:30,
 servicos:[{nome:'Serviço QA A',duracao:30,preco:40},{nome:'Serviço QA B',duracao:45,preco:50}],
 profissionais:['Profissional Fictício'],
 horarios:Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['09:00','17:30']]]))
};
let b;
try{
 await Promise.all([a.connect(),anon.connect()]);
 assert.equal((await a.query("select to_regprocedure('public.connect_reservar_v1(uuid,text,text,text,jsonb,text,date,text)') is not null as existe")).rows[0].existe,true);
 await anon.query('set role anon');
 b=await chromium.launch();
 for(const [mode,viewport] of Object.entries({desktop:{width:1280,height:800},movel:{width:390,height:844}})){
  const clinic=randomUUID(), slug='qa-link-'+mode;
  await a.query('insert into public.clinicas values ($1,$2)',[clinic,cfg.titulo]);
  await a.query('insert into public.agenda_online values ($1,$2,$3::jsonb,true)',[clinic,slug,JSON.stringify(cfg)]);
  const page=await b.newPage({viewport});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Nenhuma rota fala com Supabase remoto; esta interface faz queries só no Postgres local.
  await page.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.host==='blackflow-qa.invalid'&&url.pathname==='/a/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
   if(url.host==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:
      "window.supabase={createClient(){return{rpc(n,p){return fetch('/rpc/'+n,{method:'POST',body:JSON.stringify(p)}).then(x=>x.json())}}}};"});
   if(url.host==='blackflow-qa.invalid'&&url.pathname.startsWith('/rpc/')){
    const f=url.pathname.split('/').pop(), body=r.request().postDataJSON();
    if(!Object.hasOwn(sql,f)||body.p_slug!==slug)return r.abort();
    const [q,args]=sql[f];
    const vals=args.map(k=>k==='p_servicos'?JSON.stringify(body[k]):body[k]);
    try{return r.fulfill({json:{data:(await anon.query(q,vals)).rows[0].r,error:null}})}
    catch(e){return r.fulfill({json:{data:null,error:{code:e.code,message:e.message}}})}
   }
   return r.abort();
  });
  const target='https://blackflow-qa.invalid/a/?c='+slug;
  await page.goto(target);
  await page.getByRole('button',{name:/Serviço QA A/}).click();
  await page.getByRole('button',{name:/Serviço QA B/}).click();
  await page.locator('.dia').nth(1).click();
  await page.getByRole('button',{name:'10:00',exact:true}).click();
  await page.locator('#fNome').fill('Visitante Fictício QA');
  await page.locator('#fTel').fill('47900000001');
  await page.getByRole('button',{name:'Confirmar agendamento'}).click();
  await page.getByText('Agendamento confirmado!',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  const slots=(await a.query("select dados->>'hora' as h from public.registros where clinica_id=$1 order by h",[clinic])).rows;
  assert.deepEqual(slots,[{h:'10:00'},{h:'10:30'}]);
  await page.close();
 }
 console.log('Link antigo /a/: navegou e gravou dois serviços na mesma agenda em viewport desktop e móvel. API e banco isolados.');
}finally{
 if(b)await b.close();
 await Promise.allSettled([a.end(),anon.end()]);
}
