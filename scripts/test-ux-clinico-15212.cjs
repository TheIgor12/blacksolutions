// Regressão clínica: só código local e pacientes fictícios. Todo acesso externo é bloqueado.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.BF_PLAYWRIGHT||'/opt/npm-tools/node_modules/playwright');
const root=path.resolve(__dirname,'..'), version=require('../versao.json').versao;
const fixtureFile=fs.readFileSync(path.join(__dirname,'test-modulos-clinicos-149.cjs'),'utf8');
const start=fixtureFile.indexOf('({segment,screen})=>');
const fixture=fixtureFile.slice(start,fixtureFile.indexOf(',{segment,screen});',start)).replace('window.bfTalDetetar=false;',"window.bfTalDetetar=false;S.config.plano='completo';UI.planoPerguntado=true;");
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 try{let f=path.resolve(root,'.'+pathname);if(f!==root&&!f.startsWith(root+path.sep))throw Error();
 if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');
 res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));}
 catch{res.writeHead(404).end()}
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.BF_CHROMIUM,args:['--no-sandbox']});
 for(const [segment,width,entry] of [['estetica',390,'/'],['podologia',1440,'/app/'],['odontologia',390,'/app/'],['biomedicina',1440,'/']]){
  const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<500,serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(v=>localStorage.setItem('bfNovidade',v),version);
  await page.goto(origin+entry);
  await page.evaluate(new Function('x','return ('+fixture+')(x)'),{segment,screen:'pacientes'});
  await page.evaluate(()=>{
   const prior=NV.sb.rpc.bind(NV.sb);
   NV.sb.rpc=async(nome,p)=>{
    if(nome==='bf_anotacoes_clinicas')return {data:{notas:[]},error:null};
    return prior(nome,p);
   };
   window.qaPersist=[];
   save=()=>window.qaPersist.push(UI.view);
   window.__testRows.bf_evolucoes=[{prontuario_id:window.__testRows.bf_prontuarios[0].id,conteudo:'Evolução fictícia especializada',criado_em:'2026-12-01T16:00:00Z'}];
   S.tratamentos.push(
    {id:'TP',pacienteId:'P1',procedimento:'Pacote fictício A',sessoesTotal:5,sessoesRealizadas:2,statusOrig:'Aprovado'},
    {id:'OUTRO',pacienteId:'P2',procedimento:'Não mostrar outro paciente',sessoesTotal:7,sessoesRealizadas:1,statusOrig:'Aprovado'},
    {id:'CANCEL',pacienteId:'P1',procedimento:'Não mostrar pacote cancelado',sessoesTotal:9,sessoesRealizadas:1,statusOrig:'Cancelado'});
   S.lancamentos.push({id:'PG',pacienteId:'P1',valor:30});
   window.qaOriginal=JSON.stringify([S.tratamentos,S.lancamentos,S.agendamentos]);
   S.config.termoalta='Alta de {procedimento} em {data}. Declaro que o tratamento foi concluído conforme combinado e que não há sessões pendentes a realizar.';
   go('paciente','P1');UI.pacTab='evolucao';render();
  });
  const modal=page.locator('#modalRoot .modal');
  if(['biomedicina','odontologia'].includes(segment)){
   const link=page.getByRole('button',{name:'Abrir evolução do prontuário especializado'});
   await link.waitFor({timeout:5000});assert.equal(await page.getByText('Evolução fictícia especializada').count(),0);
   await link.click();await page.getByText('Evolução fictícia especializada',{exact:true}).waitFor({timeout:5000});
   assert.equal(await page.evaluate(()=>S.evolucoes.length),0);
   assert.equal(await page.evaluate(()=>window.__testRows.bf_acessos_prontuario.filter(a=>a.tela==='evolucoes').length>=1),true);
   assert.equal(await page.locator('#bf-evolucao-especializada').evaluate(x=>x===document.activeElement),true);
   await page.getByRole('button',{name:'Voltar à evolução da ficha comum'}).click();
   await link.waitFor();await page.evaluate(()=>{window.qaAudit=NV.sb.rpc;NV.sb.rpc=async(nome,p)=>nome==='bf_auditar_leitura_prontuario'?{data:false,error:null}:window.qaAudit(nome,p)});
   await link.click();
   await page.getByText(/Não foi possível confirmar o registro de acesso/).waitFor({timeout:5000});
   assert.equal(await page.getByText('Evolução fictícia especializada').count(),0);
   await page.evaluate(()=>{NV.sb.rpc=window.qaAudit;go('paciente','P1');UI.pacTab='evolucao';render()});
  }
  const alta=page.getByRole('button',{name:'Dar alta',exact:true});await alta.waitFor();
  const montar=async ()=>{
   await alta.click();
   await modal.locator('[name=procedimento]').fill('Serviço fictício');
   await modal.locator('[name=motivo]').fill('Registro fictício de orientações');
   assert.match(await modal.innerText(),/Pacote fictício A: 3 pendentes/);
   assert.doesNotMatch(await modal.innerText(),/Não mostrar outro paciente|Não mostrar pacote cancelado/);
  };
  await montar();
  await modal.locator('#mfSave').click();
  assert.equal(await page.evaluate(()=>!!pac('P1').alta),false);
  await modal.locator('[name=decisaoSessoes]').selectOption('Voltar para revisar os pacotes');
  await modal.locator('#mfSave').click();await modal.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>S.evolucoes.length),0);
  assert.equal(await page.evaluate(()=>UI.pacTab),'sessoes');
  await page.evaluate(()=>{UI.pacTab='evolucao';render()});
  await montar();
  await modal.locator('[name=decisaoSessoes]').selectOption('Registrar mantendo as sessões no pacote');
  await modal.locator('#mfSave').click();
  await modal.locator('#tmTxt').waitFor();
  assert.match(await modal.locator('#tmTxt').inputValue(),/Pacote fictício A \(3 sessões\)/);
  assert.doesNotMatch(await modal.locator('#tmTxt').inputValue(),/não há sessões pendentes/);
  assert.equal(await page.evaluate(()=>JSON.stringify([S.tratamentos,S.lancamentos,S.agendamentos])===window.qaOriginal),true);
  assert.equal(await page.evaluate(()=>pac('P1').alta.sessoesPendentes[0].faltam),3);
  assert.match(await page.evaluate(()=>S.evolucoes[0].texto),/3 sessões/);
  await modal.getByRole('button',{name:'Salvar termo',exact:true}).click();await modal.waitFor({state:'hidden'});
  const docs=await page.evaluate(()=>{
   const alta=S.termos[0];
   S.termos.push({...alta,id:'abandonoQA',tipo:'abandono',assinatura:'data:image/png;base64,camera-qa'});
   const html={};const o=window.open;
   for(const id of [alta.id,'abandonoQA']){
    window.open=()=>({document:{write:s=>html[id]=s,close(){}}});termoImprimir(id);
   }
   window.open=o;
   const ida=prontEventos(pac('P1')).filter(x=>x.cat==='termo').map(x=>x.tit);
   return {termo:html[alta.id].includes('<h2>ALTA DO TRATAMENTO</h2>'),abandono:html.abandonoQA.includes('<h2>REGISTRO DE ABANDONO DO TRATAMENTO</h2>'),ida};
  });assert.deepEqual(docs,{termo:true,abandono:true,ida:['Alta do tratamento sem assinatura','Registro de abandono do tratamento assinado']});
  await page.evaluate(()=>{go('paciente','P1');UI.pacTab='anamnese';render()});
  const novo=page.getByRole('button',{name:'Nova Anamnese',exact:true});await novo.click();
  const sim=modal.locator('[data-bf-ana-opt="0-0"]');await sim.click();
  await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
  await page.getByRole('heading',{name:'Deseja mesmo sair?'}).waitFor();
  await page.getByRole('button',{name:'Continuar aqui'}).click();
  assert.equal(await sim.getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Sair sem salvar'}).click();
  await modal.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>S.anamneses.length),0);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',segment,width,entry,'alta/abandono, decisão com pacotes intactos, evolução auditada e anamnese protegida');
 }
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
