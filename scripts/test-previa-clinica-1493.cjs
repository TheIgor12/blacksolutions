const {chromium}=require('playwright'),a=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'..'),expected='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml'};
const srv=http.createServer((req,res)=>{const u=new URL(req.url,'http://local'),p=path.resolve(dir,'.'+u.pathname);try{if(!p.startsWith(dir+path.sep)&&p!==dir)throw Error();const f=fs.statSync(p).isDirectory()?path.join(p,'index.html'):p;res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
const login=async(p,fixture)=>{await p.evaluate(f=>{sessionStorage.removeItem('qaEntrou');sessionStorage.setItem('qaFixture',JSON.stringify(f));window.fixture=f},fixture);await p.locator('#au_email').fill('synthetic@example.test');await p.locator('#au_senha').fill('SyntheticPass12');await p.getByRole('button',{name:'Entrar',exact:true}).click();await p.locator('.top').waitFor();};
(async()=>{let browser;try{
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const home='http://127.0.0.1:'+srv.address().port;
browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],external=[];
page.setDefaultTimeout(6000);
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>{
 const u=new URL(r.request().url());if(u.origin===home&&u.pathname.endsWith('/sw.js'))return r.fulfill({contentType:'application/javascript',body:''});if(u.origin===home)return r.continue();
 if(u.hostname==='cdn.jsdelivr.net'&&u.href.includes('supabase-js@2.119.2'))return r.fulfill({contentType:'application/javascript',body:`
window.supabase={createClient:()=>{
 const session={user:{id:'fixture-user',email:'synthetic@example.test',user_metadata:{}}};let authListener;
 /* Depois do login, o BlackFlow segue sozinho para o aplicativo do segmento: a sessao tem de sobreviver a troca de pagina. */
 window.fixture??=JSON.parse(sessionStorage.getItem('qaFixture')||'null');
 const row=(id,papel)=>({clinica_id:id,papel,clinicas:{nome:'Clínica fictícia',ativa:true,plano:'cortesia',segmento:'podologia'}});
 const sdk={auth:{
  getSession:async()=>({data:{session:sessionStorage.getItem('qaEntrou')?session:null}}),onAuthStateChange:cb=>{authListener=cb;return {data:{subscription:{unsubscribe(){}}}}},
  signInWithPassword:async()=>{sessionStorage.setItem('qaEntrou','1');return {data:{session}}},signOut:async()=>{sessionStorage.removeItem('qaEntrou');authListener?.('SIGNED_OUT',null);return {}}
 },rpc:async(name,args)=>{
  (window.rpcLog??=[]).push([name,args]);
  if(name==='bf_previa_clinica_autorizada'){
   if(window.deniedError)throw Error('erro fictício');
   return {data:!window.revoked&&window.fixture.role==='admin'&&args.p_clinica==='${expected}'};
  }
  return {data:null};
 },from(t){let q={select(){return q},eq(){return q},not(){return q},gt(){return q},order(){return q},limit(){return q},single(){return q},upsert(){return q},
  then(resolve,reject){return Promise.resolve({data:t==='membros'?[row(window.fixture.id,window.fixture.role),...(window.fixture.multi?[row('${other}','admin')]:[])]:t==='clinicas'?{segmento:'podologia',plano:'cortesia'}:[],error:null}).then(resolve,reject)}};return q}};
 return sdk;
}};
`});
 if(/supabase\.co|\/rest\/v1|\/storage\/v1/.test(u.href))external.push(u.href);
 return r.abort();
});
for(const entry of ['/','/app/']){
 await page.setViewportSize({width:1440,height:900});
 await page.goto(home+entry);if(await page.evaluate(()=>!!sessionStorage.getItem('qaEntrou'))){await page.evaluate(()=>sessionStorage.clear());await page.goto(home+entry)}
 await login(page,{id:expected,role:'admin'});
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900});
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  const pes=page.getByRole('button',{name:'Pés interativos',exact:true});
  await pes.waitFor({state:'visible'});
  a.equal(await page.locator('[data-bf-previa-clinica]').count(),0);
  a.equal(await page.getByRole('button',{name:'Biomedicina',exact:true}).count(),0);
  a.equal(await page.getByRole('button',{name:'Odontologia',exact:true}).count(),0);
  await pes.click();await page.getByRole('heading',{name:'Pés interativos',exact:true}).waitFor();
  a.equal(await page.locator('dialog iframe').count(),0);
  a.equal(await page.evaluate(()=>S.config.segmento),'podologia');
  a(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
 }
}
a.deepEqual(errors,[]);a.deepEqual(external,[]);
console.log('PASS: Podologia exclusiva nas duas portas, em 390 e 1440 px; Pés interativos preservados e sem prévias clínicas.');
}finally{if(browser)await browser.close();srv.close()}})().catch(e=>{console.error(e);process.exitCode=1});
