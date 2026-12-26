/* BlackFlow 1.75.0: quem esta cobrando fica na mesma tela.
   Clinica, pessoas e valores ficticios, sem nenhuma chamada para a nuvem.
   node scripts/test-cobranca-permanece-1750.mjs [raiz] */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const raiz=path.resolve(process.argv[2]||'.');let pw;try{pw=await import('playwright')}catch{pw=createRequire(process.env.PW_BASE)('playwright')}
const T={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webmanifest:'application/json',webp:'image/webp',png:'image/png'};
const srv=http.createServer((q,r)=>{let p=path.join(raiz,decodeURIComponent(new URL(q.url,'http://x').pathname));if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,c)=>e?r.writeHead(404).end():r.writeHead(200,{'content-type':T[p.split('.').pop()]||'application/octet-stream'}).end(c))});
await new Promise(k=>srv.listen(0,'127.0.0.1',k));const base='http://127.0.0.1:'+srv.address().port;
const b=await (pw.default||pw)[process.env.MOTOR||'chromium'].launch();let ruins=0,bons=0;
const PASTAS=[['podologia','podologia'],['estetica','estetica'],['beleza','clinica-integrada'],['odontologia','odontologia'],['biomedicina','biomedicina'],['barbearia','barbearia']];
async function caso(seg,pasta,larg){
 const ctx=await b.newContext({viewport:{width:larg,height:900},serviceWorkers:'block'});
 await ctx.route(u=>!u.href.startsWith(base),r=>r.abort());
 const p=await ctx.newPage(),erros=[];p.setDefaultTimeout(8000);p.on('pageerror',e=>erros.push(e.message));
 const diz=(n,ok,x='')=>{ok?bons++:ruins++;if(!ok||process.env.TUDO)console.log(ok?'PASS':'FALHA',seg,larg,n,x)};
 await p.goto(base+'/segmentos/'+pasta+'/');await p.waitForFunction(()=>typeof render==='function'&&typeof agModal==='function'&&window.__bfNavegacao);
 await p.waitForTimeout(500);
 const preparar=()=>p.evaluate(([seg])=>{closeModal();fecha2();S=defaultState();S.config.clinica='Clinica Ficticia';S.config.segmento=seg;S.config.confAuto=false;S.config.pixChave='teste@exemplo.invalid';S.config.pixNome='Clinica Ficticia';S.config.pixCidade='Teste';
  Object.assign(NV,{ativa:true,papel:'admin',clinicaId:'ficticia',plano:'cortesia',segmento:seg,sb:null,sessao:{user:{id:'u',email:'teste@exemplo.invalid'}}});UI.auth=null;UI.view='agenda';UI.agMode='semana';UI.agDate=todayISO();
  S.profissionais=[{id:'pr1',nome:'Profissional Um',cor:'#C59A2F',ativo:true,pixChave:'teste@exemplo.invalid',pixNome:'Profissional Um',pixCidade:'Teste'}];S.servicos=[{id:'sv1',nome:'Atendimento teste',preco:100,duracao:30,ativo:true}];
  S.pacientes=[{id:'pc1',codigo:'1',nome:'Pessoa Ficticia',celular:'(47) 90000-0000'}];
  S.agendamentos=[{id:'ag1',pacienteId:'pc1',data:todayISO(),hora:'09:00',duracao:30,profissional:'Profissional Um',procedimento:'Atendimento teste',servicoId:'sv1',status:'Confirmado',origem:'manual'}];
  render();agModal('ag1')},[seg]);
 const naTela=()=>p.evaluate(()=>!!document.querySelector('#modalRoot #agSt'));
 await preparar();await p.waitForTimeout(250);
 diz('janela do atendimento abre',await naTela());
 const temCaixa=await p.evaluate(()=>!!document.getElementById('bfpay'));diz('cobranca aparece no atendimento',temCaixa);
 /* 1. Trocar a situacao no meio da cobranca */
 if(temCaixa)await p.fill('.bfpay-amount','100,00');
 await p.selectOption('#agSt','Atendido');await p.waitForTimeout(350);
 diz('marcar Atendido nao tira da tela',await naTela());
 diz('valor digitado continua la',!temCaixa||await p.evaluate(()=>(document.querySelector('.bfpay-amount')||{}).value)==='100,00');
 if(temCaixa){
  /* 2. Cancelar a confirmacao volta para a cobranca */
  await preparar();await p.waitForTimeout(250);await p.fill('.bfpay-amount','100,00');await p.evaluate(()=>bfPayCommit());await p.waitForTimeout(150);
  const cancelar=p.locator('#modalRoot2 .btn.ghost:visible,#modalRoot .btn.ghost:visible').filter({hasText:'Cancelar'}).last();await cancelar.click();await p.waitForTimeout(200);
  diz('Cancelar a confirmacao volta para a cobranca',await naTela()&&await p.evaluate(()=>document.querySelector('.bfpay-amount')?.value==='100,00'));
  /* 3. Outra pessoa muda o atendimento durante a confirmacao */
  await preparar();await p.waitForTimeout(250);await p.fill('.bfpay-amount','100,00');await p.evaluate(()=>bfPayCommit());await p.waitForTimeout(150);
  await p.evaluate(()=>{S.agendamentos[0]={...S.agendamentos[0],obs:'mudou em outro aparelho'}});await p.locator('#cfY').click();await p.waitForTimeout(200);
  diz('mudanca de outro aparelho nao derruba a cobranca',await naTela()&&await p.evaluate(()=>document.querySelector('.bfpay-amount')?.value==='100,00'));
  /* 4. A sincronizacao so trocou o objeto, com o mesmo conteudo */
  await preparar();await p.waitForTimeout(250);await p.fill('.bfpay-amount','100,00');await p.evaluate(()=>bfPayCommit());await p.waitForTimeout(150);
  await p.evaluate(()=>{const a=S.agendamentos[0];S.agendamentos[0]=Object.fromEntries(Object.entries(a).reverse())});await p.locator('#cfY').click();await p.waitForTimeout(350);
  const r=await p.evaluate(()=>{const l=lancDoAg(S.agendamentos[0]);return [l&&pagoEf(l),S.lancamentos.length]});
  diz('sincronizacao igual nao impede receber',r[0]===100&&r[1]===1,JSON.stringify(r));
  diz('depois de receber continua no atendimento',await naTela());
  /* 5. Clique no fundo escuro */
  await preparar();await p.waitForTimeout(250);await p.mouse.click(4,890);await p.waitForTimeout(150);diz('clique fora nao fecha a cobranca',await naTela());
  /* 6. Pix do atendimento */
  await p.evaluate(()=>bfPixAtendimento('ag1'));await p.waitForTimeout(250);await p.mouse.click(4,890);await p.waitForTimeout(150);
  diz('clique fora nao fecha o QR Code do Pix',await p.evaluate(()=>!!document.getElementById('pixArea')));
  if(await p.evaluate(()=>!!document.getElementById('pixArea'))){await p.locator('#pixActs button',{hasText:'Fechar'}).click();await p.waitForTimeout(200);diz('Fechar o Pix volta para o atendimento',await naTela());
   if(await naTela())await p.evaluate(()=>bfPixAtendimento('ag1'));else await p.evaluate(()=>{agModal('ag1');bfPixAtendimento('ag1')});await p.waitForTimeout(200);
   await p.locator('#pixActs button',{hasText:'Recebi, registrar'}).click();await p.waitForTimeout(300);
   const x=await p.evaluate(()=>[S.lancamentos.length,pagoEf(lancDoAg(S.agendamentos[0]))]);diz('Pix registrado uma vez',x[0]===1&&x[1]===100,JSON.stringify(x));diz('receber o Pix continua no atendimento',await naTela())}
  /* 7. Esc fecha a confirmacao, nao a cobranca */
  await preparar();await p.waitForTimeout(250);await p.fill('.bfpay-amount','100,00');await p.evaluate(()=>bfPayCommit());await p.waitForTimeout(150);await p.keyboard.press('Escape');await p.waitForTimeout(150);
  diz('Esc na confirmacao volta para a cobranca',await naTela()&&!await p.evaluate(()=>document.getElementById('bfSairRoot')?.innerHTML||''));
 }
 /* 8. Mensagens automaticas das 10h nao passam por cima */
 await preparar();await p.waitForTimeout(150);
 await p.evaluate(()=>{const d=proxDiaConf();S.agendamentos.push({id:'ag2',pacienteId:'pc1',data:d,hora:'09:00',duracao:30,profissional:'Profissional Um',procedimento:'Atendimento teste',status:'Agendado'});S.config.confAuto=true;S.config.horaConfirmacao='00:00';UI.confAutoAberta=0;confAutoChecar()});
 await p.waitForTimeout(150);diz('confirmacoes automaticas esperam a cobranca terminar',await naTela());
 const h3=await p.evaluate(()=>{closeModal();fecha2();confAutoChecar();return document.querySelector('#modalRoot h3')?.textContent||''});diz('e aparecem depois',/Confirma/.test(h3),h3);
 diz('sem erro na tela',!erros.length,erros.join(' | '));
 await ctx.close();
}
for(let i=0;i<PASTAS.length;i+=3)await Promise.all(PASTAS.slice(i,i+3).flatMap(([s,d])=>[390,1440].map(w=>caso(s,d,w).catch(e=>{ruins++;console.log('FALHA',s,w,e.message.slice(0,500))}))));
await b.close();srv.close();console.log((ruins?'FALHOU ':'PASS ')+'cobranca permanece na tela: '+bons+' certos, '+ruins+' errados');process.exit(ruins?1:0);
