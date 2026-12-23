/* BlackFlow: o dinheiro da comanda no financeiro.
   Vale para os seis segmentos.
   Fechar a comanda cria um lançamento por dono e por forma de pagamento.
   Reabrir não apaga dinheiro recebido: ao fechar de novo entra só a diferença,
   e o que diminuiu vira estorno declarado, que é o que a nuvem exige.
   Quem divide a comanda entre profissionais é o módulo da Clínica Integrada.
   Nos outros segmentos o dono é sempre a casa.
   O que não faz: não abre nem fecha a comanda, não mexe em estoque nem em
   cashback. Isso continua em cmdFechar e cmdReabrir. */
(function(){
'use strict';
if(window.__bfComanda)return;
window.__bfComanda=true;
const cent=v=>Math.round((Number(v)||0)*100),real=c=>r2(c/100);
const soma=L=>L.reduce((a,v)=>a+v,0);
const ABERTO='Deixar em aberto';
function chaveDono(nome){
 if(!str(nome))return 'casa';
 const p=profPorNome(nome);return p?'p'+p.id:'n'+norm(nome).replace(/ /g,'_');
}
const lancsDa=c=>S.lancamentos.filter(l=>l.comandaId===c.id&&l.origem==='comanda'&&stLanc(l)!=='Cancelado');
const recebimentos=l=>{const P=pagosL(l);
 return P.length?P.map(x=>({dia:x.data||l.vencimento,valor:cent(x.valor)})):pagoEf(l)>0?[{dia:l.pagamento||l.vencimento,valor:cent(pagoEf(l))}]:[]};
/* Tira dinheiro de um lançamento já recebido. O estorno vai declarado. */
function estornar(l,v,motivo){
 parcMigra(l);let resta=v;
 for(let k=l.parcelas.length-1;k>=0&&resta>0;k--){const x=l.parcelas[k];if(!parcRec(x))continue;
  const t=Math.min(resta,cent(x.valor));x.valor=real(cent(x.valor)-t);if(x.liquido)x.liquido=x.valor;resta-=t}
 l.parcelas=l.parcelas.filter(x=>cent(x.valor)>0);
 l.valor=real(cent(l.valor)-v);bfMarcarEstorno(l,motivo);lancRecalc(l);
 if(cent(l.valor)<=0)l.statusOrig='Cancelado';
}
function diaFechado(L){const l=L.find(l=>recebimentos(l).some(x=>(caixaDo(x.dia)||{}).fechado));
 return l?recebimentos(l).find(x=>(caixaDo(x.dia)||{}).fechado).dia:''}
const vezes=l=>{const m=/^1\/(\d+) no cartão$/.exec(str(l.parcela));return m?+m[1]:1};
/* Deixa o financeiro igual ao plano da comanda. Devolve o motivo quando não
   pode, e nesse caso nada foi mudado. */
function lancar(c,plano,hoje){
 const atuais=lancsDa(c);
 atuais.forEach(l=>{if(!l.bfChave)l.bfChave=[chaveDono(profDoLanc(l)),pagoEf(l)>0?l.forma:ABERTO,vezes(l)].join('|')});
 const alvo=new Map(plano.map(e=>[e.chave,e]));
 atuais.forEach(l=>{if(!alvo.has(l.bfChave))alvo.set(l.bfChave,{chave:l.bfChave,valor:0,forma:l.bfChave.split('|')[1]})});
 const conta=[...alvo.values()].map(e=>{const L=atuais.filter(l=>l.bfChave===e.chave);
  return {e,L,dif:e.valor-soma(L.map(l=>cent(l.valor)))}});
 for(const {e,L,dif} of conta)if(dif<0){
  const dia=diaFechado(L.filter(l=>pagoEf(l)>0));
  if(dia&&!(e.forma===ABERTO&&soma(L.map(l=>cent(saldoL(l))))>=-dif))return 'O caixa de '+br(dia)+' já foi fechado. Reabra o caixa desse dia antes de diminuir um valor recebido nele.';
 }
 conta.forEach(({e,L,dif})=>{
  if(dif<0){let tirar=-dif;
   /* Primeiro sai o que ainda não foi pago; depois, o que já entrou. */
   L.slice().reverse().forEach(l=>{const s=Math.min(tirar,cent(saldoL(l)));if(!s)return;tirar-=s;
    parcMigra(l);l.parcelas=l.parcelas.filter(parcRec);l.valor=real(cent(l.valor)-s);
    if(cent(l.valor)>soma(l.parcelas.map(x=>cent(x.valor))))parcMigra(l);lancRecalc(l);
    if(cent(l.valor)<=0)l.statusOrig='Cancelado'});
   L.slice().reverse().forEach(l=>{const s=Math.min(tirar,cent(pagoEf(l)));if(!s)return;tirar-=s;
    estornar(l,s,'comanda '+c.numero+' reaberta e fechada com valor menor')});
  }else if(dif>0){
   const aberto=e.forma===ABERTO,v=real(dif),base='cmd_'+c.id+'_'+e.chave.replace(/[^A-Za-z0-9]+/g,'_').normalize('NFD').replace(/[^\w]/g,'');
   let id=base,n=1;while(S.lancamentos.some(l=>l.id===id))id=base+'_'+(++n);
   S.lancamentos.push({id,pacienteId:c.clienteId,descricao:'Comanda nº '+c.numero+': '+e.g.itens.map(x=>x.i.descricao).join(', ').slice(0,120),
    valor:v,valorPago:aberto?0:v,vencimento:hoje,pagamento:aberto?'':hoje,forma:aberto?'':e.forma,parcela:e.parcelas>1?'1/'+e.parcelas+' no cartão':'',
    statusOrig:aberto?'Em aberto':'Pago',profissional:e.g.nome,origem:'comanda',comandaId:c.id,bfChave:e.chave});
  }
 });
 return '';
}
/* Onde o dinheiro é todo da casa: uma linha por forma de pagamento. */
function planoDaCasa(c){
 const g={id:'casa',nome:'',itens:(c.itens||[]).map(i=>({i}))},R=new Map();
 (c.pagamentos||[]).filter(p=>p.forma!=='Cashback').forEach(p=>{
  const par=p.forma==='Cartão de crédito'?Math.max(1,Number(p.parcelas)||1):1,chave=['casa',p.forma,par].join('|');
  const e=R.get(chave)||{chave,g,forma:p.forma,parcelas:par,valor:0};e.valor+=cent(p.valor);R.set(chave,e)});
 return [...R.values()];
}
/* O que ainda não foi recebido sai; o que já entrou fica esperando o novo
   fechamento, ligado à mesma comanda. */
function reabrir(c){
 S.lancamentos=S.lancamentos.filter(l=>l.comandaId!==c.id||bfProtegido(l)||stLanc(l)==='Cancelado');
 S.movEstoque=S.movEstoque.filter(m=>m.comandaId!==c.id);
 c.cashbackGerado=0;c.cashbackValidade='';c.status='Aberta';c.fechadaEm='';
}
window.bfDinheiroComanda={cent,real,soma,ABERTO,chaveDono,lancsDa,recebimentos,lancar,planoDaCasa,reabrir};
})();
