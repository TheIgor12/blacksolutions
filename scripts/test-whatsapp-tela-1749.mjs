/* WhatsApp automático, 1.74.9, na tela: aceite na ficha, avisos, conexão e
   agendamento pela internet, em 390 e 1440 px. Servidor simulado, dados fictícios. */
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,...(process.env.BF_SEM_CANAL?{}:{channel:'chrome'})}),O='http://127.0.0.1:8099',FOTOS=process.env.BF_FOTOS;
const PORTAS=[['podologia','/'],['podologia','/app/'],['podologia','/segmentos/podologia/'],['estetica','/segmentos/estetica/'],['odontologia','/segmentos/odontologia/'],['biomedicina','/segmentos/biomedicina/'],['beleza','/segmentos/clinica-integrada/'],['barbearia','/segmentos/barbearia/']];
async function porta(seg,caminho,larg){
 const page=await browser.newPage({viewport:{width:larg,height:860},serviceWorkers:'block'}),erros=[],janelas=[],onde=seg+' '+caminho+' '+larg;
 page.on('pageerror',e=>erros.push(e.message));page.on('dialog',d=>{janelas.push(d.message());d.accept()});
 await page.route('**/*',r=>r.request().url().startsWith(O)?r.continue():r.abort());
 await page.goto(O+caminho);await page.waitForFunction(()=>document.readyState==='complete'&&typeof BFWA==='object');
 await page.evaluate(seg=>{closeModal();UI.auth=null;S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'Clínica Exemplo',telefone:'(47) 3000-0000',barbeariaPronta:'2026-01-01'});
  window.CH=[];window.ST={metaPronta:true,custoUnitario:0.035,config:{ativo:true,modo:'automatico',horas_antes:24,janela_inicio:'08:00',janela_fim:'20:00',telefone_contato:''},conexao:{status:'conectado',numero:'+55 47 3000-0001',nome:'Exemplo',modelo_status:'APPROVED',limite:250,aviso:null},mes:{enviados:3,custo:0.11,confirmados:1,remarcar:0},pessoas24h:3,parados:[],envios:[{agendamento_id:'g1',status:'lido',resposta:'escreveu',criado_em:new Date().toISOString()}]};
  window.RESP={};NV.ativa=true;NV.papel='admin';NV.plano='completo';NV.clinicaId='00000000-0000-0000-0000-0000000000c1';NV.offline=false;NV.sessao={user:{id:'u',email:'t@t'}};NV.hashes={'pacientes:p1':'x','pacientes:p2':'x'};enviar=sincronizar=async()=>{};
  const q=()=>{const o={then:(k,x)=>Promise.resolve({data:[]}).then(k,x)};for(const m of ['select','eq','order','limit','in','single','maybeSingle'])o[m]=()=>o;return o};
  /* A ficha só abre depois que o servidor registra o acesso: a nuvem de mentira aceita. */
  NV.sb={from:q,rpc:async()=>({data:true}),functions:{invoke:async(n,{body})=>{CH.push(body);return {data:structuredClone(RESP[body.acao]||(body.acao==='status'?ST:{ok:true})),error:null}}}};
  window.save=save=()=>{window.SALVOU=(window.SALVOU||0)+1};
  const am=new Date(Date.now()+864e5),d=new Date(am-am.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  S.profissionais.push({id:'ana',nome:'Ana',ativo:true});for(const[i,n]of[['p1','Maria Exemplo'],['p2','João Exemplo']])S.pacientes.push({id:i,codigo:'1',nome:n,celular:'(47) 99999-1234',status:'Ativo'});
  ['p1','p2'].forEach((p,i)=>S.agendamentos.push({id:'g'+(i+1),pacienteId:p,data:d,hora:'0'+(8+i)+':00',duracao:30,profissional:'Ana',procedimento:'Avaliação',status:'Agendado'}))},seg);
 const no=(f,a)=>page.evaluate(f,a),cartao=()=>no(()=>document.querySelector('#bfwa-aceite')?.innerText||''),foto=async n=>{if(FOTOS&&['/','/segmentos/podologia/'].includes(caminho))await page.screenshot({path:FOTOS+'/'+n+'-'+larg+(caminho==='/'?'':'-seg')+'.png',fullPage:true})};
 const largura=async n=>assert.ok(await no(()=>document.documentElement.scrollWidth<=innerWidth),'rolagem '+n+' '+onde);
 const ficha=async id=>{await no(id=>{UI.pacTab='geral';go('paciente',id);render()},id);await page.waitForFunction(()=>BFWA.estado().st&&document.querySelector('#bfwa-aceite'),null,{timeout:8000}).catch(async()=>{throw new Error('a ficha não abriu em '+onde+': '+JSON.stringify([erros,janelas,await no(()=>[UI.view,UI.auth,document.querySelector('#app').innerText.slice(0,300)])]))})};
 /* Servidor fora do ar: a tela consulta uma vez e não fica se redesenhando. */
 const fora=await no(async()=>{const inv=NV.sb.functions.invoke;let n=0,r=0;NV.sb.functions.invoke=async()=>{n++;return {data:null,error:{}}};const r0=render;window.render=render=function(){r++;return r0.apply(this,arguments)};
  go('confirmacao');await new Promise(x=>setTimeout(x,400));UI.pacTab='geral';go('paciente','p1');await new Promise(x=>setTimeout(x,400));window.render=render=r0;NV.sb.functions.invoke=inv;BFWA.estado().quando=0;return [n,r<8]});
 assert.deepEqual(fora,[1,true],'consulta sem parar '+onde);
 /* Ficha sem aceite: avisa, registra com origem e quem registrou, e retira. */
 await ficha('p1');assert.match(await cartao(),/Sem aceite/);await largura('ficha');await foto('ficha-sem-aceite');
 const alt=await no(()=>{const a=document.querySelector('#bfwa-aceite button').getBoundingClientRect(),s=document.querySelector('#bfwa-origem').getBoundingClientRect(),f=parseFloat(getComputedStyle(document.querySelector('#bfwa-origem')).fontSize);return [a.height,s.height,f]});
 if(larg<700){assert.ok(alt[0]>=40&&alt[1]>=44&&alt[2]>=16,'toque '+alt+' '+onde)}
 await page.selectOption('#bfwa-origem','telefone');await page.click('#bfwa-aceite button');
 const a=await no(()=>S.pacientes[0].waAceite);assert.equal(a.sim,true);assert.equal(a.origem,'telefone');assert.ok(Math.abs(Date.parse(a.em)-Date.now())<6e4);assert.match(await cartao(),/Aceitou[\s\S]*por telefone/);
 await page.click('#bfwa-aceite button');assert.equal(await no(()=>S.pacientes[0].waAceite.sim),false);assert.match(await cartao(),/Sem aceite/);
 /* Quem respondeu PARAR aparece na ficha, também quando só o servidor sabe. */
 await no(()=>{S.pacientes[0].waBloqueado=true;S.pacientes[0].waBloqueadoEm=new Date().toISOString();render()});assert.match(await cartao(),/Pediu para parar/);await foto('ficha-parou');
 await no(()=>{S.pacientes[1].waAceite={sim:true,em:'2026-12-01T00:00:00Z',origem:'papel'};ST.parados=[{paciente_id:'p2',parou_em:'2026-12-10T00:00:00Z'}];BFWA.estado().quando=Date.now();BFWA.estado().st=structuredClone(ST)});await ficha('p2');assert.match(await cartao(),/Pediu para parar/);
 await page.click('#bfwa-aceite button');assert.match(await cartao(),/Aceitou/,'aceite novo vale');
 /* Programação: diz quem fica sem lembrete, leva o telefone e mostra um preço só. */
 await no(()=>{S.pacientes.forEach(p=>{delete p.waBloqueado;delete p.waAceite});S.pacientes[1].waAceite={sim:true,em:new Date().toISOString(),origem:'papel'};ST.parados=[];BFWA.estado().st=structuredClone(ST);UI.confTab='conf';go('confirmacao');render()});
 let t=await no(()=>document.body.innerText);assert.match(t,/1 pessoa não vai receber o lembrete/);assert.match(t,/Respondeu por escrito/);assert.match(t,/250 pessoas em 24 horas/);assert.match(t,/R\$ 0,035/);assert.ok(!/R\$ 0,04 por/.test(t),'preço arredondado '+onde);
 assert.equal(await page.inputValue('#bfwa-fone'),'(47) 3000-0000');await largura('programação');await foto('programacao');
 await no(()=>BFWA.salvar());assert.equal((await no(()=>CH.filter(c=>c.acao==='salvar').at(-1))).config.telefone_contato,'(47) 3000-0000');
 await no(()=>{ST.conexao.limite=1;ST.conexao.aviso='cartao';BFWA.estado().st=structuredClone(ST);render()});t=await no(()=>document.body.innerText);assert.match(t,/passa do limite da Meta/);assert.match(t,/por falta de pagamento/);await foto('programacao-avisos');
 /* Conexão: texto do cartão, escolha do número e recusa. */
 await no(()=>{ST.conexao={status:'desconectado'};BFWA.estado().st=structuredClone(ST);UI.cfgTab='whatsapp';go('config');render()});t=await no(()=>document.body.innerText);assert.match(t,/não esteja no WhatsApp do celular/);assert.match(t,/Adicionar forma de pagamento/);assert.ok(!/quando ela pedir/.test(t));await largura('configurações');await foto('configuracoes');
 await no(()=>{RESP.conectar={ok:true,escolher:[{id:'N2',numero:'+55 47 2',nome:'Dois'},{id:'N3',numero:'+55 47 3',nome:''}]};RESP.escolher={ok:true,numero:'+55 47 3'};window.postMessage({tipo:'bfwa-retorno',code:'c',state:'e',componente:true,waba_id:'',phone_number_id:''},location.origin)});
 await page.waitForFunction(()=>/Qual número/i.test(document.querySelector('#modalRoot')?.innerText||''));await foto('escolher-numero');await no(()=>BFWA.escolher('N3'));assert.equal((await no(()=>CH.find(c=>c.acao==='escolher'))).phone_number_id,'N3');
 /* O aceite marcado na internet passa para a ficha, só no mesmo número e nunca por cima do PARAR. */
 const on=await no(()=>{S.pacientes.length=0;S.agendamentos.length=0;S.pacientes.push({id:'x',codigo:'1',nome:'Rita Exemplo',celular:'(47) 98888-1111',status:'Ativo'},{id:'y',codigo:'2',nome:'Lia Exemplo',celular:'(47) 97777-1111',status:'Ativo',waBloqueado:true},{id:'z',codigo:'3',nome:'Eva Exemplo',celular:'(47) 96666-1111',status:'Ativo'});
  const ag=(id,n,tel,ac)=>S.agendamentos.push({id,origem:'online',pacienteId:'',nomeOnline:n,telefoneOnline:tel,data:todayISO(),hora:'10:00',duracao:30,procedimento:'A',status:'Agendado',...(ac?{waAceiteOnline:true}:{})});
  ag('1','Rita Exemplo','47988881111',1);ag('2','Lia Exemplo','47977771111',1);ag('3','Eva Exemplo','47955551111',1);ag('4','Novo Exemplo','47944441111',1);ag('5','Outro Exemplo','47933331111',0);processarOnline();
  return S.pacientes.map(p=>[p.nome.split(' ')[0],p.waAceite?.origem||'',!!p.waBloqueado])});
 assert.deepEqual(on,[['Rita','internet',false],['Lia','',true],['Eva','',false],['Novo','internet',false],['Outro','',false]],onde);
 assert.deepEqual([erros,janelas],[[],[]],onde);await page.close();console.log('PASS '+onde+' px')}
