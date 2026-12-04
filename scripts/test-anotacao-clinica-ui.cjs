const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.BF_PLAYWRIGHT||'playwright');
const root=path.resolve(__dirname,'..');
const version=require('../versao.json').versao;
const fixtureFile=fs.readFileSync(path.join(__dirname,'test-modulos-clinicos-149.cjs'),'utf8');
const start=fixtureFile.indexOf('({segment,screen})=>');
const fixture=fixtureFile.slice(start,fixtureFile.indexOf(',{segment,screen});',start)).replace('window.bfTalDetetar=false;',"window.bfTalDetetar=false;S.config.plano='completo';UI.planoPerguntado=true;");
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'};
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
 for(const [index,[segment,width,entry]] of [['biomedicina',320,'/'],['odontologia',390,'/app/'],['odontologia',1440,'/'],['biomedicina',1440,'/app/']].entries()){
  const page=await browser.newPage({viewport:{width,height:width<500?665:900},hasTouch:width<500,serviceWorkers:'block'});
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(v=>localStorage.setItem('bfNovidade',v),version);
  await page.goto(origin+entry);
  await page.evaluate(new Function('x','return ('+fixture+')(x)'),{segment,screen:'pacientes'});
  await page.evaluate(()=>{
   const prior=NV.sb.rpc.bind(NV.sb), notas=[],envios=[];
   window.qaNotas={notas,envios,falhar:true};
   NV.sb.rpc=async(nome,p)=>{
    if(nome==="bf_auditar_leitura_prontuario")return {data:true,error:null};
    if(nome!=='bf_anotacoes_clinicas')return prior(nome,p);
    if(p.acao==='ler')return {data:{notas:notas.filter(x=>x.pid===p.p)},error:null};
    envios.push(p.requisicao);
    if(!notas.some(x=>x.id===p.requisicao))notas.unshift({id:p.requisicao,pid:p.p,texto:p.texto,autor:'Profissional QA',data:'2026-12-04T01:00:00Z'});
    if(window.qaNotas.falhar){window.qaNotas.falhar=false;return {data:null,error:{code:'QA'}}}
    return {data:{id:p.requisicao},error:null};
   };
   go('paciente','P1');UI.pacTab='prontuario';render();
  });
  const button=page.getByRole('button',{name:'+ Anotação clínica',exact:true});
  await button.waitFor({timeout:3500});await page.evaluate(()=>closeModal());await button.click();
  const modal=page.getByRole('dialog',{name:'Anotação clínica',exact:true});
  await modal.waitFor();assert.match(await modal.textContent(),/Paciente fictício A/);
  assert.equal(await modal.locator('textarea').evaluate(e=>e===document.activeElement),true);
  await modal.getByRole('button',{name:/Ditar neste campo/}).waitFor();
  if(width<500){
   await page.setViewportSize({width,height:342});
   const save=modal.getByRole('button',{name:'Salvar anotação',exact:true});
   await save.scrollIntoViewIfNeeded();
   const fit=await save.boundingBox();assert(fit&&fit.y>=0&&fit.y+fit.height<=343,'Salvar deve ficar ao alcance com menos altura');
   await page.setViewportSize({width,height:665});
  }
  for(const name of ['Fechar anotação','Cancelar','Salvar anotação']){
   const b=await modal.getByRole('button',{name,exact:true}).boundingBox();assert(b&&b.width>=44&&b.height>=44,name);
  }
  const box=await modal.boundingBox();assert(box&&box.x>=0&&box.x+box.width<=width+1,'janela fora da tela');
  const colors=await modal.getByRole('button',{name:'Salvar anotação',exact:true}).evaluate(x=>[getComputedStyle(x).color,getComputedStyle(x).backgroundColor]);assert.deepEqual(colors,['rgb(255, 255, 255)','rgb(84, 39, 149)']);
  await modal.locator('textarea').fill('Rascunho sem registro');
  await modal.getByRole('button',{name:'Cancelar',exact:true}).click();assert(await modal.isVisible());
  await modal.getByRole('button',{name:'Descartar e fechar',exact:true}).click();await modal.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>qaNotas.notas.length),0);
  await page.evaluate(()=>closeModal());await button.click({timeout:5000});await modal.locator('textarea').fill('Nota QA '+segment+' <b>texto, não HTML</b>');
  await modal.getByRole('button',{name:'Salvar anotação',exact:true}).click();
  await modal.getByText('Não confirmei a gravação.',{exact:false}).waitFor();
  assert.equal(await modal.locator('textarea').getAttribute('readonly'),'');
  await modal.getByRole('button',{name:'Tentar novamente',exact:true}).click();
  await modal.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>[qaNotas.notas.length,new Set(qaNotas.envios).size]),[1,1]);
  const history=page.locator('[data-bf-nc-historico]');await history.getByText('Profissional QA').waitFor();
  assert.match(await history.textContent(),/<b>texto, não HTML<\/b>/);
  assert.equal(await history.locator('.bf-nc-item b').count(),0);
  await page.evaluate(()=>go('bfclinico'));await page.getByRole('button',{name:'Abrir',exact:true}).click();
  await page.locator('#bf-nota-historico').getByText('Profissional QA').waitFor();
  assert.equal(await page.locator('#bf-nota-historico .bf-nc-item').count(),1);
  await page.evaluate(()=>{go('paciente','P2');UI.pacTab='prontuario';render()});
  await history.getByText('Nenhuma anotação clínica ainda.').waitFor();
  await page.evaluate(()=>{const original=pode;pode=k=>k==='clinico'?false:original(k);render()});
  assert.equal(await button.count(),0,'perfil administrativo sem acesso clínico');
  if(index===0){
   await page.evaluate(()=>{pode=()=>true;NV.segmento='podologia';S.config.segmento='podologia';go('paciente','P1');render()});
   assert.equal(await button.count(),0,'não apareceu em Podologia');
  }
  await page.close();console.log('PASS',segment,width,entry,'modal, foco/ditado, contraste, toque, cancelamento, retry, duas telas e isolamento');
 }
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
