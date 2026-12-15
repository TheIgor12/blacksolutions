/**
 * BlackFlow: release smoke checks, zero dependencies or API credentials.
 * Run with: node scripts/auditar-release.mjs
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const read=(p)=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const version=JSON.parse(read('versao.json')).versao;
const html=read('index.html'),app=read('app/index.html');
const raiz=new URL('../',import.meta.url);
/* Quem roda a cada publicacao sai do registro, e nao de uma lista escrita a
   mao aqui dentro. Era assim ate 14/12/2026, e por isso 59 dos 72 scripts
   nunca eram executados: tinham sido escritos para uma versao e esquecidos.
   O registro tambem e cobrado por test-nenhum-teste-orfao.mjs, que nao deixa
   aparecer script sem dono. */
const registro=JSON.parse(read('scripts/registro-de-testes.json'));
const daAuditoria=Object.entries(registro.scripts).filter(([,v])=>v.como==='auditoria').map(([n])=>n).sort();
const pedeServidor=daAuditoria.some(n=>registro.scripts[n].precisa==='navegador e servidor');

/* Varios testes de navegador foram escritos esperando um servidor ja de pe em
   127.0.0.1:8099. Nenhum sobe o proprio. A auditoria sobe um e derruba no fim,
   para o teste nao depender de alguem lembrar de fazer isso antes.
   Precisa ser outro processo: execFileSync trava o laco de eventos deste, e um
   servidor aqui dentro nunca chegaria a atender ninguem. */
