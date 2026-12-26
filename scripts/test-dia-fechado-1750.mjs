/* BlackFlow 1.75.0: fechar e abrir a agenda de um dia, nos seis segmentos.
   Clinica e pessoas ficticias, sem nuvem. node scripts/test-dia-fechado-1750.mjs [raiz] */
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
 await ctx.addInitScript(([k,v])=>{try{localStorage.setItem(k,v)}catch(_){}},['bfNovidade:'+pasta,JSON.parse(fs.readFileSync(path.join(raiz,'versao.json'),'utf8')).versao]);
 const p=await ctx.newPage(),erros=[];p.setDefaultTimeout(8000);p.on('pageerror',e=>erros.push(e.message));
 const diz=(n,ok,x='')=>{ok?bons++:ruins++;if(!ok||process.env.TUDO)console.log(ok?'PASS':'FALHA',seg,larg,n,x)};
 await p.clock.setFixedTime(new Date('2026-12-23T10:00:00-03:00'));
 await p.goto(base+'/segmentos/'+pasta+'/');await p.waitForFunction(()=>typeof render==='function'&&window.__bfDiaFechado&&window.__bfNavegacao);await p.waitForTimeout(1500);
 const D='2026-12-24';
 const preparar=o=>p.evaluate(([seg,D,o])=>{closeModal();fecha2();S=defaultState();Object.assign(S.config,{clinica:'Clinica Ficticia',segmento:seg,confAuto:false,barbeariaPronta:'2026-01-01',tati:{feito:{agenda:'pulado'}}});
  Object.assign(NV,{ativa:true,papel:'admin',clinicaId:'ficticia',plano:'completo',segmento:seg,sb:null,sessao:{user:{id:'u',email:'teste@exemplo.invalid'}}});
  if(o.lim){NV.papel='membro';S.config.perfis=[{id:'pf',nome:'Profissional',telas:['agenda','pacientes'],extras:{agendaPropria:true,soMinhaAgenda:true}}];window.agLimite=agLimite=()=>'Ana'}else if(window.LIM0)window.agLimite=agLimite=LIM0;
  UI.auth=null;UI.view='agenda';UI.agMode=o.modo||'semana';UI.agDate=D;UI.segPerguntado=UI.planoPerguntado=true;
  S.profissionais=[{id:'a',nome:'Ana',cor:'#0284C7',ativo:true},{id:'b',nome:'Bia',cor:'#10B981',ativo:true}];S.servicos=[{id:'s',nome:'Atendimento teste',preco:100,duracao:30,ativo:true}];S.pacientes=[{id:'c',codigo:'1',nome:'Pessoa Ficticia',celular:'(47) 90000-0000'}];
  S.agendamentos=[{id:'g',pacienteId:'c',data:D,hora:'09:00',duracao:30,profissional:'Ana',procedimento:'Atendimento teste',servicoId:'s',status:'Confirmado',origem:'manual'}];render()},[seg,D,o||{}]);
 await p.evaluate(()=>{window.LIM0=agLimite});
 const cor=s=>p.evaluate(s=>{const e=document.querySelector(s);return e?getComputedStyle(e).backgroundColor+' '+getComputedStyle(e).backgroundImage:''},s);
 const choque=(d,pf,ig)=>p.evaluate(([d,pf,ig])=>!!agChoque(d,'15:00',30,pf,ig||null),[d,pf,ig]);
 await preparar();
 if(larg>=700){
  const h=p.locator('.aghead',{hasText:'24 - '});
  diz('+ escondido sem o mouse',await h.locator('.agf-mais').evaluate(e=>getComputedStyle(e).opacity)==='0');
  await h.hover();diz('+ aparece com o mouse',await h.locator('.agf-mais').evaluate(e=>getComputedStyle(e).opacity)==='1');
  await h.locator('.agf-mais').click();
  diz('unica opcao: fechar a agenda',JSON.stringify(await p.locator('#agfMenu button').allTextContents())==='["Fechar a agenda"]');
  await p.keyboard.press('Escape');diz('Esc fecha o menu',await p.locator('#agfMenu').count()===0);
  await h.click({position:{x:12,y:10}});diz('clicar no nome do dia tambem abre',await p.locator('#agfMenu').count()===1);
  await p.locator('#agfMenu button').click();
  diz('cabecalho vermelho',(await cor('.aghead.fechado')).includes('185, 28, 28'));
  diz('coluna vermelha',(await cor('.agcol.fechado')).includes('249, 180, 180'));
  diz('so aquele dia',await p.locator('.agcol.fechado').count()===1&&await p.locator('.aghead.fechado').count()===1);
  await p.locator('.agcol.fechado').click({position:{x:20,y:600}});await p.waitForTimeout(120);
  diz('clicar no dia fechado nao abre agendamento',!await p.evaluate(()=>document.getElementById('modalRoot').innerHTML));
 }else{
  for(const w of [360,390]){await p.setViewportSize({width:w,height:900});diz('setas na mesma linha '+w,await p.evaluate(()=>new Set([...document.querySelectorAll('.agc-top>.agc-seta')].map(e=>Math.round(e.getBoundingClientRect().top))).size===1))}
  const f=p.locator('.agf-cel button');diz('botao no celular',(await f.textContent())==='Fechar a agenda');
  const cx=await f.boundingBox();diz('botao com 44 de altura',cx.height>=44,cx.height);
  await f.click();diz('faixa vermelha no celular',(await cor('.agf-cel.fechado')).includes('185, 28, 28'));
 }
 diz('quem estava marcado continua',await p.evaluate(()=>S.agendamentos.length===1&&stAg(S.agendamentos[0])==='Confirmado'));
 diz('grava na lista propria',await p.evaluate(()=>COLS.includes('agendaFechada')&&S.agendaFechada.length===1&&S.agendaFechada[0].fechado===true&&S.agendaFechada[0].data==='2026-12-24'));
 diz('bloqueia horario novo',await choque(D,'Ana')&&await choque(D,'')&&!await choque('2026-12-25','Ana'));
 diz('sem horario livre no dia',await p.evaluate(D=>horariosLivres(D,30,'Ana',null).length===0&&horariosLivres('2026-12-28',30,'Ana',null).length>0,D));
 diz('editar quem ja estava no dia continua possivel',!await choque(D,'Ana','g'));
 /* Formulario de agendar: recusa, conserva o digitado e recusa tambem o encaixe */
 for(const enc of [false,true]){
  await p.evaluate(D=>{closeModal();fecha2();agForm(null,null,{data:D,hora:'15:00',profissional:'Bia'})},D);await p.waitForTimeout(150);
  const ok=await p.evaluate(enc=>{const v=(n,x)=>{const e=document.querySelector('#mf [name='+n+']');if(e){e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}))}};v('paciente','Pessoa Ficticia');v('procedimento','Atendimento teste');v('hora','15:00');if(enc)UI.agForcar=true;return !!document.querySelector('#mf')},enc);
  await p.evaluate(()=>[...document.querySelectorAll('#modalRoot .mact .btn')].filter(x=>!x.matches('.ghost,.danger')).pop().click());await p.waitForTimeout(150);
  const r=await p.evaluate(()=>[S.agendamentos.length,document.querySelector('#modalRoot2 h3')?.textContent||'',document.querySelector('#mf [name=paciente]')?.value||'']);
  diz('formulario recusa'+(enc?' ate encaixe':''),ok&&r[0]===1&&/está fechada/.test(r[1])&&/Pessoa Ficticia/.test(r[2]),JSON.stringify(r))}
 await p.evaluate(()=>{closeModal();fecha2();UI.agForcar=false;render()});
 /* Repeticao pula o dia fechado */
 const s=await p.evaluate(()=>{const n=S.agendamentos.length,x={id:'z',pacienteId:'c',data:'2026-12-17',hora:'11:00',duracao:30,profissional:'Ana',procedimento:'Atendimento teste',status:'Agendado'};S.agendamentos.push(x);const r=criarSerie(x,'Toda semana',3);const h=serieResumo(r,'Toda semana','Pessoa');S.agendamentos.splice(n);return [r.pulados.map(y=>y.data),/agenda fechada/.test(h)]});
 diz('repeticao pula o dia fechado',s[0].length===1&&s[0][0]===D&&s[1],JSON.stringify(s));
 /* Abrir de novo */
 if(larg>=700){await p.locator('.aghead.fechado').hover();await p.locator('.aghead.fechado .agf-mais').click();diz('dia fechado oferece so abrir',JSON.stringify(await p.locator('#agfMenu button').allTextContents())==='["Abrir a agenda"]');await p.locator('#agfMenu button').click()}
 else await p.locator('.agf-cel button').click();
 diz('abrir libera o dia',!await choque(D,'Ana')&&await p.locator('.fechado').count()===0&&await p.evaluate(()=>S.agendaFechada.length===1));
 /* Por profissional: fecha so a coluna */
 if(larg>=700){await preparar({modo:'prof'});const h=p.locator('.aghead',{hasText:'Bia'});await h.hover();await h.locator('.agf-mais').click();await p.locator('#agfMenu button').click();
  diz('por profissional fecha so a dela',await choque(D,'Bia')&&!await choque(D,'Ana')&&await p.locator('.agcol.fechado').count()===1)}
 /* Quem so ve a propria agenda fecha so a propria */
 await preparar({lim:1});await p.evaluate(D=>bfDiaFechar(D,''),D);
 diz('perfil limitado fecha so a propria',await p.evaluate(()=>S.agendaFechada[0].profissional==='Ana')&&await choque(D,'Ana')&&!await choque(D,'Bia')&&await p.locator('.fechado').count()>0);
 await p.evaluate(D=>{S.agendaFechada=[{id:'dia_'+D,data:D,profissional:'',fechado:true}];bfDiaAbrir(D,'')},D);
 diz('perfil limitado nao abre o que a clinica fechou',await p.evaluate(()=>S.agendaFechada[0].fechado===true));
 await preparar();await p.evaluate(D=>{S.profissionais[0].nome="Ana D'Ávila";bfDiaFechar(D,"Ana D'Ávila");janelaChoque({fechado:true},{data:D,profissional:"Ana D'Ávila"})},D);await p.locator('#agfAbrir').click();
 diz('nome com apostrofo abre pela janela',await p.evaluate(()=>S.agendaFechada[0].fechado===false));
 await p.evaluate(D=>{const q=S.profissionais[0];bfDiaFechar(D,q.nome);const old=q.nome;q.nome='Ana Nova';bfProfRenomear(q,old)},D);diz('troca de nome conserva o dia fechado',await choque(D,'Ana Nova'));
 diz('sem rolagem lateral',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));diz('sem erro na tela',!erros.length,erros.join(' | '));
 await ctx.close();
}
for(let i=0;i<PASTAS.length;i+=3)await Promise.all(PASTAS.slice(i,i+3).flatMap(([s,d])=>[390,1440].map(w=>caso(s,d,w).catch(e=>{ruins++;console.log('FALHA',s,w,e.message.slice(0,500))}))));
await b.close();srv.close();console.log((ruins?'FALHOU ':'PASS ')+'dia fechado: '+bons+' certos, '+ruins+' errados');process.exit(ruins?1:0);
