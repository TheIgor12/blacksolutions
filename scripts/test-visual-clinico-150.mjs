import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:8099';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390,serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  for(const seg of ['bio','odonto']){
   await page.goto(origin+'/painel-mestre/previa.html#'+seg,{waitUntil:'load'});
   // Hash-only navigation may keep the prior module, so reload each fixture.
   await page.reload({waitUntil:'load'});
   const select=page.locator(seg==='bio'?'#bf-em-paciente':'#bfoPaciente');
   await select.waitFor({state:'visible'});
   await select.selectOption({index:1});
   if(seg==='bio'){
    assert.equal(await page.locator('[data-bfvc-panel=face],[data-bfvc-panel=body]').count(),0);
    const routes=page.locator('#bfvc-routes');await routes.waitFor({state:'visible'});
    for(const via of ['Intramuscular','Endovenosa','Subcutânea','Intradérmica','Anestesia']){
     await routes.locator('[name=via]').selectOption({label:via});
     const img=routes.locator('[data-bfvc-body] img');await img.waitFor({state:'visible'});
     await img.evaluate(el=>el.decode());
     await routes.locator('[data-bfvc-vista=costas]').click();
     assert.match(await img.getAttribute('src'),/corpo_costas/);
     await img.evaluate(el=>el.decode());
     await routes.locator('[data-bfvc-vista=frente]').click();
     assert.match(await img.getAttribute('src'),/corpo_frente/);
     await img.evaluate(el=>el.decode());
    }
    await routes.locator('[name=regiao]').fill('Região fictícia');
    await routes.locator('[name=anestesia]').selectOption({label:'Tópica'});
    await routes.locator('[name=dispositivo]').selectOption({label:'Scalp (agulha com asas)'});
    assert.ok(await routes.locator('button[type=submit]').isDisabled(),'Previa jamais grava');
    assert.equal(await routes.locator('canvas').count(),0,'Não exibir modelo humano reprovado');
   }else{
   const panel=page.locator('[data-bfvc-panel]').first();
   await panel.waitFor({state:'visible'});
   await panel.locator('summary').click();
   await panel.locator('[data-bfvc-map]').click();
   const canvas=panel.locator('[data-bfvc-canvas]');await canvas.waitFor({state:'visible'});
   const image=()=>canvas.evaluate(c=>c.toDataURL());
   const start=await image();
   await panel.locator('[data-bfvc-view="90"]').click();
   assert.notEqual(await image(),start,'rotacao precisa alterar a geometria projetada');
   assert.equal(await panel.locator('[data-bfvc-angle]').innerText(),'90°');
   await panel.locator('[data-bfvc-view="180"]').click();
   assert.equal(await panel.locator('[data-bfvc-angle]').innerText(),'180°');
   await panel.locator('[data-bfvc-view="270"]').click();
   assert.equal(await panel.locator('[data-bfvc-angle]').innerText(),'270°');
    await panel.locator('[data-bfvc-view="0"]').click();
    const dent=await canvas.boundingBox();
    await canvas.click({position:{x:dent.width*(249/560),y:dent.height*(149/430)}});
    await page.locator('[data-bfo-dente="11"][aria-pressed="true"]').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-bfo-dente]').count(),32);
    await page.locator('[data-bfo-modo=d]').click();
    assert.equal(await page.locator('[data-bfo-dente]').count(),20);
   }
   const sw=await page.evaluate(()=>document.documentElement.scrollWidth);
   if(sw>width+1)console.log('Elementos fora da tela:',await page.evaluate(()=>[...document.querySelectorAll('*')].map(e=>({tag:e.tagName,id:e.id,cl:String(e.className),right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width})).filter(x=>x.right>innerWidth+1).slice(0,25)));
   assert.ok(sw<=width+1,'rolagem horizontal '+seg+' '+width+' '+sw);
   assert.equal(errors.length,0,errors.join('\n'));
   console.log(engine.name(),width,seg,'OK');
  }
  await page.close();
 }}finally{await browser.close()}
}
