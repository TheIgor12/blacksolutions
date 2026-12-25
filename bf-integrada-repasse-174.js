/* BlackFlow: repasse às profissionais da Clínica Integrada.
   Vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   A casa fecha um período, o sistema soma as comissões do que as clientes já
   pagaram e cria a conta a pagar. Depois de fechado, o valor não muda: se algo
   daquele período for corrigido, a diferença entra no repasse seguinte. */
(function(){
'use strict';
if(window.__bfIntegradaRepasse)return;
window.__bfIntegradaRepasse=true;
const so=window.bfSoIntegrada,mesmo=window.bfMesmoNome,I=window.bfIntegrada;
if(!so||!I)return;
const {real,cent,soma}=I,TELA='repasses',FORMAS_REP=['Pix','Dinheiro','Transferência'];
const lista=()=>S.repasses||(S.repasses=[]);
const gerencia=()=>!I.soDela()&&pode('valores')&&['comissoes','financeiro'].some(t=>podeTela(t))&&!soAgenda();
const podeVer=()=>gerencia()||(I.soDela()&&!!I.eu());
const validos=pid=>bfComTudo(()=>lista().filter(r=>r.profissionalId===pid&&r.status!=='Cancelado')).sort((a,b)=>a.ate.localeCompare(b.ate));
const conta=r=>S.contasPagar.find(c=>c.repasseId===r.id&&stConta(c)!=='Cancelado');
const comissao=(nome,de,ate)=>{const o=calcComissoes(de,ate).find(x=>mesmo(x.nome,nome));return {valor:cent(o?o.com:0),itens:o?o.itens:[],semPct:!!(o&&o.semPct)}};
/* Ficha excluída leva junto a agenda. A sessão que já foi repassada continua
   valendo: a profissional não perde o que recebeu por trabalho feito. */
const foraDaConta=r=>(r.itens||[]).filter(i=>i.sessao&&!pac(i.cliente)&&!S.agendamentos.some(a=>a.id===i.sessao)).map(i=>cent(i.valor));
/* Quanto há para repassar até uma data, já descontado o que foi fechado. */
window.bfRepassePrevia=function(pid,de,ate){
 const p=S.profissionais.find(x=>x.id===pid);if(!p)return null;
 const L=validos(pid),ult=L[L.length-1];if(ult)de=addDays(ult.ate,1);
 if(ult&&ate<de)return {erro:'O período até '+br(ult.ate)+' já foi fechado para '+p.nome+'.'};
 if(!de||!ate||ate<de)return {erro:'Confira as datas do período.'};
 if(ate>todayISO())return {erro:'O período só pode ser fechado até hoje.'};
 const c=comissao(p.nome,de,ate),ajuste=ult?comissao(p.nome,L[0].de,ult.ate).valor+soma(L.flatMap(foraDaConta))-soma(L.map(r=>cent(r.valor))):0;
 return {p,de,ate,periodo:c.valor,ajuste,total:c.valor+ajuste,itens:c.itens,semPct:c.semPct};
};
window.bfRepasseFechar=function(pid,de,ate,venc){
 if(!gerencia())return toast('Só quem administra ou cuida do financeiro pode fechar o repasse.');
 const x=bfRepassePrevia(pid,de,ate);if(!x)return;if(x.erro)return toast(x.erro);
 if(x.semPct)return toast('Falta a porcentagem de '+x.p.nome+'. Preencha em Profissionais antes de fechar.');
 if(x.total<=0)return toast(x.total<0?'O saldo de '+x.p.nome+' está negativo em '+money(-x.total/100)+'. Ele será descontado do próximo período.':'Não há valor a repassar neste período.');
 /* O código sai do período: dois aparelhos fechando juntos geram um só. */
 const base='rep_'+pid+'_'+x.de+'_'+x.ate;let id=base,n=1;while(lista().some(r=>r.id===id))id=base+'_'+(++n);
 const r={id,profissionalId:pid,profissional:x.p.nome,de:x.de,ate:x.ate,valor:real(x.total),ajuste:real(x.ajuste),status:'A pagar',
  itens:x.itens.map(i=>({data:i.c.bfFechadaDia||i.c.data,comanda:i.c.numero,descricao:i.i.descricao,recebido:r2(i.liq),taxa:r2(i.taxa),pct:r2(i.pct),valor:i.com,...(i.c.bfSessao?{sessao:i.c.bfSessao,cliente:i.c.clienteId}:{})})),criadoEm:new Date().toISOString(),por:nomeUsuario()||''};
 lista().push(r);
 S.contasPagar.push({id:'cp_'+id,repasseId:id,origem:'repasse',profissional:'',descricao:'Repasse de '+x.p.nome+', de '+br(x.de)+' a '+br(x.ate),fornecedor:x.p.nome,categoria:'Repasse a profissionais',tipo:'Custo Variável',vencimento:venc||todayISO(),valor:r.valor,valorPago:0,pagamento:'',statusOrig:''});
 save();closeModal();render();toast('Repasse de '+x.p.nome+' fechado em '+money(r.valor));
 return r;
};
/* Conta paga na tela de Contas a pagar também vale como repasse pago. */
window.bfRepasseConferir=function(){
 if(!gerencia())return;
 bfComTudo(()=>lista().forEach(r=>{if(r.status==='Cancelado')return;const c=conta(r);if(!c)return;
  const pago=stConta(c)==='Pago';
  if(pago&&r.status!=='Pago'){r.status='Pago';r.pagoEm=c.pagamento||todayISO();r.forma=r.forma||c.forma||''}
  else if(!pago&&r.status==='Pago'){r.status='A pagar';r.pagoEm=''}}));
};
so('save',antes=>function(){try{bfRepasseConferir()}catch(e){console.warn('repasse',e)}return antes.apply(this,arguments)});
window.bfRepassePagar=function(id){
 const r=lista().find(x=>x.id===id),c=r&&conta(r);if(!gerencia()||!c)return;
 formModal('Registrar pagamento do repasse',[{k:'data',l:'Data do pagamento',type:'date',req:true},{k:'forma',l:'Forma',type:'select',opts:FORMAS_REP}],{data:todayISO(),forma:'Pix'},o=>{
  Object.assign(c,{pagamento:o.data,valorPago:c.valor,statusOrig:'Pago',forma:o.forma});Object.assign(r,{status:'Pago',pagoEm:o.data,forma:o.forma})});
};
window.bfRepasseCancelar=function(id){
 const r=lista().find(x=>x.id===id);if(!gerencia()||!r)return;
 if(r.status==='Pago')return toast('Este repasse já foi pago. O recibo e o valor ficam guardados.');
 const L=validos(r.profissionalId);if(L[L.length-1]!==r)return toast('Cancele primeiro o repasse mais recente desta profissional.');
 confirmModal('Cancelar este repasse? O valor volta a ficar disponível para um novo fechamento.',()=>{const c=conta(r);if(c)c.statusOrig='Cancelado';r.status='Cancelado';bfAnotar(r,'cancelou')},'Cancelar repasse');
};
window.bfRepasseRecibo=function(id){
 const r=bfComTudo(()=>lista().find(x=>x.id===id));if(!r||(I.soDela()&&!mesmo(r.profissional,I.eu())))return;
 const w=window.open('','_blank');if(!w)return toast('Libere as janelas para imprimir.');
 w.document.write(`<html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo de repasse</title><style>body{font-family:Arial,sans-serif;color:#111;padding:36px;max-width:760px;margin:0 auto}h1{font-size:20px}table{width:100%;border-collapse:collapse;font-size:12px}td,th{border-bottom:1px solid #ccc;padding:6px;text-align:left}.v{font-size:26px;font-weight:800;margin:14px 0}p{line-height:1.6;font-size:14px}.ass{margin-top:60px;border-top:1px solid #111;display:inline-block;padding-top:6px;min-width:320px}</style></head><body>
 <h1>${esc(S.config.clinica||'')}</h1><b>Recibo de repasse</b><div class="v">${money(r.valor)}</div>
 <p>Eu, <b>${esc(r.profissional)}</b>, ${r.status==='Pago'?'recebi':'tenho a receber'} de ${esc(S.config.clinica||'')} a quantia de <b>${esc(valorExtenso(r.valor))}</b>, referente ao período de ${br(r.de)} a ${br(r.ate)}.${r.status==='Pago'?' Pagamento em '+br(r.pagoEm)+(r.forma?', por '+esc(r.forma):'')+'.':''}</p>
 <table><tr><th>Data</th><th>Comanda</th><th>Item</th><th>Pago pela cliente</th><th>Porcentagem</th><th>Valor</th></tr>${r.itens.map(i=>`<tr><td>${br(i.data)}</td><td>${esc(i.comanda)}</td><td>${esc(i.descricao)}</td><td>${money(i.recebido)}</td><td>${i.pct}%</td><td>${money(i.valor)}</td></tr>`).join('')}${r.ajuste?`<tr><td colspan="5">Acerto de períodos anteriores</td><td>${money(r.ajuste)}</td></tr>`:''}</table>
 <div class="ass">${esc(r.profissional)}</div><script>setTimeout(()=>window.print(),400)<\/script></body></html>`);w.document.close();
};
window.bfRepasseNovo=function(pid){
 const de0=todayISO().slice(0,8)+'01',P=S.profissionais.filter(x=>x.ativo!==false);
 formModal('Fechar repasse',[{k:'prof',l:'Profissional',type:'select',opts:az(P).map(x=>x.nome),full:true},{k:'de',l:'De',type:'date',req:true},{k:'ate',l:'Até',type:'date',req:true},{k:'venc',l:'Pagar em',type:'date',req:true}],{prof:(P.find(x=>x.id===pid)||{}).nome,de:de0,ate:todayISO(),venc:todayISO()},o=>{
  const p=profPorNome(o.prof),x=p&&bfRepassePrevia(p.id,o.de,o.ate);if(!x){toast('Escolha a profissional');return false}if(x.erro){toast(x.erro);return false}
  setTimeout(()=>{openModal(`<h3>Conferir o repasse de ${esc(p.nome)}</h3><p class="sub">De ${br(x.de)} a ${br(x.ate)}${x.de!==o.de?'. O início mudou porque o período anterior já foi fechado.':''}</p>
   <div class="row"><span>Comissão do período</span><b>${money(real(x.periodo))}</b></div>${x.ajuste?`<div class="row"><span>Acerto de períodos já fechados</span><b>${money(real(x.ajuste))}</b></div>`:''}<div class="row"><span><b>Total a repassar</b></span><b>${money(real(x.total))}</b></div>
   ${bfPacoteAvisos(x.de,x.ate,p.nome)}
   <div class="mact"><button class="btn ghost" onclick="closeModal()">Cancelar</button><button class="btn" id="bfRepOk">Fechar e criar a conta a pagar</button></div>`);
   $('#bfRepOk').onclick=()=>bfRepasseFechar(p.id,x.de,x.ate,o.venc)},30)});
};
window.bfPixMeuSalvar=function(){
 const p=profPorNome(I.eu());if(!p)return;['pixChave','pixNome','pixCidade'].forEach(k=>p[k]=str($('#my_'+k).value));save();render();toast('Chave Pix salva');
};
window.vRepasses=function(){
 const g=gerencia(),quem=I.eu(),L=bfComTudo(()=>lista().slice()).filter(r=>g||mesmo(r.profissional,quem)).sort((a,b)=>b.ate.localeCompare(a.ate)),p=!g&&profPorNome(quem);
 const cor=s=>badgeFor(s==='Pago'?'Pago':s==='Cancelado'?'Cancelado':'Em aberto');
 const devidos=g?az(S.profissionais.filter(x=>x.ativo!==false)).map(x=>{const v=validos(x.id),ini=v.length?null:'2000-01-01',y=bfRepassePrevia(x.id,ini,todayISO());return y&&!y.erro&&y.total?`<div class="row"><span>${esc(x.nome)}</span><span><b>${money(real(y.total))}</b> <button class="lnk" onclick="bfRepasseNovo('${esc(x.id)}')">Fechar período</button></span></div>`:''}).join(''):'';
 return `<div class="page"><div class="phead"><div><h1>${g?'Repasses':'Meus repasses'}</h1><p class="sub">${g?'Feche o período de cada profissional, registre o pagamento e imprima o recibo.':'O que a casa já fechou e pagou para você.'}</p></div>${g?`<button class="btn" onclick="bfRepasseNovo()">${ico('plus',16)} Fechar repasse</button>`:''}</div>
 ${g?`<div class="card"><h2>Ainda não fechado, até hoje</h2>${devidos||'<div class="mini-empty">Nada a repassar no momento.</div>'}</div>`:''}
 <div class="card"><div class="tw"><table class="tbl"><thead><tr><th>Profissional</th><th>Período</th><th>Situação</th><th class="num">Valor</th><th></th></tr></thead><tbody>
 ${L.map(r=>`<tr><td>${esc(r.profissional)}</td><td>${br(r.de)} a ${br(r.ate)}</td><td>${cor(r.status)}${r.status==='Pago'?`<br><small>${br(r.pagoEm)}${r.forma?', '+esc(r.forma):''}</small>`:''}</td><td class="num"><b>${money(r.valor)}</b></td><td class="num">${g&&r.status==='A pagar'?`<button class="lnk" onclick="bfRepassePagar('${esc(r.id)}')">Registrar pagamento</button> <button class="lnk" style="color:var(--bad)" onclick="bfRepasseCancelar('${esc(r.id)}')">Cancelar</button> `:''}${r.status!=='Cancelado'?`<button class="lnk" onclick="bfRepasseRecibo('${esc(r.id)}')">Recibo</button>`:''}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">Nenhum repasse fechado.</td></tr>'}</tbody></table></div></div>
 ${p?`<div class="card"><h2>A minha chave Pix</h2><p class="sub">Usada nos atendimentos que são seus.</p><div class="fgrid"><label>Chave Pix<input id="my_pixChave" value="${esc(p.pixChave||'')}"></label><label>Nome do recebedor, como está no banco<input id="my_pixNome" maxlength="25" value="${esc(p.pixNome||'')}"></label><label>Cidade<input id="my_pixCidade" maxlength="15" value="${esc(p.pixCidade||'')}"></label></div><div class="mact" style="justify-content:flex-start"><button class="btn" onclick="bfPixMeuSalvar()">Salvar</button></div></div>`:''}</div>`;
};
so('podeTela',antes=>k=>k===TELA?podeVer():antes(k));
so('menuItens',antes=>function(){
 const m=antes();if(soAgenda()||!podeVer())return m;
 return menuOrdem(m.concat([[TELA,gerencia()?'Repasses':'Meus repasses','money']]));
});
so('render',antes=>function(){
 if(UI.view!==TELA||(NV.ativa&&UI.auth))return antes.apply(this,arguments);
 if(soAgenda()||!podeVer()){UI.view='agenda';return antes.apply(this,arguments)}
 $('#app').innerHTML=shell(vRepasses());try{fonteAplicar()}catch(e){}
});
/* Fora da Clínica Integrada a tela não existe. */
const r0=window.render;window.render=function(){if(UI.view===TELA&&!ehSeg('beleza'))UI.view='inicio';return r0.apply(this,arguments)};
})();
