const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.BF_PLAYWRIGHT||'/opt/npm-tools/node_modules/playwright');
const raiz=path.resolve(__dirname,'..');
const versao=require('../versao.json').versao;
const tipos={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 let arq=path.resolve(raiz,'.'+url.pathname);
 if(arq!==raiz&&!arq.startsWith(raiz+path.sep))throw Error();
 if(fs.statSync(arq).isDirectory())arq=path.join(arq,'index.html');
 res.writeHead(200,{'Content-Type':tipos[path.extname(arq)]||'application/octet-stream'}).end(fs.readFileSync(arq));
 }catch(_){if(!res.headersSent)res.writeHead(404);res.end()}});
const antigo={id:'LEGADO',pacienteId:'P1',modelo:'Anamnese podológica',respostas:[{q:'Qual calçado usa?',a:'Resposta histórica',tipo:'texto',det:'',det2:'',alerta:false}]};
const sentinelas={
 estetica:['Massagem e drenagem','cosmético','trombofilia','inchaço novo','insuficiência venosa'],
 biomedicina:['Histórico de tratamentos e intercorrências','preenchedor','toxina botulínica','outro injetável'],
 odontologia:['Histórico odontológico','gengiva','anestesia odontológica','bruxismo','fio dental']
};
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.BF_CHROMIUM,args:['--no-sandbox']});
 for(const [seg,titulo] of Object.entries({estetica:'Anamnese de Estética',biomedicina:'Anamnese de Biomedicina Estética',odontologia:'Anamnese de Odontologia',podologia:'Anamnese podológica'}))for(const [width,entrada] of [[320,'/app/'],[1440,'/']]){
  const page=await browser.newPage({viewport:{width,height:width===320?680:900},hasTouch:width===320,serviceWorkers:'block'});
  const errors=[];page.on('pageerror',x=>errors.push(x.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(v=>localStorage.setItem('bfNovidade',v),versao);
  await page.goto(origin+entrada);
  await page.waitForFunction(()=>typeof bfAnamSegmento==="function"&&typeof BF_ANAM_SEGMENTOS==="object");
  const dados=await page.evaluate(({seg,antigo})=>{
   S=defaultState();S.config.segmento=seg;S.config.plano='completo';S.config.clinica='Clínica fictícia';
   S.pacientes=[{id:'P1',nome:'Pessoa QA'},{id:'P2',nome:'Outra pessoa QA'}];
   S.anamneses=[{...antigo,data:todayISO()}]; window.__bfAnaLegado=JSON.stringify(S.anamneses[0]);
   NV.ativa=false;NV.segmento=seg;NV.clinicaId='QA';NV.sessao={user:{id:'qa'}};
   UI.auth=null;UI.segPerguntado=true;UI.planoPerguntado=true;
   window.bfTalDetetar=false;
   const original=anamModelo().map(r=>r.q);
   S.config.anamPerguntas=[{q:'Pergunta personalizada legada de calçado',tipo:'texto',alerta:false,det:''}];
   const novo=anamModelo().map(r=>r.q);
   if(seg==='podologia')delete S.config.anamPerguntas;
   go('paciente','P1');UI.pacTab='anamnese';render();closeModal();anaForm('P1');
   return {original,novo};
  },{seg,antigo});
  const modal=page.locator('#modalRoot .modal');
  await modal.getByRole('heading',{name:'Nova anamnese'}).waitFor();
  assert.equal(await modal.getByLabel('Modelo',{exact:true}).inputValue(),titulo);
  if(seg==='podologia'){
   assert.ok(dados.novo.some(q=>/personalizada legada/.test(q)));
   assert.ok(await modal.getByText(/unha encravada/i).count());assert.equal(await modal.getByRole('button',{name:'Não sei'}).count(),0);
   await page.close();console.log('PASS',seg,width,'modelo e configuração legados');continue;
  }
  assert.ok(await modal.evaluate(x=>x.getAttribute("role")==="dialog"));
  const corpo=await modal.innerText();
  for(const nome of [...sentinelas[seg],'diabetes','hipertensão','AVC','artrite reumatoide','doença autoimune'])assert.ok(corpo.includes(nome),seg+': '+nome);
  assert.doesNotMatch(corpo,/unha encravada|micose ou alteração|tipo de calçado|cirurgia nos pés|podológica|personalizada legada/i);
  assert.deepEqual(dados.original,dados.novo);
  assert.equal(await modal.locator('[aria-pressed=true]').count(),0);
  const caixa=await modal.boundingBox();assert.ok(caixa.width<=width+1&&caixa.x>=0);
  const diabetes=modal.locator('[data-bf-ana-item]').filter({hasText:/Tem diabetes/});
  const naoSei=diabetes.getByRole('button',{name:'Não sei',exact:true});
  const box=await naoSei.boundingBox();assert.ok(box.width>=44&&box.height>=44,JSON.stringify([box,await naoSei.evaluate(x=>[x.style.cssText,x.className,getComputedStyle(x).minHeight,getComputedStyle(x).minWidth,x.parentElement.outerHTML.slice(0,700)])]));
  await naoSei.click();assert.equal(await naoSei.getAttribute('aria-pressed'),'true');
  const pressao=modal.locator('[data-bf-ana-item]').filter({hasText:/hipertensão/});
  await pressao.getByRole('button',{name:'Sim',exact:true}).click();
  await pressao.locator('input[data-bf-ditado]').fill('Tratamento fictício');
  const gravidez=modal.locator('[data-bf-ana-item]').filter({hasText:/pode estar grávida/});
  await gravidez.getByRole('button',{name:'Não se aplica',exact:true}).click();
  const antes=await page.evaluate(()=>document.querySelector('[data-bf-ana-scroll]').scrollTop);assert.ok(antes>0);
  await modal.getByRole('button',{name:'Restaurar o modelo'}).click();
  await modal.getByRole('button',{name:'Continuar preenchendo'}).click();
  assert.equal(await gravidez.getByRole('button',{name:'Não se aplica',exact:true}).getAttribute('aria-pressed'),'true');
  const salvar=modal.getByRole('button',{name:'Salvar anamnese',exact:true});await salvar.scrollIntoViewIfNeeded();
  if(width===320){const b=await salvar.boundingBox();assert.ok(b&&b.y>=0&&b.y+b.height<=681)}
  await salvar.click();
  const resultado=await page.evaluate(()=>{
   const a=S.anamneses.find(x=>x.id!=='LEGADO');
   return {q:a.respostas.slice(0,3).map(r=>[r.a,r.det2]),gravidez:a.respostas.find(x=>x.q.includes('pode estar grávida')).a,seg:a.segmentoModelo,num:anaAlertas('P1').length,novoMaisRecente:anaUltima('P1').id===a.id,
    legado:JSON.stringify(S.anamneses[0])===window.__bfAnaLegado};
  });assert.deepEqual(resultado,{q:[['Não sei',''],['Sim','Tratamento fictício'],['','']],gravidez:'Não se aplica',seg,num:1,novoMaisRecente:true,legado:true});
  const historico=await page.evaluate(()=>{
   anaForm('P1','LEGADO');const a=UI.ana;closeModal();UI.ana=null;anaForm('P2','LEGADO');
   return {itens:a.itens.map(r=>[r.q,r.a]),modelo:a.modelo,cross:!!UI.ana};
  });assert.deepEqual(historico,{itens:[['Qual calçado usa?','Resposta histórica']],modelo:'Anamnese podológica',cross:false});
  const conf=await page.evaluate(seg=>{
   const Lista=anamModelo().slice(0,5);Lista.push({q:'Uma pergunta do segmento',tipo:'texto'});
   cfgAnamGravar(Lista);const pre=anamModelo().some(r=>r.q==='Uma pergunta do segmento');cfgAnamPadrao();
   document.querySelector('#cfY').click();
   return {pre,lista:!!S.config.anamPerguntasPorSegmento[seg],preservou:S.config.anamPerguntas[0].q.includes('legada'),padrao:!anamModelo().some(r=>r.q==='Uma pergunta do segmento')};
  },seg);assert.deepEqual(conf,{pre:true,lista:false,preservou:true,padrao:true});
  const autorizado=await page.evaluate(()=>{anaForm('P2');UI.ana.itens[0].a='Sim';NV.clinicaId='OUTRA';anaSalvar();NV.clinicaId='QA';const original=pode;pode=k=>k==='clinico'?false:original(k);anaSalvar();pode=original;return S.anamneses.some(a=>a.pacienteId==='P2')});
  assert.equal(autorizado,false);assert.deepEqual(errors,[]);
  await page.close();console.log('PASS',seg,width,'modelo exclusivo, opções, acessibilidade, alertas, histórico, configuração, isolamento');
 }
}finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
