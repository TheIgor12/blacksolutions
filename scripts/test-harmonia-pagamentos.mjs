import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:8099';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
  for(const path of ['/','/app/'])for(const width of [390,1440]){
   const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390,serviceWorkers:'block'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
   await page.goto(origin+path,{waitUntil:'load'});
   await page.waitForFunction(()=>typeof bfPayCommit==='function'&&typeof agModal==='function');
   await page.evaluate(()=>{
    NV.ativa=false;NV.sb=null;NV.clinicaId=null;UI.auth=null;S=defaultState();
    S.config.segmento='podologia';S.config.plano='completo';S.config.clinica='Teste visual';
    S.pacientes.push({id:'sintetico',nome:'Paciente fictício',celular:'',ativo:true});
    const a={id:'ag-teste',pacienteId:'sintetico',data:todayISO(),hora:'09:00',duracao:30,profissional:'Profissional fictícia',procedimento:'Teste',valor:287,status:'Atendido',extras:[],semPacote:true};
    S.agendamentos.push(a);sincLancAg(a);agModal(a.id);
   });
   const panel=page.locator('.bf-atend-fin');
   await panel.waitFor({state:'visible'});
   for(const sel of ['.agstr','#agVal','#bfpay','#bfpay-preco','#bfpay-aplicar','#bfpay-rows'])assert.equal(await panel.locator(sel).count(),1,sel);
   const measures=await page.evaluate(()=>{
    const p=document.querySelector('.bf-atend-fin'),m=p.closest('.modal'),w=m.closest('.modalw');
    const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
    const inputs=[...p.querySelectorAll('input:not([type=hidden]),select')].filter(visible).map(e=>({id:e.id||e.className,h:e.getBoundingClientRect().height,font:parseFloat(getComputedStyle(e).fontSize)}));
    return {window:innerWidth,doc:document.documentElement.scrollWidth,modal:m.scrollWidth,modalWidth:m.clientWidth,overlay:w.scrollWidth,overlayWidth:w.clientWidth,inputs,tati:!document.querySelector('#bf-tati-root')||getComputedStyle(document.querySelector('#bf-tati-root')).display==='none'};
   });
   console.log(engine.name(),path,width,JSON.stringify(measures));
   assert.ok(measures.doc<=width+1,'documento excede largura');
   assert.ok(measures.modal<=measures.modalWidth+1,'modal excede largura');
   assert.ok(measures.overlay<=measures.overlayWidth+1,'overlay excede largura');
   assert.ok(measures.tati,'Tati sobreposta');
   for(const i of measures.inputs){assert.ok(i.h>=45&&i.h<=47,'altura '+JSON.stringify(i));assert.ok(i.font>=16,'fonte '+JSON.stringify(i));}
   await page.locator('.bfpay-amount').nth(0).fill('100');
   await page.locator('#bfpay button[onclick="bfPayAdd()"]').click();
   await page.locator('.bfpay-amount').nth(1).fill('150');
   await page.locator('#bfpay button[onclick="bfPayAdd()"]').click();
   await page.locator('.bfpay-form').nth(2).selectOption({label:'Dinheiro'});
   await page.locator('.bfpay-amount').nth(2).fill('37');
   assert.match(await page.locator('#bfpay-total').innerText(),/287,00/);
   await page.locator('#bfpay-aplicar').selectOption('sim');
   await page.locator('#bfpay-desconto').fill('10');
   assert.match(await page.locator('#bfpay-hint').innerText(),/277,00/);
   assert.equal(errors.length,0,errors.join('\n'));
   await page.close();
  }
 }finally{await browser.close()}
}
console.log('Layout e pagamento misto: 8 combinações em Chromium e WebKit, sem acesso à produção.');
