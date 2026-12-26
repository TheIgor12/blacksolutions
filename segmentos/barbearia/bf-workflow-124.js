/* BlackFlow 1.24: profissionais + pagamentos mistos */
(function(){
'use strict';
const W=window;
const css=document.createElement('style');
/* A posição do Chat saiu daqui: a fileira do canto inferior direito é
   definida num lugar só, em bf-assinante-135.css. */
css.textContent='#bfchat .bf-panel{width:min(340px,calc(100vw - 130px))}.bfpay-row{display:grid;grid-template-columns:2fr 1.25fr 1fr auto;gap:8px;align-items:end;margin:9px 0}.bfpay-row label{font-size:12px;min-width:0}.bfpay-row input,.bfpay-row select{width:100%;padding:8px;min-width:0}.bfpay-row .bfpay-parc{display:none}.bfpay-row .bfpay-parc.on{display:block}.bfpro-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:12px 0;border-bottom:1px solid var(--bd,#ddd)}@media(max-width:700px){.bfpay-row{grid-template-columns:1.5fr 1fr}.bfpay-remove{grid-column:2}}';
document.head.appendChild(css);

/* Apresentação: mantém os campos, eventos e cálculo da 1.49.5. */
const visual=document.createElement('style');
visual.textContent=`
.modal:has(#bfpay){max-width:760px;min-width:0;box-sizing:border-box}
.modal:has(#bfpay) h3{padding-right:48px;overflow-wrap:anywhere}
.modal:has(#bfpay) .row>span{min-width:0;overflow-wrap:anywhere}
.modal:has(#bfpay) .agstr>span:last-child{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.modal:has(#bfpay) .agstr select{flex:1 1 130px;min-width:0}
.modal .bf-atend-fin{display:grid;gap:8px;min-width:0;margin:12px 0}
.modal .bf-atend-fin>.card{margin:0!important;min-width:0;box-sizing:border-box}
.modal .bf-atend-fin>.row{margin:0;padding:8px 0}
.modal .bf-atend-fin #agVal{min-width:0}
.modal .bf-atend-fin #agVal label{min-width:0}
#bfpay{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;min-width:0}
#bfpay> :not(label){grid-column:1/-1;min-width:0}
#bfpay>label{display:flex;flex-direction:column;gap:4px;justify-content:flex-end;min-width:0;font-size:13px;margin:0}
#bfpay>label[hidden]{display:none!important}
#bfpay>p{margin:0;line-height:1.4}
#bfpay>button{margin:0!important;justify-self:start;max-width:100%}
#bfpay-rows{display:grid;gap:8px}
#bfpay .bfpay-row{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,.7fr) 44px;gap:8px;align-items:end;margin:0;padding:8px;border:1px solid var(--line,#e5e7eb);border-radius:10px}
#bfpay .bfpay-row:not(:has(.bfpay-parc.on)){grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) 44px}
#bfpay .bfpay-row label{display:flex;flex-direction:column;gap:4px;min-width:0;margin:0}
#bfpay .bfpay-row .bfpay-parc:not(.on){display:none}
#bfpay .bfpay-remove{grid-column:auto;width:44px;padding:0!important;font-size:22px!important}
#bfpay input,#bfpay select,.bf-atend-fin #agVal input,.bf-atend-fin #agVal select{width:100%;max-width:100%;min-width:0;box-sizing:border-box}
#bfpay>div[style]{margin:0!important;gap:8px!important}
.modal .bf-atend-fin input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]),.modal .bf-atend-fin select{height:46px!important;min-height:46px!important;font-size:16px!important;box-sizing:border-box;width:100%;max-width:100%;min-width:0}
.modal .bf-atend-fin .btn{min-height:40px!important;white-space:normal;box-sizing:border-box}
.modal .bf-atend-fin .bfpay-remove{height:46px!important;min-height:46px!important}
.modal .bf-atend-fin .rsW,.modal .bf-atend-fin .dtW{min-width:0;max-width:100%}

body:has(#modalRoot .modalw, #modalRoot2 .modalw) #bf-tati-root,
body:has(#modalRoot .modalw, #modalRoot2 .modalw) #bfchat{display:none!important}
@media(max-width:700px){
 .modalw{padding:8px 8px calc(16px + env(safe-area-inset-bottom));box-sizing:border-box}
 .modal{max-width:100%;min-width:0;box-sizing:border-box;padding:14px 12px}
 .modal .bf-modal-close{width:44px!important;height:44px!important;min-height:44px!important;padding:0!important}
 .modal:has(>.bf-modal-close) h3:first-of-type{padding-right:48px;overflow-wrap:anywhere}
 .modal input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]),.modal select{font-size:16px!important;min-width:0;max-width:100%;box-sizing:border-box}
 .modal input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]),.modal select{height:46px!important;min-height:46px!important}
 .modal .btn{min-height:44px!important;max-width:100%;box-sizing:border-box;white-space:normal}
 .modal .mact{gap:8px}
 .modal .bf-atend-fin>.card{padding:10px!important}
 #bfpay{grid-template-columns:minmax(0,1fr);gap:8px}
 #bfpay .bfpay-row,#bfpay .bfpay-row:not(:has(.bfpay-parc.on)){grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) 44px;gap:6px}
 #bfpay .bfpay-row .bfpay-parc.on{grid-column:1/3;grid-row:2}
 #bfpay .bfpay-remove{grid-column:3;grid-row:1;height:46px!important}
 #bfpay>button{width:100%}
 .modal .bf-atend-fin #agVal{grid-template-columns:repeat(2,minmax(0,1fr))}
 .modal .bf-atend-fin #agVal>.full{grid-column:1/-1}
 .modal .bf-atend-fin #agVal~div{gap:6px!important}
}
`;
visual.textContent+=`
/* Um único cartão financeiro; subdivisões por espaço, não caixas aninhadas. */
.modal .bf-atend-fin{display:block;background:var(--card,#fff);border:1px solid var(--bd,#dce2eb);border-radius:14px;padding:14px}
.modal .bf-atend-fin>.card{border:0!important;box-shadow:none!important;background:transparent!important;padding:0!important}
.modal .bf-atend-fin>#bfpay{border-top:1px solid var(--bd,#dce2eb)!important;border-radius:0!important;padding-top:14px!important;margin-top:14px!important}
#bfpay .bfpay-row{border:0;border-radius:0;padding:0;gap:10px}
#bfpay-rows{gap:12px}
#bfpay .bfpay-row input,#bfpay .bfpay-row select,#bfpay>label input,#bfpay>label select{border:1px solid var(--bd,#dce2eb)!important;border-radius:8px!important;background:var(--card,#fff);padding:9px 12px}
#bfpay .bfpay-remove{display:flex;align-items:center;justify-content:center;border-radius:8px;font-size:20px!important}
#bfpay .bfpay-parc.on{min-width:0}
#bfpay>button:last-child{justify-self:stretch;width:100%}
@media(max-width:700px){.modal .bf-atend-fin{padding:12px}#bfpay .bfpay-row{gap:6px}#bfpay .bfpay-row:not(:has(.bfpay-parc.on)){grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) 44px}}
`;
document.head.appendChild(visual);
function agruparFinanceiroVisual(){
 for(const rootId of ['modalRoot','modalRoot2']){
  const pane=document.getElementById(rootId)?.querySelector('.modalw > .modal');
  const pay=pane?.querySelector('#bfpay'),card=pane?.querySelector('#agVal')?.closest('.card');
  if(!pay||!card||pay.parentElement!==pane||card.parentElement!==pane)continue;
  const status=[...pane.children].find(x=>x.classList.contains('agstr'));
  const fin=card.previousElementSibling;
  const financeiro=fin?.classList.contains('row')&&fin.firstElementChild?.textContent.trim()==='Financeiro'?fin:null;
  const group=document.createElement('section');group.className='bf-atend-fin';group.setAttribute('aria-label','Situação e financeiro do atendimento');
  pane.insertBefore(group,financeiro||card);
  if(status)group.append(status);
  if(financeiro)group.append(financeiro);
  group.append(card,pay);
 }
}
let visualPendente=false;
function agendarVisual(){if(visualPendente)return;visualPendente=true;requestAnimationFrame(()=>{visualPendente=false;agruparFinanceiroVisual();bfPayMascaras()})}
function iniciarVisual(){agendarVisual();new MutationObserver(agendarVisual).observe(document.body,{childList:true,subtree:true})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciarVisual,{once:true});else iniciarVisual();

function admin(){return !NV.ativa||(NV.papel==='admin'&&!NV.offline)}
const oldUsers=W.bfUserManagement;
W.bfUserManagement=function(){
 const people=az(S.profissionais||[]);
 let html='<div class="card"><h2>Profissionais cadastrados na agenda</h2><p class="sub">A lista abaixo contém os nomes que aparecem nas agendas. Desativar esconde o profissional das opções atuais; excluir retira o cadastro, mantendo o nome nos atendimentos históricos. Isso não revoga eventual login.</p>';
 html+=!admin()?'<p>Somente o administrador pode alterar profissionais.</p>':people.length?people.map(p=>{
  const id=esc(JSON.stringify(String(p.id)));
  const count=S.agendamentos.filter(a=>norm(a.profissional)===norm(p.nome)).length;
  return '<div class="bfpro-row"><div><b>'+esc(p.nome)+'</b> · '+(p.ativo===false?'Inativo':'Ativo')+'<br><small>'+count+' agendamentos anteriores</small></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" onclick="bfProToggle('+id+')">'+(p.ativo===false?'Reativar':'Desativar')+'</button><button class="btn danger sm" onclick="bfProDelete('+id+')">Excluir</button></div></div>';
 }).join(''):'<p>Nenhum profissional cadastrado.</p>';
 html+='</div><div class="card"><h2>Contas com login</h2><p class="sub">Abaixo estão os acessos por e-mail e senha. Remova também o login quando o colaborador não deve mais entrar na clínica.</p></div>';
 return html+(oldUsers?oldUsers():'');
};
W.bfProToggle=function(id){
 if(!admin())return toast('Apenas administradores podem modificar profissionais.');
 const p=S.profissionais.find(p=>String(p.id)===String(id));if(!p)return;
 const activate=p.ativo===false;
 confirmModal((activate?'Reativar':'Desativar')+' <b>'+esc(p.nome)+'</b> na agenda? O histórico não será alterado.',()=>{p.ativo=activate;save()},activate?'Reativar':'Desativar');
};
W.bfProDelete=function(id){
 if(!admin())return toast('Apenas administradores podem excluir profissionais.');
 const p=S.profissionais.find(p=>String(p.id)===String(id));if(!p)return;
 const count=S.agendamentos.filter(a=>norm(a.profissional)===norm(p.nome)).length;
 confirmModal('Excluir <b>'+esc(p.nome)+'</b> da lista de profissionais? '+(count?count+' agendamentos históricos continuarão identificando essa pessoa. ':'')+'Essa operação não bloqueia o acesso por senha.',()=>{
 S.profissionais=S.profissionais.filter(x=>String(x.id)!==String(id));
 if(UI.agProf&&norm(UI.agProf)===norm(p.nome))UI.agProf='';
 save();
 },'Excluir cadastro');
};
const moeda=v=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:true});
const cent=v=>{const s=String(v??'').trim();if(!s)return 0;if(!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$|^-?\d+\.\d{1,2}$/.test(s))return NaN;return Math.round(parseNum(s)*100)};
function bfPayMascaras(){
 let mudou=false;
 const p=document.querySelector('.bf-atend-fin');if(!p)return;
 p.querySelectorAll('#agValBase,.agExV,.agPV,#bfpay-preco,#bfpay-desconto,.bfpay-amount,#bfpay-pendencia').forEach(el=>{
  if(el.dataset.bfMoeda)return;mudou=true;el.dataset.bfMoeda='1';el.type='text';el.inputMode='decimal';el.dataset.mask='dinheiro';
  if(el.value!==''&&document.activeElement!==el)el.value=moeda(parseNum(el.value));
  el.addEventListener('focus',()=>{if(!el.readOnly)el.select()});
  el.addEventListener('blur',()=>{if(el.value!==''&&Number.isSafeInteger(cent(el.value)))el.value=moeda(cent(el.value)/100);W.bfPayUpdate()});
 });
 if(mudou)W.bfPayUpdate();
}
function brutoForm(root,ag){
 const pane=root.closest('.bf-atend-fin')||root.closest('.modal')||document;
 const base=pane.querySelector('#agValBase');if(!base)return cent(valorAg(ag));
 return cent(base.value)+[...pane.querySelectorAll('.agExV,.agPV')].reduce((s,i)=>s+cent(i.value),0);
}
function estadoPay(root,ag){
 const l=lancDoAg(ag),bruto=brutoForm(root,ag);
 const desconto=root.querySelector('#bfpay-aplicar').value?cent(root.querySelector('#bfpay-desconto').value):0;
 const recebido=cent(l?pagoEf(l):0);
 const rows=[...root.querySelectorAll('.bfpay-row')].map(row=>({method:row.querySelector('.bfpay-form').value,cents:cent(row.querySelector('.bfpay-amount').value),parts:Number(row.querySelector('.bfpay-install').value)}));
 const selecionado=rows.reduce((s,r)=>s+r.cents,0),liquido=bruto-desconto,saldo=liquido-recebido-selecionado;
 return {l,bruto,desconto,recebido,rows,selecionado,liquido,saldo};
}
W.bfPayRowHTML=function(i){
 return '<div class="bfpay-row"><label>Forma<select class="bfpay-form" onchange="bfPayUpdate()">'+['Pix','Cartão de crédito','Cartão de débito','Dinheiro','Transferência','Boleto'].map(v=>'<option '+(i===1&&v==='Cartão de crédito'?'selected':'')+'>'+v+'</option>').join('')+'</select></label><label>Valor (R$)<input class="bfpay-amount" type="text" data-mask="dinheiro" inputmode="decimal" placeholder="0,00" oninput="bfPayUpdate()"></label><label class="bfpay-parc'+(i===1?' on':'')+'">Parcelas<select class="bfpay-install">'+Array.from({length:12},(_,k)=>'<option value="'+(k+1)+'" '+(i===1&&k===1?'selected':'')+'>'+(k+1)+'x</option>').join('')+'</select></label><button type="button" class="btn ghost sm bfpay-remove" aria-label="Remover forma de pagamento" onclick="this.closest(&quot;.bfpay-row&quot;).remove();bfPayUpdate()">×</button></div>';
};
W.bfPayAdd=function(){const root=document.getElementById('bfpay-rows');if(!root)return;root.insertAdjacentHTML('beforeend',bfPayRowHTML(root.children.length));bfPayUpdate()};
W.bfPayUpdate=function(){
 const root=document.getElementById('bfpay');if(!root)return;
 const ag=S.agendamentos.find(a=>String(a.id)===root.dataset.agid);if(!ag)return;
 root.querySelectorAll('.bfpay-row').forEach(row=>row.querySelector('.bfpay-parc').classList.toggle('on',row.querySelector('.bfpay-form').value==='Cartão de crédito'));
 const e=estadoPay(root,ag);
 root.querySelector('#bfpay-preco').value=Number.isSafeInteger(e.bruto)?moeda(e.bruto/100):'Valor inválido';
 const texto=(sel,t)=>{const el=root.querySelector(sel);if(el.textContent!==t)el.textContent=t};
 texto('#bfpay-liquido',Number.isSafeInteger(e.liquido)&&e.liquido>=0?money(e.liquido/100):'Confira os valores');
 const pix=document.getElementById('bfPixAg');if(pix){const t='Pix '+money(Math.max(0,(e.liquido-e.recebido)/100));if(pix.dataset.bfValor!==t){pix.dataset.bfValor=t;pix.textContent=t}}
 const superior=document.getElementById('agValTot');if(superior){const t=Number.isSafeInteger(e.liquido)&&e.liquido>=0?money(e.liquido/100):'Confira os valores';if(superior.textContent!==t)superior.textContent=t;}
 texto('#bfpay-total',money(e.selecionado/100));
 texto('#bfpay-hint','Saldo a receber: '+money(Math.max(0,(e.liquido-e.recebido)/100))+' · Restante após modalidades: '+money(Math.max(0,e.saldo/100))+(e.saldo<0?' — valores acima do saldo.':''));
 const pend=root.querySelector('#bfpay-pendencia');if(pend&&pend.hidden===false&&document.activeElement!==pend&&!pend.dataset.editado)pend.value=moeda(Math.max(0,e.saldo/100));
};
document.addEventListener('input',ev=>{if(ev.target.matches('#agValBase,.agExV,.agPV'))W.bfPayUpdate();if(ev.target.id==='bfpay-pendencia')ev.target.dataset.editado='1'});
const salvarBase=W.agValSalvar;
W.agValSalvar=function(id,manterAberto=false){
 const root=document.getElementById('bfpay'),ag=S.agendamentos.find(a=>a.id===id);
 if(!root||!ag)return salvarBase(id,manterAberto);
 if(!bfCaixaAg(ag))return toast('Financeiro indisponível para este atendimento.');
 const e=estadoPay(root,ag);
 if(![e.bruto,e.desconto,e.liquido].every(Number.isSafeInteger)||e.bruto<0||e.desconto<0||e.liquido<0)return toast('Confira os valores e desconto.');
 if(e.l&&(e.recebido>0||e.l.bfCaixaFechado||e.l.ajusteCombinado||e.l.bfRevisaoFinanceira))return toast('Já existe recebimento ou revisão. Confira o lançamento no financeiro.');
 if(e.l&&Array.isArray(e.l.parcelas)&&e.l.parcelas.filter(x=>x.status!=='Cancelado').length>1)return toast('Confira as parcelas existentes no financeiro antes de alterar o valor.');
 if(e.bruto===0&&e.desconto===0)return salvarBase(id,manterAberto);
 salvarBase(id,true);
 const l=lancDoAg(ag);if(!l)return;
 l.valor=e.liquido/100;l.descontoConcedido=e.desconto/100;l.ajusteCombinado=0;l.bfPrecoAjustado=true;
 if(Array.isArray(l.parcelas)){const abertas=l.parcelas.filter(x=>x.status!=='Recebido'&&x.status!=='Cancelado');if(abertas.length===1)abertas[0].valor=l.valor;}
 if(!l.valor)l.statusOrig='Quitado';else l.statusOrig=stAg(ag)==='Atendido'?'Em aberto':'Previsto';
 save();if(!manterAberto){const naTela=bfCobrancaGuardar(id);closeModal();render();if(naTela)bfVoltarAoAtendimento(id,true)}else W.bfPayUpdate();
 toast('Valor líquido salvo: '+money(l.valor));
};
W.bfPixAtendimento=function(id){
 const ag=S.agendamentos.find(a=>a.id===id),root=document.getElementById('bfpay');if(!ag||!root||!bfCaixaAg(ag))return;
 const e=estadoPay(root,ag);
 if(!Number.isSafeInteger(e.liquido)||e.liquido<=e.recebido)return toast('Não existe saldo a receber.');
 if(e.selecionado>0)return toast('Conclua ou limpe as modalidades digitadas antes de abrir o Pix.');
 let l=lancDoAg(ag);
 if(!l||cent(l.valor)!==e.liquido){W.agValSalvar(id,true);l=lancDoAg(ag)}
 if(!l||cent(l.valor)!==e.liquido)return toast('Salve o valor líquido antes de gerar a cobrança.');
 closeModal();pixAgora((e.liquido-e.recebido)/100,ag.procedimento,ag.pacienteId,l.id);
};
function pacoteDoFinanceiro(ag){
 if(ag.semPacote)return null;
 if(ag.tratamentoId)return S.tratamentos.find(t=>t.id===ag.tratamentoId&&t.pacienteId===ag.pacienteId&&(ag.sessaoPacote||sessTot(t)>1||t.pacote))||null;
 const nome=norm(semParen(ag.procedimento));
 const candidatos=pacotesAbertos(ag.pacienteId).filter(t=>nome&&norm(semParen(t.procedimento))===nome);
 return candidatos.length===1?candidatos[0]:null;
}
function financeiroDoPacote(ag,tratamento){
 if(!tratamento){
  const sessoes=ag.semPacote?0:servEhPacote(ag.procedimento,ag.profissional);
  if(!sessoes){
   const referencia=precoTabela(ag.procedimento,ag.profissional,ag.servicoId);
   return referencia>0&&valorAg(ag)===0
    ? '<div class="note" style="grid-column:1/-1">Preço de tabela: <b>'+money(referencia)+'</b></div>'
    : '';
  }
  const preco=Number(servPorNome(ag.procedimento,ag.profissional,ag.servicoId)?.precoPacote)||r2(precoTabela(ag.procedimento,ag.profissional,ag.servicoId)*sessoes);
  return '<div class="note" style="grid-column:1/-1">'+(preco>0?'Pacote na tabela: <b>'+money(preco)+'</b>':'Pacote sem preço na tabela.')+'</div>';
 }
 const lancamentos=S.lancamentos.filter(l=>l.tratamentoId===tratamento.id&&l.pacienteId===ag.pacienteId&&stLanc(l)!=='Cancelado');
 const saldo=lancamentos.reduce((total,l)=>total+saldoL(l),0);
 const acao=lancamentos.length===1&&saldo>0&&bfCaixaAg(ag)
  ? '<button type="button" class="btn ghost sm" data-bf-pacote="'+esc(String(ag.id))+'">Abrir pagamento do pacote</button>'
  : '';
 const situacao=lancamentos.length?'Saldo do pacote: '+money(saldo):'Confira o lançamento do pacote no financeiro.';
 const bruto=tratamento.valor;
 const informado=(typeof bruto==='number'||(typeof bruto==='string'&&bruto.trim()!==''))&&Number.isFinite(Number(bruto))&&Number(bruto)>=0;
 const valor=informado?'Valor do pacote: '+money(Number(bruto)):'Valor contratado não informado';
 return '<div class="note" style="grid-column:1/-1"><b>'+valor+'</b>'+(ag.tratamentoId?'':' · pacote ativo identificado pelo procedimento')+'<br>'+situacao+(acao?'<br>'+acao:'')+'</div>';
}
document.addEventListener('click',ev=>{
 const botao=ev.target.closest('button[data-bf-pacote]');
 if(!botao)return;
 const ag=S.agendamentos.find(a=>String(a.id)===botao.dataset.bfPacote);
 if(!ag||!bfCaixaAg(ag))return;
 const tratamento=pacoteDoFinanceiro(ag);
 if(!tratamento)return toast('Confirme o pacote no financeiro.');
 const lancamentos=S.lancamentos.filter(l=>l.tratamentoId===tratamento.id&&l.pacienteId===ag.pacienteId&&stLanc(l)!=='Cancelado');
 if(lancamentos.length!==1||saldoL(lancamentos[0])<=0)return toast('Confira o saldo do pacote no financeiro.');
 if(document.getElementById('modalRoot2')?.contains(botao))fecha2();
 parcelasLanc(lancamentos[0].id);
});
const orig=W.agValHTML;
W.agValHTML=function(ag){
 const l=lancDoAg(ag),disc=Number(l?.descontoConcedido)||0;
 const tratamento=pacoteDoFinanceiro(ag);
 const resumo=financeiroDoPacote(ag,tratamento);
 const adicionais=!!ag.sessaoPacote||!!tratamento&&(ag.valor==null||ag.valor==='');
 let html=orig(ag);
 if(resumo){
  const nome='<span>'+esc(ag.procedimento||'Procedimento')+'</span>';
  html=html.replace(nome,nome+'</label>'+resumo+'<label class="full">')
   .replace('id="agValBase"','id="agValBase" aria-label="Valor do procedimento"');
 }
 if(adicionais){
  html=html.replace('id="agValBase"','id="agValBase" style="display:none"').replace('Total: <b id="agValTot">','Total de adicionais: <b id="agValTot">');
  if(!ag.sessaoPacote)html=html.replace(/<small[^>]*>Sessão do pacote já contratado:[\s\S]*?<\/small>/,'<small>Registre abaixo os adicionais desta sessão, se houver.</small>');
 }
 return html+'<div class="card" id="bfpay" data-agid="'+esc(String(ag.id))+'" style="margin:12px 0 0;padding:12px"><b>'+ (adicionais?'Pagamento de adicionais da sessão':'Pagamento do atendimento') +'</b><p class="sub">'+(adicionais?'Use estes campos para produtos e procedimentos adicionais desta sessão.':'O valor acima alimenta o preço combinado automaticamente. Informe os valores efetivamente recebidos.')+'</p><label>Preço do atendimento (R$)<input id="bfpay-preco" readonly data-rs="1" value="'+moeda(valorAg(ag))+'"></label><label>Desconto<select id="bfpay-aplicar" onchange="this.parentNode.nextElementSibling.hidden=!this.value;bfPayUpdate()"><option value="">Sem desconto</option><option value="sim" '+(disc?'selected':'')+'>Aplicar desconto em reais</option></select></label><label '+(disc?'':'hidden')+'>Desconto (R$)<input id="bfpay-desconto" oninput="bfPayUpdate()" type="text" data-mask="dinheiro" inputmode="decimal" value="'+moeda(disc)+'"></label><div id="bfpay-rows">'+bfPayRowHTML(0)+'</div><button type="button" class="btn ghost sm" onclick="bfPayAdd()">+ Adicionar forma de pagamento</button><div class="note"><b>Total com desconto: <span id="bfpay-liquido">'+money(valorAg(ag)-disc)+'</span></b><br>Selecionado: <span id="bfpay-total">R$ 0,00</span><br><small id="bfpay-hint"></small></div><label>Vencimento de eventual saldo<input type="date" id="bfpay-venc" value="'+todayISO()+'"></label><label>Data do recebimento<input type="date" id="bfpay-date" value="'+todayISO()+'"></label><label hidden id="bfpay-pend-label">Pendência declarada (R$)<input id="bfpay-pendencia" type="text" data-mask="dinheiro" inputmode="decimal" value="0,00"></label><div class="bfpay-actions" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn green sm" onclick="bfPayCommit(\'fechar\')">Fechar o caixa para este cliente</button>'+W.bfBotaoAbater(ag)+'<button type="button" class="btn danger sm" onclick="bfPayPendencia()">Cliente deixou pendência</button></div></div>';
};
/* Quem paga pacote por semana ou por mes costuma entregar o dinheiro na hora
   do atendimento. Antes era preciso sair daqui, abrir Inadimplencia e procurar
   a pessoa. Este botao abre a baixa ja no nome dela, e o valor abate da parcela
   mais antiga para a mais nova, vencida ou nao. */
