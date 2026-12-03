import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url)).replace(/[\\/]$/,'');
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'), p=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
 if(!p.startsWith(root+sep)||!(await stat(p).catch(()=>null))?.isFile()){res.writeHead(404).end();return}
 res.writeHead(200,{'content-type':MIME[extname(p)]||'application/octet-stream'});createReadStream(p).pipe(res);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
let browser;
try{
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href:'playwright');
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM});
 const page=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
 const errs=[], leaked=[];
 page.on('pageerror',e=>errs.push(String(e)));
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(url+'/'))return r.continue();leaked.push(new URL(u).host);return r.abort()});
 const p='Laserterapia Fictícia Plano 5 Sessões', p10='Laserterapia Fictícia Plano 10 Sessões';
 async function setup(seg,which,plano='completo'){
  await page.evaluate(({seg,which,p,p10,plano})=>{
   NV.ativa=false;NV.sb=null;NV.clinicaId=null;NV.plano=plano;UI.auth=null;UI.segPerguntado=true;UI.planoPerguntado=true;
   S=defaultState();S.config.segmento=seg;S.config.plano=plano;S.config.clinica='QA totalmente fictícia';S.config.confAuto=false;
   S.pacientes.push({id:'qa',nome:'Cliente de Teste Segregado',status:'Ativo'});
   S.servicos.push({id:'sv5',nome:p,precoPacote:1450,preco:290,sessoesPacote:5,ativo:true},{id:'sv10',nome:p10,precoPacote:2500,preco:250,sessoesPacote:10,ativo:true});
   const a={id:'qa-a',pacienteId:'qa',data:todayISO(),hora:'09:00',duracao:30,profissional:'QA',procedimento:which==='10'?p10:p,status:'Atendido',extras:[]};
   const t={id:'qa-t',pacienteId:'qa',procedimento:a.procedimento,sessoesTotal:which==='10'?10:5,sessoesRealizadas:1,valor:which==='10'?2150:1275,statusOrig:'Aprovado',pacote:true};
   if(['vinculado','sem_valor','sem_valor_saldo','valor_zero','valor_invalido','valor_vazio','10','vinculo_vizinho'].includes(which)){a.tratamentoId=t.id;a.sessaoPacote=1;}
   if(which==='vinculo_vizinho')t.pacienteId='paciente-ficticio-da-outra-ficha';
   if(['sem_valor','sem_valor_saldo'].includes(which))delete t.valor;
   if(which==='valor_zero')t.valor=0;
   if(which==='valor_invalido')t.valor=-1;
   if(which==='valor_vazio')t.valor='  ';
   if(which!=='catalogo')S.tratamentos.push(t);
   if(which==='ambiguo')S.tratamentos.push({...t,id:'qa-t2',valor:999});
   if(['vinculado','sem_valor_saldo'].includes(which)){
    const venc=todayISO(),valor=which==='sem_valor_saldo'?925:t.valor;S.lancamentos.push({id:'qa-l',pacienteId:'qa',tratamentoId:t.id,descricao:'Pacote sintético contratado',valor,valorPago:0,statusOrig:'Em aberto',vencimento:venc,parcelas:[{id:'qa-par',status:'Em aberto',valor,venc}],pagamentos:[]});
   }
   S.agendamentos.push(a);
   agModal(a.id);
  },{seg,which,p,p10,plano});
 }
 for(const path of ['/','/app/']){
  await page.goto(url+path);
  await page.waitForFunction(()=>typeof bfPayCommit==='function');
  assert.match(await page.evaluate(()=>VERSAO_APP),/^\d+\.\d+\.\d+$/);
  for(const seg of ['podologia','estetica','beleza','barbearia','biomedicina','odontologia']){
   await setup(seg,'vinculado');
   const proc=page.locator('#agVal > label > span').filter({hasText:p}), note=page.locator('#agVal > div.note');
   assert.equal(await proc.count(),1,seg);
   assert.match(await note.innerText(),/Valor do pacote: R\$\s*1\.275,00/);
   assert.match(await note.innerText(),/Saldo do pacote: R\$\s*1\.275,00/);
   assert.equal(await proc.evaluate(el=>el.parentElement.nextElementSibling.classList.contains('note')),true);
   const pb=await proc.boundingBox(), nb=await note.boundingBox();assert.ok(nb.y>=pb.y+pb.height);
   assert.equal(await page.locator('#agValBase').isVisible(),false);
   assert.match(await page.locator('#agValTot').evaluate(el=>el.parentElement.textContent),/Total de adicionais/);
   const before=await page.evaluate(()=>S.lancamentos.map(l=>[l.id,l.valor,pagoEf(l)]));
   await page.getByRole('button',{name:'Abrir pagamento do pacote'}).click();
   assert.equal(await page.evaluate(()=>UI.parcAberta),'qa-l');
   assert.deepEqual(await page.evaluate(()=>S.lancamentos.map(l=>[l.id,l.valor,pagoEf(l)])),before);
   await setup(seg,'sem_valor_saldo');
   assert.match(await note.innerText(),/Valor contratado não informado/);
   assert.doesNotMatch(await note.innerText(),/1\.450,00|Valor do pacote: R\$\s*0,00/);
   assert.match(await note.innerText(),/Saldo do pacote: R\$\s*925,00/);
   await page.getByRole('button',{name:'Abrir pagamento do pacote'}).click();
   assert.deepEqual(await page.evaluate(()=>[UI.parcAberta,S.lancamentos[0].valor,pagoEf(S.lancamentos[0]),S.tratamentos[0].valor]),['qa-l',925,0,undefined]);
   await setup(seg,'valor_zero');
   assert.match(await note.innerText(),/Valor do pacote: R\$\s*0,00/);
   assert.doesNotMatch(await note.innerText(),/não informado/);
   console.log('PASS '+path+' '+seg+': valor contratado, ausência com saldo e zero explícito; nenhuma baixa');
  }
  await setup('podologia','10');assert.match(await page.locator('#agVal > div.note').innerText(),/2\.150,00/);
  assert.equal(await page.getByRole('button',{name:'Abrir pagamento do pacote'}).count(),0);
  await setup('podologia','sem_vinculo');assert.match(await page.locator('#agVal > div.note').innerText(),/1\.275,00.*pacote ativo identificado pelo procedimento/);
  assert.equal(await page.getByRole('button',{name:'Abrir pagamento do pacote'}).count(),0);
  for(const v of ['catalogo','ambiguo','vinculo_vizinho']){
   await setup('podologia',v);assert.match(await page.locator('#agVal > div.note').innerText(),/Pacote na tabela: R\$\s*1\.450,00/);
   assert.equal(await page.getByRole('button',{name:'Abrir pagamento do pacote'}).count(),0);
  }
  for(const v of ['sem_valor','valor_vazio','valor_invalido']){
   await setup('podologia',v);
   assert.match(await page.locator('#agVal > div.note').innerText(),/Valor contratado não informado/);
   assert.doesNotMatch(await page.locator('#agVal > div.note').innerText(),/Pacote na tabela|R\$\s*0,00/);
   assert.equal(await page.getByRole('button',{name:'Abrir pagamento do pacote'}).count(),0);
  }
 }
 // O simulador não permite nenhuma requisição externa, mesmo no fluxo de pagamentos.
 assert.deepEqual(errs,[]);
 console.log('PASS fixture sem erros JS, nenhuma requisição externa permitida.');
}finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
