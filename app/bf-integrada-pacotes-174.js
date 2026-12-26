/* BlackFlow: pacote vendido por uma colega, na Clínica Integrada.
   Vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   O pacote da colega não chega a este aparelho, porque segue a regra do
   prontuário. Sem saber dele, o sistema cobrava a sessão de novo.
   1. A nuvem conta só o necessário: serviço, quem vendeu e quantas sessões
      faltam. O valor pago e o prontuário continuam com a colega.
   2. A sessão é contada na nuvem, uma única vez por atendimento.
   3. A comanda não cobra enquanto os pacotes não foram conferidos. O valor
      zero da sessão de pacote fica em comandaDoAgendamento, no index.
   4. A comissão da sessão é de quem atendeu, não de quem vendeu (1.74.9):
      a parte da sessão é o que a cliente pagou pelo pacote dividido pelas
      sessões, e sobre ela vale a porcentagem combinada com quem atendeu, a
      mesma do cadastro de Profissionais ou do serviço. Conta quando a sessão
      foi feita e o pacote foi pago. Sessão feita antes da 1.74.9 não muda. */
(function(){
'use strict';
if(window.__bfIntegradaPacotes)return;
window.__bfIntegradaPacotes=true;
const so=window.bfSoIntegrada,I=window.bfIntegrada;
if(!so||!I)return;
const ligado=()=>NV.ativa&&!NV.offline&&!!NV.sb&&!!NV.clinicaId&&!UI.auth&&navigator.onLine!==false;
const daqui=id=>S.tratamentos.find(t=>t.id===id)||bfComTudo(()=>S.tratamentos.find(t=>t.id===id));
/* A lista só vale para o mesmo acesso e as mesmas liberações de quando foi lida. */
const lista=()=>{const p=NV.ativa&&I.soDela()&&S.bfPacotesColegas;return p&&p.escopo===bfEscopoIntegrada()?p.lista:null};
const falta=()=>NV.ativa&&I.soDela()&&!lista();
const daColega=pid=>((lista()||{})[pid]||[]).filter(t=>t.sessoesRealizadas<t.sessoesTotal&&!daqui(t.id)).map(t=>({...t,pacienteId:pid,statusOrig:'Aprovado',pacote:true,bfColega:true}));

/* ---- Leitura ---- */
let lido={k:'',em:0};
async function lerPacotes(agora){
 if(!I.soDela()){delete S.bfPacotesColegas;return}
 if(!ligado())return;
 const est=S,escopo=bfEscopoIntegrada(),k=NV.clinicaId+escopo;
 if(!agora&&lista()&&lido.k===k&&Date.now()-lido.em<60000)return;
 try{const {data,error}=await NV.sb.rpc('bf_integrada_pacotes',{p_clinica:NV.clinicaId});
  if(error||!data||est!==S||!ligado()||k!==NV.clinicaId+bfEscopoIntegrada())return;
  lido={k,em:Date.now()};const novo={escopo,lista:data};
  if(JSON.stringify(novo)===JSON.stringify(S.bfPacotesColegas))return;
  S.bfPacotesColegas=novo;persistirNuvem();if(podeRedesenhar())render();
 }catch(e){console.warn('pacotes da equipe',e)}
}

/* ---- Sessões a devolver ----
   Sem internet, a devolução espera aqui e segue na próxima sincronização. */
let devolvendo=null;
function devolver(){
 if(devolvendo)return devolvendo;
 const fila=()=>S.bfPacotesDevolver||[];if(!ligado()||!fila().length)return Promise.resolve(!fila().length);
 const est=S,cid=NV.clinicaId;
 return devolvendo=(async()=>{
  try{while(fila().length){const x=fila()[0];
    const {error}=await NV.sb.rpc('bf_integrada_pacote_sessao',{p_clinica:cid,p_pacote:x.t,p_agendamento:x.a,p_desfazer:true});
    if(est!==S||cid!==NV.clinicaId)return false;
    /* Sem permissão, a devolução nunca vai passar: não prende as outras. */
    if(error&&error.code!=='42501')return false;
    S.bfPacotesDevolver=fila().filter(y=>y!==x);persistirNuvem()}
   return true;
  }catch(e){return false}finally{devolvendo=null}
 })();
}
const guardarDevolucao=(t,a)=>{(S.bfPacotesDevolver||(S.bfPacotesDevolver=[])).push({t,a})};
so('sincronizar',antes=>async function(){
 const r=await antes.apply(this,arguments);
 if(ligado()){const tinha=(S.bfPacotesDevolver||[]).length;await devolver();await lerPacotes(!!tinha)}
 return r;
});

/* ---- Contar a sessão ---- */
so('pacotesAbertos',antes=>pid=>[...antes(pid),...daColega(pid)]);
const quem=()=>NV.sessao&&NV.sessao.user&&NV.sessao.user.id||'';
let contando=false;
so('executarSessao',antes=>function(id,tid){
 const t=daqui(tid);
 if(t){const n=(t.sessoesRealizadas||0)+1;
  t.bfSessoes=[...(t.bfSessoes||[]).filter(x=>x.ag!==id),{ag:id,n,por:quem(),antes:t.statusOrig||''}];
  const a=S.agendamentos.find(x=>x.id===id);if(a)marcar(a,sessTot(t));return antes(id,tid)}
 return contarNaNuvem(id,tid);
});
async function contarNaNuvem(id,tid){
 const a0=S.agendamentos.find(x=>x.id===id),t=a0&&daColega(a0.pacienteId).find(x=>x.id===tid);if(!a0||!t||contando)return;
 if(!ligado())return toast('Para usar o pacote de uma colega é preciso internet. Conecte e tente de novo.');
 contando=true;const est=S,cid=NV.clinicaId;
 try{
  if(!await devolver())return toast('Não foi possível falar com a nuvem. Tente de novo.');
  const pedir=async()=>{try{return await NV.sb.rpc('bf_integrada_pacote_sessao',{p_clinica:cid,p_pacote:tid,p_agendamento:id})}catch(e){return {error:e}}};
  let r=await pedir();
  /* O atendimento recém-criado ainda não subiu: envia e tenta mais uma vez. */
  if(r.error&&r.error.code==='P0002'&&est===S&&cid===NV.clinicaId){await sincronizar();if(est===S&&cid===NV.clinicaId)r=await pedir()}
  if(est!==S||cid!==NV.clinicaId)return;
  if(r.error||!r.data){
   if(r.error&&r.error.code==='P0001'){toast(r.error.message);await lerPacotes(true);if(S.agendamentos.some(x=>x.id===id))perguntarSessao(id);return}
   if(r.error&&r.error.code==='P0002')return toast('Este atendimento ainda está sendo enviado para a nuvem. Tente de novo em alguns segundos.');
   if(r.error&&r.error.code==='42501')return toast('O seu acesso ainda não está ligado ao seu nome na equipe. Peça a quem administra a clínica.');
   /* Sem resposta não dá para saber se contou. A devolução deixa a conta certa
      antes da próxima tentativa, e não faz nada se não tinha contado. */
   guardarDevolucao(tid,id);persistirNuvem();return toast('Não foi possível contar a sessão agora. Tente de novo.');
  }
  const a=S.agendamentos.find(x=>x.id===id),{n,feitas,total}=r.data;
  if(!a){guardarDevolucao(tid,id);return}
  const naLista=((lista()||{})[a.pacienteId]||[]).find(x=>x.id===tid);if(naLista)naLista.sessoesRealizadas=feitas;
  a.tratamentoId=tid;a.sessaoPacote=n;a.bfPacote={procedimento:t.procedimento,total,de:t.profissional};marcar(a,total);delete a.semPacote;delete a.valor;
  S.evolucoes=S.evolucoes.filter(e=>e.id!=='ses_'+id);
  S.evolucoes.push({id:'ses_'+id,pacienteId:a.pacienteId,data:a.data,profissional:a.profissional||I.eu(),texto:`Sessão ${n}/${total} de ${t.procedimento} realizada.`});
  sincLancAg(a);closeModal();save();render();bfSessaoVoltar(a.id,false);
  toast(n>=total?`Sessão ${n} de ${total} feita. Pacote concluído.`:`Sessão ${n} de ${total} feita. Faltam ${total-n}.`);
 }finally{contando=false}
}
so('estornarSessao',antes=>function(a){
 if(!a||!a.sessaoPacote)return antes(a);
 const tid=a.tratamentoId,t=daqui(tid);
 if(!t&&NV.ativa&&I.soDela()&&tid)guardarDevolucao(tid,a.id);
 antes(a);delete a.bfPacote;delete a.bfComissao;
 if(t&&t.bfSessoes)t.bfSessoes=t.bfSessoes.filter(x=>x.ag!==a.id);
 if(!t&&tid){delete a.tratamentoId;devolver().then(ok=>ok&&lerPacotes(true))}
});

/* ---- Comanda: sessão de pacote não é cobrada de novo ---- */
/* Sem ter conferido os pacotes das colegas, a comanda não cobra sozinha. */
const semConferir=a=>falta()?(a.grupoId?S.agendamentos.filter(x=>x.grupoId===a.grupoId):[a]).filter(g=>!g.sessaoPacote&&!g.semPacote&&!pacoteAtivo(g)):[];
let conferindo=false;
window.bfPacoteConferir=async aid=>{
 if(conferindo)return;conferindo=true;
 try{await lerPacotes(true)}finally{conferindo=false}
 if(!S.agendamentos.some(x=>x.id===aid))return;
 if(falta())return toast('Ainda não foi possível conferir. Veja a internet e tente de novo.');
 closeModal();comandaDoAgendamento(aid);
};
window.bfPacoteAvulso=aid=>{const a=S.agendamentos.find(x=>x.id===aid);if(!a)return;semConferir(a).forEach(g=>{g.semPacote=true;sincLancAg(g)});closeModal();save();comandaDoAgendamento(aid)};
so('comandaDoAgendamento',antes=>function(aid){
 const a=S.agendamentos.find(x=>x.id===aid);
 if(a&&!bfComandaAg(a)&&!soAgenda()&&pode('valores')&&semConferir(a).length)
  return openModal(`<h3>Conferir pacote antes de cobrar</h3><p class="sub">Ainda não foi possível conferir se ${esc(pac(a.pacienteId)?.nome||'a cliente')} tem pacote com uma colega. Se tiver, a sessão já está paga.</p><div class="mact"><button class="btn ghost" onclick="closeModal()">Voltar</button><button class="btn ghost" onclick="bfPacoteAvulso('${a.id}')">Não tem pacote, cobrar</button><button class="btn" onclick="bfPacoteConferir('${a.id}')">Conferir agora</button></div>`);
 return antes(aid);
});

/* ---- O que aparece na tela ---- */
so('perguntarSessao',antes=>function(id){
 const r=antes(id),a=S.agendamentos.find(x=>x.id===id);if(!a)return r;
 const L=daColega(a.pacienteId);
 document.querySelectorAll('#modalRoot input[name=sessPac]').forEach(i=>{const t=L.find(x=>x.id===i.value),s=i.parentElement.querySelector('small');
  if(t&&s)s.insertAdjacentHTML('beforebegin','<small data-bf-colega style="font-weight:400">Pacote vendido por '+esc(t.profissional||'uma colega')+'</small><br>')});
 return r;
});
so('sessTagAg',antes=>a=>{const h=antes(a);return a.bfPacote&&!daqui(a.tratamentoId)?h.replace('/?<','/'+esc(String(a.bfPacote.total))+'<'):h});
so('agSessHTML',antes=>function(a){
 let h=antes(a);
 if(a.sessaoPacote&&a.bfPacote&&!daqui(a.tratamentoId))
  h=h.replace(`<b>Sessão ${a.sessaoPacote}</b>`,`<b>Sessão ${a.sessaoPacote} de ${esc(String(a.bfPacote.total))}</b><br><small style="color:var(--mut)">${esc(a.bfPacote.procedimento)} · pacote vendido por ${esc(a.bfPacote.de||'uma colega')}</small>`);
 const t=!a.sessaoPacote&&stAg(a)!=='Atendido'&&!['Faltou','Desmarcado'].includes(stAg(a))&&pacoteAtivo(a);
 if(t&&t.bfColega)h+=`<div class="row"><span>Pacote da cliente</span><span style="text-align:right"><b>${esc(t.procedimento)}</b><br><small style="color:var(--mut)">Pacote vendido por ${esc(t.profissional||'uma colega')} · feitas ${t.sessoesRealizadas} de ${t.sessoesTotal}</small></span></div>`;
 if(falta()&&!a.sessaoPacote&&!a.semPacote&&!['Faltou','Desmarcado'].includes(stAg(a)))
  h+='<p class="sub" data-bf-falta-pacote style="color:var(--bad);margin:8px 0">Ainda não foi possível conferir se a cliente tem pacote com uma colega. Conecte à internet antes de cobrar.</p>';
 return h;
});
/* O valor do pacote é da colega: aqui aparece só que a sessão já está paga por ele. */
so('agValHTML',antes=>function(a){
 const h=antes(a),t=!a.sessaoPacote&&pacoteAtivo(a);if(!t||!t.bfColega)return h;
 return h.replace(/<b>Valor contratado não informado<\/b>[\s\S]*?<\/div>/,'<b>Pacote vendido por '+esc(t.profissional||'uma colega')+'</b><br>A sessão sai do pacote e não é cobrada de novo.</div>');
});

/* ---- Comissão da sessão: de quem atende ---- */
const {cent,real,soma}=I;
/* Guarda na sessão a porcentagem e a taxa do dia. Mudar o combinado depois
   vale só para as próximas sessões. */
function marcar(o,total){
 if(modeloEquipe()==='espaco'){delete o.bfComissao;return}
 const sv=o.servicoId?{id:o.servicoId}:servPorNome(semParen(o.procedimento),o.profissional);
 o.bfComissao={prof:str(o.profissional),pct:I.pctCadastro({tipo:'servico',refId:sv&&sv.id,profissional:o.profissional}),serv:sv?sv.id:'',total,...(S.config.descontarTaxa?{taxas:{...(S.config.taxas||{})}}:{})};
}
const pctSessao=(m,prof)=>m.pct!=null&&bfMesmoNome(m.prof,prof)?Number(m.pct):I.pctCadastro({tipo:'servico',refId:m.serv,profissional:prof});
/* A cobrança do pacote. Pacote novo já nasce ligado a ela; no antigo, vale o
   único lançamento com o nome do pacote; no contrato, quem administra escolhe. */
function cobrancaDe(tid,t){
 let L=S.lancamentos.filter(l=>l.tratamentoId===tid);
 if(L.length)return {L};if(!t)return null;
 const b=t.bfCobranca;
 if(b){L=S.lancamentos.filter(l=>b.contrato?l.contratoId===b.contrato:l.id===b.lanc);if(L.length)return {L,valor:cent(t.valor)}}
 const nome=x=>norm(x.procedimento),iguais=S.tratamentos.filter(x=>x.pacienteId===t.pacienteId&&nome(x)===nome(t));
 L=S.lancamentos.filter(l=>!l.tratamentoId&&l.pacienteId===t.pacienteId&&['Pacote: ','Protocolo: '].some(k=>norm(l.descricao)===norm(k+t.procedimento)));
 return L.length===1&&iguais.length===1?{L}:null;
}
const ativos=L=>L.filter(l=>stLanc(l)!=='Cancelado');
const pagos=L=>ativos(L).flatMap(l=>{const P=pagosL(l);return P.length?P.map(x=>({dia:x.data||l.vencimento,v:cent(x.valor),forma:x.forma||l.forma})):pagoEf(l)>0?[{dia:l.pagamento||l.vencimento,v:cent(pagoEf(l)),forma:l.forma}]:[]});
/* A parte da sessão n, em centavos. A soma das sessões fecha com o pago: a
   sobra da divisão fica nas últimas. */
const parte=(v,n,T)=>n>T?0:Math.floor(v*n/T)-Math.floor(v*(n-1)/T);
function acumulado(s,ate){
 if(ate<s.data)return {cota:0,taxa:0,com:0};
 const P=pagos(s.cob.L).filter(x=>x.dia<=ate),pago=soma(P.map(x=>x.v)),tx=s.m.taxas||{};
 const cheio=soma(ativos(s.cob.L).map(l=>cent(l.valor))),v=s.cob.valor!=null?(cheio?Math.round(s.cob.valor*pago/cheio):0):pago;
 const cota=parte(v,s.n,s.T),taxa=pago?cota*soma(P.map(x=>x.v*(Number(tx[x.forma])||0)/100))/pago:0;
 return {cota,taxa,com:Math.round((cota-taxa)*(s.pct||0)/100)};
}
function sessoesFeitas(){
 if(modeloEquipe()==='espaco')return [];
 const R=[],por=new Map(S.tratamentos.map(t=>[t.id,t])),cobs=new Map();
 const add=(chave,data,prof,n,m,tid,cliente)=>{if(!str(prof)||!m)return;const t=por.get(tid);
  if(!cobs.has(tid))cobs.set(tid,cobrancaDe(tid,t));
  R.push({chave,data,prof:str(prof),n,m,t,tid,cliente,T:t?sessTot(t):Math.max(1,Number(m.total)||1),cob:cobs.get(tid),pct:pctSessao(m,prof)})};
 S.agendamentos.forEach(a=>{if(a.sessaoPacote&&a.bfComissao&&stAg(a)==='Atendido')add(a.id,a.data,a.profissional,a.sessaoPacote,a.bfComissao,a.tratamentoId,a.pacienteId)});
 S.tratamentos.forEach(t=>(t.bfAvulsas||[]).forEach(x=>add(x.id,x.data,x.prof,x.n,x.m,t.id,t.pacienteId)));
 return R;
}
const linhas0=window.bfComissaoLinhas;
window.bfComissaoLinhas=(de,ate)=>linhas0(de,ate).concat(bfComTudo(()=>sessoesFeitas().filter(s=>s.cob&&s.data<=ate).map(s=>{
 const b=acumulado(s,ate),a=acumulado(s,addDays(de,-1)),v=k=>(b[k]-a[k])/100,nome=s.t?s.t.procedimento:'pacote';
 return {c:{id:'pac_'+s.chave,bfSessao:s.chave,numero:'Pacote',data:s.data,clienteId:s.cliente},g:{id:'pacote'},
  i:{id:s.chave,tipo:'servico',descricao:nome+' (sessão '+s.n+' de '+s.T+')',profissional:s.prof},nome:s.prof,
  bruto:v('cota'),liq:v('cota'),taxa:v('taxa'),base:v('cota')-v('taxa'),pct:s.pct||0,semPct:s.pct===null,cheia:v('com'),f:1};
}).filter(x=>x.bruto||x.cheia||x.semPct)));
/* Sessões que ainda não têm como entrar na conta. */
const semCobranca=(de,ate,nome)=>bfComTudo(()=>sessoesFeitas().filter(s=>!s.cob&&s.data>=de&&s.data<=ate&&(!nome||bfMesmoNome(s.prof,nome))));
window.bfPacoteAvisos=function(de,ate,nome){
 const L=semCobranca(de,ate,nome||(I.soDela()?I.eu():''));if(!L.length)return '';
 const n=L.length+(L.length===1?' sessão de pacote':' sessões de pacote');
 if(I.soDela())return `<div class="note" style="margin:0 0 12px">${n} no período. O valor aparece em Meus repasses, quando a casa fechar o período.</div>`;
 const T=[...new Map(L.map(s=>[s.tid,s])).values()];
 return `<div class="note warn" style="margin:0 0 12px"><b>${n} fora da conta.</b> O sistema não achou a cobrança ${T.length===1?'deste pacote':'destes pacotes'}, então não sabe quanto a cliente pagou.${T.map(s=>`<div class="row" style="align-items:center"><span>${esc((pac(s.cliente)||{}).nome||'')}<br><small>${esc(s.t?s.t.procedimento:'Pacote')} · quem atendeu: ${esc(s.prof)}</small></span>${s.t?`<button class="lnk" onclick="bfPacoteLigar('${esc(s.tid)}')">Escolher a cobrança</button>`:''}</div>`).join('')}</div>`;
};
window.bfPacoteLigar=function(tid){
 const t=daqui(tid);if(!t||I.soDela()||!pode('valores'))return;
 if(!(cent(t.valor)>0))return toast('Este pacote está sem valor. Preencha o valor dele na ficha da cliente e tente de novo.');
 const O=new Map();
 bfComTudo(()=>ativos(S.lancamentos)).filter(l=>l.pacienteId===t.pacienteId&&!l.tratamentoId&&!l.comandaId&&!l.agendamentoId&&!l.origem?.match(/^(aluguel|repasse)$/)).forEach(l=>{
  if(l.contratoId){const c=(S.contratos||[]).find(x=>x.id===l.contratoId);O.set('Contrato '+((c&&c.numero)||l.contratoId),{contrato:l.contratoId})}
  else O.set(str(l.descricao)+' · '+br(l.vencimento)+' · '+money(l.valor),{lanc:l.id})});
 if(!O.size)return toast('Esta cliente não tem cobrança livre para ligar ao pacote. O que foi vendido pela comanda já contou comissão na comanda.');
 formModal('Cobrança do pacote',[{k:'cob',l:'Como a cliente pagou '+t.procedimento+', de '+money(t.valor),type:'select',full:true,opts:[...O.keys()]}],{cob:[...O.keys()][0]},o=>{const b=O.get(o.cob);if(!b)return false;t.bfCobranca=b});
};
so('vComissoes',antes=>function(){
 const h=antes();if(modeloEquipe()==='espaco')return h;
 return h.replace(/Nº Pacote</g,'Pacote<').replace('<div class="card">','<div class="note" style="margin:0 0 12px"><b>Sessão de pacote:</b> a comissão é de quem atendeu. A conta é o valor pago do pacote, dividido pelas sessões, vezes a porcentagem combinada com a profissional.</div>'+bfPacoteAvisos(UI.de,UI.ate)+'<div class="card">');
});
/* Pacote e protocolo novos já nascem ligados à cobrança deles. */
['pacoteForm','protAplicar'].forEach(nome=>so(nome,antes=>function(...args){
 const fm=window.formModal;
 window.formModal=(t,f,d,salvar,...z)=>fm(t,f,d,o=>{
  const tem=new Set(S.tratamentos),lem=new Set(S.lancamentos),x=salvar(o);if(x===false)return false;
  const T=S.tratamentos.filter(y=>!tem.has(y)),L=S.lancamentos.filter(y=>!lem.has(y));
  if(T.length===1)L.forEach(l=>{if(!l.tratamentoId)l.tratamentoId=T[0].id});
  return x},...z);
 try{return antes(...args)}finally{window.formModal=fm}
}));
/* "+ Sessão realizada", sem horário na agenda: pergunta quem atendeu. */
so('addSessao',antes=>function(id){
 const t=S.tratamentos.find(x=>x.id===id);if(!t)return;
 const contar=prof=>{
  const data=todayISO(),sv=servPorNome(semParen(t.procedimento),prof),x={procedimento:t.procedimento,profissional:prof,servicoId:sv?sv.id:''};marcar(x,sessTot(t));
  if(x.bfComissao)(t.bfAvulsas||(t.bfAvulsas=[])).push({id:'av_'+uid(),n:(t.sessoesRealizadas||0)+1,prof,data,m:x.bfComissao});
  const havia=new Set(S.evolucoes);antes(id);
  const e=S.evolucoes.find(y=>!havia.has(y));if(e&&prof&&e.profissional!==prof){e.profissional=prof;save();render()}
 };
 if(I.soDela())return contar(I.eu());
 const P=I.profsAtivos();if(!P.length)return contar(str(t.profissional));
 formModal('Quem atendeu esta sessão?',[{k:'prof',l:'Profissional',type:'select',opts:P,full:true}],{prof:P.find(n=>bfMesmoNome(n,t.profissional))||P[0]},o=>{contar(o.prof)});
});
/* Corrigir para menos o número de sessões feitas tira as últimas sem agenda. */
so('tratForm',antes=>function(id,...z){
 const t=id&&S.tratamentos.find(x=>x.id===id),n=t&&(t.sessoesRealizadas||0),fm=window.formModal;
 if(!t||!(t.bfAvulsas||[]).length)return antes(id,...z);
 window.formModal=(a,b,c,salvar,...w)=>fm(a,b,c,o=>{const x=salvar(o);if(x===false)return false;const d=n-(t.sessoesRealizadas||0);if(d>0)t.bfAvulsas=t.bfAvulsas.slice(0,-d);return x},...w);
 try{return antes(id,...z)}finally{window.formModal=fm}
});
})();
