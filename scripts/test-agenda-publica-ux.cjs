const fs=require('node:fs');
const http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.BF_PLAYWRIGHT||'/opt/npm-tools/node_modules/playwright');
const html=fs.readFileSync(new URL('../a/index.html','file://'+__filename),'utf8');
const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)});
const dados=(antecedenciaHoras=0,ajustes=false)=>{
 const config={titulo:'Clínica de ensaio',whatsapp:'47999990000',horarios:Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['09:00','18:00']]])),
  intervalo:30,antecedenciaHoras,diasMax:6,mostrarPreco:true,servicos:[{nome:'Atendimento QA',duracao:30,preco:80},{nome:'Retorno QA',duracao:45,preco:55}]};
 if(ajustes){config.profissionais=['Equipe A','Equipe B'];config.escolherProfissional=true;
  config.ajustes={'Equipe A':{'Atendimento QA':{preco:150,duracao:30}},'Equipe B':{'Atendimento QA':{preco:140,duracao:30}}}}
 return {clinica:'Clínica de ensaio',endereco:'Rua fictícia, 6',hoje:'2098-05-04',agora:'16:00',ocupados:[],config};
};
const stub=(dados,modo)=>`window.qaCalls=[];window.supabase={createClient:()=>({rpc:async(n,p)=>{
 const modo=${JSON.stringify(modo)},dados=${JSON.stringify(dados)};
 qaCalls.push([n,p]);
 if(n==='agenda_publica'){
   if(modo==='carga'&&qaCalls.length===1)throw Error('sem rede');
   return {data:dados,error:null,status:200};
 }
 if(n==='agendar_online_multi'){
   if(modo==='parcial'||modo==='parcial-incerto')return {error:{code:'PGRST202',message:'Could not find the function public.agendar_online_multi in the schema cache'},status:404};
   if(modo==='perdida')throw Error('conexão caiu');
   if(modo==='retorno0')return {status:0,error:{message:'TypeError: failed to fetch'}};
   if(modo==='malformado')return {data:{},error:null,status:200};
   if(modo==='recusado'&&qaCalls.filter(x=>x[0]==='agendar_online_multi').length===1)return {error:{code:'P0001',message:'Horário ficou indisponível.'},status:400};
   await new Promise(r=>setTimeout(r,200));
   return {status:200,error:null,data:{clinica:dados.clinica,endereco:dados.endereco,whatsapp:dados.config.whatsapp,
     itens:p.p_servicos.map((x,i)=>({servico:x.servico,hora:i?'09:30':p.p_hora}))}};
 }
 if(n==='agendar_online'){
   if(p.p_servico==='Retorno QA'){
    if(modo==='parcial-incerto')throw Error('rede interrompida após envio');
    return {error:{code:'P0001',message:'Horário ficou indisponível.'},status:400};
   }
   return {status:200,error:null,data:{clinica:dados.clinica,endereco:dados.endereco,whatsapp:dados.config.whatsapp}};
 }
}})};`;
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.BF_CHROMIUM,args:['--no-sandbox']});
 async function rodar(nome,fixture,modo,fn){
  const p=await browser.newPage({viewport:{width:390,height:820},hasTouch:true,serviceWorkers:'block'});p.setDefaultTimeout(4500);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{
   await p.route('**/*',r=>{const url=r.request().url();if(url.startsWith(origin+'/'))return r.continue();if(url.includes('supabase-js@'))return r.fulfill({contentType:'application/javascript',body:stub(fixture,modo)});return r.abort()});
   await p.goto(origin+'/a/?c=clinica-de-ensaio');await fn(p);
   assert.deepEqual(errors,[]);console.log('PASS',nome);
  }finally{await p.close()}
 }
 const servico=p=>p.getByRole('button',{name:/Atendimento QA/}).click();
 const horario=(p,i,h)=>p.locator('.dia').nth(i).click().then(()=>p.getByRole('button',{name:h,exact:true}).click());
 const pedido=async(p,duplo=false)=>{await servico(p);if(duplo)await p.getByRole('button',{name:/Retorno QA/}).click();await horario(p,1,'09:00');
  await p.getByLabel('Nome completo').fill('Pessoa fictícia');await p.getByLabel('WhatsApp com DDD').fill('47900000000');
  assert.equal(await p.getByLabel('WhatsApp com DDD').inputValue(),'(47) 90000-0000');};
 const enviar=p=>p.getByRole('button',{name:'Confirmar agendamento'}).click();
 const chamadas=p=>p.evaluate(()=>qaCalls.map(x=>x[0]));
 const ics=async p=>decodeURIComponent(await p.getByRole('link',{name:/Salvar na agenda|Salvar somente/}).getAttribute('href'));
 for(const [horas,dia] of [[24,1],[72,3]])await rodar('limite '+horas+' horas',dados(horas),'ok',async p=>{
  await servico(p);assert.equal(await p.locator('.dia').nth(dia-1).isDisabled(),true);
  await p.locator('.dia').nth(dia).click();
  assert.equal(await p.getByRole('button',{name:'15:30',exact:true}).count(),0);assert.equal(await p.getByRole('button',{name:'16:00',exact:true}).count(),0);
  assert.equal(await p.getByRole('button',{name:'16:30',exact:true}).count(),1);
  assert.deepEqual(await chamadas(p),['agenda_publica']);
 });
 const padrao=dados();delete padrao.config.antecedenciaHoras;
 await rodar('antecedência padrão do servidor sem configuração',padrao,'ok',async p=>{
  await servico(p);assert.equal(await p.locator('.dia').first().isDisabled(),true);
  assert.equal(await p.locator('.dia').nth(1).isDisabled(),false);
 });
 const virada=dados(10);virada.hoje='2098-12-31';virada.agora='23:45';virada.config.horarios[3]=[['08:00','18:00']];
 await rodar('virada do ano: antecedência menor que 24h',virada,'ok',async p=>{
  await servico(p);await p.locator('.dia').nth(1).click();assert.equal(await p.getByRole('button',{name:'09:30',exact:true}).count(),0);
  assert.equal(await p.getByRole('button',{name:'10:00',exact:true}).count(),1);
 });
 await rodar('preço variável sem escolher profissional',dados(0,true),'ok',async p=>{
  await servico(p);await horario(p,1,'09:00');
  const resumo=p.locator('.res').last();
  assert.match(await resumo.innerText(),/Com quem estiver livre[\s\S]*Valor a confirmar/);
  assert.doesNotMatch(await resumo.innerText(),/R\$\s80,00/);
  await p.getByRole('button',{name:/Equipe A/}).click();await p.getByRole('button',{name:'09:00',exact:true}).click();
  assert.match(await resumo.innerText(),/Com Equipe A[\s\S]*R\$\s150,00/);
 });
 const oculto=dados(0,true);oculto.config.mostrarPreco=false;
 await rodar('valor oculto pela clínica',oculto,'ok',async p=>{
  await servico(p);await horario(p,1,'09:00');assert.doesNotMatch(await p.locator('#app').innerText(),/R\$|Valor a confirmar/);
 });
 await rodar('reserva integral e bloqueio de clique repetido',dados(),'ok',async p=>{
  await pedido(p,true);await p.evaluate(()=>{confirmar();confirmar()});
  await p.getByText('Agendamento confirmado!',{exact:true}).waitFor();assert.match(await ics(p),/DURATION:PT75M/);
  assert.deepEqual(await chamadas(p),['agenda_publica','agendar_online_multi']);
  assert.equal(await p.evaluate(()=>qaCalls[1][1].p_profissional),'');
 });
 for(const modo of ['parcial','parcial-incerto'])await rodar(modo+' e ICS apenas dos confirmados',dados(),modo,async p=>{
  await pedido(p,true);await enviar(p);await p.getByText('Agendamento parcialmente confirmado',{exact:true}).waitFor();
  assert.equal(await p.getByText('Agendamento confirmado!',{exact:true}).count(),0);
  assert.match(await ics(p),/DURATION:PT30M/);assert.doesNotMatch(await ics(p),/Retorno QA|PT75M/);
  assert.equal(await p.getByRole('button',{name:'Confirmar agendamento'}).count(),0);
  assert.deepEqual(await chamadas(p),['agenda_publica','agendar_online_multi','agendar_online','agendar_online']);
  if(modo==='parcial-incerto')await p.getByText(/Não tente agendar novamente agora/).waitFor();
 });
 for(const modo of ['perdida','retorno0','malformado'])await rodar(modo+' sem reenvio nem confirmação falsa',dados(),modo,async p=>{
  await pedido(p);await enviar(p);await p.getByText(/Não foi possível confirmar o resultado/).waitFor();
  assert.equal(await p.getByRole('button',{name:'Confirmar agendamento'}).count(),0);
  assert.equal(await p.getByRole('link',{name:/Salvar na agenda/}).count(),0);
  await p.evaluate(()=>confirmar());assert.deepEqual(await chamadas(p),['agenda_publica','agendar_online_multi']);
 });
 await rodar('recusa explícita mantém formulário sem confirmar e permite retentar',dados(),'recusado',async p=>{
  await pedido(p);await enviar(p);await p.getByRole('alert').filter({hasText:/Horário ficou indisponível/}).waitFor();
  assert.equal(await p.getByLabel('Nome completo').inputValue(),'Pessoa fictícia');
  assert.deepEqual(await chamadas(p),['agenda_publica','agendar_online_multi','agenda_publica']);
  await enviar(p);await p.getByText('Agendamento confirmado!',{exact:true}).waitFor();
 });
 await rodar('a leitura inicial pode ser repetida com segurança',dados(),'carga',async p=>{
  await p.getByText('Não foi possível abrir a agenda',{exact:true}).waitFor();
  await p.getByRole('button',{name:'Tentar de novo'}).click();
  await p.getByRole('button',{name:/Atendimento QA/}).waitFor();
  assert.deepEqual(await chamadas(p),['agenda_publica','agenda_publica']);
 });
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
