/* Dois navegadores sem sessão compartilhada, transporte sintético. Nenhuma chamada a produção. */
const {chromium}=require(process.env.BF_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {deflateSync,crc32}=require('node:zlib');
const root=path.resolve(__dirname,'..');
const version=JSON.parse(fs.readFileSync(path.join(root,'versao.json'),'utf8')).versao;
const fixtureFile=fs.readFileSync(path.join(__dirname,'test-modulos-clinicos-149.cjs'),'utf8');
const start=fixtureFile.indexOf('({segment,screen})=>');
const fixture=fixtureFile.slice(start,fixtureFile.indexOf(',{segment,screen});',start)).replace('window.__testRows=rows;',"rows.bf_prontuarios.push({id:'30000000-0000-0000-0000-000000000002',clinica_id:review.clinic,paciente_ref:'P2',segmento:segment,anamnese:{}});window.__testRows=rows;");
const clinic='20000000-0000-0000-0000-000000000001',chart='30000000-0000-0000-0000-000000000001',chart2='30000000-0000-0000-0000-000000000002';
const ext='https://fixture-bio.supabase.co', bucket='/storage/v1/object/sign/bf-prontuarios/';
const fotos=new Map();let falharLista=false;
function png(size=24){
 const raw=Buffer.alloc((3*size+1)*size);
 for(let y=0;y<size;y++)raw.fill(170,y*(3*size+1)+1,(y+1)*(3*size+1));
 function chunk(n,b){const contents=Buffer.concat([Buffer.from(n),b]),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(b.length);crc.writeUInt32BE(crc32(contents));return Buffer.concat([size,contents,crc]);}
 const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const image=png();
const type={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp'};
const srv=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 const json=o=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(o));};
 if(u.pathname==='/_qa/list'){
  if(falharLista){falharLista=false;res.statusCode=503;return json({});}
  const id=u.searchParams.get('chart');
  return json([...fotos.values()].map(v=>v.row).filter(f=>f.prontuario_id===id).reverse());
 }
 if(u.pathname==='/_qa/upload'&&req.method==='POST'){
  assert.equal(req.headers['x-bf-clinica'],clinic);
  assert.equal(req.headers['x-bf-ficha'],chart);
  assert.equal(req.headers['x-bf-paciente'],'P1');
  const id=`50000000-0000-0000-0000-${String(fotos.size+1).padStart(12,'0')}`, buffers=[];
  for await(const x of req)buffers.push(x);
  fotos.set(id,{bytes:Buffer.concat(buffers),row:{
   id,clinica_id:clinic,prontuario_id:chart,tipo:'fotografia',storage_path:`${clinic}/${chart}/foto-clinica/${id}.png`,
   criado_em:new Date(1730000000000+60000*fotos.size).toISOString(),foto_vista:req.headers['x-bf-vista'],foto_expressao:req.headers['x-bf-expressao']||null
  }});return json({id});
 }
 let f=path.resolve(root,'.'+u.pathname);
 if(f!==root&&!f.startsWith(root+path.sep))return res.writeHead(403).end();
 try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('Content-Type',type[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));}
 catch{res.writeHead(404).end();}
});
(async()=>{let browser;try{
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const local='http://127.0.0.1:'+srv.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.BF_CHROMIUM,args:['--no-sandbox']});
 const [mobile,desk]=await Promise.all([
  browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'}),
  browser.newPage({viewport:{width:1440,height:950},serviceWorkers:'block'}),
 ]);
 const errors=[],wasSigned=[];
 desk.on('pageerror',x=>errors.push(x.message));mobile.on('pageerror',x=>errors.push(x.message));
 const route=p=>p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===local)return r.continue();
  if(u.origin===ext&&u.pathname.startsWith(bucket)){
   const found=[...fotos.values()].find(f=>bucket+f.row.storage_path===u.pathname);
   if(!found)return r.fulfill({status:404,body:'Não encontrado'});
   wasSigned.push([p===desk?'desk':'mobile',found.row.id]);
   return r.fulfill({status:200,contentType:'image/png',body:found.bytes});
  }
  return r.abort();
 });
 await Promise.all([route(mobile),route(desk)]);
 async function setup(p,entry,screen){
  await p.addInitScript(v=>localStorage.setItem('bfNovidade',v),version);
  await p.goto(local+entry);
  await p.evaluate(new Function('x','return ('+fixture+')(x)'),{segment:'biomedicina',screen});
  await p.evaluate(({chart2,ext,bucket})=>{
   NV.sb.supabaseUrl=ext;
   const original=NV.sb.from;
   NV.sb.from=t=>{
    if(t!=='bf_anexos_clinicos')return original(t);
    let id;
    const q={select(){return q},eq(k,v){if(k==='prontuario_id')id=v;return q;},order(){return q;},limit(){return q;},then(a,b){return fetch('/_qa/list?chart='+encodeURIComponent(id||'')).then(async r=>r.ok?{data:await r.json(),error:null}:{data:null,error:{message:'Indisponível'}}).then(a,b);}};return q;
   };
   NV.sb.storage={from:n=>({createSignedUrl:async(p,s)=>{
    if(n!=='bf-prontuarios'||s!==60)throw Error('Solicitação fora de escopo');
    return {data:{signedUrl:ext+bucket+p+'?token=ficticio'}};
   }})};
   NV.sb.functions={invoke:async(n,{body,headers})=>{
    if(n!=='bf-foto-clinica')throw Error('unexpected function');
    const r=await fetch('/_qa/upload',{method:'POST',body,headers});
    return {data:await r.json()};
   }};
  },{chart2,ext,bucket});
 }
 await desk.clock.install();
 await setup(desk,'/','estetmapa');
 await desk.locator('#bf-em-paciente').selectOption(chart);
 const visor=desk.locator('#bf-em-visorfoto [data-bf-galeria-visor]');
 const src=visor.locator('img');
 const quadro=visor.locator('[data-bf-foto-quadro]');
 await desk.getByText('Nenhuma foto de evolução nesta ficha.',{exact:true}).waitFor();
 assert.equal(await visor.isVisible(),false);
 await setup(mobile,'/app/','estetmapa');
 await mobile.locator('#bf-em-paciente').selectOption(chart);
 await mobile.locator('#bfFCCamera').waitFor({state:'attached'});
 async function salvar(v='frontal'){
  const captura=mobile.getByText('Tirar foto no Modo Foto',{exact:true});
  await captura.click();
  assert.ok(await mobile.getByRole('button',{name:'Tirar foto com a câmera'}).isVisible());
  await mobile.locator('#bfFCCamera').setInputFiles({name:'foto-ficticia.png',mimeType:'image/png',buffer:image});
  await mobile.locator('#bfFCPreview').waitFor();
  await mobile.waitForFunction(()=>document.activeElement?.id==='bfFCPreview');
  assert.ok(await mobile.locator('#bfFCGuardar').isDisabled());
  await mobile.locator('#bfFCVista').selectOption(v);
  if(v==='frontal')await mobile.locator('#bfFCExp').selectOption('repouso');
  await mobile.locator('#bfFCConfirma').check();
  await mobile.locator('#bfFCGuardar').click();
  await mobile.waitForFunction(()=>document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img')?.naturalWidth===24);
  await mobile.waitForFunction(()=>!document.querySelector('#bf-em-visorfoto details')?.open);
  return [...fotos.keys()].at(-1);
 }
 await desk.getByRole('button',{name:'Acompanhar foto mais recente'}).click();
 for(const vista of ['frontal','obliqua_direita','perfil_esquerdo']){
  const id=await salvar(vista);
  const inicia=Date.now();
  if(vista!=='frontal')await desk.clock.fastForward(12800);
  else {
   await desk.waitForFunction(id=>[...document.querySelector('[data-bf-galeria-lista]').options].some(o=>o.value===id),id);
   assert.equal(await visor.isVisible(),false);
   console.log('Primeira foto listada (pausado), relógio real:',Date.now()-inicia,'ms');
   await desk.getByRole('button',{name:'Acompanhar foto mais recente'}).click();
  }
  await desk.waitForFunction(id=>document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img')?.src.includes(id)&&document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img').naturalWidth>0,id);
  if(vista==='frontal')console.log('Primeira foto, relógio real:',Date.now()-inicia,'ms');
  assert.ok(await visor.isVisible());assert.match(await src.getAttribute('src'),new RegExp(id));
 }
 assert.equal(wasSigned.filter(([c])=>c==='desk').length,3);
 const current=await src.getAttribute('src');
 await desk.getByRole('button',{name:'Girar à direita'}).click();
 assert.match(await quadro.getAttribute('style'),/rotate\(90deg\)/);
 assert.equal(await src.getAttribute('src'),current);
 await desk.getByRole('button',{name:'Ajustar à tela'}).click();
 assert.match(await quadro.getAttribute('style'),/rotate\(0deg\)/);
 await desk.locator('[data-bf-marca-tipo]').selectOption('Mento');
 await quadro.click();
 assert.equal(await desk.locator('[data-bf-marcas] span').innerText(),'● Mento');
 await desk.getByRole('button',{name:'Mostrar ou ocultar marcas'}).click();
 assert.equal(await desk.locator('[data-bf-marcas]').isVisible(),false);
 await desk.getByRole('button',{name:'Limpar marcas'}).click();
 assert.equal(await desk.locator('[data-bf-marcas] span').count(),0);
 assert.equal(await desk.locator('[data-bf-foto-vista="perfil_direito"]').isDisabled(),true);
 await desk.locator('[data-bf-foto-vista="frontal"]').click();
 const first=[...fotos.keys()][0];
 await desk.locator('[data-bf-galeria-lista]').selectOption(first);
 await desk.locator('[data-bf-galeria-ver]').click();
 await desk.waitForFunction(id=>document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img')?.src.includes(id),first);
 await desk.locator('#bf-em-visorfoto [data-z="1"]').click();
 await desk.locator('#bf-em-data').fill('2026-11-29');
 assert.match(await quadro.getAttribute('style'),/scale\(1.35\)/);
 const last=await salvar();
 await desk.clock.fastForward(12800);
 await desk.waitForFunction(id=>[...document.querySelector('[data-bf-galeria-lista]').options].some(o=>o.value===id),last);
 assert.match(await src.getAttribute('src'),new RegExp(first));
 falharLista=true;
 await desk.clock.fastForward(12800);
 await desk.getByText('Não foi possível conferir fotos nesta ficha.',{exact:true}).waitFor();
 assert.equal(await visor.isVisible(),false);
 await desk.clock.fastForward(12800);
 await desk.waitForFunction(id=>document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img')?.src.includes(id),first);
 await desk.getByRole('button',{name:'Acompanhar foto mais recente'}).click();
 await desk.waitForFunction(id=>document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img')?.src.includes(id),last);
 await desk.locator('#bf-em-paciente').selectOption(chart2);
 await desk.getByText('Nenhuma foto de evolução nesta ficha.',{exact:true}).waitFor();
 assert.equal(await src.getAttribute('src'),null);
 assert.equal(await visor.isVisible(),false);
 await desk.evaluate(()=>{NV.offline=true;});
 await desk.clock.fastForward(12800);
 assert.equal(await desk.evaluate(()=>document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img')?.getAttribute('src')??null),null);

 for(const [w,entry] of [[390,'/app/'],[1440,'/']]){
  const pg=await browser.newPage({viewport:{width:w,height:930},serviceWorkers:'block'});
  pg.on('pageerror',x=>errors.push(x.message));
  await route(pg);
  await setup(pg,entry,'estetmapa');
  if(w===390)await pg.evaluate(()=>{NV.papel='membro';S.config.acessos={'ensaio@example.test':'profissional'};render();});
  const passo=pg.locator('#bf-tr-painel [aria-current="step"]');
  const width=async()=>assert.equal(await pg.evaluate(()=>document.documentElement.scrollWidth),w);
  await pg.getByRole('button',{name:'Iniciar atendimento',exact:true}).click();
  await pg.locator('#bf-tr-paciente').selectOption('P1');
  await pg.locator('#bf-tr-iniciar').click();
  await pg.getByRole('button',{name:'Tirar foto com a câmera'}).waitFor();
  await width();
  assert.equal(await passo.innerText(),'Foto');
  assert.equal(await pg.locator('#bf-tr-avancar-foto').count(),0);
  assert.equal(await pg.locator('#bf-em-figura').count(),0);
  await pg.locator('#bfFCCamera').setInputFiles({name:'foto-ficticia.png',mimeType:'image/png',buffer:image});
  await pg.locator('#bfFCPreview').waitFor();await pg.locator('#bfFCVista').selectOption('frontal');
  await pg.locator('#bfFCExp').selectOption('repouso');await pg.locator('#bfFCConfirma').check();
  await pg.locator('#bfFCGuardar').click();
  await pg.waitForFunction(()=>document.querySelector('#bf-em-visorfoto [data-bf-galeria-visor] img')?.naturalWidth===24);
  assert.equal(await pg.evaluate(()=>UI.view),'estetmapa');
  await pg.getByRole('button',{name:'Girar à direita'}).click();
  assert.match(await pg.locator('[data-bf-foto-quadro]').getAttribute('style'),/rotate\(90deg\)/);
  await pg.locator('#bf-tr-avancar-foto').click();
  assert.equal(await passo.innerText(),'Evolução');await width();
  await pg.locator('#bf-tr-evoluir').click();assert.equal(await passo.innerText(),'Evolução');
  await pg.locator('#bf-tr-evolucao').fill('Evolução fictícia.');
  await pg.locator('#bf-tr-evoluir').click();
  await pg.locator('#bf-em-im').waitFor();assert.equal(await passo.innerText(),'Aplicação');
  assert.equal(await pg.locator('#bf-tr-ir-anamnese').count(),0);await width();
  await pg.locator('#bf-em-im').click();
  await pg.locator('#bf-em-produto').fill('Registro fictício');await pg.locator('#bf-em-lote').fill('FICTICIO');
  await pg.locator('#bf-em-validade').fill('2028-11-24');await pg.locator('#bf-em-form [name=realizada]').check();
  await pg.getByRole('button',{name:'Guardar registro',exact:true}).click();
  await pg.locator('#bf-tr-ir-anamnese').click();
  assert.equal(await passo.innerText(),'Anamnese');await width();
  await pg.locator('#bf-tr-concluir').click();assert.equal(await passo.innerText(),'Anamnese');
  await pg.locator('#bf-tr-historico').fill('Histórico de ensaio.');
  // A escrita de outra sessão é simulada no armazenamento da ficha fictícia.
  await pg.evaluate(w=>{const chart=window.__testRows.bf_prontuarios[0];chart.atualizado_em='2026-11-27T12:01:00Z';
    chart.anamnese={alergias:'Informação registrada em outra sessão.',...(w===1440?{historico:'Histórico da outra sessão.'}:{})};},w);
  await pg.locator('#bf-tr-concluir').click();
  assert.equal(await pg.locator('#bf-tr-historico').inputValue(),'Histórico de ensaio.');
  if(w===1440){
   const conflict=pg.getByRole('combobox',{name:'Qual texto usar em Histórico clínico?'});
   await conflict.waitFor();assert.equal(await pg.locator('#bf-tr-concluir').isDisabled(),true);
   await conflict.selectOption('local');
  }else{
   await pg.getByText(/As mudanças de outro aparelho foram reunidas/).waitFor();
   assert.equal(await pg.locator('#bf-tr-revisar-historico').count(),0);
  }
  assert.equal(await pg.locator('#bf-tr-alergias').inputValue(),'Informação registrada em outra sessão.');
  assert.equal(await pg.evaluate(()=>UI.view),'estetmapa');
  await pg.locator('#bf-tr-concluir').click();
  await pg.getByText('Aplicações registradas no mapa',{exact:true}).waitFor();await width();
  assert.equal(await pg.locator('#bfalergias').inputValue(),'Informação registrada em outra sessão.');
  assert.equal(await pg.evaluate(()=>UI.view),'bfclinico');
  assert.equal(await pg.evaluate(()=>UI.param),chart);
  assert.equal(await pg.locator('#bfanobs').inputValue(),'Histórico de ensaio.');
  assert.equal(await pg.getByText('Evolução fictícia.',{exact:true}).count(),1);
  assert.equal(await pg.getByText('Registro fictício',{exact:true}).count(),1);
  await pg.getByText(/Foto de evolução|Fotos de evolução/).first().waitFor();
  const persisted=await pg.evaluate(()=>({
   fotos:window.__testRows.bf_acessos_prontuario.map(row=>[row.prontuario_id,row.tela]),
   charts:window.__testRows.bf_prontuarios,
   evo:window.__testRows.bf_evolucoes,
   passes:window.__testRows.bf_estetmapa_registros
  }));
  assert.deepEqual(persisted.fotos,[[chart,'estetmapa'],[chart,'anexos'],[chart,'bfclinico'],[chart,'evolucoes'],[chart,'anexos']]);
  assert.equal(persisted.charts.length,2);
  assert.equal(persisted.evo.length,1);assert.equal(persisted.evo[0].prontuario_id,chart);
  assert.equal(persisted.passes.length,2);assert.equal(persisted.passes[1].prontuario_id,chart);
  await pg.evaluate(()=>{window.__testRows.bf_prontuarios.splice(1,1);go('estetmapa');});
  await pg.getByRole('button',{name:'Iniciar atendimento',exact:true}).click();
  await pg.locator('#bf-tr-paciente').selectOption('P2');
  await pg.locator('#bf-tr-iniciar').click();
  await pg.getByRole('button',{name:'Tirar foto com a câmera'}).waitFor();
  assert.equal(await pg.evaluate(()=>window.__testRows.bf_prontuarios.filter(row=>row.paciente_ref==='P2').length),1);
  await pg.evaluate(()=>{NV.papel='membro';S.config.acessos={'ensaio@example.test':'recepcao'};go('estetmapa');});
  assert.equal(await pg.locator('#bf-em-trilha').count(),0);assert.equal(await pg.locator('#bf-tr-painel').count(),0);
  await pg.evaluate(chart=>go('bfclinico',chart),chart);assert.notEqual(await pg.evaluate(()=>UI.view),'bfclinico');
  await pg.close();
 }
 console.log('PASS: atendimento guiado de Biomedicina, 390/1440, foto → evolução → aplicação → anamnese → prontuário, acesso protegido.');
 assert.deepEqual(errors,[]);
 assert.equal(await desk.evaluate(()=>document.documentElement.scrollWidth),1440);
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
 console.log('PASS: celular 390 → notebook 1440, quatro envios, três trocas automáticas, seleção manual preservada, retorno ao mais recente e ficha distinta bloqueada sem recarregar.');
}finally{if(browser)await browser.close();srv.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
