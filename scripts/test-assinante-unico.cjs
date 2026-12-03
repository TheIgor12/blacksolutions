const {chromium}=require(process.env.BF_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..');
const srv=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');let name=path.resolve(root,'.'+u.pathname);
 if(!name.startsWith(root+path.sep)&&name!==root){res.writeHead(403).end();return;}
 try{if(fs.statSync(name).isDirectory())name=path.join(name,'index.html');
 const ext=path.extname(name), mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
 res.writeHead(200,{'Content-Type':(mime[ext]||'application/octet-stream')+(mime[ext]?'; charset=utf-8':'')});res.end(fs.readFileSync(name));}
 catch{res.writeHead(404).end();}
});
const setup=async (p,x)=>p.evaluate(x=>{
 const values={agenda:{nome:'Agenda',valor:29.9},completo:{nome:'Completo',valor:79.9},
  biomedicina:{nome:'Biomedicina',valor:104.90},odontologia:{nome:'Odontologia',valor:114.90},
  barbearia:{nome:'Barbearia',valor:34.90},podologia:{nome:'Podologia',valor:79.90}};
 S=defaultState();S.config.clinica='Teste';S.config.segmento=x.cache||x.segment;
 NV.ativa=true;NV.clinicaId='00000000-0000-4000-8000-000000000001';NV.segmento=x.segment;
 NV.sessao={user:{id:'00000000-0000-4000-8000-000000000002',email:'fixture@example.test'}};
 NV.papel=x.role||'admin';NV.plano=x.plano||'teste';NV.nomeClinica='Teste';NV.validoAte='2026-12-31';
 UI.view='inicio';UI.auth=x.block?{modo:'bloqueado',motivo:x.block}:null;
 window.auditCalls=[];
 NV.sb={rpc:async()=>({data:null,error:null}),functions:{invoke:async (name,{body})=>{
  window.auditCalls.push({name,body:structuredClone(body)});
  if(body.acao==='estado')return {data:{ok:true,configurado:x.configurado??true,checkoutHabilitado:x.lista?true:x.cap,
    formas:x.lista,planos:values,assinatura:x.ativa?{status:"PAGA",plano:"agenda",valor:29.9,forma:"cartao"}:null},error:null};
  if(body.acao==='pix')return {data:{copia_e_cola:'PIX FICTICIO SEM VALOR',valor:values[body.plano]?.valor,imagem:x.qrClinico?'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yDuoAAAAASUVORK5CYII=':null},error:null};
  if(body.acao==='cartao')return new Promise(done=>{window.auditResolve=()=>done({data:{erro:'erro fictício'},error:null})});
  return {data:{pago:false},error:null};
 }}};
 ASSINATURA={contato:'https://www.asaas.com/000/c/nao-usar',link_pix:'https://www.asaas.com/000/c/nao-usar',
  planos:{completo:{link:'https://www.asaas.com/000/c/nao-usar'}},
  promocao:{ativa:true,ate:'2099-12-31',link:'https://www.asaas.com/000/c/nao-usar'}};
 render();
},x);
(async()=>{let b;try{
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+srv.address().port;
 b=await chromium.launch({headless:true,executablePath:process.env.BF_CHROMIUM,args:['--no-sandbox']});
 for(const [width,entry] of [[390,'/app/'],[1440,'/']]){
  const p=await b.newPage({viewport:{width,height:920},hasTouch:width===390,serviceWorkers:'block'});
  const errs=[];p.on('pageerror',e=>errs.push(String(e)));
  const ext=[];p.on('request',r=>{if(/asaas\.com/.test(r.url()))ext.push(r.url());});
  await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  async function reset(x){await p.goto(url+entry+'?assinante=1&ramo=biomedicina');await setup(p,x);}
  const wait=()=>p.waitForFunction(()=>window.auditCalls.some(x=>x.body.acao==='estado')&&!bfAssEstado().carregando);
  const linkAgenda=entry+'?assinante=1&plano=agenda';
  const abrirComo=async x=>{
   await p.goto(url+linkAgenda);
   await setup(p,x);
   await p.evaluate(async()=>{
    window.carregarCache=async()=>{};
    window.puxar=async()=>{};
    window.iniciarSync=()=>{};
    DB.get=async()=>null; DB.set=async()=>{};
    await abrirClinica();
   });
  };
  for(const seg of ['podologia','estetica','beleza','barbearia']){
   await abrirComo({segment:seg});await wait();
   assert.equal(await p.evaluate(()=>UI.view),'assinante');
   assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'agenda');
   assert.equal(await p.evaluate(()=>NV.plano),'teste');
   assert.match(await p.locator('.bfa-tela').innerText(),/29,90/);
   assert.equal(await p.evaluate(()=>auditCalls.some(x=>['pix','cartao'].includes(x.body.acao))),false);
  }
  await abrirComo({segment:'odontologia',lista:['cartao']});await wait();
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'odontologia');
  await abrirComo({segment:'podologia',plano:'completo'});await wait();
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'podologia');
  await p.goto(url+linkAgenda);await setup(p,{segment:'podologia',plano:'agenda',ativa:true});
  if(width===390)await p.getByRole('button',{name:'Menu',exact:true}).first().click();
  await p.getByRole('button',{name:'Assinante',exact:true}).first().evaluate(el=>el.click());
  await wait();assert.equal(await p.evaluate(()=>UI.view),'assinante');
  assert.match(await p.locator('.bfa-tela').innerText(),/29,90/);
  assert.match(await p.locator('.bfa-tela').innerText(),/Assinatura ativa/);
  await p.evaluate(()=>go('financeiro'));assert.equal(await p.evaluate(()=>UI.view),'agenda');
  await p.evaluate(()=>modalLiberar('plano'));await wait();
  assert.equal(await p.evaluate(()=>UI.view),'assinante');
  assert.ok(await p.getByText('Nenhuma cobrança de troca foi iniciada',{exact:false}).count()||
           await p.getByText('nenhuma cobrança de troca foi iniciada',{exact:false}).count());
  assert.equal(await p.locator('#bfAssBt').count(),0);
  await p.getByRole('button',{name:'Voltar ao Só Agenda'}).click();
  assert.equal(await p.evaluate(()=>bfCobrancaUpgradeAgenda()),false);
  await p.goto(url+linkAgenda);await setup(p,{segment:'podologia',plano:'agenda',role:'usuario'});
  await p.evaluate(()=>go('assinante'));
  assert.notEqual(await p.evaluate(()=>UI.view),'assinante');
  await p.goto(url+linkAgenda);await setup(p,{segment:'podologia',plano:'agenda',block:'vencido'});
  await p.getByRole('button',{name:'Abrir Assinante',exact:true}).click();await wait();
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'agenda');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const oferta=await p.request.get(url+'/sobre/');
  assert.match(await oferta.text(),/href="https:\/\/blackflow.app.br\/\?assinante=1&amp;plano=agenda"/);
  console.log(entry,width,'Só Agenda: link do site, seleção após entrar, acesso vigente e vencido, consulta sem cobrança e travas OK.');
  await reset({segment:'biomedicina',block:'teste',cache:'barbearia'});
  await p.getByRole('button',{name:'Abrir Assinante',exact:true}).click();await wait();
  assert.equal(await p.evaluate(()=>UI.auth.modo),'bloqueado');
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'biomedicina');
  assert.ok(await p.getByText('O pagamento não está disponível nesta conta agora.',{exact:false}).isVisible());
  assert.equal(await p.locator('#bfCcNum').count(),0);
  assert.equal(await p.locator('#bfAssBt').count(),0);
  await p.getByRole('button',{name:'Voltar ao aviso de acesso'}).click();
  assert.equal(await p.evaluate(()=>UI.auth.modo),'bloqueado');
  assert.equal(await p.locator('.bfa-tela').count(),0);
  await reset({segment:'odontologia',block:'vencido',cache:'biomedicina',lista:['cartao']});
  await p.evaluate(()=>bfCobrancaAbrir('completo'));await wait();
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'odontologia');
  assert.equal(await p.locator('.bfa-forma').count(),1);
  assert.match(await p.locator('.bfa-forma').innerText(),/Cartão/);
  for(const [key,value] of [['Num','4111111111111111'],['Nome','Fictício Ensaio'],['Val','1229'],['Cvv','123'],['Doc','11111111111'],['Cep','11111111'],['NumEnd','1']]){
   await p.locator('#bfCc'+key).fill(value);
  }
  await p.locator('#bfAssBt').click();
  await p.waitForFunction(()=>window.auditCalls.some(x=>x.body.acao==='cartao'));
  assert.equal(await p.evaluate(()=>auditCalls.find(x=>x.body.acao==='cartao').body.plano),'odontologia');
  assert.equal(await p.locator('#bfCcNum').inputValue(),'');
  assert.equal(await p.locator('#bfCcCvv').inputValue(),'');
  await p.evaluate(()=>window.auditResolve());
  await reset({segment:'biomedicina',lista:['cartao']});
  await p.evaluate(()=>modalLiberar('plano'));await wait();
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'biomedicina');
  assert.equal(await p.evaluate(()=>UI.view),'assinante');
  assert.equal(await p.locator('#modalRoot .bfa').count(),0);
  assert.equal(await p.locator('.bfa-forma').count(),1);
  const config=await p.evaluate(()=>cardPlanoConfig());
  assert.ok(config.includes('abrirAssinatura')&&!config.includes('asaas.com'));
  for(const [segment,preco] of [['biomedicina','104,90'],['odontologia','114,90']]){
   await reset({segment,lista:['cartao','pix'],qrClinico:true});
   await p.evaluate(()=>abrirAssinatura());await wait();
   assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),segment);
   assert.equal(await p.evaluate(()=>auditCalls.some(x=>x.body.acao==='pix')),false);
   await p.locator('.bfa-forma').filter({hasText:'Pix'}).click();
   await p.locator('#bfAssBt').click();
   await p.locator('#bfPixCodigo').waitFor();
   assert.equal(await p.locator('#bfPixCodigo').inputValue(),'PIX FICTICIO SEM VALOR');
   assert.match(await p.locator('.bfa-pix h4').innerText(),new RegExp(preco));
   assert.match(await p.getByAltText('Código Pix').getAttribute('src'),/^data:image\/png;base64,/);
   assert.equal(await p.evaluate(()=>auditCalls.find(x=>x.body.acao==='pix').body.plano),segment);
  }
  console.log(entry,width,'Pix clínico: QR e Copia e Cola na aba interna, com valor de cada plano.');
  await reset({segment:'beleza'});
  const promo=await p.evaluate(()=>promoFaixa());
  assert.ok(promo.includes('abrirAssinatura')&&!promo.includes('asaas.com'));
  await p.evaluate(()=>abrirAssinatura('agenda'));await wait();
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'agenda');
  await p.locator('.bfa-forma').filter({hasText:'Pix'}).click();
  await p.locator('#bfAssBt').click();
  assert.equal(await p.locator('#bfPixCodigo').inputValue(),'PIX FICTICIO SEM VALOR');
  assert.equal(await p.evaluate(()=>auditCalls.find(x=>x.body.acao==='pix').body.plano),'agenda');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await abrirComo({segment:'podologia',lista:['cartao']});await wait();
  assert.equal(await p.evaluate(()=>bfCobrancaPlanoAtual()),'agenda');
  assert.deepEqual(await p.evaluate(()=>bfCobrancaFormas(bfAssEstado().estado)),['cartao']);
  assert.equal(await p.locator('.bfa-forma').filter({hasText:'Pix'}).count(),0);
  assert.equal(await p.locator('#bfCcNum').count(),1);
  assert.equal(await p.evaluate(()=>auditCalls.some(x=>['pix','cartao'].includes(x.body.acao))),false);
  console.log(entry,width,'Piloto: cartão visível, Pix oculto, sem cobrança automática.');
  await reset({segment:'podologia',block:'suspenso'});
  await p.evaluate(()=>abrirAssinatura());
  assert.equal(await p.locator('.bfa-tela').count(),0);
  await reset({segment:'podologia',role:'usuario'});
  await p.evaluate(()=>abrirAssinatura());
  assert.equal(await p.locator('#bfAssBt').count(),0);
  assert.deepEqual(ext,[]);assert.deepEqual(errs,[]);
  console.log(entry,width,'Assinante: modalidade, preço/segmento, bloqueios e CTAs internos OK.');
  await p.close();
 }
}finally{if(b)await b.close();srv.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
