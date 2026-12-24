/* BlackFlow: Clínica Integrada na nuvem.
   Vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   1. A nuvem só entrega a cada profissional a agenda e o dinheiro dela. O que
      já tinha sido baixado antes desta versão sai do aparelho.
   2. O número da comanda é confirmado pelo servidor, para dois aparelhos não
      usarem o mesmo. Sem internet ele fica provisório.
   3. O cashback da cliente é somado pelo servidor, porque a profissional não
      tem mais as comandas das colegas no aparelho.
   4. Desde a 1.74.5 o prontuário segue a mesma regra: o registro da colega sai
      do aparelho e só volta quando ela libera. */
(function(){
'use strict';
if(window.__bfIntegradaNuvem)return;
window.__bfIntegradaNuvem=true;
const so=window.bfSoIntegrada,mesmo=window.bfMesmoNome,I=window.bfIntegrada;
if(!so||!I)return;
const LISTAS=['lancamentos','comandas','contasPagar','agendamentos','repasses'];
const ligado=()=>NV.ativa&&!NV.offline&&!!NV.sb&&!!NV.clinicaId&&!UI.auth&&navigator.onLine!==false;

/* A mesma regra que o banco aplica. */
function entregue(c,x){
 const pf=perfilAtual();if(!pf)return true;
 if(pf.id==='sem-perfil')return false;
 const quem=I.eu();
 if(bfListasClinicas.includes(c))return !I.soDela()||bfVeClinico(x);
 if(I.soDela()){
  if(!quem)return false;
  if(mesmo(x.profissional,quem)||mesmo(x.bfPor,quem))return true;
  if(c==='comandas')return mesmo(x.abertaPorProf,quem)||(x.itens||[]).some(i=>mesmo(i.profissional,quem));
  return false;
 }
 const ex=pf.extras||{};if(c==='agendamentos')return true;
 if(c==='contasPagar'||c==='repasses')return !!ex.valores&&(pf.telas||[]).some(t=>t==='financeiro'||t==='comissoes');
 return !!ex.valores||!!ex.fichaFin;
}
window.bfEntregue=entregue;
/* Só a cópia deste aparelho. O arquivo continua na nuvem, com quem registrou. */
function esquecerArquivo(id){try{if(FT.urls[id]){URL.revokeObjectURL(FT.urls[id]);delete FT.urls[id]}Promise.resolve(FT.del(id)).catch(()=>{})}catch(e){}}
/* Tira do aparelho o que a pessoa não pode ver. Só sai o que a nuvem já tem
   igual. A marca de envio sai junto, para isso nunca virar uma exclusão. */
window.bfLimparAparelho=function(){
 if(!perfilAtual()||!NV.hashes)return 0;let n=0;
 bfComTudo(()=>[...LISTAS,...bfListasClinicas].forEach(c=>{if(!Array.isArray(S[c]))return;
  S[c]=S[c].filter(x=>{const k=c+':'+x.id,h=NV.hashes[k];
   if(!h||entregue(c,x)||(h!==JSON.stringify(x)&&!bfHashMesmo(h,x))||(NV.conflitos||{})[k])return true;
   delete NV.hashes[k];n++;if(c==='fotos'||c==='documentos')esquecerArquivo(x.id);return false})}));
 return n;
};
const escopo=()=>{const pf=perfilAtual();const quem=I.eu(),lib=I.soDela()&&quem?(S.pacientes||[]).flatMap(p=>(p.bfLiberado||[]).filter(l=>l.para==='todas'||mesmo(l.para,quem)).map(l=>p.id+':'+norm(l.de))).sort():[];
 return JSON.stringify([pf&&pf.id,pf&&pf.extras,quem,...lib])};
const chave=()=>'bf_escopo_'+NV.clinicaId+'_'+(NV.sessao&&NV.sessao.user&&NV.sessao.user.id||'');
window.bfEscopoIntegrada=()=>escopo();
const saldos={};let resumoLido={k:'',em:0};
/* Alertas de alergia das colegas e quantos registros existem, sem o conteúdo. */
async function lerResumo(k){
 /* Quem ainda não tem nome ligado ao acesso também precisa saber da alergia. */
 if(!I.soDela()||!pode('clinico')){delete S.bfResumoClinico;return}
 const e=escopo();if(S.bfResumoClinico&&S.bfResumoClinico.escopo===e&&resumoLido.k===k&&Date.now()-resumoLido.em<60000)return;
 const est=S;
 try{const {data,error}=await rpc('bf_integrada_resumo_clinico',{p_clinica:NV.clinicaId});
  if(error||!data||est!==S||k!==chave()||e!==escopo())return;
  data.escopo=e;
  resumoLido={k,em:Date.now()};if(JSON.stringify(data)===JSON.stringify(S.bfResumoClinico))return;
  S.bfResumoClinico=data;persistirNuvem();if(podeRedesenhar())render();
 }catch(e){console.warn('alertas da equipe',e)}
}
so('sincronizar',antes=>async function(){
 const k=chave();
 try{const a=localStorage.getItem(k),b=escopo();
  /* O perfil mudou: relê a clínica desde o começo, para chegar o que ela
     passou a poder ver. */
  if(NV.clinicaId&&a!==b){if(a!==null||perfilAtual())NV.cursor=0;localStorage.setItem(k,b)}}catch(e){}
 const r=await antes.apply(this,arguments);
 if(!ligado()||!ehSeg('beleza')||k!==chave())return r;
 /* Uma colega acabou de liberar ou de retirar: relê já, sem esperar a próxima vez. */
 try{const b=escopo();if(localStorage.getItem(k)!==b){NV.cursor=0;localStorage.setItem(k,b);await antes.apply(this,arguments);if(!ligado()||k!==chave())return r}}catch(e){}
 if(NV.cursor>0)NV.sincronizadoIntegrada=NV.clinicaId;Object.keys(saldos).forEach(x=>delete saldos[x]);
 if(bfLimparAparelho())persistirNuvem();
 await lerResumo(k);
 for(const c of S.comandas.filter(x=>x.numeroProvisorio))await bfNumerarComanda(c);
 return r;
});
const rpc=(n,a)=>NV.sb.rpc(n,a);
window.bfNumerarComanda=async function(c){
 if(!NV.ativa||!NV.clinicaId)return;
 const cid=NV.clinicaId,est=S;c.numeroProvisorio=true;
 if(!ligado())return;
 try{const {data,error}=await rpc('bf_integrada_comanda_numero',{p_clinica:cid,p_comanda:c.id});
  if(error||!(Number(data)>0)||cid!==NV.clinicaId||est!==S)return;
  const velho=c.numero;c.numero=Number(data);delete c.numeroProvisorio;
  S.lancamentos.forEach(l=>{if(l.comandaId===c.id)l.descricao=str(l.descricao).replace('Comanda nº '+velho+':','Comanda nº '+c.numero+':')});
  save();const h=document.querySelector('#modalRoot h3');if(h&&h.textContent.startsWith('Comanda nº '+velho+' '))comandaModal(c.id);
 }catch(e){console.warn('número da comanda',e)}
};
so('comandaModal',antes=>function(id){
 const r=antes(id),c=S.comandas.find(x=>x.id===id),h=document.querySelector('#modalRoot h3');
 if(c&&c.numeroProvisorio&&h&&h.textContent.startsWith('Comanda nº'))h.insertAdjacentHTML('afterend','<p class="sub" id="bfProvisorio">Número provisório. Ele será confirmado quando a internet voltar.</p>');
 if(c&&c.status==='Aberta'&&I.soDela()&&ligado()&&saldos[c.clienteId]===undefined)
  rpc('bf_integrada_cashback',{p_clinica:NV.clinicaId,p_cliente:c.clienteId}).then(({data,error})=>{if(error)return;saldos[c.clienteId]=r2(Number(data)||0);
   if(saldos[c.clienteId]>0&&document.querySelector('#cmdForma')&&S.comandas.includes(c))comandaModal(id)}).catch(()=>{});
 return r;
});
so('cashbackSaldo',antes=>cid=>I.soDela()&&NV.ativa?(saldos[cid]||0):antes(cid));
/* Cada profissional abre a própria comanda e não cai na da colega. */
so('abrirComandaPara',antes=>function(cid){
 if(!I.soDela()||!I.eu())return antes(cid);
 const tudo=S.comandas,minhas=tudo.filter(c=>entregue('comandas',c)&&(mesmo(c.abertaPorProf,I.eu())||(c.itens||[]).every(i=>mesmo(i.profissional,I.eu()))));
 S.comandas=minhas;let c;try{c=antes(cid)}finally{S.comandas=tudo}
 if(!tudo.includes(c)){c.numero=Math.max(0,...tudo.map(x=>Number(x.numero)||0))+1;tudo.push(c)}
 return c;
});
/* Preço faltando ao abrir a comanda pelo atendimento. */
so('comandaDoAgendamento',antes=>function(aid){
 const ja=new Set(S.comandas.flatMap(c=>(c.itens||[]).map(i=>i.id))),r=antes(aid),a=S.agendamentos.find(x=>x.id===aid),c=a&&bfComandaAg(a);if(!c)return r;
 const novos=(c.itens||[]).filter(i=>!ja.has(i.id)),g=(c.agendamentos||[]).slice(-novos.length).map(id=>S.agendamentos.find(x=>x.id===id));
 const sem=novos.filter((i,k)=>!(i.valor>0)&&g[k]&&!g[k].sessaoPacote);
 if(sem.length)toast('Sem preço cadastrado para '+sem.map(i=>i.descricao).join(', ')+'. Digite o valor na comanda.');
 return r;
});
/* Quem faz cada serviço, para a página de agendamento online. */
window.bfPublicarQuem=function(pub,serv,profs){
 if(!ehSeg('beleza'))return pub;
 const nomes=profs.map(p=>p.nome),porNome=new Map();
 serv.forEach(s=>{const k=norm(s.nome);if(!porNome.has(k))porNome.set(k,[]);porNome.get(k).push(s)});
 pub.quem={};pub.servicos=[];
 porNome.forEach(L=>{
  const casa=L.find(s=>!str(s.profissional)),base=casa||L[0],nome=base.nome;
  const donas=nomes.filter(n=>casa||L.some(s=>mesmo(s.profissional,n)));
  if(nomes.length&&!donas.length)return;
  pub.quem[nome]=donas;pub.servicos.push({nome,duracao:+base.duracao||30,preco:pub.mostrarPreco?(+base.preco||0):0});
  L.filter(s=>str(s.profissional)).forEach(s=>{const p=profs.find(x=>mesmo(x.nome,s.profissional));if(!p)return;
   const e={duracao:+s.duracao||30};if(pub.mostrarPreco&&+s.preco>0)e.preco=+s.preco;
   (pub.ajustes[p.nome]||(pub.ajustes[p.nome]={}))[nome]=e});
 });
 pub.combos=(pub.combos||[]).filter(c=>c.itens.every(i=>pub.servicos.some(s=>norm(s.nome)===norm(i.servico))));
 pub.combos.forEach(c=>c.itens.forEach(i=>{i.servico=pub.servicos.find(s=>norm(s.nome)===norm(i.servico)).nome}));
 return pub;
};
})();
