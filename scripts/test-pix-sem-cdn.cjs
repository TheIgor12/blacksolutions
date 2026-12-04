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
  const page=await b.newPage({viewport:{width:w,height:900},serviceWorkers:'block'});page.setDefaultTimeout(5000);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.addInitScript(v=>localStorage.setItem('bfNovidade',v),versao);await page.goto(origin+rota);
  await page.waitForFunction(()=>typeof window.qrcode==='function');
  for(const seg of ['podologia','estetica','beleza','barbearia','biomedicina','odontologia']){
   await page.evaluate(seg=>{
    NV.ativa=false;NV.offline=true;NV.clinicaId=null;NV.sb=null;
    S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',pixChave:'teste@example.test',pixCidade:'JARAGUA'});
    window.bfTalDetetar=false;UI.auth=null;UI.segPerguntado=true;UI.planoPerguntado=true;
    closeModal();pixAgora(34.56,'Atendimento fictício','','');
   },seg);
   const qr=page.locator('#pixArea img');
   await qr.waitFor();assert.match(await qr.getAttribute('src'),/^data:image\/gif;base64,/);
   assert.ok(await qr.evaluate(img=>img.decode().then(()=>img.naturalWidth>200)));
   const codigo=await page.locator('#pixCod2').inputValue();
   assert.ok(codigo.includes('teste@example.test')&&codigo.includes('540534.56')&&codigo.slice(-4)===await page.evaluate(c=>pixCRC(c.slice(0,-4)),codigo));
   assert.equal(await page.evaluate(()=>S.lancamentos.length),0);
  }
  await page.close();console.log('PASS',rota,'QR do Pix nos seis segmentos sem CDN e sem registrar pagamento');
 }
}finally{await b?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
