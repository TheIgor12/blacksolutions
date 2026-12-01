#!/usr/bin/env node
/* OS 004 — QA funcional do BlackFlow; somente uma cópia loopback do checkout.
 * A clínica é uma fixture transitória, não uma locatária Supabase. O código
 * de fixture só é inserido na resposta loopback, nunca no HTML da produção. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const raiz=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const segmentos=['podologia','biomedicina','odontologia','estetica','beleza','barbearia'];
const planos=['completo','agenda'], perfis=['administrador','clinico','recepcao','sem-valores'], larguras=[1920,800,390];
const expected=segmentos.length*planos.length*perfis.length*larguras.length;
const __ROBO=JSON.stringify({name:'Clínica Fictícia OS004',id:'os004-fixture',paciente:'PESSOA FICTÍCIA OS004'});
const startMark="(async function(){\n if(window.__bfRetornoRecuperacao)return;";
const injecao=`<script>
const K=Object.freeze(${__ROBO});
window.__os004={
 iniciar({segmento,plano,perfil}) {
  if(location.hostname!=='127.0.0.1'||!location.port) throw Error('Fixture só para loopback');
  Object.assign(NV,{ativa:true,offline:false,clinicaId:K.id,nomeClinica:K.name,
   papel:perfil==='administrador'?'admin':'membro',plano,segmento,sb:null,mestre:false,
   sessao:{user:{id:'os004-'+perfil,email:'os004@example.invalid'}}});
  S=defaultState();
  Object.assign(S.config,{clinica:K.name,usuario:'OPERADOR FICTÍCIO',segmento,plano,
   avisoAgenda:false,acessos:{'os004@example.invalid':({clinico:'profissional',recepcao:'recepcao','sem-valores':'os004-sem-valores'})[perfil]},
   perfis:[...perfisPadrao(),{id:'os004-sem-valores',nome:'Sem valores',telas:['agenda','pacientes','servicos','confirmacao'],extras:{}}]});
  S.pacientes.push({id:'os004-paciente',nome:K.paciente,codigo:1,status:'Ativo'});
  S.profissionais.push({id:'os004-profissional',nome:'PROFISSIONAL FICTÍCIO OS004',ativo:true});
  S.servicos.push({id:'os004-servico',nome:'PROCEDIMENTO FICTÍCIO OS004',preco:120,ativo:true});
  UI.auth=null;UI.segPerguntado=true;UI.planoPerguntado=true;UI.view='inicio';UI.param=null;
  localStorage.setItem('bfNovidade',VERSAO_APP);render();
  return {fixture:K.id,clinica:NV.clinicaId,offline:NV.offline,temCliente:!!NV.sb,
   segmento:segK(),plano:planoK(),perfil:perfilAtual()?.id||'admin'};
 },
 opcoesBusca:()=>FUNCS.map(([rotulo,k])=>({rotulo,k})),
 rotas:()=>({view:UI.view,param:UI.param}),
 testeNavegacao(k){goFunc(k)}, // só para rota interna, já que go() não tem URL pública genérica
 contagens:()=>Object.fromEntries(Object.entries(S).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,v.length]))
};</script>`;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.wasm':'application/wasm','.svg':'image/svg+xml','.pdf':'application/pdf','.webmanifest':'application/manifest+json','.gz':'application/gzip'};
function injetar(html){
 if(html.split(startMark).length!==2||!/<\/body>\s*<\/html>\s*$/i.test(html))throw Error('Não foi possível isolar o início da aplicação');
 return html.replace(startMark,startMark+"\n if(location.hostname==='127.0.0.1')return;").replace(/<\/body>\s*<\/html>\s*$/i,()=>injecao+'</body>\n</html>\n');
}
function reqPath(u){
 const target=path.resolve(raiz,'.'+decodeURIComponent(u==='/test-os004' ? '/index.html':u));
 return target.startsWith(raiz+path.sep)&&!target.split(path.sep).some(s=>s.startsWith('.')&&s!=='.')?target:null;
}
async function serve(){
 const rr=await fs.realpath(raiz);
 const s=createServer(async(req,res)=>{
  try{
   if(req.method!=='GET'){res.writeHead(405).end();return}
   const u=new URL(req.url,'http://127.0.0.1');
   const f=reqPath(u.pathname);
   if(!f){res.writeHead(404).end();return}
   const arq=await fs.realpath(f);
   if(!arq.startsWith(rr+path.sep)){res.writeHead(404).end();return}
   const bytes=await fs.readFile(arq);
   res.writeHead(200,{'Content-Type':mime[path.extname(arq)]||'application/octet-stream','Cache-Control':'no-store'});
   res.end(u.pathname==='/test-os004'?injetar(bytes.toString('utf8')):bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });
 await new Promise((ok,err)=>s.once('error',err).listen(0,'127.0.0.1',ok));
 return {s,origin:'http://127.0.0.1:'+s.address().port};
}
const RUN_ROOT=path.resolve(process.env.OS004_RELATORIOS||path.join(raiz,'relatorios-os004'));
const timeout=2200;
const qaText='OS004 teste fictício: ação, maçã, manhã 🙂. '.repeat(12);
const values=['OS004 A','OS004 B','OS004 C'];
const fieldSelector='input:not([type=hidden]):not([type=file]):not([type=password]), textarea, select, [contenteditable=true]';
const modal='#modalRoot .modal, #modalRoot2 .modal, [role=dialog]';
const openRX=/^(?:\+\s*)?(?:novo\b|nova\b|adicionar\b|cadastrar\b|criar\b|editar\b|agendar\b|marcar\b)/i;
const saveRX=/^(?:salvar(?:\s+rascunho)?|gravar|cadastrar|confirmar cadastro)$/i;
const labels={
 campo:'campos do formulário',fundo:'clique no fundo',esc:'Esc',fechar:'botão X',cancelar:'Cancelar',salvar:'Salvar',
 rapido:'duplo clique no botão que grava',reg:'roteiro obrigatório'
};
function rec(ctx,n,feito,esperado,aconteceu){return {...ctx,tipo:n,acao:feito,esperado,observado:aconteceu}}
function paginasVisitadas(visited){return [...new Set(visited)].sort()}
async function screenshot(page,out,id){
 if(!page||page.isClosed())return null;
 const filename='falha-'+String(id).padStart(5,'0')+'.png';
 try{await page.screenshot({path:path.join(out,filename),timeout:timeout+1000,animations:'disabled'});return filename}catch{return null}
}
function argumentos(args){
 if(args.length&&!(args.length===1&&args[0]==='--somente-validar'))throw Error('Uso: node scripts/robo-varredura.mjs [--somente-validar]');
 return {validar:args[0]==='--somente-validar'};
}
function releaseSha(){
 const p=spawnSync('git',['rev-parse','HEAD'],{cwd:raiz,encoding:'utf8'});
 return p.status===0?p.stdout.trim():null;
}
async function writeReports(out,meta,rows){
 const csvSafe=a=>String(a??'—').replace(/\|/g,'\\|').replace(/[\n\r]+/g,' ');
 const col=['n','segmento','plano','perfil','tela','largura','tipo','acao','esperado','observado','imagem'];
 const md=['# OS 004 · Varredura BlackFlow (ambiente sintético local)','',
  '- Alvo: cópia local; nenhuma conta, integração ou base real foi usada.',
  '- Commit do checkout: '+(meta.commit||'não disponível'),
  '- Combinações: '+meta.combinacoes+'/'+expected,
  '- Telas: '+meta.telas,'- Falhas: '+rows.length,'- Verificações de formulário: '+meta.formularios,
  '- Casos obrigatórios: '+JSON.stringify(meta.obrigatorios),
  '- Cobertura de rede: somente loopback. Interações externas estão desabilitadas.', '',
  '| # | Segmento | Plano | Perfil | Tela | Largura | Tipo | O que foi feito | Esperado | Observado | Imagem |',
  '|'+col.map(()=>':---').join('|')+'|',
  ...rows.map(x=>'|'+col.map(k=>k==='imagem'&&x[k]?'[PNG]('+x[k]+')':csvSafe(x[k])).join('|')+'|'),''].join('\n');
 await fs.writeFile(path.join(out,'falhas.json'),JSON.stringify({varredura:meta,falhas:rows},null,2)+'\n');
 await fs.writeFile(path.join(out,'relatorio.md'),md);
}

async function activateMenu(page){
 if(!(await page.locator('.drawer.open').count()))await page.getByRole('button',{name:'Menu',exact:true}).click();
}
async function listaMenu(page){
 await activateMenu(page);
 const m=await page.locator('.drawer.open .menu button').evaluateAll(xs=>xs.map(e=>({texto:e.innerText.trim(),raw:e.getAttribute('onclick')||''})));
 return m.flatMap(({texto,raw})=>{
  const k=raw.match(/^go\('([\w:-]+)'\)$/)?.[1]||(raw==="agProf('')"?'agenda':null);
  return texto&&k?[{texto,k}]:[];
 });
}
async function viaMenu(page,op){
 await activateMenu(page);
 await page.locator('.drawer.open .menu').getByRole('button',{name:op.texto,exact:true}).first().click();
}
async function viaBusca(page,op){
 const s=page.locator('#gs');
 await s.fill(op.rotulo);
 const a=page.locator('#gsr').getByText(op.rotulo,{exact:true}).first();
 if(!await a.isVisible())return false;
 await a.click();return true;
}
async function draft(page){
 return await page.locator(modal).evaluateAll(es=>es.filter(e=>e.getClientRects().length).map(e=>({
  html:e.querySelector('h1,h2,h3,h4,legend')?.textContent||'',
  values:[...e.querySelectorAll('input:not([type=hidden]),textarea,select,[contenteditable=true]')]
   .filter(f=>f.getClientRects().length).map(f=>[f.name||f.id||f.dataset.key||f.type,f.value??f.textContent,f.checked??null])
 })));
}
async function layout(page){
 return await page.evaluate(()=>{
  const out=[],doc=document.documentElement,b=document.body,v=window.innerWidth,h=window.innerHeight;
  if(Math.max(doc.scrollWidth,b.scrollWidth)>doc.clientWidth+2)out.push(['rolagem lateral','largura de página até '+doc.clientWidth,Math.max(doc.scrollWidth,b.scrollWidth)+'px']);
  const rect=e=>e.getBoundingClientRect(), visible=e=>{const s=getComputedStyle(e),r=rect(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&Number(s.opacity)>0.05};
  const name=e=>[e.tagName.toLowerCase(),e.id?'#'+e.id:'',e.classList.length?'.'+e.classList.item(0):''].join('').slice(0,100);
  const els=[...b.querySelectorAll('*')].filter(visible),fixos=els.filter(e=>{
   const r=rect(e);return getComputedStyle(e).position==='fixed'&&r.right>0&&r.left<v&&r.bottom>0&&r.top<h&&r.width*r.height<v*h*.85;
  });
  for(let i=0;i<fixos.length;i++){
   const a=fixos[i],x=rect(a);
   if(x.left< -2||x.top< -2||x.right>v+2||x.bottom>h+2)out.push(['elemento fixo fora da tela','elemento dentro da área visível',name(a)]);
   for(let j=i+1;j<fixos.length;j++){
    const b=fixos[j],y=rect(b);
    if(a.contains(b)||b.contains(a))continue;
    if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>3&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>3)
      out.push(['sobreposição','elementos fixos sem cruzamento',name(a)+' e '+name(b)]);
   }
  }
  for(const e of els){
   if(!['BUTTON','A','SPAN','LABEL','P','H1','H2','H3','TD','TH'].includes(e.tagName)||e.children.length||!e.textContent.trim())continue;
   const s=getComputedStyle(e);
   if(e.clientWidth<=0||e.clientHeight<=0||s.textOverflow==='ellipsis'||/auto|scroll/.test(s.overflow)||s.webkitLineClamp!=='none')continue;
   if((s.overflowX==='hidden'&&e.scrollWidth>e.clientWidth+3)||(s.overflowY==='hidden'&&e.scrollHeight>e.clientHeight+3))
      out.push(['texto cortado','texto dentro da caixa ou com reticências/rolagem',name(e)]);
  }
  return out.filter((l,i,a)=>a.findIndex(t=>JSON.stringify(t)===JSON.stringify(l))===i);
 });
}
async function campos(page,mark){
 const fields=page.locator(modal).last().locator(fieldSelector);
 const labels=[];
 for(let i=0;i<await fields.count();i++){
  const e=fields.nth(i); if(!await e.isVisible()||!await e.isEnabled())continue;
  const info=await e.evaluate(el=>({type:el.type||'text',tag:el.tagName,ro:el.readOnly,
   key:el.name||el.id||el.dataset.key||el.placeholder||el.type||'texto',
   mask:el.getAttribute('data-mask'),placeholder:el.placeholder||'',opt:[...(el.options||[])].filter(o=>!o.disabled).map(o=>o.value)}));
  if(info.ro||['button','submit','reset','range','color','image'].includes(info.type))continue;
  labels.push(i);
  const id=String(info.key).slice(0,120), isText=['text','search','tel','email','url','textarea','number','date','time','datetime-local'].includes(info.type)||info.tag==='TEXTAREA'||info.tag==='DIV';
  try{
   if(info.type==='checkbox'||info.type==='radio'){await e.check();if(!await e.isChecked())await mark('campo','marcar '+id,'estado marcado','controle não marcou');continue}
   if(info.tag==='SELECT'){if(info.opt.length>1){await e.selectOption(info.opt.at(-1));if((await e.inputValue())!==info.opt.at(-1))await mark('campo','selecionar '+id,'opção permaneceu','opção não permaneceu')}continue}
   if(!isText){await mark('cobertura','editar '+id,'controle suportado','tipo sem estratégia: '+info.type);continue}
   const dinheiro=info.mask==='dinheiro'||/^(valor|preco)|^preço/i.test(id);
   const cpf=/cpf/i.test(id),cep=/\bcep\b/i.test(id),data=info.type==='date'||/dd\/mm/i.test(info.placeholder);
   const vals=info.type==='date'?['2026-01-02','2026-02-03','2026-03-04']:
    info.type==='time'?['09:00','09:15','10:00']:info.type==='datetime-local'?['2026-01-02T09:00','2026-02-03T10:00','2026-03-04T11:00']:
    info.type==='number'||dinheiro?['12','18','25']:data?['02/01/2026','03/02/2026','04/03/2026']:
    (cpf||cep||info.type==='tel')?['0000','00000','000000']:info.type==='email'?['a@example.invalid','b@example.invalid','c@example.invalid']:values;
   const read=()=>info.tag==='DIV'?e.innerText():e.inputValue();
   await e.fill(vals[0]);const a=await read();
   if(!a||(!dinheiro&&!cpf&&!cep&&!data&&info.type!=='tel'&&a!==vals[0]))await mark('campo','preencher '+id,'primeiro valor permaneceu','conteúdo rejeitado ou alterado');
   await e.fill('');await e.press('Tab');
   if(!(await page.locator(modal).last().isVisible())||await read()!=='')await mark('perda','apagar, desfocar e reler '+id,'janela aberta e campo vazio','janela fechou ou campo deixou de estar vazio');
   await e.focus();
   for(const v of vals){await e.fill(v);const l=await read();if(!l||(!dinheiro&&!cpf&&!cep&&!data&&info.type!=='tel'&&l!==v))await mark('campo','redigitar '+id,'entrada retida','entrada voltou vazia ou divergente')}
   if(info.type==='text'||info.tag==='TEXTAREA'||info.tag==='DIV'){
    await e.fill('');
    await page.evaluate(t=>navigator.clipboard.writeText(t),qaText);
    await e.press('Control+v');
    const v=await read();
    if(!v&&!(dinheiro||cpf||cep||data))await mark('campo','colar texto longo em '+id,'entrada visível ou feedback','texto não entrou');
   }
   if(dinheiro||cpf||cep||data){
    const invalid=dinheiro?'abc':cpf?'00000000000':cep?'00000':'31/02/2026';
    await e.fill('');await e.pressSequentially(invalid);await e.press('Tab');
    const bad=await e.evaluate(el=>el.checkValidity?.()===false||el.getAttribute('aria-invalid')==='true');
    const v=await read(),q=typeof v==='string'?v.replace(/\D/g,''):'';
    if(!bad&&((dinheiro&&/[a-z]/i.test(v))||(cpf&&q==='00000000000')||(cep&&q==='00000')||(data&&q==='31022026')))
      await mark('validação','entrada inválida '+id,'recusa ou sinalização','valor inválido permaneceu sem indicação');
    await e.fill(vals[0]);
   }
  }catch(e){await mark('cobertura','exercitar '+id,'campo permaneceu utilizável',String(e.message).split('\n')[0].slice(0,125));if(!await page.locator(modal).last().isVisible())break}
 }
 // Ordem pseudo-aleatória reproduzível, sem perder os índices da sessão.
 for(const i of labels.sort((a,b)=>((a*37)%101)-((b*37)%101))){
  if(!await fields.nth(i).isVisible())continue;
  try{await fields.nth(i).click();}catch{await mark('campo','clicar campo '+i,'controle clicável','clique não concluiu')}
 }
 return labels.length;
}

async function fundo(page){
 const box=await page.locator('.modalw').last().boundingBox(),inner=await page.locator(modal).last().boundingBox();
 if(!box||!inner)throw Error('Fundo da janela não localizado');
 const x=box.x+3,y=box.y+3;
 if(x>=inner.x&&x<=inner.x+inner.width&&y>=inner.y&&y<=inner.y+inner.height)throw Error('A janela ocupou toda a zona de clique');
 await page.mouse.click(x,y);
}
async function testaModal(page,abrir,mark,record){
 if(!await abrir())return 0;
 const n=await campos(page,mark);
 for(const caso of ['fundo','esc','fechar','cancelar','salvar','rapido']){
  if(!await abrir()){await mark('cobertura',labels[caso],'reabrir a janela','janela não abriu na execução separada');continue}
  const panel=page.locator(modal).last(),vl=panel.locator('textarea:visible, input[type=text]:visible').first();
  if(await vl.count()&&await vl.isEditable())await vl.fill('OS004 FICTÍCIO');
  const antes=await draft(page), c0=await page.evaluate(()=>window.__os004.contagens());
  let dialogs=0;const dd=async d=>{dialogs++;try{await d.dismiss()}catch{}};
  page.on('dialog',dd);
  try{
   if(caso==='fundo')await fundo(page);
   if(caso==='esc')await page.keyboard.press('Escape');
   if(caso==='fechar'||caso==='cancelar'){
    const b=panel.getByRole('button',{name:caso==='fechar'?/^(x|×|fechar)$/i:/^cancelar$/i}).first();
    if(!await b.isVisible())continue;
    await b.click();
   }
   if(caso==='salvar'||caso==='rapido'){
    const actions=panel.getByRole('button',{name:saveRX});
    if(!(await actions.count())||!(await actions.first().isEnabled()))continue;
    const b=actions.first();
    if(caso==='salvar')await b.click();else await b.dblclick({delay:25});
   }
   const depois=await draft(page),c1=await page.evaluate(()=>window.__os004.contagens());
   record({acao:caso,janelaAberta:depois.length>0,camposMantidos:JSON.stringify(antes)===JSON.stringify(depois),dialogos:dialogs,novosRegistros:Object.values(c1).reduce((a,b)=>a+b,0)-Object.values(c0).reduce((a,b)=>a+b,0)});
   if(caso==='fundo'&&(JSON.stringify(antes)!==JSON.stringify(depois)||dialogs))
    await mark('perda',labels[caso],'janela e campos intactos, sem confirmação','janela/campos alterados ou diálogo');
   if(caso==='rapido'){
    const dup=Object.keys(c1).filter(k=>c1[k]-c0[k]>1);
    if(dup.length)await mark('duplicidade',labels[caso],'um registro no máximo por coleção','aumento acima de um: '+dup.join(', '));
   }
  }catch(e){await mark('cobertura',labels[caso],'ação executável',String(e.message).split('\n')[0].slice(0,125))}
  finally{page.off('dialog',dd)}
 }
 return n;
}
async function reset(page,origin,ctx){
 await page.goto(origin+'/test-os004',{waitUntil:'load'});
 const r=await page.evaluate(c=>window.__os004?.iniciar(c),ctx);
 if(!r||r.clinica!=='os004-fixture'||r.offline||r.temCliente||r.segmento!==ctx.segmento||r.plano!==ctx.plano)
  throw Error('A clínica fictícia isolada não abriu; execução recusada');
 assert.equal(r.perfil,({administrador:'admin',clinico:'profissional',recepcao:'recepcao','sem-valores':'os004-sem-valores'})[ctx.perfil]);
 await page.locator('#gs').waitFor();
}
async function obrigatorios(page,origin,ctx,mark,out){
 await reset(page,origin,ctx);
 await activateMenu(page);
 const seg=page.locator('.drawer.open').getByRole('button',{name:/Segmento:/i}).first();
 if(await seg.isVisible())await seg.click();
 if(!(await page.locator(modal).filter({hasText:/ramo do seu sistema não muda|Acesso mestre/i}).count()))
  await mark('obrigatório','botão de segmento','explicação ou escolha de ramo','nada compatível abriu');
 else out.segmento++;
 await reset(page,origin,ctx);
 const pacientes=(await listaMenu(page)).find(x=>x.k==='pacientes');
 if(pacientes){
  await viaMenu(page,pacientes);
  const abrir=page.getByRole('button',{name:/^(\+\s*)?(nov[oa]|cadastrar|adicionar).*(paciente|cliente)/i}).first();
  if(await abrir.isVisible()){
   await abrir.click();const w=page.locator(modal).last(),f=w.locator('input[type=text]:visible').first();
   if(await f.isEditable())await f.fill('OS004 RASCUNHO FICTÍCIO');
   const inicial=await draft(page);let d=0;const l=async dialog=>{d++;await dialog.dismiss()};
   page.on('dialog',l);try{await fundo(page)}finally{page.off('dialog',l)}
   const depois=await draft(page);
   if(!inicial.length||JSON.stringify(inicial)!==JSON.stringify(depois)||d)
      await mark('obrigatório','fundo do modal com rascunho','dados intactos, sem diálogo','rascunho ou janela alterados');
   else out.fundo++;
  }else await mark('cobertura','abrir cadastro para testar fundo','janela de edição','controle não encontrado');
 }else await mark('cobertura','abrir cadastro para testar fundo','rota Pacientes acessível','rota não oferecida');
 await reset(page,origin,ctx);
 if(ctx.plano==='agenda'){
  const men=await listaMenu(page), busca=await page.evaluate(()=>window.__os004.opcoesBusca());
  if(await page.locator('.drawer.open').count())await page.locator('.scrim.open').click({position:{x:Math.min(ctx.largura-3,370),y:10}}).catch(async()=>page.keyboard.press('Escape'));
  const forbidden=['prontuarios','fotorapida','orcamentos','receituario','financeiro','estoque','relatorios','dashboard','comandas','caixa','anamnese','exames','pesmapa','evolucoes','odontomapa','estetmapa','registrofacial','bfclinico','acessosprontuario'];
  let clean=true;
  for(const k of forbidden){
   const top=busca.find(x=>x.k===k),menuOffer=men.some(x=>x.k===k);
   if(menuOffer||(top&&await viaBusca(page,top))){clean=false;await mark('obrigatório','Só agenda: oferta de '+k,'sem item no menu/busca','rota oferecida')}
   await page.evaluate(key=>window.__os004.testeNavegacao(key),k);
   const v=await page.evaluate(()=>window.__os004.rotas().view);
   if(v===k){clean=false;await mark('obrigatório','Só agenda: navegação interna '+k,'navegação interna bloqueada','tela '+k+' abriu')}
  }
  if(clean)out.agenda++;
 }else if(ctx.perfil==='administrador'){
  const opts=await listaMenu(page), op=opts.find(x=>x.k==='orcamentos');
  if(op)await viaMenu(page,op);
  else {
   await page.keyboard.press('Escape');
   if(!await viaBusca(page,{rotulo:'Orçamentos',k:'orcamentos'})){
    await mark('cobertura','abrir Orçamentos','item no menu ou busca','nenhuma entrada visível');return;
   }
  }
  const novo=page.getByRole('button',{name:/novo orçamento/i}).first();
  if(!await novo.isVisible()){await mark('cobertura','abrir orçamento sintético','botão Novo orçamento','controle não apareceu');return}
  await novo.click();
  const doc=page.locator('#bf-doc-form'),cliente=doc.locator('[name=nome]');
  if(await cliente.count())await cliente.fill('PESSOA FICTÍCIA OS004');
  const serviço=doc.locator('select[data-index="0"]');
  if(!await serviço.count()){await mark('cobertura','escolher procedimento sintético','seletor de serviço','seletor ausente');return}
  await serviço.selectOption('os004-servico');
  const pago=doc.getByRole('checkbox',{name:/pago/i});await pago.check();
  const pdf=doc.getByRole('button',{name:/salvar e gerar pdf/i}),receb=doc.locator('[data-key=valorRecebido]');
  let didOpen=false;const onPopup=async p=>{didOpen=true;await p.close().catch(()=>{})};
  page.on('popup',onPopup);await pdf.click();await page.waitForTimeout(180);page.off('popup',onPopup);
  if(didOpen||!await receb.isVisible()){
   await mark('obrigatório','gerar PDF do pago sem recebido','bloqueio, com valor recebido disponível','PDF abriu ou campo não apareceu');return;
  }
  await receb.fill('90,00');
  const p=page.waitForEvent('popup',{timeout:4500}).catch(()=>null);await pdf.click();const popup=await p;
  const body=popup?await popup.locator('body').innerText().catch(()=>''):'';
  if(popup)await popup.close().catch(()=>{});
  if(!/R\$\s*90,00\s*·\s*Pago/.test(body)||/R\$\s*120,00\s*·\s*Pago/.test(body))
   await mark('obrigatório','emitir orçamento com preço 120 e recebido 90','impresso: R$ 90,00 · Pago','impresso ausente ou montante/ordem divergente');
  else out.orcamento++;
 }
}

async function telas(page,origin,ctx,visit,mark,meta){
 await reset(page,origin,ctx);
 const ops=await listaMenu(page),previous=new Set();
 await page.keyboard.press('Escape');
 const buscas=await page.evaluate(()=>window.__os004.opcoesBusca());
 const sources=[
  ...ops.map(op=>({k:op.k,label:op.texto,via:'menu',open:()=>viaMenu(page,op).then(()=>true)})),
  ...buscas.map(op=>({k:op.k,label:op.rotulo,via:'busca',open:()=>viaBusca(page,op)}))
 ];
 for(const op of sources){
  const ckey=op.via+':'+op.k+':'+op.label;
  if(previous.has(ckey))continue;previous.add(ckey);
  try{
   // Isola até entre rotas: nenhum teste mede os dados gravados pelo teste anterior.
   await reset(page,origin,ctx);ctx.tela=op.k;
   const before=await page.evaluate(()=>window.__os004.rotas());
   if(!await op.open()){
    if(op.via==='menu')await mark('cobertura','abrir via menu '+op.label,'rota acessível','controle não abriu');
    continue;
   }
   await page.waitForTimeout(60);
   const after=await page.evaluate(()=>window.__os004.rotas());
   const k=op.k.split(':')[0];
   if(after.view!==k&&!(op.k==='novoPaciente'&&after.view==='pacientes')&&op.k!=='inicio'){
    await mark('botão morto ou rota bloqueada','abrir '+op.label+' via '+op.via,'rota '+k,'rota '+before.view+' → '+after.view);
    continue;
   }
   visit(op.k);
   for(const [kind,e,o] of await layout(page))await mark(kind,'inspecionar layout',e,o);
   // Nesta revisão, exercitamos as aberturas de formulário que se identificam
   // por verbos convencionais. Controles não identificados ficam explicitados.
   const controls=await page.getByRole('button').evaluateAll(es=>es.filter(b=>b.getClientRects().length)
    .map(e=>({name:(e.getAttribute('aria-label')||e.innerText||e.title||'').trim()})));
   const opens=[...new Set(controls.map(x=>x.name).filter(n=>openRX.test(n)))];
   for(const name of opens){
    const reopen=async()=>{
     await reset(page,origin,ctx);
     if(!await op.open())return false;
     const b=page.getByRole('button',{name,exact:true}).first();
     if(!await b.isVisible()||!await b.isEnabled())return false;
     await b.click();
     return await page.locator(modal).last().isVisible();
    };
    const n=await testaModal(page,reopen,mark,r=>meta.acoesJanelas.push({...ctx,controle:name,...r}));
    if(n)meta.formularios+=n;
    else if(!await page.locator(modal).count())meta.controlesSemFormulario++;
   }
  }catch(e){await mark('cobertura','percorrer '+op.label+' via '+op.via,'ação de navegação e inspeção terminadas',String(e.message).split('\n')[0].slice(0,150))}
 }
}
async function baseline(){
 try{
  const f=path.join(RUN_ROOT,'ultima-cobertura.json');
  return JSON.parse(await fs.readFile(f,'utf8'));
 }catch(e){if(e.code==='ENOENT')return null;throw e}
}
async function executar(){
 const report=await fs.mkdtemp(path.join(RUN_ROOT,new Date().toISOString().replace(/[:.]/g,'-')+'-'));
 const meta={commit:releaseSha(),combinacoes:0,telas:0,formularios:0,controlesSemFormulario:0,acoesJanelas:[],
  obrigatorios:{segmento:0,fundo:0,agenda:0,orcamento:0},clinicaDescartavel:'loopback; um BrowserContext sem conta real por combinação',exclusao:true};
 const rows=[],coverage=new Map();
 let server=null,browser=null,currentPage=null;
 const ref={segmento:'—',plano:'—',perfil:'—',tela:'infraestrutura',largura:'—'};
 let previous;
 const requires=createRequire(import.meta.url);
 async function add(ctx,tipo,feito,exp,obs,page=null){
  const row=rec({...ctx},tipo,feito,exp,obs);row.n=rows.length+1;rows.push(row);
  row.imagem=await screenshot(page,report,row.n);
 }
 try{
  previous=await baseline();
  const {chromium}=requires('playwright');
  const {s,origin}=await serve();server=s;
  let executavel;
  for(const fn of [process.env.OS004_CHROMIUM,chromium.executablePath(),'/usr/bin/chromium'].filter(Boolean)){
   try{await fs.access(fn,constants.X_OK);executavel=fn;break}catch{}
  }
  if(!executavel)throw Error('Chromium não instalado; nenhuma dependência foi instalada automaticamente.');
  browser=await chromium.launch({headless:true,executablePath:executavel,args:['--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--no-default-browser-check']});
  for(const segmento of segmentos)for(const plano of planos)for(const perfil of perfis)for(const largura of larguras){
   const ctx={segmento,plano,perfil,largura,tela:'inicio'},id=[segmento,plano,perfil,largura].join('/');
   const browserContext=await browser.newContext({viewport:{width:largura,height:900},serviceWorkers:'block',
    permissions:['clipboard-read','clipboard-write'],acceptDownloads:false,locale:'pt-BR'});
   const errors=[],requests=[];let ready=false,visited=[];
   try{
    await browserContext.route('**/*',r=>{
     const u=new URL(r.request().url());
     if(u.origin===origin&&r.request().method()==='GET')return r.continue();
     if(['data:','blob:','about:'].includes(u.protocol))return r.continue();
     return r.abort('blockedbyclient');
    });
    if(typeof browserContext.routeWebSocket!=='function')throw Error('Playwright não oferece isolamento obrigatório de WebSocket');
    await browserContext.routeWebSocket('**/*',ws=>ws.close());
    const page=await browserContext.newPage();currentPage=page;page.setDefaultTimeout(timeout);page.setDefaultNavigationTimeout(8500);
    page.on('console',m=>{
     if(ready&&m.type()==='error'&&!/ERR_BLOCKED_BY_CLIENT/.test(m.text()))errors.push([ctx.tela,'console.error',m.text().slice(0,180)]);
    });
    page.on('pageerror',e=>{if(ready)errors.push([ctx.tela,'exceção não tratada',String(e.message).slice(0,180)])});
    page.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.status()>=400)requests.push([ctx.tela,r.status(),new URL(r.url()).pathname])});
    const marcar=(...a)=>add(ctx,...a,page);
    await reset(page,origin,ctx);ready=true;
    await obrigatorios(page,origin,ctx,marcar,meta.obrigatorios);
    await telas(page,origin,ctx,k=>visited.push(k),marcar,meta);
    for(const [k,t,w] of [...new Map(errors.map(e=>[JSON.stringify(e),e])).values()]){
     ctx.tela=k;await marcar('console',t,'nenhum erro no JavaScript',w);
    }
    for(const [k,status,p] of [...new Map(requests.map(e=>[JSON.stringify(e),e])).values()]){
     ctx.tela=k;await marcar('rede','recurso local '+p,'carregamento sem 4xx/5xx',String(status));
    }
    coverage.set(id,paginasVisitadas(visited));meta.combinacoes++;meta.telas+=coverage.get(id).length;
    const earlier=previous?.porCombinacao?.[id]||[];
    for(const k of earlier.filter(k=>!coverage.get(id).includes(k))){
     ctx.tela=k;await marcar('regressão de cobertura','comparar com varredura anterior','tela ainda visitada','tela deixou de ser visitada');
    }
    if(!visited.length)await marcar('cobertura','percorrer combinação','uma ou mais telas','nenhuma tela visitada');
   }catch(e){
    await add(ctx,'impedimento','executar combinação','clínica de teste utilizável',String(e.message).split('\n')[0],currentPage);
    if(!ready)throw Error('Execução parada: clínica descartável não criada.');
   }finally{
    try{await browserContext.close()}catch{meta.exclusao=false}
    currentPage=null;
   }
  }
 }catch(e){await add(ref,'impedimento','iniciar ou concluir a varredura','varredura isolada completa',String(e.message).split('\n')[0],currentPage)}
 finally{
  if(browser)try{await browser.close()}catch{meta.exclusao=false}
  if(server)await new Promise(ok=>server.close(ok));
 }
 if(!meta.exclusao)await add(ref,'limpeza','encerrar clínica fictícia','contexto descartado','falha ao fechar o contexto');
 if(meta.combinacoes!==expected)await add(ref,'cobertura','percorrer matriz',String(expected),String(meta.combinacoes));
 if(previous&&meta.telas<previous.telas)await add(ref,'cobertura','comparar telas com a execução anterior',String(previous.telas),String(meta.telas));
 const required={segmento:expected,fundo:expected,agenda:expected/2,orcamento:segmentos.length*larguras.length};
 for(const [k,n] of Object.entries(required)){
  if(meta.obrigatorios[k]!==n)await add(ref,'critério de aceite','passar roteiro '+k,String(n),String(meta.obrigatorios[k]));
 }
 meta.porCombinacao=Object.fromEntries(coverage);
 meta.falhas=rows.length;meta.imagensFaltantes=rows.filter(r=>!r.imagem).length;
 await writeReports(report,meta,rows);
 // Nunca baixe a referência de cobertura em uma execução defeituosa.
 if(!previous||meta.combinacoes===expected&&meta.telas>=previous.telas){
  const pr=Object.fromEntries([...coverage].map(([id,arr])=>[id,paginasVisitadas([...arr,...(previous?.porCombinacao?.[id]||[])])]));
  if(meta.combinacoes===expected)await fs.writeFile(path.join(RUN_ROOT,'ultima-cobertura.json'),JSON.stringify({telas:Object.values(pr).reduce((a,x)=>a+x.length,0),porCombinacao:pr},null,2)+'\n');
 }
 console.log('Combinações: '+meta.combinacoes+' · Telas: '+meta.telas+' · Falhas: '+rows.length);
 console.log(report);
 return rows.length?1:0;
}
async function main(){
 const {validar}=argumentos(process.argv.slice(2));
 if(validar){
  const src=await fs.readFile(path.join(raiz,'index.html'),'utf8'),withFixtures=injetar(src);
  assert.equal(expected,144);
  assert.ok(withFixtures.includes('window.__os004={'));
  assert.ok(!src.includes('window.__os004={'));
  assert.equal(reqPath('/../etc/passwd'),null);
  assert.equal(reqPath('/.git/config'),null);
  assert.equal(reqPath('/test-os004'),path.join(raiz,'index.html'));
  assert.ok(createRequire(import.meta.url).resolve('playwright'));
  const code=injecao.replace(/^<script>|<\/script>$/g,'');
  const env={window:{},location:{hostname:'127.0.0.1',port:'1234'},NV:{},UI:{},S:{},
   defaultState:()=>({config:{},pacientes:[],profissionais:[],servicos:[]}),
   perfisPadrao:()=>[],localStorage:{setItem(){}},VERSAO_APP:'teste',render(){},
   segK:()=>env.S.config.segmento,planoK:()=>env.NV.plano,
   perfilAtual:()=>env.NV.papel==='admin'?null:{id:env.S.config.acessos[env.NV.sessao.user.email]}};
  new vm.Script(code,{filename:'fixture-os004.js'}).runInNewContext(env);
  for(const segmento of segmentos) for(const plano of planos) for(const perfil of perfis){
   const state=env.window.__os004.iniciar({segmento,plano,perfil});
   assert.equal(state.segmento,segmento);assert.equal(state.plano,plano);
   assert.equal(state.temCliente,false);assert.equal(state.clinica,'os004-fixture');
   assert.equal(env.S.pacientes.length,1);assert.match(env.S.pacientes[0].nome,/FICTÍCIA/);
  }
  env.location.hostname='blackflow.app.br';
  assert.throws(()=>env.window.__os004.iniciar({}),/loopback/);
  console.log('OS004 validada: 144 combinações e barreira local; varredura e navegador NÃO executados.');
  return 0;
 }
 await fs.mkdir(RUN_ROOT,{recursive:true,mode:0o700});
 return executar();
}
try{process.exitCode=await main()}catch(e){console.error('OS004:',e.message);process.exitCode=1}
