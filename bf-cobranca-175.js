/* BlackFlow 1.75.0: quem está cobrando permanece na mesma tela.
   O que faz: guarda o que foi digitado no quadro de cobrança quando a situação
   do atendimento muda, e reabre o mesmo atendimento depois de receber, de
   trocar a situação ou de responder sobre a sessão do pacote.
   Os pontos de chamada ficam no index.html e no bf-workflow-124.js.
   O que não faz: não grava nada, não altera valor, situação nem permissão. */
(function(){'use strict';
 if(window.__bfCobranca175)return;window.__bfCobranca175=true;
 let guardado=null;
 const raiz=()=>document.getElementById('modalRoot');
 const existe=id=>!!id&&(S.agendamentos||[]).some(a=>String(a.id)===String(id));

 /* Há alguma janela de recebimento aberta? */
 window.bfCobrancaAberta=function(){
  const r=raiz();return !!(r&&r.querySelector('#bfpay,#pixArea,#pixCod,#pgValor,#bxValor,#cmdValor'))};

 /* Devolve true quando a janela do atendimento está mesmo na tela. */
 window.bfCobrancaGuardar=function(id){
  const r=raiz();guardado=null;
  if(!r||!r.querySelector('#agSt'))return false;
  /* So leva os campos antigos quando alguem digitou neles. Sem isso, a janela
     nova ja nasce com os valores certos da situacao nova. */
  const pay=r.querySelector('#bfpay'),val=r.querySelector('#agVal');
  const mexeu=el=>!!el&&(el.querySelectorAll('.bfpay-row').length>1||[...el.querySelectorAll('input:not([readonly])')].some(i=>i.value!==i.defaultValue&&typeof parseNum==='function'&&(i.type==='date'||!i.dataset.mask||parseNum(i.value)!==parseNum(i.defaultValue)))||[...el.querySelectorAll('select')].some(s=>s.selectedIndex!==Math.max(0,[...s.options].findIndex(o=>o.defaultSelected))));
  const levar=!!pay&&pay.dataset.agid===String(id)&&(mexeu(pay)||mexeu(val));
  guardado={id:String(id),pay:levar?pay:null,val:levar?val:null,t:Date.now()};
  return true};

 window.bfVoltarAoAtendimento=function(id,manter){
  const g=guardado;guardado=null;
  if(!existe(id))return false;
  closeModal();if(window.bfNavZerar)bfNavZerar();agModal(id);
  if(manter&&g&&g.id===String(id)&&g.pay&&Date.now()-g.t<600000){
   const r=raiz(),pay=r.querySelector('#bfpay'),val=r.querySelector('#agVal');
   if(pay)pay.replaceWith(g.pay);
   if(val&&g.val)val.replaceWith(g.val);
   if(window.bfPayUpdate)bfPayUpdate()}
  return true};

 /* A pergunta do pacote também aparece fora da cobrança. Só volta quem veio dela. */
 window.bfSessaoVoltar=function(id,manter){
  if(guardado&&guardado.id===String(id))return bfVoltarAoAtendimento(id,manter);return false};

 /* Depois de receber um lançamento que nasceu de um atendimento da agenda. */
 window.bfVoltarDaCobranca=function(l,ag){
  const id=ag||(UI.view==='agenda'&&l&&l.agendamentoId);
  return id?bfVoltarAoAtendimento(id,false):false};

 /* A internet voltou: só recarrega quando ninguém está no meio de uma tarefa. */
 window.bfRecarregarQuandoLivre=function(){
  if(!NV.offline)return;
  const r2=document.getElementById('modalRoot2');
  if(!podeRedesenhar()||(r2&&r2.innerHTML)){setTimeout(bfRecarregarQuandoLivre,3000);return}
  location.reload()};
})();