let servidor=null;
if(pedeServidor){
 const {spawn}=await import('node:child_process');
 const base=fileURLToPath(raiz);
 const codigo=`const http=require('http'),fs=require('fs'),path=require('path');
const base=${JSON.stringify(base)};
const tipos={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.mjs':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.glb':'model/gltf-binary','.wasm':'application/wasm'};
http.createServer((q,r)=>{try{
 let alvo=decodeURIComponent(new URL(q.url,'http://x').pathname);
 if(alvo.endsWith('/'))alvo+='index.html';
 const arq=path.join(base,alvo);
 if(!arq.startsWith(base))throw new Error('fora da pasta');
 r.writeHead(200,{'Content-Type':tipos[path.extname(arq)]||'application/octet-stream'}).end(fs.readFileSync(arq));
}catch(e){r.writeHead(404).end('')}}).listen(8099,'127.0.0.1',()=>console.log('pronto'));`;
 servidor=spawn(process.execPath,['-e',codigo],{stdio:['ignore','pipe','pipe']});
 servidor.stdout.resume();servidor.stderr.resume();

 /* ANTES AQUI MORAVA UMA FALHA ALEATORIA.
    A espera era um unico aviso no stdout com seis segundos de prazo. Passado o
    prazo, a auditoria matava o servidor e seguia dizendo que ia usar "o que ja
    estiver de pe". Quando nao havia nenhum, TODOS os testes de navegador
    falhavam com ERR_CONNECTION_REFUSED, um de cada vez, e cada execucao
    acusava um teste diferente. Em 15/12/2026 isso reprovou
    test-recepcao-cnpj.cjs numa rodada e test-caixa-segmentos-158.mjs noutra,
    nos dois casos com o produto inteiro certo.
    Portao que reprova a esmo e portao em que ninguem acredita, e portao em que
    ninguem acredita acaba ignorado no dia em que esta certo.
    Agora a espera e pela porta responder de verdade, com prazo folgado, e nao
    responder e motivo para parar com uma frase so, em vez de produzir vinte
    falhas confusas. */
 const esperarPorta=async()=>{
  const prazo=Date.now()+30000;
  while(Date.now()<prazo){
   try{
    const r=await fetch('http://127.0.0.1:8099/',{signal:AbortSignal.timeout(2000)});
    if(r.ok||r.status===404)return true;
   }catch(e){}
   await new Promise(ok=>setTimeout(ok,200));
  }
  return false;
 };
 const atende=await esperarPorta();
 if(!atende){
  try{servidor.kill()}catch(e){}
  console.error('O servidor de ensaio nao atendeu em 127.0.0.1:8099 depois de 30 segundos.');
  console.error('Sem ele, todo teste de navegador falha com ERR_CONNECTION_REFUSED,');
  console.error('e a mensagem nao tem nada a ver com o defeito que o teste procura.');
  console.error('A auditoria para aqui de proposito, para nao reprovar o produto a esmo.');
  process.exit(1);
 }
 console.log('Servidor de ensaio respondendo em 127.0.0.1:8099.');
}
try{
 const repetidos=[];
 for(const teste of daAuditoria){
  const t0=Date.now();
  /* Teste de navegador sofre com disputa de recurso: varios chromium em
     sequencia, e um clique que chega tarde derruba uma espera de 30s. Uma
     repeticao resolve, e ela e anunciada em voz alta. Falhar duas vezes
     continua reprovando a publicacao, que e o que importa. Silenciar a
     repeticao seria esconder instabilidade, entao o nome vai no resumo. */
  const deNavegador=String(registro.scripts[teste].precisa||'').includes('navegador');
  try{
   execFileSync(process.execPath,[fileURLToPath(new URL('./'+teste,import.meta.url))],{stdio:'inherit'});
  }catch(e){
   if(!deNavegador)throw e;
   console.log('\n  >> '+teste+' falhou e vai ser repetido uma vez.\n');
   repetidos.push(teste);
   execFileSync(process.execPath,[fileURLToPath(new URL('./'+teste,import.meta.url))],{stdio:'inherit'});
  }
  const seg=((Date.now()-t0)/1000).toFixed(1);
  if(Number(seg)>20)console.log('  ('+teste+' levou '+seg+'s)');
 }
 if(repetidos.length)console.log('\nPrecisaram de uma segunda tentativa: '+repetidos.join(', ')+
  '\nPassaram, mas sao instaveis. Vale olhar antes que virem falha de verdade.\n');
}finally{ if(servidor){try{servidor.kill()}catch(e){}} }
const arquivos=fs.readdirSync(raiz).filter(n=>/^bf-.*\.js$/.test(n)).sort();
const referencias=[...new Set([...html.matchAll(/['"]\.\/(bf-[\w-]+\.(?:js|css)\?v=[\d.]+)['"]/g)].map(m=>m[1]))];
assert.ok(referencias.length>=arquivos.length);
const sufixo=version.split('.').slice(1).join('');
assert.ok(html.includes("const NOVIDADES={versao:'"+version+"'"));
assert.ok(read('DIRETRIZES.md').includes('Regras invioláveis'));
assert.match(version,/^\d+\.\d+\.\d+$/);
assert.equal(html,app,'Root and /app entrypoints must match');
for(const body of [html,app]){
 assert.ok(body.includes("const VERSAO_APP='"+version+"'"),'Wrong displayed release version');
 for(const asset of ['bf-clinical','bf-fiscal-advanced','bf-receituario','bf-cadastro-fiscal','bf-context-actions','bf-integrity-audit','bf-blackpay-integrated','bf-tati-help','bf-mobile-photos']){
  assert.ok(body.includes('./'+asset+'.js?v='+version),'Outdated asset version: '+asset);
 }
 const blocks=[...body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
 for(const [i,m]of blocks.entries()){
  if(/\btype=["']module["']/.test(m[1]))execFileSync(process.execPath,['--input-type=module','--check'],{input:m[2],stdio:['pipe','inherit','inherit']});
  else new vm.Script(m[2],{filename:'index.html:inline-'+i});
 }
}
for(const name of arquivos){
 const a=read(name),b=read('app/'+name);
 assert.equal(a,b,'Different root and /app copies: '+name);
 assert.ok(referencias.includes(name+'?v='+version),'Falta a referência exata de '+name);
 new vm.Script(a,{filename:name});
}
execFileSync(process.execPath,[fileURLToPath(new URL('./test-ditado.mjs',import.meta.url))],{stdio:'inherit'});
for(const segmento of ['odontologia','biomedicina']) assert.ok(read('bf-clinical.js').includes('SEGMENTOS.'+segmento),'Segmento clínico ausente '+segmento);
assert.ok(html.includes('2.119.2'),'A versão pregada do Supabase é obrigatória');
assert.ok(read('bf-receituario.js').includes('RASCUNHO - NAO ASSINADO'),'Missing watermark');
for(const file of ['sw.js','app/sw.js']){
 const sw=read(file);new vm.Script(sw,{filename:file});
 assert.match(sw,new RegExp("const CACHE='blackflow-v"+sufixo+"-"),'Cache da publicação não acompanha a versão');
 const base=sw.split("self.addEventListener('install'",1)[0];
 for(const asset of referencias) assert.ok(base.includes("'"+asset+"'"),'Cache sem referência exata: '+asset);
 assert.doesNotMatch(base,/three\.module|minimo-anatomico|modelo-anatomico-1/,'Biblioteca ou malha tridimensional em pré-cache');
 assert.ok(sw.includes("url.searchParams.has('token')"),'Sensitive query tokens may be cached');
}
assert.ok(read('bf-context-actions.js').includes('attachModalButtons(k,true)'),'Pix must display only fiscal action');
assert.ok(read('bf-integrity-audit.js').includes('bfAuditarVinculos'),'Missing cross-link audit');
assert.ok(html.includes('id="bfpay-shell"'),'BlackPay container missing');
assert.ok(html.includes("go('agenda')"),'BlackPay back to agenda missing');
assert.ok(read('bf-blackpay-integrated.js').includes('bfBlackPayMount'),'BlackPay native mount missing');
assert.ok(!html.includes('<iframe title="BlackPay'), 'Old nested iframe must be removed');
new vm.Script(read('blackpay/app.js'),{filename:'blackpay/app.js'});
assert.ok(read('sw.js').includes('network-first')&&read('app/sw.js').includes('network-first'),'PWA offline policy missing');
for(const name of ['manifest.webmanifest','app/manifest.webmanifest']){
 const m=JSON.parse(read(name));assert.equal(m.name,'BlackFlow');
 assert.equal(m.description,JSON.parse(read('manifest.webmanifest')).description);
}
assert.equal(read('CNAME').trim(),'blackflow.app.br');
execFileSync(process.execPath,[fileURLToPath(new URL('../blackpay/smoke.test.mjs',import.meta.url))],{stdio:'inherit'});
assert.ok(html.includes('bf-tati-help.js?v='+version),'Tati script missing');
assert.ok(html.includes('bf-mobile-photos.js?v='+version),'Camera workflow script missing');
assert.ok(html.includes('bf-documents.js?v='+version),'Orçamentos/Receituário script missing');
assert.ok(html.includes("orcamentos:()=>bfDocsView('orc')"),'Document navigation missing');
assert.ok(html.includes("'receitasDocs','combos'"),'Document cloud collection missing');
new vm.Script(read('bf-documents.js'),{filename:'bf-documents.js'});
assert.ok(html.includes('bfPhotoChoice(pid)'),'Camera continuation callback missing');
execFileSync(process.execPath,[fileURLToPath(new URL('./test-documents.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-orcamento-pago.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-promocao-encerrada.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-canto-flutuante.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-janela-sem-perder.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-cartao-agendamento.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-disparo-camera.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-janela-ajuda.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-segmento-onboarding.mjs',import.meta.url))],{stdio:'inherit'});
for(const teste of ['test-regras-direcao-149.cjs','odonto-unit-149.cjs','bio-unit-149.cjs','test-catalogo-salao.cjs']){
 execFileSync(process.execPath,[fileURLToPath(new URL('./'+teste,import.meta.url))],{stdio:'inherit'});
}
execFileSync(process.execPath,[fileURLToPath(new URL('./test-sincronia-segura-153.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-troca-segmento.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-plano-e-baixa.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-preco-pacote-legado.mjs',import.meta.url))],{stdio:'inherit',env:{...process.env,PLAYWRIGHT_MODULE:process.env.PLAYWRIGHT_MODULE||'/opt/npm-tools/node_modules/playwright/index.mjs'}});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-ensaio-facial.mjs',import.meta.url))],{stdio:'inherit'});
for(const teste of ['test-registro-facial-os003.mjs','test-registro-facial-camera-lifecycle.mjs','test-registro-facial-par.mjs']){
 execFileSync(process.execPath,[fileURLToPath(new URL('./'+teste,import.meta.url))],{stdio:'inherit'});
}
execFileSync(process.execPath,[fileURLToPath(new URL("./test-anamneses-segmentadas.cjs",import.meta.url))],{stdio:"inherit"});
for(const teste of ['test-recepcao-cnpj.cjs','test-pix-sem-cdn.cjs','test-agenda-publica-ux.cjs','test-ux-clinico-15212.cjs'])execFileSync(process.execPath,[fileURLToPath(new URL('./'+teste,import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./test-cobranca-clinica-guard.mjs',import.meta.url))],{stdio:'inherit'});
console.log('BlackFlow '+version+': verificações de integridade, regressão e cache passaram.');

// Prende a evidência da OS 003 aos bytes do candidato.
execFileSync(process.execPath,['scripts/gerar-manifesto-registro-facial.mjs','--check'],{stdio:'inherit'});
