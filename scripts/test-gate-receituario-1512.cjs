/* Ensaio dos pontos de entrada reais com autenticação e arquivos fictícios. */
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.BF_PLAYWRIGHT || 'playwright');
const base=path.resolve(__dirname,'..');
const deps=process.env.BF_QA_PDF_DEPS||path.join(__dirname,'..','node_modules');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'), url=decodeURIComponent(u.pathname);
 let p=path.resolve(base,'.'+url);if(!p.startsWith(base+path.sep)&&p!==base){res.writeHead(403).end();return}
 try{if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');
 const f=fs.readFileSync(p);res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'}).end(f);
 }catch(_){res.writeHead(404).end()}
});
const set=(page,segment,screen)=>page.evaluate(({segment,screen})=>{
 const review={clinic:'20000000-0000-0000-0000-000000000001',user:'10000000-0000-0000-0000-000000000001',chart:'30000000-0000-0000-0000-000000000001'};
 const rows={bf_prontuarios:[{id:review.chart,clinica_id:review.clinic,paciente_ref:'P1',segmento:segment,anamnese:{}}],
 bf_profissionais:[{id:'40000000-0000-0000-0000-000000000001',user_id:review.user,clinica_id:review.clinic,ativo:true,segmento:segment}],
 bf_odontogramas:[],bf_evolucoes:[],bf_anexos_clinicos:[],bf_catalogo_servicos:[],bf_documentos_clinicos:[],bf_receituario_modelos:[],bf_receituario_documentos:[],bf_estetmapa_registros:segment==='biomedicina'?[{id:'50000000-0000-0000-0000-000000000001',clinica_id:review.clinic,prontuario_id:review.chart,sessao_id:'60000000-0000-0000-0000-000000000001',sessao_data:'2026-11-21',criado_em:'2026-11-21T18:00:00Z',vista:'frontal',regiao:'fronte',lado:'central',produto:'Produto fictício anterior',quantidade:1,unidade:'ml',lote:'LOTE-A',validade:'2027-12-31',observacoes:''}]:[],bf_acessos_prontuario:[]};
 window.__testRows=rows;
 window.__rxAllowed=true; window.__auditAllowed=true;
 function query(t){
 let ids=[],w=null,change=null,selSingle=false,max=Infinity,start=0;const q={select(){return q},eq(k,v){ids.push([k,v]);return q},order(){return q},
 limit(n){max=n;return q},range(a,b){start=a;max=b-a+1;return q},not(){return q},in(){return q},lte(){return q},gte(){return q},
 update(a){change=a;return q},insert(a){w=Array.isArray(a)?a:[a];return q},maybeSingle(){selSingle=true;return q},single(){selSingle=true;return q},
 then(ok,fail){return Promise.resolve().then(()=>{
 if(w){const out=w.map(x=>({...x,id:x.id||crypto.randomUUID(),criado_em:new Date().toISOString()}));(rows[t]??=[]).push(...out);return {data:selSingle?out[0]:out,error:null}}
 const hit=(rows[t]||[]).filter(x=>ids.every(([k,v])=>x[k]===v)).slice(start,start+max);if(change)hit.forEach(x=>Object.assign(x,change));return {data:selSingle?(hit[0]||null):hit,error:null};
 }).then(ok,fail)}};
 return q;
 }
 S=defaultState();S.config.clinica='Clínica de ensaio';S.config.segmento=segment;S.config.plano='completo';UI.planoPerguntado=true;UI.segPerguntado=true;closeModal();
 S.pacientes=[{id:'P1',nome:'Paciente fictício A',telefone:''},{id:'P2',nome:'Paciente fictício B',telefone:''}];
 UI.auth=null;NV.ativa=true;NV.offline=false;NV.papel='admin';NV.clinicaId=review.clinic;NV.segmento=segment;NV.sessao={user:{id:review.user,email:'ensaio@example.test'}};
 window.__stored=new Map();
 NV.sb={from:query,storage:{from:bucket=>({download:async key=>({data:window.__stored.get(key),error:!window.__stored.has(key)}),upload:async (key,file)=>{window.__stored.set(key,file);return {data:true,error:null}}})},rpc:async(name,p)=>{
 if(name==='bf_receituario_pode_emitir')return {data:window.__rxAllowed,error:null};
 if(name==='bf_auditar_leitura_prontuario'){
 if(!window.__auditAllowed)return {data:false,error:null};
 const tela={ficha_aberta:'bfclinico',odontograma_lido:'odontomapa',mapa_lido:'estetmapa'}[p.ac];
 if(tela)rows.bf_acessos_prontuario.push({clinica_id:review.clinic,prontuario_id:p.f,paciente_ref:'P1',usuario_id:review.user,tela,aberto_em:new Date().toISOString()});
 return {data:true,error:null};
 }
 return {data:null,error:null};
 }};
 window.bfTalDetetar=false;
 go(screen);
},{segment,screen});
(async()=>{
 let b,p;try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 let args=['--no-sandbox'],executablePath=process.env.BF_CHROMIUM;
 if(process.env.BF_SPARTICUZ){
 const h=(await import(pathToFileURL(process.env.BF_SPARTICUZ).href)).default;
 executablePath=await h.executablePath();args=h.args;
 }
 b=await chromium.launch({headless:true,executablePath,args});
 p=await b.newPage({serviceWorkers:'block'});p.setDefaultTimeout(10000);
 await p.addInitScript(v=>localStorage.setItem('bfNovidade',v),JSON.parse(fs.readFileSync(path.join(base,'versao.json'),'utf8')).versao);
 await p.route('**/*',route=>{
 const request=route.request().url();
 if(request.startsWith(url))return route.continue();
 if(request==='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js')return route.fulfill({contentType:'text/javascript',path:path.join(deps,'qrcode-generator/qrcode.js')});
 if(request==='https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js')return route.fulfill({contentType:'text/javascript',path:path.join(deps,'pdf-lib/dist/pdf-lib.min.js')});
 return route.abort();
 });
 const errors=[];p.on('pageerror',x=>errors.push(String(x)));
 {
 const [segment,screen,heading]=['odontologia','odontomapa','Odontograma'];
  for(const [width,entry] of [[390,'/app/'],[1440,'/']]){
   await p.setViewportSize({width,height:930});
   await p.goto(url+entry,{waitUntil:'load'});await set(p,segment,screen);
   const app=p.locator('#app');assert.match(await app.innerText(),new RegExp(heading,'i'));
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,segment+': rolagem lateral '+width);
   assert.equal(await p.evaluate(()=>menuItens().some(x=>x[0]==='odontomapa')),segment==='odontologia');
   assert.equal(await p.evaluate(()=>menuItens().some(x=>x[0]==='estetmapa')),segment==='biomedicina');
    await p.locator('#bfoPaciente').selectOption('P1');
    await p.locator('[data-bfo-dente="11"]').click();
    await p.locator('[data-bfo-face="v"]').click();
    await p.locator('#bfoAchado').selectOption('carie');await p.locator('#bfoObs').fill('Nota fictícia de validação.');
    await p.locator('[data-bfo-cancelar="face"]').click();
    assert.equal(await p.evaluate(()=>window.__testRows.bf_odontogramas.length),0);
    await p.locator('[data-bfo-face="v"]').click();await p.locator('#bfoAchado').selectOption('carie');await p.locator('#bfoSalvar').click();
    await p.waitForFunction(()=>window.__testRows.bf_odontogramas.length===1);
    assert.equal(await p.evaluate(()=>window.__testRows.bf_odontogramas[0].dentes['11'].face),'v');
    await p.locator('[data-bfo-modo="d"]').click();assert.equal(await p.locator('[data-bfo-dente]').count(),20);
    await p.locator('[data-bfo-aba="perio"]').click();
    assert.match(await app.innerText(),/Sangramento à sondagem/);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,segment+': rolagem após abrir o prontuário '+width);
   if(width===390){
     const field=segment==='odontologia'?p.locator('#bfoPaciente'):p.locator('#bf-em-paciente');
     assert.ok((await field.boundingBox()).height>=46);
     assert.equal(await field.evaluate(e=>getComputedStyle(e).fontSize),'16px');
     assert.equal(await p.evaluate(()=>window.bfPes3dCabe()),false);
   }
   assert.equal(await p.evaluate(()=>window.__testRows.bf_acessos_prontuario.at(-1).tela),screen);
   if(process.env.BF_QA_SHOTS)await p.screenshot({path:path.join(process.env.BF_QA_SHOTS,segment+'-'+width+'.png'),fullPage:true});
   await p.evaluate(()=>go('bfclinico'));
   await p.getByRole('button',{name:'Abrir / criar',exact:true}).click();
   await p.locator('#bfanobs').fill('Anamnese odontológica fictícia.');
   await p.getByRole('button',{name:'Salvar anamnese',exact:true}).click();
   await p.waitForFunction(()=>document.querySelector('#bfanobs')?.value==='Anamnese odontológica fictícia.'&&window.__testRows.bf_prontuarios[0].anamnese.historico==='Anamnese odontológica fictícia.');
   await p.locator('#bfevol').fill('Evolução odontológica fictícia.');
   await p.locator('#bfintercorrencia').check();
   await p.getByRole('button',{name:'Registrar evolução',exact:true}).click();
   await p.getByText('Evolução odontológica fictícia.',{exact:true}).waitFor();
   assert.equal(await p.evaluate(()=>window.__testRows.bf_evolucoes.find(x=>x.conteudo==='Evolução odontológica fictícia.').intercorrencia),true);
   assert.equal(await p.evaluate(()=>window.__testRows.bf_acessos_prontuario.at(-1).tela),'bfclinico');
   await p.locator('#bfdoctype').selectOption('receituario');
   await p.locator('#bfdoctitle').fill('Receituário odontológico fictício');
   await p.locator('#bfdoctext').fill('Documento clínico fictício sem medicamento.');
   await p.getByRole('button',{name:'Guardar rascunho',exact:true}).click();
   await p.waitForFunction(()=>window.__testRows.bf_documentos_clinicos.length===1);
   assert.equal(await p.evaluate(()=>window.__testRows.bf_documentos_clinicos[0].status),'rascunho');
   await p.evaluate(()=>{window.__auditAllowed=false;go('agenda');go('bfclinico')});
   await p.getByRole('button',{name:'Abrir / criar',exact:true}).click();
   await p.getByText('Não foi possível confirmar o registro de acesso. Tente novamente com a sincronização ativa.',{exact:true}).last().waitFor();
   assert.equal(await p.locator('#bfevol').count(),0);
   await p.evaluate(()=>{window.__auditAllowed=true;go('receituario')});
   await p.getByText('Ainda não há PDF de receituário cadastrado.',{exact:true}).waitFor();
   assert.equal(await p.getByRole('button',{name:'Gerar rascunho PDF',exact:true}).count(),0);
   p.once('dialog',d=>d.accept());
   await p.getByRole('button',{name:'+ Nova receita (pop-up)',exact:true}).click();
   const form=p.locator('#bf-doc-form');await form.waitFor();
   await form.locator('select').first().selectOption('P1');
   await form.locator('[data-med="0"][data-key="nome"]').fill('Item Fictício A');
   await form.locator('[data-med="0"][data-key="tipo"]').selectOption('Manipulado');
   await form.locator('[name="farmacia"]').fill('Farmácia Fictícia A');
   await form.getByRole('button',{name:'Salvar rascunho',exact:true}).click();
   await p.waitForFunction(()=>S.receitasDocs?.length===1);
   const draft=await p.evaluate(()=>S.receitasDocs.at(-1));
   assert.deepEqual([draft.pid,draft.status,draft.meds[0].tipo,draft.farmacia],['P1','rascunho','Manipulado','Farmácia Fictícia A']);
   await p.evaluate(()=>{
    window.__prints=[];
    window.open=()=>({document:{open(){},write(html){window.__prints.push(html)},close(){}}});
   });
   await p.evaluate(async()=>{await window.bfDocPrint('receita',S.receitasDocs[0].id)});
   assert.equal(await p.evaluate(()=>__prints.length),1);
   assert.match(await p.evaluate(()=>__prints[0]),/RASCUNHO — SEM VALIDADE COMO PRESCRIÇÃO/);
   await p.evaluate(async()=>{window.__rxAllowed=false;await window.bfDocPrint('receita',S.receitasDocs[0].id);window.__rxAllowed=true});
   assert.equal(await p.evaluate(()=>__prints.length),1);
   if(fs.existsSync(path.join(deps,'pdf-lib'))){
    const pdf=await require(path.join(deps,'pdf-lib')).PDFDocument.create();pdf.addPage();
    await p.evaluate(bytes=>{
      const c=NV.clinicaId,u=NV.sessao.user.id,k=c+'/'+u+'/modelos/ficcao.pdf';
      window.__stored.set(k,new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
      window.__testRows.bf_receituario_modelos.push({id:'MODELO-F',clinica_id:c,user_id:u,segmento:'odontologia',pdf_path:k,profissional_nome:'Profissional fictício',identificacao_profissional:'IDENTIFICACAO FICTICIA'});
      go('agenda');go('receituario');
    },Array.from(await pdf.save()));
    await p.getByRole('button',{name:'Gerar rascunho PDF',exact:true}).waitFor();
    await p.locator('#bfrec-paciente').selectOption('P1');
    await p.locator('#bfrec-tipo').selectOption('receituario_simples');
    await p.locator('#bfrec-texto').fill('Receituario estritamente ficticio para teste de documento.');
    await p.getByRole('button',{name:'Gerar rascunho PDF',exact:true}).click();
    await p.getByText(/Confirme a responsabilidade profissional/).waitFor();
    assert.equal(await p.evaluate(()=>__testRows.bf_receituario_documentos.length),0);
    await p.locator('#bfrec-responsavel').check();
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:10000}),p.getByRole('button',{name:'Gerar rascunho PDF',exact:true}).click()]);
    await download.saveAs(path.join(process.env.BF_QA_SHOTS||require('node:os').tmpdir(),'rascunho-odonto-'+width+'.pdf'));
    const rx=await p.evaluate(()=>__testRows.bf_receituario_documentos[0]);
    assert.equal(rx.status,'rascunho');assert.equal(rx.paciente_ref,'P1');assert.match(rx.verificacao_token_hash,/^[a-f0-9]{64}$/);
    assert.match(rx.pdf_rascunho_sha256,/^[a-f0-9]{64}$/);
    await p.getByText(/QR de consulta no PDF/).waitFor();
    console.log(width+'px: PDF real produzido localmente, confirmação necessária, hash e QR do registro fictício.');
   }
   await p.evaluate(()=>{window.__rxAllowed=false;go('agenda');go('receituario')});
   await p.getByText(/perfil não está autorizado a produzir receituários/).waitFor();
   assert.equal(await p.getByRole('button',{name:'Gerar rascunho PDF',exact:true}).count(),0);
   assert.equal(await p.getByRole('button',{name:'+ Nova receita (pop-up)',exact:true}).count(),0);
   await p.evaluate(()=>go('paciente','P1'));
   await p.locator("button[onclick^=\"bfDocOpen('receita'\"]").click();
   await p.getByText('Sem autorização profissional para preparar este rascunho de receituário.',{exact:true}).last().waitFor();
   assert.equal(await p.locator('#bf-doc-form').count(),0);
   await p.evaluate(()=>{window.__rxAllowed=true;go('receituario')});
   p.once('dialog',d=>d.accept());
   await p.getByRole('button',{name:'+ Nova receita (pop-up)',exact:true}).click();
   await form.waitFor();
   await form.locator('select').first().selectOption('P1');
   await form.locator('[data-med="0"][data-key="nome"]').fill('Item sem autorização depois de abrir');
   await p.evaluate(()=>window.__rxAllowed=false);
   await form.getByRole('button',{name:'Salvar e gerar PDF',exact:true}).click();
   await p.getByText('Sem autorização profissional para preparar este rascunho de receituário.',{exact:true}).last().waitFor();
   assert.equal(await p.evaluate(()=>S.receitasDocs.length),1);
   assert.equal(await p.evaluate(()=>__prints.length),1);
   assert.equal(await form.isVisible(),true);
   await form.getByRole('button',{name:'Cancelar',exact:true}).click();
   await p.evaluate(()=>{go('bfclinico')});
   await p.getByRole('button',{name:'Abrir / criar',exact:true}).click();
   await p.locator('#bfdoctype').selectOption('receituario');
   await p.locator('#bfdoctitle').fill('Receituário sem permissão');
   await p.locator('#bfdoctext').fill('Documento clínico fictício sem autorização.');
   await p.getByRole('button',{name:'Guardar rascunho',exact:true}).click();
   await p.getByText('Sem autorização profissional para preparar este rascunho de receituário.',{exact:true}).last().waitFor();
   assert.equal(await p.evaluate(()=>__testRows.bf_documentos_clinicos.length),1);
   await p.locator('#bfdoctype').selectOption('termo');
   await p.getByRole('button',{name:'Guardar rascunho',exact:true}).click();
   await p.waitForFunction(()=>__testRows.bf_documentos_clinicos.length===2);
   assert.equal(await p.evaluate(()=>__testRows.bf_documentos_clinicos.at(-1).tipo),'termo');
   await p.evaluate(()=>{window.__rxAllowed=true;S.config.segmento='podologia';go('receituario')});
   await p.getByText('Ainda não há PDF de receituário cadastrado.',{exact:true}).waitFor();
   assert.equal(await p.getByRole('button',{name:'+ Nova receita (pop-up)',exact:true}).count(),0);
   await p.evaluate(()=>{S.config.segmento='odontologia';go('odontomapa')});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   console.log(width+'px: prontuário/acesso, anamnese, evolução com intercorrência, rascunho clínico e pop-up de receituário. Botão oculto sem autorização, atalho e salvamento revisados, termo comum preservado, Podologia sem pop-up de medicamentos.');
   await p.evaluate(()=>{
     NV.papel='membro';S.config.acessos={'ensaio@example.test':'recepcao'};
     S.config.perfis=[{id:'recepcao',nome:'Recepção',telas:['pacientes'],extras:{clinico:false}}];render();
   });
   assert.equal(await p.evaluate(()=>menuItens().some(x=>['odontomapa','estetmapa','acessosprontuario'].includes(x[0]))),false);
  }
 }
 assert.deepEqual(errors,[]);console.log('Playwright: raiz e /app/, 390 e 1440 pixels, módulos separados, recepção bloqueada, sem erros JavaScript.');
 }finally{if(b)await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
