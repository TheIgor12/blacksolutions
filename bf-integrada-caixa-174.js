/* BlackFlow: comanda, caixa, Pix e comissão da Clínica Integrada.
   Vale SOMENTE para o segmento Clínica Integrada (chave beleza). O financeiro
   dos outros segmentos continua no index.html e não passa por aqui.
   Regras de dinheiro:
   - cada item da comanda tem um dono: o serviço é de quem fez, o produto é do
     dono do estoque, e o que não tem dono é da casa;
   - o desconto é dividido na proporção do valor de cada item;
   - o cashback usado pela cliente sai da parte da casa;
   - fechar a comanda cria um lançamento por dono e por forma de pagamento;
   - reabrir não apaga dinheiro recebido: ao fechar de novo entra só a
     diferença, e o que diminuiu vira estorno declarado;
   - comissão só existe sobre o que a cliente já pagou. */
(function(){
'use strict';
if(window.__bfIntegradaCaixa)return;
window.__bfIntegradaCaixa=true;
const so=window.bfSoIntegrada,mesmo=window.bfMesmoNome;
if(!so){console.error('BlackFlow: o módulo de acesso da Clínica Integrada precisa carregar antes.');return}
const CASA='\u0000casa',NINGUEM='\u0000';
const cent=v=>Math.round((Number(v)||0)*100),real=c=>r2(c/100);
const soma=L=>L.reduce((a,v)=>a+v,0);
const ABERTO='Deixar em aberto';

/* ---- Quem está usando ---- */
function soDela(){const pf=perfilAtual();return !!pf&&(!!(pf.extras||{}).soMinhaAgenda||!!profissionalAtual())}
const eu=()=>soDela()?profissionalAtual():'';
const profsAtivos=()=>az(S.profissionais.filter(x=>x.ativo!==false)).map(x=>x.nome);

/* Quem enxerga qual dinheiro. A profissional vê só o dela em qualquer modelo.
   Quem trabalha para a casa vê o que o modelo permite à casa. */
so('limiteProprio',()=>function(){
 const pf=perfilAtual();
 if(pf&&(pf.id==='sem-perfil'||soDela()))return profissionalAtual()||NINGUEM;
 return modeloEquipe()==='espaco'?CASA:null;
});
const visivelPara=(dono,lim)=>lim===null||(lim===NINGUEM?false:lim===CASA?!str(dono):mesmo(dono,lim));
so('lancVisivel',()=>l=>visivelPara(profDoLanc(l),limiteProprio()));
function contaVisivel(c){
 const lim=limiteProprio();
 if(lim===null)return modeloEquipe()!=='parceria'||!str(c.profissional);
 return visivelPara(c.profissional,lim);
}
so('servicoVisivel',()=>function(x){
 if(!soDela())return true;
 const d=str(x&&x.profissional);return !d||mesmo(d,profissionalAtual());
});

/* ---- Serviço certo da profissional certa ----
   Duas profissionais podem ter um serviço com o mesmo nome e preços
   diferentes. Vale o dela; sem o dela, o da casa; nunca o da colega. */
so('servPorNome',()=>function(n,prof,id){
 const L=S.servicos.filter(s=>norm(s.nome)===norm(n));if(!L.length)return undefined;
 const quem=str(prof)||eu();
 const certo=s=>!str(s.profissional)||(quem?mesmo(s.profissional,quem):false);
 const porId=id&&L.find(s=>s.id===id);
 if(porId&&(certo(porId)||!quem))return porId;
 return (quem&&L.find(s=>mesmo(s.profissional,quem)))||L.find(s=>!str(s.profissional))||(!quem&&L.length===1?L[0]:undefined);
});
so('formModal',antes=>function(t,f,d,salvar,...z){
 if(t!=='Novo agendamento'&&t!=='Editar agendamento')return antes(t,f,d,salvar,...z);
 const id=UI.agEditando;
 return antes(t,f,d,o=>{
  const havia=new Set(S.agendamentos),x=salvar(o);if(x===false)return false;
  S.agendamentos.forEach(a=>{if(havia.has(a)&&a.id!==id)return;const sv=servPorNome(a.procedimento,a.profissional);a.servicoId=sv?sv.id:''});
  return x},...z);
});
so('atendSet',antes=>function(k,f,v){
 antes(k,f,v);if(f!=='servico'&&f!=='profissional')return;
 const it=UI.atend.itens[k];if(!servPorNome(it.servico,it.profissional))return;
 it.duracao=duracaoDoServico(it.servico,it.profissional);const d=$('#atDur'+k);if(d)d.value=it.duracao;
});

/* ---- Divisão da comanda ---- */
function donoItem(i){
 if(i.tipo!=='produto')return str(i.profissional);
 const p=i.refId&&prod(i.refId);return p?str(p.dono):'';
}
function chaveDono(nome){
 if(!str(nome))return 'casa';
 const p=profPorNome(nome);return p?'p'+p.id:'n'+norm(nome).replace(/ /g,'_');
}
/* Divide centavos na proporção dos pesos. A soma é sempre exata: a sobra vai
   para os últimos. */
function ratear(total,pesos,teto){
 const T=soma(pesos),r=pesos.map(p=>T>0?Math.floor(total*p/T):0);
 let sobra=total-soma(r);
 while(sobra>0){let andou=false;
  for(let k=pesos.length-1;k>=0&&sobra>0;k--)if((pesos[k]>0||T<=0)&&(!teto||r[k]<teto[k])){r[k]++;sobra--;andou=true}
  if(!andou)break}
 return r;
}
function dividir(c){
 const itens=c.itens||[],liq=ratear(cent(comandaLiquido(c)),itens.map(i=>cent((Number(i.valor)||0)*(Number(i.qtd)||1))));
 const G=new Map(),grupo=n=>{const k=chaveDono(n);if(!G.has(k))G.set(k,{id:k,nome:str(n),parte:0,falta:0,itens:[]});return G.get(k)};
 itens.forEach((i,k)=>{const g=grupo(donoItem(i));g.parte+=liq[k];g.itens.push({i,liq:liq[k]})});
 const cb=soma((c.pagamentos||[]).filter(p=>p.forma==='Cashback').map(p=>cent(p.valor)));
 const casa=G.get('casa'),outros=[...G.values()].filter(g=>g.id!=='casa');
 const daCasa=Math.min(cb,casa?casa.parte:0);if(casa)casa.falta=daCasa;
 ratear(cb-daCasa,outros.map(g=>g.parte),outros.map(g=>g.parte)).forEach((v,k)=>outros[k].falta=v);
 G.forEach(g=>g.dinheiro=Math.max(0,g.parte-g.falta));
 return [...G.values()];
}
window.bfDividirComanda=dividir;
/* Distribui os pagamentos entre os donos, na ordem em que foram lançados.
   Pix com dono marcado vai inteiro para aquele dono. */
function planejar(c,grupos){
 const falta=grupos.map(g=>g.dinheiro),saida=new Map();let erro='';
 (c.pagamentos||[]).filter(p=>p.forma!=='Cashback').forEach(p=>{
  const v=cent(p.valor);let r;
  if(p.dono!==undefined){
   const k=grupos.findIndex(g=>g.id===chaveDono(p.dono));
   if(k<0||falta[k]<v){erro='O Pix de '+(str(p.dono)||'casa')+' passa da parte que cabe neste atendimento. Tire esse pagamento e lance de novo.';return}
   r=falta.map((_,j)=>j===k?v:0);
  }else r=ratear(Math.min(v,soma(falta)),falta,falta);
  r.forEach((x,k)=>{if(!x)return;falta[k]-=x;
   const g=grupos[k],par=p.forma==='Cartão de crédito'?Math.max(1,Number(p.parcelas)||1):1,ch=[g.id,p.forma,par].join('|');
   const e=saida.get(ch)||{chave:ch,g,forma:p.forma,parcelas:par,valor:0};e.valor+=x;saida.set(ch,e)});
 });
 return {linhas:[...saida.values()],falta,erro};
}

/* ---- Porcentagem ---- */
function pctCadastro(i){
 const ref=i.tipo==='produto'?prod(i.refId):S.servicos.find(s=>s.id===i.refId);
 if(ref&&ref.comissao!==''&&ref.comissao!=null)return Number(ref.comissao)||0;
 const p=profPorNome(i.profissional),v=p&&(i.tipo==='produto'?p.comProd:p.comServ);
 return v===''||v==null?null:Number(v)||0;
}
const pctDe=i=>i.bfPct!=null?Number(i.bfPct):pctCadastro(i);
const pctFalta=i=>!!str(i.profissional)&&pctDe(i)===null;

/* ---- Fechar, reabrir e cancelar ---- */
const lancsDa=c=>S.lancamentos.filter(l=>l.comandaId===c.id&&l.origem==='comanda'&&stLanc(l)!=='Cancelado');
const recebimentos=l=>{const P=pagosL(l);
 return P.length?P.map(x=>({dia:x.data||l.vencimento,valor:cent(x.valor)})):pagoEf(l)>0?[{dia:l.pagamento||l.vencimento,valor:cent(pagoEf(l))}]:[]};
function anotar(o,acao){(o.bfHist||(o.bfHist=[])).push({acao,por:nomeUsuario()||'',em:new Date().toISOString()})}
window.bfAnotar=anotar;
/* Tira dinheiro de um lançamento já recebido. O estorno vai declarado, que é
   o que a nuvem exige para aceitar a redução. */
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
function lancarComanda(c,plano,hoje){
 const atuais=lancsDa(c);
 atuais.forEach(l=>{if(!l.bfChave)l.bfChave=[chaveDono(profDoLanc(l)),pagoEf(l)>0?l.forma:ABERTO,1].join('|')});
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
 /* No salão-parceiro, cada lançamento guarda quanto é da casa e quanto é da
    profissional, já no momento do recebimento. */
 lancsDa(c).forEach(l=>{delete l.bfParteProfissional;delete l.bfParteCasa;
  const e=alvo.get(l.bfChave);if(modeloEquipe()!=='parceria'||!e||!e.g||e.g.id==='casa')return;
  const cota=soma(e.g.itens.map(x=>x.liq*(1-(Number(c.bfTaxa)||0))*(x.i.tipo==='produto'?100-(mesmo(x.i.profissional,e.g.nome)?0:pctDe(x.i)||0):pctDe(x.i)||0)/100));
  l.bfParteProfissional=r2(l.valor*(e.g.parte?cota/e.g.parte:0));l.bfParteCasa=r2(l.valor-l.bfParteProfissional)});
 return '';
}
so('cmdFechar',()=>function(cid){
 const c=S.comandas.find(x=>x.id===cid);if(!c||c.status!=='Aberta'||soAgenda()||!pode('valores'))return;
 if((c.agendamentos||[]).some(id=>{const a=S.agendamentos.find(x=>x.id===id);return a&&lancDoAg(a)}))return toast('Existe lançamento direto para este atendimento. Confira o financeiro antes de fechar a comanda.');
 const liq=comandaLiquido(c),pg=comandaPago(c);
 if(c.desconto<0||c.desconto>comandaTotal(c)||(c.pagamentos||[]).some(x=>!Number.isFinite(x.valor)||x.valor<=0))return toast('Confira desconto e valores recebidos.');
 if(!c.itens.length)return toast('A comanda não tem itens');
 if(cent(liq)!==cent(pg))return toast(pg<liq?'Ainda falta lançar '+money(liq-pg)+' de pagamento':'Os pagamentos passam do total em '+money(pg-liq));
 const plano=planejar(c,dividir(c));if(plano.erro)return toast(plano.erro);
 const hoje=todayISO(),semPct=[];
 c.itens.forEach(i=>{if(i.bfPct==null&&str(i.profissional)){const p=pctCadastro(i);if(p!==null)i.bfPct=p;else if(modeloEquipe()!=='espaco')semPct.push(i.profissional)}});
 if(c.bfTaxa==null)c.bfTaxa=taxaComanda(c);
 const erro=lancarComanda(c,plano.linhas,hoje);if(erro)return toast(erro);
 c.status='Fechada';c.fechadaEm=new Date().toISOString();c.bfFechadaDia=hoje;c.data=c.data||hoje;anotar(c,'fechou');
 c.itens.filter(i=>i.tipo==='produto'&&i.refId&&prod(i.refId)).forEach(i=>{const lt=lotesProd(i.refId);S.movEstoque.push({id:'cmd_'+c.id+'_'+i.id,produtoId:i.refId,data:hoje,qtd:-(Number(i.qtd)||1),tipo:'Venda',lote:lt.length?lt[0].lote:'',clienteId:c.clienteId,obs:'Comanda nº '+c.numero,comandaId:c.id})});
 const pct=Number(S.config.cashback)||0,pagoReal=soma(c.pagamentos.filter(x=>!['Cashback',ABERTO].includes(x.forma)).map(x=>x.valor));
 c.cashbackGerado=pct>0?r2(pagoReal*pct/100):0;c.cashbackValidade=c.cashbackGerado&&S.config.cashbackDias?addDays(hoje,Number(S.config.cashbackDias)):'';
 (c.agendamentos||[]).forEach(aid=>{const a=S.agendamentos.find(x=>x.id===aid);if(a)a.status='Atendido'});
 save();closeModal();render();
 toast('Comanda nº '+c.numero+' fechada'+(c.cashbackGerado?'. Cashback gerado: '+money(c.cashbackGerado):''));
 if(semPct.length)setTimeout(()=>toast('Falta a porcentagem de '+[...new Set(semPct)].join(', ')+'. Preencha em Profissionais para a comissão ser calculada.'),2600);
});
/* Quem pode cancelar, reabrir e dar desconto: quem administra ou cuida do
   caixa, ou a profissional que é dona de todos os itens. */
function podeMexer(c){
 if(!pode('valores'))return false;
 return !soDela()||(!!eu()&&(c.itens||[]).every(i=>mesmo(i.profissional,eu())));
}
const itemMeu=i=>!soDela()||!str(i.profissional)||mesmo(i.profissional,eu());
const negar=()=>toast('Esta comanda tem itens de outra profissional. Peça para a recepção ou para quem administra.');
so('cmdReabrir',()=>function(cid){
 const c=S.comandas.find(x=>x.id===cid);if(!c||c.status!=='Fechada')return;if(!podeMexer(c))return negar();
 confirmModal('Reabrir a comanda? O dinheiro já recebido continua no financeiro. Ao fechar de novo, entra só a diferença.',()=>{
  S.lancamentos=S.lancamentos.filter(l=>l.comandaId!==c.id||bfProtegido(l)||stLanc(l)==='Cancelado');
  S.movEstoque=S.movEstoque.filter(m=>m.comandaId!==c.id);
  c.cashbackGerado=0;c.cashbackValidade='';c.status='Aberta';c.fechadaEm='';anotar(c,'reabriu');
  setTimeout(()=>comandaModal(c.id),30)},'Reabrir');
});
so('cmdCancelar',antes=>function(cid){
 const c=S.comandas.find(x=>x.id===cid);if(!c)return;if(!podeMexer(c))return negar();
 const cm=window.confirmModal;
 window.confirmModal=(m,sim,r)=>cm(m,()=>{sim();anotar(c,'cancelou')},r);
 try{antes(cid)}finally{window.confirmModal=cm}
});
so('caixaReabrir',antes=>function(d){
 if(soDela()||!pode('valores')||!podeTela('caixa'))return toast('Só quem administra ou cuida do caixa pode reabrir o dia.');
 const cm=window.confirmModal;
 window.confirmModal=(m,sim,r)=>cm(m,()=>{sim();anotar(caixaDo(d),'reabriu')},r);
 try{antes(d)}finally{window.confirmModal=cm}
});
so('cmdItem',antes=>function(cid,iid,k,v){
 const c=S.comandas.find(x=>x.id===cid),i=c&&c.itens.find(x=>x.id===iid);
 if(!i||!itemMeu(i)||(k==='profissional'&&soDela()&&!mesmo(v,eu())))return toast('Este item é de outra profissional.');
 if(k==='profissional')delete i.bfPct;
 antes(cid,iid,k,v);
});
so('cmdDelItem',antes=>function(cid,iid){
 const i=((S.comandas.find(x=>x.id===cid)||{}).itens||[]).find(x=>x.id===iid);
 if(!i||!itemMeu(i))return toast('Este item é de outra profissional.');
 antes(cid,iid);
});
so('cmdSet',antes=>function(cid,k,v){
 if(!podeMexer(S.comandas.find(x=>x.id===cid)||{}))return negar();
 antes(cid,k,v);
});
so('cmdAddServ',()=>function(cid){
 const c=S.comandas.find(x=>x.id===cid),s=S.servicos.find(x=>x.id===$('#cmdServ').value);if(!s)return toast('Escolha o serviço');
 let quem=$('#cmdProf').value||str(s.profissional)||eu();
 if(str(s.profissional)&&!mesmo(s.profissional,quem))return toast('Este serviço é de '+s.profissional+'. Escolha o serviço de '+quem+' ou o da casa.');
 const ab=c.abertaEm?new Date(c.abertaEm):new Date(),hora=Number.isFinite(ab.getTime())?hm(ab.getHours()*60+ab.getMinutes()):'12:00';
 c.itens.push({id:uid(),tipo:'servico',refId:s.id,descricao:s.nome,profissional:quem,qtd:1,valor:precoDoServico(s.nome,quem,c.data,hora,s.id)});cmdSalvar(c);
});
so('abrirComandaPara',antes=>function(cid){
 const havia=S.comandas.length,c=antes(cid);
 if(S.comandas.length>havia){if(eu())c.abertaPorProf=eu();if(window.bfNumerarComanda)bfNumerarComanda(c)}
 return c;
});
so('servProfModal',antes=>function(id){
 if(!soDela())return antes(id);
 const sv=S.servicos.find(x=>x.id===id),p=profPorNome(eu());if(!sv||!p)return;
 if(str(sv.profissional))return servForm(id);
 const a=(sv.porProf||{})[p.id]||{};
 formModal(sv.nome,[{k:'preco',l:'O seu preço (vazio usa o da casa, '+money(sv.preco)+')',type:'dinheiro'},{k:'duracao',l:'O seu tempo em minutos (vazio usa '+(+sv.duracao||30)+')',type:'number'}],{preco:a.preco||'',duracao:a.duracao||''},
  o=>{sv.porProf={...(sv.porProf||{}),[p.id]:{preco:o.preco>0?o.preco:'',duracao:o.duracao>0?o.duracao:''}};anotar(sv,'preço de '+p.nome)});
});
so('servProfSalvar',antes=>function(id){if(soDela())return;antes(id);const sv=S.servicos.find(x=>x.id===id);if(sv)anotar(sv,'preços por profissional')});

/* ---- O que cada pessoa enxerga ----
   As telas leem as listas do financeiro direto. Enquanto uma tela é montada,
   as listas mostram só o que a pessoa pode ver. Depois voltam ao normal, e
   nada é gravado com a lista reduzida. */
let CHEIO=null;const FIN=['lancamentos','comandas','contasPagar','repasses'];
function comandaVista(c,lim){
 if(c.status==='Aberta')return lim===CASA||(lim!==NINGUEM&&((c.itens||[]).some(i=>mesmo(i.profissional,lim)||mesmo(donoItem(i),lim))||(!(c.itens||[]).length&&mesmo(c.abertaPorProf,lim))))?c:null;
 const G=dividir(c),g=lim===NINGUEM?null:G.find(x=>x.id===(lim===CASA?'casa':chaveDono(lim)));
 if(!g&&lim!==CASA)return null;
 const meu=new Set(g?g.itens.map(x=>x.i):[]),bruto=soma([...meu].map(i=>cent((Number(i.valor)||0)*(Number(i.qtd)||1)))),parte=g?g.parte:0,tot=cent(comandaLiquido(c));
 return {...c,itens:(c.itens||[]).filter(i=>lim===CASA||meu.has(i)).map(i=>meu.has(i)?i:{...i,valor:0}),
  desconto:real(bruto-parte),pagamentos:tot?(c.pagamentos||[]).map(p=>({...p,valor:real(cent(p.valor)*parte/tot)})).filter(p=>p.valor>0):[],
  cashbackGerado:lim===CASA?c.cashbackGerado:0};
}
function comVisao(fn){
 if(CHEIO)return fn();
 const lim=limiteProprio(),est=S,antes={};
 const clin=soDela()&&window.bfVeClinico?bfListasClinicas:[];
 if(lim===null&&modeloEquipe()!=='parceria'&&!clin.length)return fn();
 const LISTAS=[...FIN,...clin];LISTAS.forEach(k=>antes[k]=est[k]);
 est.lancamentos=antes.lancamentos.filter(lancVisivel);
 est.comandas=lim===null?antes.comandas:antes.comandas.map(c=>comandaVista(c,lim)).filter(Boolean);
 est.contasPagar=antes.contasPagar.filter(contaVisivel);
 if(antes.repasses)est.repasses=antes.repasses.filter(r=>!soDela()||mesmo(r.profissional,lim));
 clin.forEach(k=>{if(Array.isArray(antes[k]))est[k]=antes[k].filter(bfVeClinico)});
 CHEIO=antes;
 const vistas={};LISTAS.forEach(k=>{vistas[k]={lista:est[k],n:(est[k]||[]).length}});
 try{return fn()}finally{LISTAS.forEach(k=>{if(antes[k]===undefined)return;
   /* Se a tela criou algum registro enquanto montava, ele não se perde. */
   const novos=est[k]===vistas[k].lista&&est[k]!==antes[k]?est[k].slice(vistas[k].n):[];
   est[k]=antes[k];if(novos.length)est[k].push(...novos)});CHEIO=null}
}
function comTudo(fn){
 if(!CHEIO)return fn();
 const est=S,c=CHEIO,vista={},LISTAS=Object.keys(c);LISTAS.forEach(k=>{vista[k]=est[k];if(c[k]!==undefined)est[k]=c[k]});CHEIO=null;
 try{return fn()}finally{LISTAS.forEach(k=>{if(vista[k]!==undefined)est[k]=vista[k]});CHEIO=c}
}
window.bfComVisao=comVisao;window.bfComTudo=comTudo;
const vista=n=>so(n,antes=>(...a)=>comVisao(()=>antes(...a)));
const inteira=n=>so(n,antes=>(...a)=>comTudo(()=>antes(...a)));
/* A agenda não tem financeiro: fica de fora de propósito. */
['vInicio','vPacientes','vPaciente','vFinanceiro','vDashboard','vRelatorios','vComandas','vComissoes','vProntuarios','vVouchers','vIndicacoes','vConfirmacao','vCaixa','vImportar','exportAll','expComissoes','inadDoPaciente','abertoDoPaciente'].forEach(vista);
['cashbackSaldo','bfOcultoPorModelo','lancDoAg'].forEach(inteira);

so('comandaModal',antes=>function(id){
 const c=S.comandas.find(x=>x.id===id);if(!c)return;
 if(c.status!=='Aberta'){if(limiteProprio()===NINGUEM||(soDela()&&!comandaVista(c,limiteProprio())))return negar();return comVisao(()=>antes(id))}
 const r=antes(id),sel=$('#cmdServ'),quem=$('#cmdProf');
 if(sel){[...sel.options].forEach(o=>{const s=S.servicos.find(x=>x.id===o.value);if(!s)return;
   if(!servicoVisivel(s))o.remove();else if(str(s.profissional))o.textContent=s.nome+' ('+s.profissional+') · '+money(s.preco)});
  sel.addEventListener('change',()=>{const s=S.servicos.find(x=>x.id===sel.value);if(s&&str(s.profissional))quem.value=s.profissional})}
 if(soDela()&&quem){quem.value=eu();
  const linhas=[...document.querySelectorAll('#modalRoot table.tbl.mini tr')].slice(1);
  c.itens.forEach((i,k)=>{if(!itemMeu(i)&&linhas[k])linhas[k].querySelectorAll('input,select,button').forEach(e=>e.disabled=true)})}
 return r;
});
so('cmdImprimir',antes=>id=>soDela()?comVisao(()=>antes(id)):antes(id));

/* Ficha da cliente: valores só para quem tem permissão. */
so('pGeral',antes=>function(p){
 const h=antes(p);if(pode('fichaFin'))return h;
 const t=document.createElement('template');t.innerHTML=h;
 t.content.querySelectorAll('.card').forEach(c=>{const n=c.querySelector('h2');if(n&&/^(Situação financeira|Orçamentos em aberto)$/.test(n.textContent.trim()))c.remove()});
 return t.innerHTML;
});

/* ---- De quem é o dinheiro lançado fora da comanda ----
   Uma regra só: vale a profissional escolhida; sem ela, quem está usando;
   sem ninguém, é da casa. */
const DA_CASA='Da casa';
function comDono(nome,{campo=()=>true,doForm='',atual=()=>null}={}){
 so(nome,antes=>function(...args){
  const fm=window.formModal,reg=atual(...args),escolhe=!soDela()&&S.profissionais.length>0&&campo(...args)&&!(reg&&(reg.comandaId||reg.agendamentoId||reg.origem==='aluguel'||reg.origem==='repasse'));
  window.formModal=function(t,f,d,salvar,...z){
   const campos=escolhe&&!doForm?[...f,{k:'bfDono',l:'De quem é este valor',type:'select',full:true,opts:[DA_CASA,...profsAtivos()]}]:f;
   return fm(t,campos,{...(d||{}),bfDono:reg&&str(reg.profissional)||DA_CASA},o=>{
    const havia=new Set([...S.lancamentos,...S.contasPagar]);
    const quem=doForm?str(o[doForm])||eu():escolhe?(o.bfDono===DA_CASA?'':str(o.bfDono)):eu();delete o.bfDono;
    const x=salvar(o);if(x===false)return false;
    [...S.lancamentos,...S.contasPagar].forEach(l=>{if(!havia.has(l)&&!str(l.profissional))l.profissional=quem});
    if(reg&&escolhe)reg.profissional=quem;
    return x},...z)};
  try{return antes(...args)}finally{window.formModal=fm}
 });
}
comDono('lancForm',{atual:id=>id?S.lancamentos.find(x=>x.id===id):null});
comDono('mensalidadesForm');
comDono('vchForm',{campo:t=>t!=='Cupom de desconto'});
comDono('cpForm',{atual:id=>id?S.contasPagar.find(x=>x.id===id):null});
comDono('pacoteForm',{doForm:'profissional'});
comDono('protAplicar',{doForm:'profissional'});
function campoDono(alvo,id,valor,mudar){
 if(!alvo||soDela()||!S.profissionais.length)return;
 const l=document.createElement('label');l.textContent='De quem é este valor';
 const s=document.createElement('select');s.id=id;s.className='inp';s.innerHTML=optList([DA_CASA,...profsAtivos()],valor||DA_CASA);
 s.onchange=()=>mudar(s.value===DA_CASA?'':s.value,s);l.appendChild(s);alvo.appendChild(l);
}
so('contratoForm',antes=>function(pid,agId){
 antes(pid,agId);if(!pac(pid))return;
 const a=agId&&S.agendamentos.find(x=>x.id===agId);CT.bfDono=str(a&&a.profissional)||eu();
 const e=$('#ctEntrada');campoDono(e&&e.closest('.fgrid2'),'ctDono',CT.bfDono,v=>{CT.bfDono=v});
});
so('contratoLancar',antes=>function(ct){
 const n=S.lancamentos.length;ct.profissional=str(ct.profissional)||str(CT.bfDono)||eu();antes(ct);
 S.lancamentos.slice(n).forEach(l=>{l.profissional=ct.profissional});
});

/* ---- Caixa do dia: tudo o que passou pela gaveta ---- */
function entradasGaveta(d){
 const meu=soDela(),L=[];
 comTudo(()=>S.lancamentos.forEach(l=>{if(stLanc(l)==='Cancelado'||(meu&&!lancVisivel(l)))return;
  const P=pagosL(l);(P.length?P:pagoEf(l)>0?[{data:l.pagamento||l.vencimento,valor:pagoEf(l),forma:l.forma}]:[]).forEach(x=>{
   if((x.data||l.vencimento)===d&&Number(x.valor)>0.004)L.push({dono:profDoLanc(l),forma:x.forma||l.forma||'Não informado',valor:Number(x.valor)})})}));
 return L;
}
so('esperadoCaixa',()=>function(d){const g={};entradasGaveta(d).forEach(x=>{g[x.forma]=r2((g[x.forma]||0)+x.valor)});return g});
so('vCaixa',antes=>function(){
 const h=antes();if(soDela())return h;
 const g={},porNome=modeloEquipe()!=='espaco';
 entradasGaveta(UI.caixaData||todayISO()).forEach(x=>{const k=!str(x.dono)?DA_CASA:porNome?x.dono:'Das profissionais';g[k]=r2((g[k]||0)+x.valor)});
 const L=Object.entries(g).sort((a,b)=>(b[0]===DA_CASA)-(a[0]===DA_CASA)||azCmp(a[0],b[0]));if(!L.length)return h;
 return h.replace('<div class="card"><h2>Movimentos da gaveta','<div class="card" id="bfCaixaDonos"><h2>De quem é o dinheiro do dia</h2>'+L.map(([n,v])=>`<div class="row"><span>${esc(n)}</span><span><b>${money(v)}</b></span></div>`).join('')+(porNome?'':'<p class="sub" style="margin-top:8px">No modelo de profissionais independentes, o caixa soma tudo para a gaveta fechar certo. O faturamento de cada uma continua só com ela.</p>')+'</div><div class="card"><h2>Movimentos da gaveta');
});

/* ---- Comissão: só do que já foi pago, no dia em que foi pago ---- */
function linhasComissao(c){
 const G=dividir(c),tx=c.bfTaxa!=null?Number(c.bfTaxa):taxaComanda(c),modelo=modeloEquipe(),R=[];
 G.forEach(g=>{
  g.itens.forEach(({i,liq})=>{
   const bruto=(Number(i.valor)||0)*(Number(i.qtd)||1),l=liq/100,taxa=l*tx,base=l-taxa,vende=str(i.profissional),pct=pctDe(i);
   const dela=g.id!=='casa'&&i.tipo==='produto';
   const add=(nome,p)=>R.push({c,g,i,nome,bruto,liq:l,taxa,base,pct:p||0,semPct:p===null,cheia:base*(p||0)/100});
   if(modelo==='espaco'){if(g.id==='casa'&&i.tipo==='produto'&&vende)add(vende,pct);return}
   if(dela){const outra=vende&&!mesmo(vende,g.nome);add(g.nome,100-(outra?pct||0:0));if(outra)add(vende,pct)}
   else if(vende)add(vende,pct);
  });
  if(modelo==='espaco'&&g.id!=='casa'&&g.falta)R.push({c,g,i:{id:'cashback',tipo:'cashback',descricao:'Cashback usado pela cliente, por conta da casa'},nome:g.nome,bruto:g.falta/100,liq:g.falta/100,taxa:0,base:g.falta/100,pct:100,semPct:false,cheia:g.falta/100});
 });
 return R;
}
/* Que parte do grupo a cliente pagou entre duas datas. */
function fracaoPaga(c,g,de,ate){
 const dentro=d=>d>=de&&d<=ate,L=S.lancamentos.filter(l=>l.comandaId===c.id&&stLanc(l)!=='Cancelado');
 if(!L.length||g.dinheiro<=0)return dentro(c.bfFechadaDia||c.data)?1:0;
 const v=soma(L.filter(l=>chaveDono(profDoLanc(l))===g.id).flatMap(recebimentos).filter(x=>dentro(x.dia)).map(x=>x.valor));
 return Math.min(1,v/g.dinheiro);
}
window.bfComissaoLinhas=(de,ate)=>comTudo(()=>S.comandas.filter(c=>c.status==='Fechada').flatMap(c=>linhasComissao(c).map(x=>({...x,f:fracaoPaga(c,x.g,de,ate)}))));
so('calcComissoes',()=>function(de,ate){
 const R={},dela=soDela();
 bfComissaoLinhas(de,ate).forEach(x=>{if(x.f<=0||(dela&&!mesmo(x.nome,eu())))return;
  const k=chaveDono(x.nome),o=R[k]||(R[k]={nome:x.nome,pr:profPorNome(x.nome),itens:[],bruto:0,base:0,com:0,taxa:0,serv:0,prod:0,semPct:false}),com=r2(x.cheia*x.f);
  o.itens.push({c:x.c,i:x.i,bruto:x.bruto*x.f,liq:x.liq*x.f,taxa:x.taxa*x.f,base:x.base*x.f,pct:x.pct,com});
  o.bruto+=x.bruto*x.f;o.base+=x.base*x.f;o.taxa+=x.taxa*x.f;o.com=r2(o.com+com);if(x.semPct)o.semPct=true;
  if(x.i.tipo==='produto')o.prod+=com;else o.serv+=com});
 return Object.values(R).sort((a,b)=>b.com-a.com);
});
so('vComissoes',antes=>function(){
 const sem=calcComissoes(UI.de,UI.ate).filter(o=>o.semPct).map(o=>o.nome),esp=modeloEquipe()==='espaco';
 const nota='<div class="note" style="margin:0 0 12px">'+(esp?'No modelo de profissionais independentes, o serviço é todo da profissional e não há comissão a repassar por ele. Aqui aparece só a comissão por produto da casa.':'A comissão conta a partir do dia em que a cliente paga. O que ficou em aberto ainda não entra.')+'</div>'
  +(sem.length?`<div class="note warn" style="margin:0 0 12px"><b>Falta a porcentagem de ${esc(sem.join(', '))}.</b> Preencha em Profissionais.</div>`:'');
 return antes().replace('<div class="card">',nota+'<div class="card">').replace('Calculado sobre as comandas fechadas no período','Calculado sobre o que as clientes pagaram no período');
});

/* ---- Pix ----
   No modelo de profissionais independentes, o Pix da profissional usa a
   chave dela. Sem chave, o sistema avisa e nunca usa a da casa no lugar. */
let PIXDONO='';
const pixProprio=d=>modeloEquipe()==='espaco'&&!!str(d);
function comPixDe(dono,fn){
 if(!pixProprio(dono))return fn();
 const p=profPorNome(dono);if(!p||!str(p.pixChave))return false;
 const c=S.config;S.config={...c,pixChave:p.pixChave,pixNome:str(p.pixNome)||p.nome,pixCidade:str(p.pixCidade)||c.pixCidade};
 try{return fn()}finally{S.config=c}
}
const temChave=d=>!pixProprio(d)||!!str((profPorNome(d)||{}).pixChave);
function faltaChave(d){openModal(`<h3>Pagamento por Pix</h3><p>${esc(d)} ainda não cadastrou a chave Pix. O dinheiro deste atendimento é dela, por isso a chave da casa não é usada.</p><p class="sub">Ela pode cadastrar em Meus repasses, ou quem administra pode preencher em Profissionais.</p><div class="mact"><button class="btn" onclick="closeModal()">Entendi</button></div>`)}
so('cobrarPix',antes=>function(lid){
 const l=S.lancamentos.find(x=>x.id===lid);if(!l)return;const d=profDoLanc(l);
 return temChave(d)?comPixDe(d,()=>antes(lid)):faltaChave(d);
});
so('pixSugestoes',()=>function(){
 const t=todayISO();
 return comVisao(()=>S.lancamentos.filter(l=>saldoL(l)>0&&str(l.vencimento)<=t).slice(0,6).map(l=>{const p=pac(l.pacienteId);return {v:saldoL(l),d:str(l.descricao),pid:l.pacienteId,n:p?nomePessoa(p.nome):'',lid:l.id}}));
});
so('pixAgora',antes=>function(valor,desc,pid,lid,comanda){
 const l=lid&&S.lancamentos.find(x=>x.id===lid);
 PIXDONO=comanda?str(comanda.dono):l?profDoLanc(l):eu();
 if(!temChave(PIXDONO))return faltaChave(PIXDONO);
 /* Sem a chave da casa, ainda dá para cobrar para uma profissional que tem a dela. */
 comPixDe(PIXDONO,()=>antes(valor,desc,pid,lid,comanda));
 if(pixProprio(PIXDONO))document.querySelectorAll('#modalRoot .sub').forEach(e=>{e.textContent=e.textContent.replace('na conta da clínica','na conta de '+PIXDONO)});
 const v=$('#pixVal');if(v&&!comanda&&!l)campoDono(v.closest('.fgrid2'),'pixDono',PIXDONO,(d,s)=>{
  if(!temChave(d)){toast(d+' ainda não cadastrou a chave Pix.');s.value=PIXDONO||DA_CASA;return}
  PIXDONO=d;pixRecalc()});
});
so('pixRecalc',antes=>()=>comPixDe(PIXDONO,antes));
so('pixUsar',antes=>function(i){
 let x;try{x=JSON.parse($('#pixSug').value)[i]}catch(e){}
 const l=x&&S.lancamentos.find(y=>y.id===x.lid),d=l?profDoLanc(l):PIXDONO;
 if(!temChave(d))return faltaChave(d);
 PIXDONO=d;const s=$('#pixDono');if(s){s.value=d||DA_CASA;s.disabled=true}
 antes(i);
});
so('pixRecebido',antes=>function(){
 const havia=new Set(S.lancamentos),r=antes();
 S.lancamentos.forEach(l=>{if(!havia.has(l)&&!str(l.profissional))l.profissional=PIXDONO});return r;
});
function saldosPix(c){const G=dividir(c),p=planejar(c,G);return G.map((g,k)=>({nome:g.nome,saldo:real(p.falta[k])})).filter(x=>x.saldo>0)}
so('cmdAbrirPix',antes=>function(cid){
 const c=S.comandas.find(x=>x.id===cid);
 if(modeloEquipe()!=='espaco'||!c||c.status!=='Aberta'||soAgenda()||!pode('valores'))return antes(cid);
 const L=saldosPix(c);if(!L.length)return toast('Não há saldo pendente nesta comanda.');
 if(L.length===1)return bfPixParte(cid,L[0].nome);
 openModal(`<h3>Pix da comanda nº ${esc(c.numero)}</h3><p class="sub">Cada valor vai direto para a conta de quem é dono dele. Mostre um código de cada vez.</p>${L.map((x,k)=>`<div class="row" style="align-items:center"><span>${esc(x.nome||DA_CASA)}<br><b>${money(x.saldo)}</b></span><button class="btn" data-k="${k}">Mostrar o código</button></div>`).join('')}<div class="mact"><button class="btn ghost" onclick="comandaModal('${esc(cid)}')">Voltar para a comanda</button></div>`);
 document.querySelectorAll('#modalRoot [data-k]').forEach(b=>b.onclick=()=>bfPixParte(cid,L[+b.dataset.k].nome));
});
window.bfPixParte=function(cid,dono){
 const c=S.comandas.find(x=>x.id===cid),x=saldosPix(c).find(y=>chaveDono(y.nome)===chaveDono(dono));if(!x)return;
 const txid='BF'+crypto.randomUUID().replace(/-/g,'').slice(0,20).toUpperCase();
 pixAgora(x.saldo,'Comanda nº '+str(c.numero),c.clienteId,'',{cid,txid,saldo:x.saldo,dono:x.nome,estado:S,clinica:NV.clinicaId,usuario:NV.sessao?.user?.id});
};
so('cmdConfirmarPix',antes=>function(x,valor){
 if(!x||x.dono===undefined)return antes(x,valor);
 if(!cmdPixVigente(x))return toast('A sessão mudou. Abra a comanda novamente.');
 const c=S.comandas.find(y=>y.id===x.cid);if(!c||c.status!=='Aberta')return toast('A comanda não está mais aberta.');
 if((c.pagamentos||[]).some(y=>y.pixTxid===x.txid))return toast('Este Pix já foi registrado na comanda.');
 const s=saldosPix(c).find(y=>chaveDono(y.nome)===chaveDono(x.dono));
 if(!s||cent(valor)!==cent(x.saldo)||cent(valor)!==cent(s.saldo))return toast('O saldo da comanda mudou. Confira e gere um novo Pix.');
 (c.pagamentos||(c.pagamentos=[])).push({forma:'Pix',valor,parcelas:1,pixTxid:x.txid,dono:x.dono});
 save();if(saldosPix(c).length)cmdAbrirPix(c.id);else comandaModal(c.id);
 toast('Pix registrado na comanda.'+(saldosPix(c).length?' Falta o próximo código.':' Feche o caixa para concluir.'));
});
so('profForm',antes=>function(id){
 const fm=window.formModal;
 window.formModal=(t,f,...z)=>fm(t,[...f,{k:'pixChave',l:'Chave Pix desta profissional'},{k:'pixNome',l:'Nome do recebedor, como está no banco'},{k:'pixCidade',l:'Cidade do recebedor'},...(window.bfCamposAluguel?bfCamposAluguel():[])],...z);
 try{return antes(id)}finally{window.formModal=fm}
});
window.bfIntegrada={soDela,eu,cent,real,soma,anotar,chaveDono,profsAtivos,temChave};
})();
