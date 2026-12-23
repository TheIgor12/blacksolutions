/* BlackFlow: escolher um combo na agenda e na comanda.
   Vale para a Clínica Integrada e a Barbearia, que têm a tela Combos.
   O combo é só uma forma de escolher: ele entra como os serviços que o formam,
   cada um com a sua profissional, o seu tempo e a sua parte do preço fechado.
   A comissão e o financeiro continuam sendo contados por serviço.
   O que não faz: não cria combo, não dá desconto sozinho e não muda o preço de
   um horário que já estava marcado. */
(function(){
'use strict';
if(window.__bfCombosEscolher)return;
window.__bfCombosEscolher=true;
const eu=()=>window.bfIntegrada&&ehSeg('beleza')?bfIntegrada.eu():'';
const servico=it=>S.servicos.find(x=>x.id===it.servicoId);
const temValor=v=>v!==''&&v!=null;
const valorDe=(it,quem)=>r2(temValor(it.valor)?+it.valor:servAjuste(servico(it),quem).preco);
const quemFaz=(it,quem)=>str(servico(it).profissional)||str(quem);
/* Só o combo inteiro: se um serviço saiu da tabela ou é de outra profissional,
   ele não aparece para escolher. */
function lista(){
 if(!temPorProf())return [];
 return (S.combos||[]).filter(c=>c.ativo!==false&&(c.itens||[]).length&&c.itens.every(it=>{const s=servico(it);return s&&s.ativo!==false&&servicoVisivel(s)})).sort((a,b)=>azCmp(a.nome,b.nome));
}
const total=(c,quem)=>r2(c.itens.reduce((a,it)=>a+valorDe(it,quemFaz(it,quem)),0));
function trocar(nome,criar){const antes=window[nome];if(typeof antes!=='function'){console.error('BlackFlow: função não encontrada para os combos',nome);return}window[nome]=criar(antes)}

/* ---- Comanda ---- */
trocar('comandaModal',antes=>function(id){
 const r=antes.apply(this,arguments),sel=$('#cmdServ'),L=sel?lista():[];
 if(L.length){const g=document.createElement('optgroup');g.label='Combos';
  L.forEach(c=>{const o=document.createElement('option');o.value='combo:'+c.id;o.textContent=c.nome+' · '+money(total(c,eu()));g.appendChild(o)});sel.appendChild(g)}
 return r;
});
trocar('cmdAddServ',antes=>function(cid){
 const v=str(($('#cmdServ')||{}).value);if(!v.startsWith('combo:'))return antes.apply(this,arguments);
 const c=S.comandas.find(x=>x.id===cid),k=lista().find(x=>'combo:'+x.id===v);
 if(!c||c.status!=='Aberta'||!k)return toast('Este combo não está mais disponível.');
 const quem=$('#cmdProf').value||eu();
 k.itens.forEach(it=>{const s=servico(it),p=quemFaz(it,quem);
  c.itens.push({id:uid(),tipo:'servico',refId:s.id,descricao:s.nome+' (combo '+k.nome+')',combo:k.nome,profissional:p,qtd:1,valor:valorDe(it,p)})});
 cmdSalvar(c);
});

/* ---- Agenda ---- */
trocar('atendModal',antes=>function(){
 const r=antes.apply(this,arguments),L=lista(),onde=document.querySelector('#modalRoot table.tbl.mini');
 if(L.length&&onde)onde.insertAdjacentHTML('beforebegin',`<div class="fgrid" style="margin:10px 0"><label class="full"><span>Combo</span><select id="atCombo" onchange="bfAtendCombo(this.value)"><option value="">Escolha um combo para preencher os serviços</option>${L.map(c=>`<option value="${esc(c.id)}">${esc(c.nome)} · ${money(total(c,eu()))}</option>`).join('')}</select></label></div>`);
 return r;
});
window.bfAtendCombo=function(id){
 const A=UI.atend,k=lista().find(x=>x.id===id);if(!A||!k)return;
 const cli=$('#atCli'),dia=$('#atData'),cel=$('#atCel');if(cli)A.cliente=cli.value;if(dia)A.data=dia.value;if(cel)A.celular=cel.value;
 const u=A.itens[A.itens.length-1]||{},feitos=A.itens.filter(i=>str(i.servico)),fim=feitos[feitos.length-1];
 let t=fim?minDaHora(fim.hora||'09:00')+(Number(fim.duracao)||30):minDaHora(u.hora||'09:00');
 const quem=str(u.profissional)||eu(),g=uid();
 k.itens.forEach(it=>{const s=servico(it),p=quemFaz(it,quem),d=Math.max(5,temValor(it.duracao)?+it.duracao:servAjuste(s,p).duracao);
  feitos.push({servico:s.nome,profissional:p,hora:hm(Math.min(t,1439)),duracao:d,combo:{g,nome:k.nome,n:k.itens.length,valor:temValor(it.valor)?+it.valor:null,duracao:temValor(it.duracao)?+it.duracao:null}});t+=d});
 A.itens=feitos;atendModal();
};
trocar('atendSet',antes=>function(k,f){
 const it=UI.atend&&UI.atend.itens[k];
 if(it&&f==='servico')delete it.combo;
 const r=antes.apply(this,arguments);
 /* A troca de profissional não pode desfazer o tempo combinado no combo. */
 if(it&&it.combo&&f==='profissional'&&it.combo.duracao){it.duracao=it.combo.duracao;const d=$('#atDur'+k);if(d)d.value=it.duracao}
 return r;
});
trocar('atendSalvar',antes=>function(){
 const A=UI.atend,itens=A?A.itens.filter(i=>str(i.servico)):[],havia=new Set(S.agendamentos);
 const r=antes.apply(this,arguments);
 if(!itens.some(i=>i.combo)||UI.atend===A)return r;
 const novos=S.agendamentos.filter(a=>!havia.has(a));
 itens.forEach((i,k)=>{const a=novos[k],c=i.combo;if(!a||!c)return;
  /* Tirou um serviço do combo, o preço fechado deixa de valer. */
  if(itens.filter(x=>x.combo&&x.combo.g===c.g).length!==c.n)return;
  const s=S.servicos.find(x=>x.id===a.servicoId);
  a.comboNome=c.nome;a.valor=r2(c.valor!=null?c.valor:s?servAjuste(s,a.profissional).preco:0)});
 save();return r;
});
/* Quem clica em um horário vago cai no agendamento de um serviço só. O agForm
   pede este botão e ele leva para o atendimento com o que já foi digitado. */
window.bfBotaoCombo=()=>lista().length?'<button type="button" class="btn ghost" id="bfIrCombo" style="margin-right:auto" onclick="bfIrParaCombo()">Agendar um combo</button>':'';
window.bfIrParaCombo=function(){
 const v=n=>{const e=document.querySelector('#mf [name='+n+']');return e?e.value:''},cli=v('paciente'),dia=v('data'),hora=v('hora'),quem=v('profissional'),cel=v('celular');
 closeModal();atendForm(cli,dia);if(!UI.atend)return;
 Object.assign(UI.atend.itens[0],{hora:hora||'09:00',profissional:quem});if(cel)UI.atend.celular=cel;atendModal();
};
})();
