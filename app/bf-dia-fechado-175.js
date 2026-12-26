/* BlackFlow 1.75.0: fechar a agenda de um dia.
   O que faz: ao passar o mouse no nome do dia, no alto da agenda, aparece um +.
   A única opção é fechar a agenda. O dia inteiro fica vermelho e não aceita
   horário novo, nem na agenda nem no agendamento pela internet. O mesmo +
   abre o dia de novo. No celular o botão fica logo abaixo da data.
   Quem enxerga só a própria agenda fecha só a própria agenda.
   O que grava: a lista agendaFechada (data, profissional, quem fechou).
   O que não faz: não desmarca nem apaga quem já estava marcado. */
(function(){'use strict';
 if(window.__bfDiaFechado)return;window.__bfDiaFechado=true;
 const lista=()=>Array.isArray(S.agendaFechada)?S.agendaFechada:(S.agendaFechada=[]);
 const limite=()=>typeof agLimite==='function'?agLimite():null;
 const semLigacao=()=>limite()==='\u0000';
 /* De quem é a coluna: na visão por profissional, da pessoa da coluna; quem só
    vê a própria agenda, dela mesma; nos outros casos, da clínica inteira. */
 const dono=prof=>str(prof)||(semLigacao()?'':str(limite()||''));
 const doDia=data=>lista().filter(x=>x&&x.fechado&&x.data===data);
 const chave=(data,prof)=>'dia_'+data+(prof?'_'+norm(prof).replace(/[^a-z0-9]+/g,'-'):'');

 /* O fechamento da clínica vale para todos; o de uma profissional, só para ela. */
 window.bfDiaRegistro=function(data,prof){
  const D=doDia(data);return D.find(x=>!str(x.profissional))||(str(prof)?D.find(x=>norm(x.profissional)===norm(prof)):null)||null};

 /* Impede marcar? Quem já estava no dia continua podendo ser editado. */
 window.bfDiaBloqueado=function(data,prof,ignorar){
  const r=bfDiaRegistro(data,prof||dono(''));if(!r)return null;
  if(ignorar){const a=(S.agendamentos||[]).find(x=>x.id===ignorar);if(a&&a.data===data)return null}
  return r};

 /* ---------- Cabeçalho e colunas da agenda ---------- */
 window.bfDiaClasse=(data,prof)=>bfDiaRegistro(data,dono(prof))?' fechado':'';
 window.bfDiaMais=function(data,prof){
  const d=dono(prof),r=bfDiaRegistro(data,d),dd=br(data).slice(0,5);
  const parte=d?[]:doDia(data).filter(x=>str(x.profissional)).map(x=>firstName(x.profissional));
  return (r?'<small class="agf-txt">Agenda fechada</small>':parte.length?`<small class="agf-parc">Fechada: ${esc(parte.join(', '))}</small>`:'')
   +(semLigacao()?'':`<button type="button" class="agf-mais" data-agf-dia="${data}" data-agf-prof="${esc(d)}" aria-haspopup="menu" aria-label="Opções do dia ${dd}" title="Opções do dia ${dd}">+</button>`)};

 function fecharMenu(){const m=document.getElementById('agfMenu');if(m)m.remove()}
 function abrirMenu(b){
  fecharMenu();const data=b.dataset.agfDia,prof=b.dataset.agfProf||'',r=bfDiaRegistro(data,prof);
  const m=document.createElement('div');m.id='agfMenu';m.setAttribute('role','menu');
  const o=document.createElement('button');o.type='button';o.setAttribute('role','menuitem');
  o.textContent=r?'Abrir a agenda':'Fechar a agenda';if(r)o.className='abrir';
  o.onclick=()=>{fecharMenu();r?bfDiaAbrir(data,prof):bfDiaFechar(data,prof)};m.appendChild(o);
  if(prof){const s=document.createElement('small');s.textContent='Somente '+prof;m.appendChild(s)}
  document.body.appendChild(m);
  const c=b.getBoundingClientRect(),w=m.offsetWidth;
  m.style.left=Math.max(8,Math.min(innerWidth-w-8,c.left+c.width/2-w/2))+'px';m.style.top=(c.bottom+6)+'px';o.focus()}
 document.addEventListener('click',e=>{
  /* O nome do dia inteiro serve, para nao exigir mira no +. */
  const h=e.target.closest&&e.target.closest('.aghead'),b=h&&h.querySelector('.agf-mais');
  if(b){e.preventDefault();e.stopPropagation();abrirMenu(b);return}
  if(!(e.target.closest&&e.target.closest('#agfMenu')))fecharMenu()},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.getElementById('agfMenu')){e.preventDefault();e.stopPropagation();fecharMenu()}},true);
 addEventListener('resize',fecharMenu);document.addEventListener('scroll',fecharMenu,true);

 window.bfDiaFechar=function(data,prof){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data)||semLigacao())return;
  prof=dono(prof);const id=chave(data,prof),L=lista();let r=L.find(x=>x.id===id);
  if(!r){r={id,data,profissional:prof};L.push(r)}
  r.fechado=true;r.por=typeof nomeUsuario==='function'?nomeUsuario():'';r.em=new Date().toISOString();
  save();render();
  const n=(S.agendamentos||[]).filter(a=>a.data===data&&(!prof||norm(a.profissional||'')===norm(prof))&&!['Desmarcado','Faltou','Atendido'].includes(stAg(a))).length;
  toast('Agenda de '+br(data)+' fechada.'+(n?' '+(n===1?'1 atendimento continua marcado':n+' atendimentos continuam marcados')+' neste dia.':''))};
 window.bfDiaAbrir=function(data,prof){
  const r=bfDiaRegistro(data,dono(prof));if(!r)return;
  if(!str(r.profissional)&&limite()!==null){toast('A clínica fechou este dia. Peça a quem administra para abrir.');return}
  r.fechado=false;r.por=typeof nomeUsuario==='function'?nomeUsuario():'';r.em=new Date().toISOString();
  save();render();toast('Agenda de '+br(data)+' aberta.')};

 /* ---------- Celular ---------- */
 window.bfDiaCel=function(data){
  if(semLigacao())return '';const r=bfDiaRegistro(data,dono(''));
  return r?`<div class="agf-cel fechado"><b>Agenda fechada</b><button type="button" class="btn ghost sm" onclick="bfDiaAbrir('${data}','')">Abrir a agenda</button></div>`
   :`<div class="agf-cel"><button type="button" class="btn ghost sm" onclick="bfDiaFechar('${data}','')">Fechar a agenda</button></div>`};

 /* ---------- Não marcar em dia fechado ---------- */
 const choque0=agChoque;
 agChoque=function(data,hora,dur,prof,ignorar){
  return bfDiaBloqueado(data,prof,ignorar)?{id:'',fechado:true,pacienteId:'',data,hora:'00:00',duracao:1440,profissional:str(prof),procedimento:''}:choque0.apply(this,arguments)};
 const aviso0=avisoChoque;
 avisoChoque=function(o){
  if(o&&o.data&&bfDiaBloqueado(o.data,o.profissional,UI.agEditando||null))
   return '<b style="color:#b91c1c">A agenda deste dia está fechada.</b> Escolha outra data.';
  return aviso0.apply(this,arguments)};
 const janela0=janelaChoque;
 janelaChoque=function(c,o){
  if(!c||!c.fechado)return janela0.apply(this,arguments);
  abre2(`<h3>A agenda de ${br(o.data)} está fechada</h3><p class="sub">O agendamento não foi salvo. O que você digitou continua aqui.</p>
   <div class="mact"><button class="btn ghost" style="margin-right:auto" id="agfAbrir">Abrir a agenda deste dia</button><button class="btn" onclick="fecha2()">Escolher outra data</button></div>`);
  const b=document.getElementById('agfAbrir');if(b)b.onclick=()=>{fecha2();bfDiaAbrir(o.data,str(o.profissional))}};

 /* Profissional que troca de nome continua com os mesmos dias fechados. */
 const renomear0=window.bfProfRenomear;
 window.bfProfRenomear=function(p,antigo){lista().forEach(x=>{if(x&&x.profissional===antigo)x.profissional=p.nome});return renomear0?renomear0.apply(this,arguments):undefined};
 const clique0=agClique;
 agClique=function(e,el){
  if(e.target===el&&bfDiaRegistro(el.dataset.dia,dono(el.dataset.prof))){toast('A agenda deste dia está fechada. Para marcar, abra o dia no + do alto.');return}
  return clique0.apply(this,arguments)};
})();
