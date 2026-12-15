const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.BF_PLAYWRIGHT||'/opt/npm-tools/node_modules/playwright');
const raiz=path.resolve(__dirname,'..'), versao=require('../versao.json').versao;
const tipos={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{try{
 let f=path.resolve(raiz,'.'+new URL(req.url,'http://localhost').pathname);
 if(f!==raiz&&!f.startsWith(raiz+path.sep))throw Error();
 if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');
 res.writeHead(200,{'Content-Type':tipos[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f));
 }catch(_){if(!res.headersSent)res.writeHead(404);res.end()}});
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 b=await chromium.launch({headless:true,executablePath:process.env.BF_CHROMIUM,args:['--no-sandbox']});
 for(const [w,rota] of [[390,'/app/'],[1440,'/']]){
  const page=await b.newPage({viewport:{width:w,height:900},serviceWorkers:'block'}); page.setDefaultTimeout(5000);
  let resp='inativa',buscas=0;
  await page.route('**/*',r=>{
   const u=r.request().url();if(u.startsWith(origin+'/'))return r.continue();
   if(u.includes('/api/cnpj/')){
    buscas++;
    const s=resp;if(s==='queda')return r.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'{}'});
    return r.fulfill({json:{razao_social:'Clínica QA',descricao_situacao_cadastral:s==='inativa'?'INATIVA':'ATIVA'},headers:{'access-control-allow-origin':'*'}});
   }
   return r.abort();
  });
  await page.addInitScript(v=>localStorage.setItem('bfNovidade',v),versao);await page.goto(origin+rota);
  await page.evaluate(()=>{
   NV.ativa=true;NV.offline=true;NV.papel='member';NV.sessao={user:{id:'QA',email:'recepcao@example.test'}};
   S=defaultState();S.config.segmento='podologia';S.config.plano='completo'; S.config.acessos={'recepcao@example.test':'recepcao'};
   S.pacientes=[{id:'P1',nome:'Paciente fictício'}];
   S.agendamentos=[{id:'AG1',pacienteId:'P1',data:todayISO(),hora:'09:00',duracao:30,procedimento:'Teste',status:'Chegou'}];
   window.bfTalDetetar=false;UI.auth=null;UI.segPerguntado=true;UI.planoPerguntado=true;
   go('agenda');closeModal();agModal('AG1');
  });
  const status=page.locator('#agSt');assert.equal(await status.inputValue(),'Chegou');
  const before=await page.evaluate(()=>S.agendamentos[0].status);assert.equal(before,'Chegou');
  await status.selectOption('Confirmado');await page.waitForFunction(()=>S.agendamentos[0].status==='Confirmado');
  const abrir=()=>page.evaluate(()=>{
    closeModal();NV.offline=false;
    NV.sb={rpc:async(n,p)=>{window.qaWrites.push({n,p});return {error:{message:'Operação não gravada no ensaio'}}}};
    window.qaWrites=[];UI.auth={modo:'clinica',temCnpj:1};render();
  });
  /* Este teste reprovou duas vezes em 15/12/2026 dentro da auditoria e passou
     sozinho nas duas, com o produto inteiro certo. A corrida: abrir() chama
     render(), e o preenchimento comecava antes de o campo estar na tela. Com
     varios chromium disputando a maquina, o Tab chegava a um campo que ainda
     ia ser redesenhado, a consulta de CNPJ nao disparava, e a espera morria
     em trinta segundos sem dizer o que havia na tela.
     Agora o preenchimento espera o campo aparecer, e a espera do resultado,
     se falhar na primeira, dispara o Tab outra vez antes de desistir. */
  const fill=async(text)=>{
   await page.locator('#au_cnpj').waitFor({state:'visible',timeout:15000});
   await page.locator('#au_clin').fill('Negócio fictício');await page.locator('#au_endereco').fill('Rua Fictícia, 10');
   await page.locator('#au_municipio').fill('Jaraguá do Sul');await page.locator('#au_uf').selectOption('SC');
   await page.getByRole('button',{name:/^Clínica de podologia/}).click();
   await page.locator('#au_cnpj').fill(text);await page.locator('#au_cnpj').press('Tab');
  };
  /* Espera o resultado da consulta. Uma segunda chance, e depois uma mensagem
     que diz o que estava escrito na tela: estourar em "timeout" nao ensina
     nada a quem for ler isso daqui a tres meses. */
  const esperarResultado=async(alvo)=>{
   const achar=()=>(typeof alvo==='string'
    ? page.getByText(alvo,{exact:true}) : page.getByText(alvo));
   try{await achar().waitFor({timeout:12000});return}catch(e){}
   await page.locator('#au_cnpj').press('Tab');
   try{await achar().waitFor({timeout:12000});return}catch(e){}
   const naTela=await page.evaluate(()=>{
    const m=document.querySelector('#authmsg');
    return {aviso:m?m.textContent.trim().slice(0,200):'(sem #authmsg)',
            cnpj:(document.querySelector('#au_cnpj')||{}).value,
            corpo:document.body.innerText.replace(/\s+/g,' ').slice(0,400)};
   });
   throw new Error('não apareceu '+alvo+'. Na tela: '+JSON.stringify(naTela));
  };
  const click=()=>page.getByRole('button',{name:'Criar conta do negócio',exact:true}).click();
  await abrir();await fill('11222333000181');
  await esperarResultado(/INATIVA.*Confira a situação/);await click();
  await page.locator('#authmsg').getByText(/Confira o número e a situação/).waitFor();assert.equal(await page.evaluate(()=>qaWrites.length),0);
  resp='ativa';await abrir();await fill('11222333000181');
  await esperarResultado('Clínica QA · ATIVA');
  await click();await page.getByText('Operação não gravada no ensaio',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>qaWrites[0].p.p_verif.consulta),'ativa');
  resp='queda';await abrir();await fill('11222333000181');
  await esperarResultado(/Não foi possível confirmar a situação cadastral/);await click();
  await page.getByText(/clique novamente em Criar conta/).waitFor();assert.equal(await page.evaluate(()=>qaWrites.length),0);
  await click();await page.getByText('Operação não gravada no ensaio',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>qaWrites[0].p.p_verif.consulta),'falhou');assert.ok(buscas>=3);
  await page.close();console.log('PASS',w,rota,'Chegou, CNPJ ativo/inativo/indisponível e escolha explícita no erro');
 }
}finally{await b?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
