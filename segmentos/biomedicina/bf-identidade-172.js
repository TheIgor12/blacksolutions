/* BlackFlow 1.72.0: identidade visual premium.
   O que faz: depois de cada tela, marca a especialidade da conta na página
   (html data-seg) para o bf-identidade-172.css aplicar a variação de cor;
   troca a cor de destaque e a do topo só quando a clínica está na cor padrão
   de fábrica; e no Início coloca a data e uma frase na faixa de boas-vindas.
   O que não faz: não grava nada, não muda a cor escolhida pela clínica,
   não altera regra, dado ou permissão. */
(function(){'use strict';
 if(window.__bfIdentidade172)return;window.__bfIdentidade172=true;
 const PADRAO_COR=['','#5a4cfb'],PADRAO_TOPO=['','#0a0820'];
 const COR={biomedicina:'#1c2756',estetica:'#9c6a63',beleza:'#9c6a63',podologia:'#1f6fb2',odontologia:'#2a7cbd',barbearia:'#1a1a1a'};
 const FRASE={biomedicina:'Cuidar de pessoas também é tecnologia.',estetica:'Beleza com cuidado em cada detalhe.',beleza:'Beleza com cuidado em cada detalhe.',podologia:'Pés bem cuidados, agenda em ordem.',odontologia:'Sorrisos cuidados, clínica organizada.',barbearia:'Navalha afiada. Agenda em ordem.'};
 const seg=()=>{try{return String((S&&S.config&&S.config.segmento)||'')}catch(_){return ''}};
 function aplicar(){
  try{
   const s=seg(),h=document.documentElement;h.dataset.seg=s;
   const cor=String(S.config.cor||'').toLowerCase(),topo=String(S.config.corTopo||'').toLowerCase();
   if(PADRAO_COR.includes(cor))h.style.setProperty('--acc',COR[s]||'#1c2756');
   if(PADRAO_TOPO.includes(topo))h.style.setProperty('--top',s==='barbearia'?'#121212':'#0a1230');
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
