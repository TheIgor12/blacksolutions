import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await b.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
 const origin='http://127.0.0.1:8099';const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());
 for(const seg of ['bio','odonto']){
  await page.goto(origin+'/painel-mestre/previa.html#'+seg,{waitUntil:'load'});await page.reload();
  await page.locator(seg==='bio'?'#bf-em-paciente':'#bfoPaciente').selectOption({index:1});
  const panel=page.locator('[data-bfvc-panel]').first();await panel.locator('summary').click();
  await panel.locator('[data-bfvc-real]').click();
  await panel.locator('[data-bfvc-detailed]:not([hidden]) canvas').waitFor({timeout:60000,state:'visible'});
  assert.match(await panel.locator('[data-bfvc-model-status]').innerText(),/Modelo texturizado genérico/);
  const canvas=panel.locator('[data-bfvc-detailed] canvas');
  const before=await canvas.screenshot();
  await panel.locator('[data-bfvc-view="90"]').click();await page.waitForTimeout(200);
  assert.notDeepEqual(await canvas.screenshot(),before,'giro deve mudar projeção');
  if(seg==='bio'){await panel.locator('[data-bfvc-sex]').selectOption('masculino');await page.waitForTimeout(1800);await panel.locator('[data-bfvc-profile]').selectOption('negro');}
  await panel.locator('[data-bfvc-map]').click();
  assert.ok(await panel.locator('[data-bfvc-canvas]').isVisible());
  if(seg==='odonto')assert.equal(await page.locator('[data-bfo-dente]').count(),32);
  console.log(seg,'GLB carregado, rotação e retorno ao mapa conferidos');
 }
 assert.equal(errors.length,0,errors.join('\n'));
}finally{await b.close()}
