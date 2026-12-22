/* BlackFlow: aluguel ou taxa de uso da Clínica Integrada.
   Vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   Cada profissional pode ter um valor fixo por mês. A cobrança do mês nasce
   uma única vez, mesmo com dois aparelhos abertos, porque o código dela sai da
   profissional e do mês. A casa vê como receita e a profissional como conta. */
(function(){
'use strict';
if(window.__bfIntegradaAluguel)return;
window.__bfIntegradaAluguel=true;
const so=window.bfSoIntegrada,I=window.bfIntegrada;
if(!so||!I)return;
const CAMPOS=[{k:'aluguelValor',l:'Aluguel ou taxa por mês (vazio não cobra)',type:'dinheiro'},{k:'aluguelDia',l:'Dia do vencimento (1 a 28)',type:'number',step:'1',min:1},{k:'aluguelForma',l:'Forma combinada do aluguel',type:'select',opts:['','Pix','Dinheiro','Transferência','Boleto']}];
const cuida=()=>!I.soDela()&&pode('valores')&&podeTela('financeiro')&&!soAgenda();
window.bfCamposAluguel=()=>cuida()?CAMPOS:[];
const mesDe=d=>d.slice(0,7);
/* Só cobra depois que os dados da clínica chegaram da nuvem. */
const pronto=()=>!NV.ativa||(!UI.auth&&!NV.offline&&!!NV.clinicaId&&!!NV.sincronizadoIntegrada);
window.bfAluguelGerar=function(){
 if(!ehSeg('beleza')||!cuida()||!pronto())return 0;
 const mes=mesDe(todayISO());let n=0;
 bfComTudo(()=>S.profissionais.forEach(p=>{
  const v=r2(Number(p.aluguelValor)||0);if(p.ativo===false||!(v>0))return;
  const feitos=p.aluguelMeses||{},id='alu_'+p.id+'_'+mes;if(feitos[mes])return;
  const venc=mes+'-'+pad(Math.min(28,Math.max(1,Math.round(Number(p.aluguelDia)||5)))),nome='Aluguel de '+mes.split('-').reverse().join('/');
  if(!S.lancamentos.some(l=>l.id===id))S.lancamentos.push({id,pacienteId:'',descricao:nome+': '+p.nome,valor:v,valorPago:0,vencimento:venc,pagamento:'',forma:p.aluguelForma||'',parcela:'',statusOrig:'Em aberto',profissional:'',origem:'aluguel',aluguelDe:p.id,criadoEm:todayISO()});
  if(!S.contasPagar.some(c=>c.id==='cp_'+id))S.contasPagar.push({id:'cp_'+id,aluguelId:id,origem:'aluguel',descricao:nome,fornecedor:S.config.clinica||'',categoria:'Aluguel do espaço',tipo:'Custo Fixo',vencimento:venc,valor:v,valorPago:0,pagamento:'',statusOrig:'',profissional:p.nome});
  p.aluguelMeses={...feitos,[mes]:1};n++;
 }));
 if(n)save();return n;
};
/* Quando a casa registra o recebimento, a conta da profissional acompanha. */
window.bfAluguelConferir=function(){
 if(!cuida())return;
 bfComTudo(()=>S.lancamentos.forEach(l=>{if(l.origem!=='aluguel')return;const c=S.contasPagar.find(x=>x.aluguelId===l.id);if(!c)return;
  const st=stLanc(l),pago=st==='Pago';
  if(st==='Cancelado'){if(stConta(c)!=='Cancelado')c.statusOrig='Cancelado';return}
  if(c.valor!==l.valor)c.valor=l.valor;
  if(pago!==(stConta(c)==='Pago'))Object.assign(c,pago?{statusOrig:'Pago',pagamento:l.pagamento,valorPago:pagoEf(l)}:{statusOrig:'',pagamento:'',valorPago:0});
 }));
};
so('save',antes=>function(){try{bfAluguelConferir()}catch(e){console.warn('aluguel',e)}return antes.apply(this,arguments)});
let ultima='';
so('render',antes=>function(){
 const r=antes.apply(this,arguments),k=NV.clinicaId+todayISO();
 if(!UI.auth&&(k!==ultima||UI.view==='financeiro')&&pronto()){ultima=k;setTimeout(()=>{try{if(bfAluguelGerar()&&!$('#modalRoot').innerHTML)render()}catch(e){console.warn('aluguel',e)}},0)}
 return r;
});
})();
