import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const b=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const origin='http://127.0.0.1:8099';
fs.mkdirSync('test-modelos-output',{recursive:true});
try{for(const width of [390,1440]){
 const page=await b.newPage({viewport:{width,height:1000},serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text())});
 await page.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());
 for(const seg of ['bio','odonto']){
  await page.goto(origin+'/painel-mestre/previa.html#'+seg,{waitUntil:'load'});await page.reload();
  await page.locator(seg==='bio'?'#bf-em-paciente':'#bfoPaciente').selectOption({index:1});
  const panel=page.locator('[data-bfvc-panel]').first();await panel.locator('summary').click();
  const stage=panel.locator('[data-bfvc-detailed]'),canvas=stage.locator('canvas');
  await canvas.waitFor({timeout:90000,state:'visible'});
  assert.equal(await panel.locator('[data-bfvc-real]').getAttribute('aria-pressed'),'true');
  assert.match(await panel.locator('[data-bfvc-model-status]').innerText(),/Modelo texturizado genérico/);
  const before=await canvas.screenshot({path:'test-modelos-output/'+seg+'-'+width+'-frente.png'});
  await panel.locator('[data-bfvc-view="90"]').click();
  assert.notDeepEqual(await canvas.screenshot(),before,'giro deve mudar projeção');
  await panel.locator('[data-bfvc-view="0"]').click();
  if(seg==='bio'){
   await panel.locator('[data-bfvc-sex]').selectOption('masculino');
   await page.waitForFunction(()=>document.querySelector('[data-bfvc-panel] [data-bfvc-detailed]')?.dataset.bfRenderedSex==='masculino');
   await panel.locator('[data-bfvc-profile]').selectOption('negro');
   const shaved=await canvas.screenshot();
   await panel.locator('[data-bfvc-beard]').selectOption('1');
   await page.waitForFunction(()=>document.querySelector('[data-bfvc-panel] [data-bfvc-detailed]')?.dataset.bfRenderedBeard==='true');
   assert.notDeepEqual(await canvas.screenshot({path:'test-modelos-output/bio-'+width+'-barba.png'}),shaved,'barba precisa alterar imagem');
   assert.equal(await stage.getAttribute('data-bf-unexpected-morphs'),'0','sem deformações não selecionadas');
   assert.equal(await stage.getAttribute('data-bf-active-morphs'),'1','só o modelo masculino está ativo');
   await panel.locator('.bfvc-shape summary').click();
   const prev=await canvas.screenshot();
   await panel.locator('[data-bfvc-shape="nose_width"]').evaluate(e=>{e.value='.7';e.dispatchEvent(new Event('change',{bubbles:true}))});
   assert.notDeepEqual(await canvas.screenshot(),prev,'morfologia precisa alterar imagem');
   const routes=page.locator('#bfvc-routes');
   await routes.locator('[name=via]').selectOption({label:'Intramuscular'});
   await routes.locator('[data-bfvc-detailed]:not([hidden]) canvas').waitFor({timeout:90000,state:'visible'});
   const bodyStage=routes.locator('[data-bfvc-detailed]');
   for(const sex of ['feminino','masculino']){
    await routes.locator('[data-bfvc-sex]').selectOption(sex);
    await page.waitForFunction(sex=>document.querySelector('#bfvc-routes [data-bfvc-detailed]')?.dataset.bfRenderedSex===sex,sex);
    assert.equal(await bodyStage.getAttribute('data-bf-unexpected-morphs'),'0');
    assert.equal(await bodyStage.getAttribute('data-bf-active-morphs'),'1');
    await bodyStage.locator('canvas').screenshot({path:'test-modelos-output/corpo-'+sex+'-'+width+'.png'});
   }
   assert.ok(await routes.locator('button[type=submit]').isDisabled(),'prévia jamais grava');
  }else assert.equal(await page.locator('[data-bfo-dente]').count(),32);
  await panel.locator('[data-bfvc-map]').click();assert.ok(await panel.locator('[data-bfvc-canvas]').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'rolagem lateral');
  console.log(seg,width,'modelo texturizado padrão, rotação, retorno ao mapa conferidos');
 }
 assert.equal(errors.length,0,errors.join('\n'));await page.close();
}}finally{await b.close()}
