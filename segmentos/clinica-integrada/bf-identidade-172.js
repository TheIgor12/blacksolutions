/* BlackFlow 1.72.0: identidade visual premium.
   O que faz: depois de cada tela, marca a especialidade da conta na página
   (html data-seg) para o bf-identidade-172.css aplicar a variação de cor;
   troca a cor de destaque e a do topo só quando a clínica está na cor padrão
   de fábrica; coloca a marca dourada no topo, no menu e na entrada (a logo
   própria da clínica continua no menu dela); e no Início coloca a data e uma
   frase na faixa de boas-vindas.
   O que não faz: não grava nada, não muda a cor escolhida pela clínica,
   não altera regra, dado ou permissão. */
(function(){'use strict';
 if(window.__bfIdentidade172)return;window.__bfIdentidade172=true;
 const PADRAO_COR=['','#5a4cfb'],PADRAO_TOPO=['','#0a0820'];
 const COR={biomedicina:'#1c2756',estetica:'#9c6a63',beleza:'#9c6a63',podologia:'#1f6fb2',odontologia:'#2a7cbd',barbearia:'#1a1a1a'};
 const FRASE={biomedicina:'Cuidar de pessoas também é tecnologia.',estetica:'Beleza com cuidado em cada detalhe.',beleza:'Beleza com cuidado em cada detalhe.',podologia:'Pés bem cuidados, agenda em ordem.',odontologia:'Sorrisos cuidados, clínica organizada.',barbearia:'Navalha afiada. Agenda em ordem.'};
 /* Monograma BF em fita dourada, desenhado aqui para não baixar imagem nenhuma. */
 let nMarca=0;
 const simbolo=()=>{const g='bfOuro'+(++nMarca);return '<svg viewBox="0 0 92 64" aria-hidden="true"><defs><linearGradient id="'+g+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBE9B0"/><stop offset=".38" stop-color="#D4AF37"/><stop offset=".68" stop-color="#B0841F"/><stop offset="1" stop-color="#F3D67E"/></linearGradient></defs><g fill="none" stroke="url(#'+g+')" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"><path d="M8 57V7h20c17 0 17 23 1 24H20M29 31c22 0 21 26 0 26H8"/><path d="M59 57V18c0-8 4-11 11-11h15M59 33h19"/></g></svg>'};
 const marcaHTML=()=>simbolo()+'<span><b>BLACKFLOW</b><small>by Black Solutions</small></span>';
 function marca(){
  const topo=document.querySelector('#app .top');
  if(topo&&!topo.querySelector('.bfmarca')){const m=document.createElement('button');m.type='button';m.className='bfmarca';m.setAttribute('aria-label','BlackFlow, ir para o Início');m.innerHTML=marcaHTML();
   m.onclick=()=>go(typeof soAgenda==='function'&&soAgenda()?'agenda':'inicio');const menu=topo.querySelector('.ico');menu?menu.after(m):topo.prepend(m)}
  if(!S.config.logo){const i=document.querySelector('#app .drawer .brand img');if(i){const d=document.createElement('div');d.className='bfmarca grande';d.innerHTML=marcaHTML();i.replaceWith(d)}}
  const e=document.querySelector('#app .authbox .lg img.l');if(e){const d=document.createElement('div');d.className='bfmarca grande';d.setAttribute('role','img');d.setAttribute('aria-label','BlackFlow by Black Solutions');d.innerHTML=marcaHTML();e.replaceWith(d)}
 }
 const seg=()=>{try{return String((S&&S.config&&S.config.segmento)||'')}catch(_){return ''}};
 function aplicar(){
  try{
   const s=seg(),h=document.documentElement;h.dataset.seg=s;
   const cor=String(S.config.cor||'').toLowerCase(),topo=String(S.config.corTopo||'').toLowerCase();
   if(PADRAO_COR.includes(cor))h.style.setProperty('--acc',COR[s]||'#1c2756');
   if(PADRAO_TOPO.includes(topo))h.style.setProperty('--top',s==='barbearia'?'#121212':'#0a1230');
   marca();
   /* Cor propria da clinica na barra: so vale quando e escura, porque a letra da
      barra e clara. Cor clara fica com o azul-marinho padrao. */
   const m=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(topo),luz=m?(parseInt(m[1],16)*.2126+parseInt(m[2],16)*.7152+parseInt(m[3],16)*.0722):255;
   if(!PADRAO_TOPO.includes(topo)&&luz<60)h.style.setProperty('--bg-header',topo);else h.style.removeProperty('--bg-header');
   if(UI.view==='inicio'){const hero=document.querySelector('.page .hero');
    if(hero&&!hero.querySelector('.bfid-data')){const alvo=hero.querySelector('div')||hero;
     const d=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
     const c=document.createElement('div');c.className='bfid-data';c.textContent=d.charAt(0).toUpperCase()+d.slice(1);alvo.appendChild(c);
     const f=document.createElement('div');f.className='bfid-frase';f.textContent=FRASE[s]||'Sua clínica organizada e conectada.';hero.appendChild(f)}}
  }catch(e){console.warn('identidade visual',e)}
 }
 const r0=render;render=function(){const x=r0.apply(this,arguments);aplicar();return x};
 if(document.readyState!=='loading')setTimeout(aplicar,0);else document.addEventListener('DOMContentLoaded',aplicar);
})();
