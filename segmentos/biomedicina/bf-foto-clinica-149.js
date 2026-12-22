/* BlackFlow 1.49.0: guarda foto de evolução sem metadados no prontuário de Biomedicina.
   Não recebe simulação, não prevê resultado e não altera anexos anteriores. */
(function(){
 'use strict';
 if(window.__bfFotoClinica149)return;
 window.__bfFotoClinica149=true;
 let previous;
 async function open(section,who,{somenteVisual=false,abrirCaptura=false,salvou}={}){
  if(previous)previous();
  if(!section||!who())return;
  try {
   const m=await import('/foto-clinica/ui/bf-foto-clinica-149.mjs?v=1.50.19');
   const ficha=who()?.ficha;
   if(!section.isConnected||!ficha)return;
   if(window.bfAuditarLeituraFicha&&!await window.bfAuditarLeituraFicha(ficha,'anexo_aberto')){if(section.isConnected)section.textContent='Não foi possível confirmar o acesso às fotos.';return;}
   if(!section.isConnected||who()?.ficha!==ficha)return;
   let handler;
   const done=()=>{observer.disconnect();if(handler){handler();handler=null;}};
   previous=done;
   const observer=new MutationObserver(()=>{if(!section.isConnected||!who())done();});
   observer.observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
   if(somenteVisual){
    const captura=document.createElement('details'), resumo=document.createElement('summary');
    const formulario=document.createElement('div'), area=document.createElement('div');
    resumo.textContent='Tirar foto no Modo Foto';
    resumo.style.cssText='cursor:pointer;min-height:44px;padding:12px 0';
    captura.open=abrirCaptura;captura.append(resumo,formulario);section.replaceChildren(captura,area);
    const visor=m.montarGaleriaClinica(area,{contexto:who,automatico:true});
    const parar=m.montarFotoClinica(formulario,{contexto:who,enviar:(c,x,v,e,h)=>m.enviarFotoClinica(c.sb,c,x,v,e,h),
     previa:figura=>{if(who()){captura.open=true;figura.focus({preventScroll:true});figura.scrollIntoView({block:'nearest'});}},
     concluiu:id=>{if(who()){captura.open=false;visor.atualizar(id);salvou?.(id);area.scrollIntoView({block:'nearest'});}}});
    handler=()=>{parar();visor.limpar();section.replaceChildren();};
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