W.bfBotaoAbater=function(ag){
 try{
  if(typeof soAgenda==='function'&&soAgenda())return '';
  if(typeof pode==='function'&&!pode('valores'))return '';
  if(typeof bfAbertoTotal!=='function')return '';
  const pid=ag&&ag.pacienteId;if(!pid)return '';
  const tot=bfAbertoTotal(pid);if(!(tot>0.004))return '';
  const atraso=typeof bfAtrasoTotal==='function'?bfAtrasoTotal(pid):0;
  const titulo=atraso>0.004
   ?'Deste total, '+money(atraso)+' ja esta vencido. O valor abate da parcela mais antiga para a mais nova.'
   :'Nenhuma parcela vencida. O valor abate da parcela mais antiga para a mais nova.';
  return '<button type="button" class="btn ghost sm" title="'+esc(titulo)+'"'
   +' onclick="closeModal();baixaRapida(\''+esc(String(pid))+'\',true,\''+esc(String(ag.id||''))+'\')">'
   +'Abater pendência do paciente ('+money(tot)+')</button>';
 }catch(_){return ''}
};
W.W_bfBotaoAbaterTeste=function(){return W.bfBotaoAbater({pacienteId:'pq'})};
W.bfPayPendencia=function(){
 const label=document.getElementById('bfpay-pend-label'),i=document.getElementById('bfpay-pendencia');if(!label||!i)return;
 if(label.hidden){label.hidden=false;delete i.dataset.editado;bfPayUpdate();i.focus();return}
 bfPayCommit('pendencia');
};
W.bfPayCommit=function(modo='fechar'){
 const root=document.getElementById('bfpay');if(!root)return;
 let ag=S.agendamentos.find(a=>String(a.id)===root.dataset.agid);if(!ag)return toast('Atendimento não localizado.');
 if(!bfCaixaAg(ag))return toast('Financeiro indisponível neste plano, perfil ou atendimento vinculado à comanda.');
 if(['Faltou','Desmarcado'].includes(stAg(ag)))return toast('Confira a situação do atendimento antes de fechar o caixa.');
 if(stAg(ag)==='Atendido'&&precisaPerguntar(ag))return toast('Confirme se é uma sessão de pacote ou um atendimento avulso antes de cobrar.');
 const e=estadoPay(root,ag),l=e.l,anterior=l?JSON.stringify(l):null,agAntes=JSON.stringify(ag);
 if(![e.bruto,e.desconto,e.liquido,e.recebido,e.saldo].every(Number.isSafeInteger)||e.bruto<=0||e.desconto<0||e.liquido<e.recebido||e.rows.some(r=>!Number.isSafeInteger(r.cents)||r.cents<0)||e.saldo<0)return toast('Confira os valores do atendimento, desconto e recebimentos.');
 if(l&&stLanc(l)==='Pago'&&saldoL(l)<=0.004)return toast('Atendimento já quitado. Evite duplicidade.');
 if(modo==='fechar'&&e.saldo!==0)return toast('Informe as modalidades do valor recebido integralmente ou use Cliente deixou pendência.');
 const pend=modo==='pendencia'?cent(root.querySelector('#bfpay-pendencia').value):0;
 if(modo==='pendencia'&&(pend<=0||pend!==e.saldo))return toast('A pendência deve ser igual ao restante após os pagamentos informados.');
 const date=root.querySelector('#bfpay-date').value,venc=root.querySelector('#bfpay-venc').value;
 if(!date||(pend&&!venc))return toast('Informe as datas.');
 const desc=e.rows.filter(x=>x.cents>0).map(x=>esc(x.method)+(x.method==='Cartão de crédito'?' ('+x.parts+'x)':'')+': '+money(x.cents/100)).join('<br>');
 // Capture the form while it is still mounted. The confirmation is displayed
 // above it, rather than replacing the form before values can be saved.
 const baseVal=parseNum(document.getElementById('agValBase').value);
 const extrasD=[...document.querySelectorAll('.agExD')].map(x=>x.value.trim());
 const extrasV=[...document.querySelectorAll('.agExV')].map(x=>parseNum(x.value));
 const extras=extrasD.map((d,i)=>({desc:d,valor:extrasV[i]})).filter(x=>x.desc||x.valor);
 const produtos=[...document.querySelectorAll('.agPL')].map(el=>{const d=el.querySelector('.agPD').value.trim(),lb=el.nextElementSibling,pr=S.produtos.find(x=>norm(x.nome)===norm(d));return {id:el.dataset.id,tipo:'produto',produtoId:pr?.id||'',desc:d,qtd:Math.max(1,parseNum(lb.querySelector('.agPQ').value)||1),valor:parseNum(lb.querySelector('.agPV').value)}}).filter(x=>x.desc||x.valor);
 confirmModal('Confirmar fechamento?<br>Preço: '+money(e.bruto/100)+'<br>Desconto: '+money(e.desconto/100)+'<br><b>Total líquido: '+money(e.liquido/100)+'</b><br>'+desc+(pend?'<br>Pendência: '+money(pend/100):''),()=>{
  /* A sincronizacao troca o objeto pelo que veio da nuvem, mesmo quando nada
     mudou. Compara pelo conteudo e grava no registro que esta valendo agora.
     Se mudou de verdade, a cobranca fica aberta com o que foi digitado. */
  const agora=S.agendamentos.find(a=>String(a.id)===String(ag.id)),la=agora&&lancDoAg(agora);
  if(!agora||!bfCaixaAg(agora)||!bfRegMesmo(agora,JSON.parse(agAntes))||!la!==!l||(l&&!bfRegMesmo(la,JSON.parse(anterior)))){toast('Este atendimento mudou em outro aparelho. Confira os valores e confirme de novo.');return false}
  ag=agora;
  ag.valor=baseVal;ag.extras=[...extras,...produtos];
  S.movEstoque=S.movEstoque.filter(m=>m.agId!==ag.id);
  produtos.filter(x=>x.produtoId).forEach(x=>{const lt=typeof lotesProd==='function'?lotesProd(x.produtoId):[];S.movEstoque.push({id:'ag_'+ag.id+'_'+x.id,produtoId:x.produtoId,data:ag.data,qtd:-x.qtd,tipo:'Venda',lote:lt.length?lt[0].lote:'',clienteId:ag.pacienteId,obs:'Venda no atendimento de '+br(ag.data),agId:ag.id})});
  sincLancAg(ag,true);
  const alvo=lancDoAg(ag);if(!alvo){toast('Não foi possível criar o lançamento financeiro.');return false}
  const P=parcL(alvo);
  for(let i=P.length-1;i>=0;i--)if(P[i].status!=='Recebido'&&P[i].status!=='Cancelado')P.splice(i,1);
  e.rows.filter(x=>x.cents>0).forEach(x=>P.push({id:uid(),venc:date,data:date,receb:date,valor:x.cents/100,forma:x.method,cartaoModo:x.method==='Cartão de crédito'?(x.parts>1?'Parcelado':'À vista'):'',cartaoParcelas:x.method==='Cartão de crédito'?x.parts:'',liquido:x.cents/100,status:'Recebido',obs:'Pagamento registrado no atendimento'}));
  alvo.bfCaixaFechado=true;delete alvo.bfPrecoAjustado;alvo.ajusteCombinado=0;alvo.descontoConcedido=e.desconto/100;alvo.valor=e.liquido/100;
  alvo.obs=[alvo.obs,'Fechamento: '+money(e.bruto/100)+' − desconto '+money(e.desconto/100)].filter(Boolean).join(' · ');
  if(pend)P.push({id:uid(),venc,valor:pend/100,forma:'',status:'Em aberto',obs:'Pendência declarada no fechamento'});
  lancRecalc(alvo);if(!alvo.valor)alvo.statusOrig='Quitado';
  if(pend&&!e.selecionado&&!e.recebido)alvo.statusOrig='Em aberto';
  save();render();toast(pend?'Caixa fechado com pendência de '+money(pend/100):'Caixa fechado: '+money(e.liquido/100));
  return ()=>bfVoltarAoAtendimento(ag.id,false);
 },'Confirmar');
};