/* Página pública: a caixa começa desmarcada e o horário sai com ou sem ela. */
async function agenda(larg,marcar){
 const page=await browser.newPage({viewport:{width:larg,height:860},serviceWorkers:'block'}),erros=[];page.on('pageerror',e=>erros.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(O)?r.continue():r.abort());
 await page.goto(O+'/a/?c=exemplo');await page.waitForFunction(()=>typeof render==='function'&&typeof carregarDados==='function');
 const r=await page.evaluate(async marcar=>{const h={};for(let i=0;i<7;i++)h[i]=[['08:00','20:00']];const hoje=new Date().toISOString().slice(0,10);
  carregarDados({clinica:'Clínica Exemplo',hoje,agora:'00:00',ocupados:[],config:{servicos:[{nome:'Corte',duracao:30,preco:50}],profissionais:[],horarios:h,diasMax:30,antecedenciaHoras:0,intervalo:30}});
  window.ENV=[];rpcComPrazo=async(n,p)=>{ENV.push([n,p]);return {data:{ok:true,clinica:'Clínica Exemplo',hora:p.p_hora,itens:[{servico:'Corte',hora:p.p_hora,duracao:30}]},error:null,status:200}};
  E.sel=['Corte'];const d=diasLista().find(x=>livres(x).length);E.dia=d;E.hora=livres(d)[0];E.nome='Maria Exemplo';E.tel='47999991234';render();
  const c=document.getElementById('fAceite'),antes=c.checked;if(marcar)c.click();const depois=E.aceite===true,cabe=document.documentElement.scrollWidth<=innerWidth;render();const mantem=document.getElementById('fAceite').checked;await confirmar();return {antes,depois,mantem,cabe,serv:ENV[0]?.[1].p_servicos,texto:document.body.innerText}},marcar);
 assert.equal(r.antes,false,'começa desmarcada');assert.equal(r.depois,marcar);assert.equal(r.mantem,marcar);assert.ok(r.cabe);assert.equal(r.serv[0].aceiteWhats,marcar?true:undefined);assert.match(r.texto,/Agendamento confirmado/);assert.deepEqual(erros,[]);await page.close()}
