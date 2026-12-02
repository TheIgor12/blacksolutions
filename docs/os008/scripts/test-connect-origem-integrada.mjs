/** Jornada de homologação: navegador real, base descartável e rede externa fechada. */
import assert from 'node:assert/strict';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {iniciarGatewayQA} from '../fase4/gateway-homologacao.mjs';
import {agendaCandidata} from '../fase4/gerar-agenda-qa.mjs';
import {gerar} from '../catalogo-homologacao/gerar.mjs';

const req=createRequire(join(process.env.CONNECT_QA_DEPS || '/tmp/connectqa','package.json'));
const {chromium}=req('playwright-core');
const mod=req('@sparticuz/chromium'), bin=mod.default||mod;
const {PGlite}=await import(pathToFileURL(req.resolve('@electric-sql/pglite')));
const db=new PGlite();
const agenda=new URL('../../os009/app/a/index.html',import.meta.url);
const legado=agendaCandidata(await readFile(process.env.CONNECT_AGENDA_HTML||agenda,'utf8'));
const carregar=(p)=>readFile(new URL('../'+p,import.meta.url),'utf8');
const pasta=await mkdtemp(join(tmpdir(),'connect-jornada-'));
let b,gateway;
const SQL={
 agenda_publica:['select public.agenda_publica($1) as r',['p_slug']],
 agendar_online_multi:['select public.agendar_online_multi($1,$2,$3,$4::jsonb,$5,$6::date,$7) as r',['p_slug','p_nome','p_telefone','p_servicos','p_profissional','p_data','p_hora']]
};
const vaga=(page)=>page.getByRole('button',{name:'10:00',exact:true});
const data=Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['09:00','17:30']]]));
const config={titulo:'Clínica Fictícia de Teste',diasMax:3,intervalo:30,antecedenciaHoras:0,profissionais:['Profissional QA'],servicos:[{nome:'Avaliação de Demonstração',duracao:30}],horarios:data};
try{
 await db.exec(await carregar('tests/schema-ficticio.sql'));
 await db.exec(await carregar('sql/connect_00_resgate_funcoes_existentes.sql'));
 await db.exec(await carregar('sql/connect_00_guardas_candidato.sql'));
 await db.exec(`create schema auth; create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
 create schema storage;create table storage.objects(bucket_id text,name text);
 create table public.membros(clinica_id uuid,user_id uuid,papel text);alter table public.clinicas add column segmento text;`);
 for(const f of ['fase2/connect_01_perfis_candidato.sql','fase4/connect_04_origem_candidato.sql','fase4/connect_07_piloto_candidato.sql'])await db.exec(await carregar(f));
 gateway=await iniciarGatewayQA({reservar:i=>db.transaction(async tx=>{await tx.exec('set local role service_role');return (await tx.query(
   'select public.connect_reservar_v1($1,$2,$3,$4,$5::jsonb,$6,$7::date,$8) as r',
   [i.p_chave,i.p_slug,i.p_nome,i.p_telefone,JSON.stringify(i.p_servicos),i.p_profissional,i.p_data,i.p_hora])).rows[0].r;})});
 b=await chromium.launch({executablePath:await bin.executablePath(),args:bin.args});
 for(const viewport of [{width:390,height:844},{width:412,height:900},{width:1440,height:900}]){
  const c=randomUUID(), slug='clinica-qa-'+viewport.width, out=join(pasta,slug);
  await db.query("insert into public.clinicas(id,nome,segmento) values ($1,$2,'podologia')",[c,config.titulo]);
  await db.query('insert into public.agenda_online values($1,$2,$3::jsonb,true)',[c,slug,JSON.stringify(config)]);
  await db.query("insert into public.connect_perfis(clinica_id,titulo,cidade,publicado) values ($1,$2,'Jaraguá do Sul',true)",[c,config.titulo]);
  const piloto=async()=> (await db.query('select public.connect_piloto_ativo_v1($1) as ativo',[slug])).rows[0].ativo;
  assert.equal(await piloto(),false);
  const attempt=[];
  const profile={slug,titulo:config.titulo,cidade:'Jaraguá do Sul',uf:'SC',segmento:'podologia',publicado:true,agenda_ativa:true,servicos:[config.servicos[0].nome],profissionais:config.profissionais,horarios:[{dia:1,abre:'09:00',fecha:'17:30'}],capa:'https://blszdbjpxgtloblxlusr.supabase.co/storage/v1/object/public/connect-fotos/'+c+'/capa.webp'};
  assert.equal((await gerar([profile],out,{atribuicaoQA:true})).perfis,1);
  const page=await b.newPage({viewport,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin==='https://connectblackflow.app.br'&&['/p/'+slug+'/', '/em/sc/jaragua-do-sul/podologia/'].includes(u.pathname))
    return r.fulfill({contentType:'text/html; charset=utf-8',body:await readFile(join(out,u.pathname.slice(1),'index.html'),'utf8')});
   if(u.origin==='https://blackflow.app.br'&&u.pathname==='/a/'&&u.searchParams.get('c')===slug)
    return r.fulfill({contentType:'text/html; charset=utf-8',body:legado});
   if(u.host==='cdn.jsdelivr.net' && u.pathname.includes('supabase'))
    return r.fulfill({contentType:'text/javascript',body:"window.supabase={createClient(){return{rpc(n,p){return fetch('/rpc/'+n,{method:'POST',body:JSON.stringify(p)}).then(x=>x.json())}}}};"});
   if(u.origin==='https://blackflow.app.br'&&u.pathname==='/a/connect-reserva-qa'){
    const i=r.request().postDataJSON();
    assert.equal(i.p_slug,slug); assert.equal(r.request().method(),'POST');
    attempt.push(i.p_chave);
    const resposta=await fetch(gateway.url,{method:'POST',headers:{'Content-Type':'application/json',Origin:u.origin},body:JSON.stringify(i)});
    const retorno=await resposta.json();
    if(attempt.length===2&&retorno.data?.ok)return r.fulfill({status:503,body:'Falha simulada depois da confirmação'});
    return r.fulfill({status:resposta.status,json:retorno});
   }
   const name=u.pathname.split('/').pop();
   if(u.origin==='https://blackflow.app.br'&&u.pathname.startsWith('/rpc/')&&Object.hasOwn(SQL,name)){
    const [sql,keys]=SQL[name], input=r.request().postDataJSON();
    if(input.p_slug!==slug)return r.abort();
    try{
     const result=await db.transaction(async(tx)=>{await tx.exec('set local role anon');return (await tx.query(sql,keys.map(k=>k==='p_servicos'?JSON.stringify(input[k]):input[k]))).rows[0].r;});
     return r.fulfill({json:{data:result,error:null}});
    }catch(e){return r.fulfill({json:{data:null,error:{code:e.code,message:e.message}}});}
   }
   return r.abort(); // Nem os arquivos públicos são consultados fora do teste.
  });
  await page.goto('https://connectblackflow.app.br/em/sc/jaragua-do-sul/podologia/');
  assert.equal(await page.getByRole('link',{name:'Ver horários: '+config.titulo}).getAttribute('href'),'https://blackflow.app.br/a/?c='+slug+'&via=connect');
  await page.getByRole('link',{name:config.titulo,exact:true}).click();
  assert.equal(page.url(),'https://connectblackflow.app.br/p/'+slug+'/');
  await page.getByRole('link',{name:'Ver horários na agenda oficial do BlackFlow'}).click();
  const urlAgenda='https://blackflow.app.br/a/?c='+slug+'&via=connect';
  assert.equal(page.url(),urlAgenda);
  const selecionar=async()=>{
   const servico=page.getByRole('button',{name:/Avaliação de Demonstração/});
   if(!(await servico.getAttribute('class')).split(/\s+/).includes('on')) await servico.click();
   await page.locator('.dia').nth(1).click();
  };
  await selecionar();
  await vaga(page).click();
  await page.locator('#fNome').fill('Visitante Fictício QA');
  await page.locator('#fTel').fill('47900000001');
  await page.getByRole('button',{name:'Confirmar agendamento'}).click();
  await page.getByText('Agenda indisponível no momento.',{exact:true}).waitFor();
  assert.equal((await db.query('select id from registros where clinica_id=$1',[c])).rows.length,0);
  await db.query('insert into bf_connect_interno.pilotos values($1,true)',[c]);
  assert.equal(await piloto(),true);
  await page.getByRole('button',{name:'Confirmar agendamento'}).click();
  await page.getByText('Não consegui confirmar a resposta. Tente novamente sem alterar os dados.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Confirmar agendamento'}).click();
  await page.getByText('Agendamento confirmado!',{exact:true}).waitFor();
  assert.equal(attempt.length,3); assert.equal(new Set(attempt).size,1);
  const slots=(await db.query("select r.id,r.dados->>'hora' as hora,o.origem from registros r join connect_origem o on o.clinica_id=r.clinica_id and o.agendamento=r.id where r.clinica_id=$1 and r.colecao='agendamentos'",[c])).rows;
  assert.equal(slots.length,1); assert.equal(slots[0].hora,'10:00'); assert.equal(slots[0].origem,'connect');
  await page.reload();await selecionar();
  assert.equal(await vaga(page).isVisible(),false,'A vaga ocupada ainda aparece para o próximo visitante');
  assert.doesNotMatch(await page.locator('body').innerText(),/Visitante Fictício QA|47900000001/);
  // Modela a recepção cancelando o registro da mesma agenda; não é um botão público de autoatendimento.
  const cancelado=await db.query("update registros set dados=jsonb_set(dados,'{status}','\"Desmarcado\"'::jsonb) where clinica_id=$1 and colecao='agendamentos' and id=$2 returning id",[c,slots[0].id]);
  assert.equal(cancelado.rows.length,1);
  await page.reload();await selecionar();
  assert.equal(await vaga(page).isEnabled(),true,'Após o cancelamento, a vaga precisa voltar');
  await db.query('update bf_connect_interno.pilotos set ativo=false where clinica_id=$1',[c]);
  assert.equal(await piloto(),false);
  await page.goto(urlAgenda.replace('&via=connect',''));
  await selecionar();await vaga(page).click();await page.locator('#fNome').fill('Visitante Legado QA');
  await page.locator('#fTel').fill('47900000002');await page.getByRole('button',{name:'Confirmar agendamento'}).click();
  await page.getByText('Agendamento confirmado!',{exact:true}).waitFor();
  assert.deepEqual((await db.query('select origem from connect_origem where clinica_id=$1 order by origem',[c])).rows,[{origem:'connect'},{origem:'link'}]);
  assert.deepEqual(errors,[]);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Rolagem horizontal inesperada');
  await page.close();
  console.log(viewport.width+' px: piloto fechado sem gravação; ativação → reserva Connect; perda de resposta + repetição com mesma chave sem duplicar; cancelamento devolve vaga; desativação mantém link legado.');
 }
 console.log('Limites: Chromium em três larguras, base local fictícia, origem conferida no banco; gateway HTTP em loopback, sem publicar; sem envio de mensagens. Nenhuma alteração em produção.');
}finally{if(b)await b.close();if(gateway)await gateway.fechar();await db.close();await rm(pasta,{recursive:true,force:true});}