W.bfAIAsk=async function(question,target){
 const node=typeof target==='string'?document.querySelector(target):target;
 if(!node)return;
 const q=String(question||'').trim();
 if(!q){node.textContent='Escreva sua pergunta.';return}
 if(!NV.sb||!NV.clinicaId||!NV.sessao){node.textContent='Faça login na clínica para consultar a IA.';return}
 if(q.length>600){node.textContent='Limite sua pergunta a 600 caracteres.';return}
 node.textContent='Consultando a ajuda...';
 try{
  const answer=await NV.sb.functions.invoke('bf-ajuda-ia',{body:{pergunta:q,clinica_id:NV.clinicaId}});
  if(answer.error)throw answer.error;
  node.textContent=(answer.data&&answer.data.resposta)||'Sem resposta no momento.';
  node.dataset.mode=String((answer.data&&answer.data.modo)||'');
 }catch(e){node.textContent='Não foi possível consultar a IA. Utilize as respostas verificadas ou contate o suporte.'}
};
W.bfHelpAsk=async function(){
 const input=document.getElementById('bf-help-question');
 const box=document.getElementById('bf-help-answer');
 if(!input||!box)return;
 const question=input.value.trim();
 if(!question){box.textContent='Digite sua pergunta.';return}
 const hits=ajudaBusca(question);
 if(hits.length){
  const a=hits[0];
  box.innerHTML='<b>'+esc(a.t)+'</b><ol>'+a.p.map(p=>'<li>'+p+'</li>').join('')+'</ol><p class="sub">Resposta da base de ajuda do BlackFlow.</p>';
  return;
 }
 await W.bfAIAsk(question,box);
};
})();
