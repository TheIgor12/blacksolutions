/* BlackFlow: pacote vendido por uma colega, na Clínica Integrada.
   Vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   O pacote da colega não chega a este aparelho, porque segue a regra do
   prontuário. Sem saber dele, o sistema cobrava a sessão de novo.
   1. A nuvem conta só o necessário: serviço, quem vendeu e quantas sessões
      faltam. O valor pago e o prontuário continuam com a colega.
   2. A sessão é contada na nuvem, uma única vez por atendimento.
   3. Na comanda, a sessão de pacote entra com valor zero. */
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
  t.bfSessoes=[...(t.bfSessoes||[]).filter(x=>x.ag!==id),{ag:id,n,por:quem(),antes:t.statusOrig||''}];return antes(id,tid)}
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
  a.tratamentoId=tid;a.sessaoPacote=n;a.bfPacote={procedimento:t.procedimento,total,de:t.profissional};delete a.semPacote;delete a.valor;
  S.evolucoes=S.evolucoes.filter(e=>e.id!=='ses_'+id);
  S.evolucoes.push({id:'ses_'+id,pacienteId:a.pacienteId,data:a.data,profissional:a.profissional||I.eu(),texto:`Sessão ${n}/${total} de ${t.procedimento} realizada.`});
  sincLancAg(a);closeModal();save();render();
  toast(n>=total?`Sessão ${n} de ${total} feita. Pacote concluído.`:`Sessão ${n} de ${total} feita. Faltam ${total-n}.`);
 }finally{contando=false}
}
so('estornarSessao',antes=>function(a){
 if(!a||!a.sessaoPacote)return antes(a);
 const tid=a.tratamentoId,t=daqui(tid);
 if(!t&&NV.ativa&&I.soDela()&&tid)guardarDevolucao(tid,a.id);
 antes(a);delete a.bfPacote;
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
 const a=S.agendamentos.find(x=>x.id===aid);if(!a||bfComandaAg(a))return antes(aid);
 const grupo=a.grupoId?S.agendamentos.filter(x=>x.grupoId===a.grupoId):[a];
 const duvida=grupo.find(g=>!g.sessaoPacote&&!g.semPacote&&pacoteAtivo(g));
 if(duvida&&!soAgenda()&&pode('valores')){UI.sessAnt=UI.sessAnt||{};UI.sessAnt[duvida.id]=stAg(duvida);perguntarSessao(duvida.id);return toast('Antes da comanda, diga se este atendimento é uma sessão do pacote.')}
 if(!soAgenda()&&pode('valores')&&semConferir(a).length)
  return openModal(`<h3>Conferir pacote antes de cobrar</h3><p class="sub">Ainda não foi possível conferir se ${esc(pac(a.pacienteId)?.nome||'a cliente')} tem pacote com uma colega. Se tiver, a sessão já está paga.</p><div class="mact"><button class="btn ghost" onclick="closeModal()">Voltar</button><button class="btn ghost" onclick="bfPacoteAvulso('${a.id}')">Não tem pacote, cobrar</button><button class="btn" onclick="bfPacoteConferir('${a.id}')">Conferir agora</button></div>`);
 const sess=grupo.filter(g=>g.sessaoPacote);if(!sess.length)return antes(aid);
 const valores=sess.map(g=>g.valor),ja=new Set(S.comandas.flatMap(c=>(c.agendamentos||[])));sess.forEach(g=>{g.valor=0});
 try{return antes(aid)}finally{
  sess.forEach((g,k)=>{if(valores[k]===undefined)delete g.valor;else g.valor=valores[k]});
  const c=bfComandaAg(a);if(c){
   const novos=(c.agendamentos||[]).filter(x=>!ja.has(x)),itens=c.itens.slice(-novos.length);
   novos.forEach((x,k)=>{const g=sess.find(y=>y.id===x);if(g&&itens[k])itens[k].descricao+=' (sessão '+g.sessaoPacote+' do pacote)'});
   save();comandaModal(c.id)}
 }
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
})();