/* Página da Meta: entrega código, conta e número escolhidos; bloqueada, oferece o outro caminho. */
async function meta(){
 const ctx=await browser.newContext({serviceWorkers:'block'});let modo='ok';
 await ctx.route('**/*',r=>{const u=r.request().url();if(u.startsWith(O))return r.continue();
  if(u.startsWith('https://connect.facebook.net/')&&modo==='ok')return r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:`window.FB={init(o){window.INI=o},login(cb,o){window.OPC=o;setTimeout(()=>window.dispatchEvent(new MessageEvent('message',{origin:'https://evil-facebook.com',data:JSON.stringify({type:'WA_EMBEDDED_SIGNUP',event:'FINISH',data:{waba_id:'9',phone_number_id:'9'}})})),5);setTimeout(()=>window.dispatchEvent(new MessageEvent('message',{origin:'https://www.facebook.com',data:JSON.stringify({type:'WA_EMBEDDED_SIGNUP',event:'FINISH',data:{waba_id:'W2',phone_number_id:'N3'}})})),30);setTimeout(()=>cb({authResponse:{code:'COD'}}),10)}};fbAsyncInit();`});
  return r.abort()});
 const H=new URLSearchParams({a:'111',c:'222',e:'00000000-0000-4000-8000-000000000001',u:'https://www.facebook.com/v23.0/dialog/oauth?x=1'});
 const mae=await ctx.newPage();await mae.goto(O+'/whatsapp-retorno.html');
 const [pop]=await Promise.all([mae.waitForEvent('popup'),mae.evaluate(h=>{window.REC=[];addEventListener('message',e=>{if(e.origin===location.origin)REC.push(e.data)});window.open('/whatsapp-conectar.html#'+h)},H.toString())]);
 await pop.waitForFunction(()=>!document.getElementById('b').disabled);assert.equal(new URL(pop.url()).hash,'','os dados saem do endereço');
 if(FOTOS)await pop.screenshot({path:FOTOS+'/conectar.png'});await pop.click('#b');
 await mae.waitForFunction(()=>REC.length);const d=await mae.evaluate(()=>REC[0]);assert.deepEqual([d.tipo,d.code,d.waba_id,d.phone_number_id,d.componente],['bfwa-retorno','COD','W2','N3',true]);
 modo='fora';const p2=await ctx.newPage();await p2.goto(O+'/whatsapp-conectar.html#'+H);await p2.waitForSelector('#r:not([hidden])');assert.match(await p2.innerText('body'),/bloqueou/);
 const p3=await ctx.newPage();await p3.goto(O+'/whatsapp-conectar.html');assert.match(await p3.innerText('body'),/não iniciada/);
 H.set('u','https://exemplo.invalido/');const p4=await ctx.newPage();await p4.goto(O+'/whatsapp-conectar.html#'+H);await p4.waitForFunction(()=>/bloqueou/.test(document.body.innerText));assert.equal(await p4.isVisible('#r'),false,'endereço de fora da Meta não é oferecido');await ctx.close()}
try{for(const[seg,c]of PORTAS)await Promise.all([porta(seg,c,1440),porta(seg,c,390)]);await Promise.all([agenda(390,true),agenda(1440,false)]);console.log('PASS agenda pela internet');await meta();console.log('PASS conexão com a Meta de mentira')}finally{await browser.close()}
