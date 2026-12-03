const {chromium}=require(process.env.BF_PLAYWRIGHT||'playwright');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), server=http.createServer((req,res)=>{
let p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
try { if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');
const m={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
res.writeHead(200,{'Content-Type':m[path.extname(p)]||'application/octet-stream'});res.end(fs.readFileSync(p));}catch{res.writeHead(404);res.end();}
});
const segs=[['podologia','79,90',3,15],['estetica','79,90',4,0],['beleza','79,90',2,95],['barbearia','34,90',5,12],['biomedicina','104,90',6,null],['odontologia','114,90',7,null]];
(async()=>{let b;try {
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const endpoint='http://127.0.0.1:'+server.address().port;
b=await chromium.launch({executablePath:process.env.BF_CHROMIUM,args:['--no-sandbox','--disable-gpu']});
for(const [entry,width] of [['/',1440],['/app/',390]])for(const [seg,price,op,count] of segs){
const p=await b.newPage({viewport:{width,height:920},serviceWorkers:'block'}); 
await p.route('**/*',r=>r.request().url().startsWith(endpoint)?r.continue():r.abort());
await p.goto(endpoint+entry,{waitUntil:'load'});
await p.evaluate(()=>{ UI.auth={modo:'clinica'};render() });
const button=p.locator('.aopt').filter({has:p.locator('span b',{hasText:({podologia:'Clínica de podologia',estetica:'Clínica de estética',beleza:'Salão de beleza',barbearia:'Barbearia',biomedicina:'Biomedicina',odontologia:'Odontologia'})[seg]})});
await button.click();assert.match(await p.locator('.aresumo').innerText(),new RegExp(price));
const rows=await p.evaluate(seg=>{
 const clinical=['biomedicina','odontologia'].includes(seg);
 S=defaultState(); S.config.segmento=seg;S.config.clinica='Clínica sintética';
 let query=[];Object.assign(NV,{clinicaId:'ficticia',ativa:true,papel:'admin',plano:'completo',segmento:seg,offline:false,sessao:{user:{id:'ficticio'}},sb:{rpc:async()=>({data:null}),from(t){return {select(){return {eq(k,v){query.push([t,k,v]);return Promise.resolve({data:[{codigo:'FIX1',categoria:'Fixture',nome:'Procedimento exclusivo '+v}],error:null});}}},upsert:async()=>({error:null})}}}}); 
 window.qaCatalogQuery=query; save=()=>{}; UI.auth=null; UI.view='servicos';render();return clinical?BF_CATALOGOS[seg].procedimentos.length:null;
},seg);
if(rows!==null||seg==='podologia')await p.getByRole('button',{name:'Manter assim, está bom'}).click();
if(seg==='beleza')await p.locator('[onclick="bfSalaoImportarCatalogo()"]').click();
if(seg==='barbearia'){await p.getByRole('heading',{name:'A sua barbearia já está pronta'}).waitFor();await p.getByRole('button',{name:'Ajustar os preços agora'}).click();}
const seed=await p.evaluate(()=>({names:S.servicos.map(s=>s.nome), n:S.servicos.length, missing:S.servicos.filter(s=>s.preco===''||s.preco==null).length,zero:S.servicos.filter(s=>s.preco===0).length, positive:S.servicos.filter(s=>Number(s.preco)>0).length}));
assert.equal(seed.n,count??rows); 
if(rows!==null){await p.evaluate(()=>{closeModal();go('bfcatalogo')}); await p.getByRole('button',{name:'Incluir todos na tabela de preços'}).click({timeout:5000}).catch(async e=>{throw new Error((await p.locator('#modalRoot').innerText())+' '+e.message)}); await p.waitForFunction(()=>S.servicos.some(s=>s.codigoCatalogo==='FIX1')); assert.ok((await p.evaluate(()=>window.qaCatalogQuery)).every(([t,k,v])=>t==='bf_catalogo_servicos'&&k==='segmento'&&v===seg));assert.ok(await p.evaluate(seg=>S.servicos.some(s=>s.nome==='Procedimento exclusivo '+seg&&s.preco===''),seg));
 const staleDenied=await p.evaluate(async()=>{
  let respond;NV.sb={from:()=>({select:()=>({eq:()=>new Promise(r=>respond=r)})})};
  const request=bfCatalogImport(); NV.clinicaId='outra-ficticia';
  respond({data:[{codigo:'OLD',nome:'Não deve cruzar clínica'}]});await request;
  return !S.servicos.some(s=>s.codigoCatalogo==='OLD');
 });assert.equal(staleDenied,true);
}
else { assert.ok(await p.evaluate(()=>!(menuItens()||[]).some(([k])=>k==='bfcatalogo')));
 const before=await p.evaluate(()=>window.qaCatalogQuery.length);await p.evaluate(()=>bfCatalogImport());
 assert.equal(await p.evaluate(()=>window.qaCatalogQuery.length),before);
 }
await p.evaluate(()=>{
 S.servicos.push({id:'verifyblank',nome:'Serviço sintético sem valor',preco:'',ativo:true,duracao:40},{id:'verifyzero',nome:'Serviço sintético zero',preco:0,ativo:true,duracao:30},{id:'verifypaid',nome:'Avaliação sintética paga',preco:121,ativo:true,duracao:30}); go('servicos');
});
const table=await p.locator('#servR_verifyblank td').nth(3).innerText();
const zero=await p.locator('#servR_verifyzero td').nth(3).innerText();
const evaluation=await p.locator('#servR_verifypaid td').nth(3).innerText();
const prices=await p.evaluate(()=>{
 const n='Avaliação sintética paga', raw=precoTabela(n), disabled=precoProc(n);
 S.config.retornoGratis=false;const configured=precoProc(n); delete S.config.retornoGratis; return {raw,disabled,configured};
});
assert.deepEqual(prices,{raw:121,disabled:0,configured:121});
assert.match(zero,/0,00/);assert.match(table,/Não informado/);assert.match(evaluation,/Sem cobrança[\s\S]*121,00/);
assert.equal(seed.zero,0); if(seg==='barbearia')assert.equal(seed.positive,12);else assert.equal(seed.missing,seed.n);
await p.evaluate(()=>servForm('verifyblank'));
assert.equal(await p.locator('#mf [name=duracao]').inputValue(),'40');
assert.equal(await p.locator('#mf [name=preco]').inputValue(),'');
await p.locator('#mfSave').click();assert.deepEqual(await p.evaluate(()=>{const s=S.servicos.find(x=>x.id==='verifyblank');return [s.preco,s.duracao]}),['',40]);
await p.evaluate(()=>servForm('verifyzero'));await p.locator('#mfSave').click();
assert.equal(await p.evaluate(()=>S.servicos.find(x=>x.id==='verifyzero').preco),0);
console.log(JSON.stringify({entry,seg,price,imports:{n:seed.n,missing:seed.missing,zero:seed.zero,positive:seed.positive},table,zero,evaluation,prices}));
await p.close();
}
}catch(e){console.error(e);process.exitCode=1;}finally{await b?.close();server.close();}})();
