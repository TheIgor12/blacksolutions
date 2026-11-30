/* BlackFlow 1.49.0: guarda foto de evolução sem metadados no prontuário de Biomedicina.
   Não recebe simulação, não prevê resultado e não altera anexos anteriores. */
(function(){
 'use strict';
 if(window.__bfFotoClinica149)return;
 window.__bfFotoClinica149=true;
 let previous;
 async function open(section,who,{somenteVisual=false}={}){
  if(previous)previous();
  if(!section||!who())return;
  try {
   const m=await import('/foto-clinica/ui/bf-foto-clinica-149.mjs?v=1.50.16');
   if(!section.isConnected||!who())return;
   let handler;
   const done=()=>{observer.disconnect();if(handler){handler();handler=null;}};
   previous=done;
   const observer=new MutationObserver(()=>{if(!section.isConnected||!who())done();});
   observer.observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
   if(somenteVisual){
    const visor=m.montarGaleriaClinica(section,{contexto:who,automatico:true});
    handler=visor.limpar;
    return;
   }
   const envio=document.createElement('div'),galeria=document.createElement('div'),comparacao=document.createElement('section');
   comparacao.className='card';
   section.replaceChildren(envio,galeria,comparacao);
   const fotos=m.montarGaleriaClinica(galeria,{contexto:who});
   const limparEnvio=m.montarFotoClinica(envio,{contexto:who,enviar:(c,x,v,e,h)=>m.enviarFotoClinica(c.sb,c,x,v,e,h),concluiu:id=>{if(who())fotos.atualizar(id);}});
   const limparComparacao=m.montarComparacaoClinica(comparacao,{contexto:who});
   handler=()=>{limparEnvio();fotos.limpar();limparComparacao();};
  }catch(_){if(section.isConnected)section.textContent=somenteVisual?'O visor de fotos privadas não está disponível.':'O envio da foto de evolução não está disponível.';}
 }
 window.BFFotoClinica149=Object.freeze({open});
})();
