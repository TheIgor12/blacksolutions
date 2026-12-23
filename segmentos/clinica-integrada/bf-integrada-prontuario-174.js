/* BlackFlow: prontuário por profissional na Clínica Integrada.
   Vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   Cada profissional vê os próprios registros clínicos. Os registros da colega
   só aparecem depois que ela libera, cliente por cliente. Alergias e alertas
   da anamnese continuam aparecendo para todas, por segurança da cliente.
   Registro antigo sem autora conhecida continua visível: não dá para
   adivinhar de quem ele é. Quem administra continua vendo tudo.
   Desde a 1.74.5 o banco aplica a mesma regra: o registro da colega nem chega
   ao aparelho. Os alertas e a contagem vêm prontos em S.bfResumoClinico. */
(function(){
'use strict';
if(window.__bfIntegradaProntuario)return;
window.__bfIntegradaProntuario=true;
const so=window.bfSoIntegrada,mesmo=window.bfMesmoNome,I=window.bfIntegrada;
if(!so||!I)return;
const CLINICAS=['evolucoes','anamneses','documentos','avaliacoes','fotos','termos','fichas','pesMapas','receitasDocs','bioExames','bioMetricas','bioAvaliacoes','bioReceitas','bioAplicacoes','orcamentos','contratos','tratamentos'];
const DINHEIRO=['lancamentos','comandas','contasPagar','agendamentos'];
window.bfListasClinicas=CLINICAS;
const TODAS='todas';
const resumo=()=>I.soDela()&&S.bfResumoClinico||{};
/* Os alertas das colegas ainda não foram lidos da nuvem neste aparelho, ou
   foram lidos antes de uma liberação mudar. */
const faltaResumo=()=>NV.ativa&&I.soDela()&&!!I.eu()&&(!S.bfResumoClinico||(!!window.bfEscopoIntegrada&&S.bfResumoClinico.escopo!==bfEscopoIntegrada()));
const autora=x=>str(x&&x.bfAutor)||str(x&&x.profissional);
const liberou=(pid,de,para)=>((pac(pid)||{}).bfLiberado||[]).some(l=>mesmo(l.de,de)&&(l.para===TODAS||mesmo(l.para,para)));
window.bfVeClinico=function(x){
 const de=autora(x),quem=I.eu();
 return !de||(!!quem&&(mesmo(de,quem)||mesmo(x.bfPor,quem)||liberou(x.pacienteId,de,quem)));
};
/* Marca quem criou o registro. Só o que nasceu neste aparelho e ainda não foi
   para a nuvem recebe a marca, para nunca assinar o registro de outra pessoa. */
function carimbar(){
 const quem=I.soDela()?I.eu():'';if(!quem)return;
 const novo=(c,x)=>!NV.hashes||NV.hashes[c+':'+x.id]===undefined;
 bfComTudo(()=>{
  CLINICAS.forEach(c=>(S[c]||[]).forEach(x=>{if(!x||!novo(c,x))return;
   /* Quem registrou em nome de outra pessoa continua vendo o que escreveu. */
   if(!autora(x))x.bfAutor=quem;else if(!x.bfPor&&!mesmo(autora(x),quem))x.bfPor=quem}));
  /* Lançamento criado por ela em nome de outra pessoa continua acessível a ela
     até a nuvem confirmar que recebeu. */
  DINHEIRO.forEach(c=>(S[c]||[]).forEach(x=>{if(!x||x.bfPor||mesmo(x.profissional,quem))return;
   if(novo(c,x)||NV.hashes[c+':'+x.id]!==JSON.stringify(x))x.bfPor=quem}));
 });
}
so('save',antes=>function(){try{carimbar()}catch(e){console.warn('autoria',e)}return antes.apply(this,arguments)});

['vAnamnese','vExames','vFotoRapida','bfDocsView','pPront','pEvo','pAna','pFotos','pAvaliacao','pTermos','pFicha','pExames','pDocs','anaRapida','resumoAnamnese','prontEventos','fotoComparar'].forEach(n=>{
 if(typeof window[n]==='function')so(n,antes=>(...a)=>bfComVisao(()=>antes(...a)));
});
/* Alergia e alerta valem para todas, venha de quem vier. */
so('anaAlertas',()=>pid=>bfComTudo(()=>{
 const vistos=new Set(),R=[],por=x=>{if(!R.some(y=>y.q===x.q&&y.det===x.det))R.push(x)};
 S.anamneses.filter(a=>a.pacienteId===pid).sort(bfAnamOrdem).forEach(a=>{
  /* De cada profissional vale só a anamnese mais recente. */
  const k=norm(autora(a));if(vistos.has(k))return;vistos.add(k);
  (a.respostas||[]).filter(anaEhAlerta).forEach(r=>por({q:r.q,a:r.a,det:str(r.det2||r.obs)}))});
 ((resumo().alertas||{})[pid]||[]).forEach(x=>por({q:str(x.q),a:str(x.a),det:str(x.det)}));
 return R;
}));
so('anaFaixa',antes=>function(pid,compacto){
 const h=antes(pid,compacto);
 return faltaResumo()&&pode('clinico')?h+'<p class="sub" data-bf-falta-alerta style="color:var(--bad);margin:0 0 12px">Os alertas registrados pelas colegas ainda não chegaram a este aparelho. Conecte à internet e pergunte à cliente sobre alergias.</p>':h;
});
so('pPront',antes=>function(p){
 const h=antes(p);if(!I.soDela()||!I.eu())return h;
 const quem=I.eu(),L=(p.bfLiberado||[]).filter(l=>mesmo(l.de,quem));
 const fora=bfComTudo(()=>CLINICAS.reduce((n,c)=>n+(S[c]||[]).filter(x=>x.pacienteId===p.id&&!bfVeClinico(x)).length,0))+(Number((resumo().fora||{})[p.id])||0);
 const op=[[TODAS,'Todas as profissionais'],...I.profsAtivos().filter(n=>!mesmo(n,quem)).map(n=>[n,n])];
 return `<div class="card" id="bfLiberar" style="margin-bottom:14px"><h2>Quem vê os meus registros desta cliente</h2>
 <p class="sub">Só você vê o que registrou. Se outra profissional também cuida dela, libere aqui. Alergias e alertas já aparecem para todas.</p>
 ${L.map(l=>`<div class="row"><span>${esc(l.para===TODAS?'Todas as profissionais':l.para)}</span><button class="lnk" onclick="bfLiberarTirar('${esc(p.id)}',this.dataset.p)" data-p="${esc(l.para)}">Retirar</button></div>`).join('')}
 <div class="fgrid" style="margin-top:8px"><label>Liberar para<select id="bfLibQuem">${optList(op,TODAS)}</select></label><div class="mact" style="justify-content:flex-start;align-self:end;margin:0"><button class="btn sm" onclick="bfLiberarPor('${esc(p.id)}')">Liberar</button></div></div>
 ${fora?`<p class="sub" style="margin-top:8px">Existem registros de outras profissionais que não aparecem para você. Se precisar deles, peça a liberação a quem atendeu.</p>`:''}</div>`+h;
});
window.bfLiberarPor=function(pid){
 const p=pac(pid),para=$('#bfLibQuem').value,quem=I.eu();if(!p||!quem||!I.soDela())return;
 if(!(p.bfLiberado||[]).some(l=>mesmo(l.de,quem)&&l.para===para))(p.bfLiberado||(p.bfLiberado=[])).push({de:quem,para,em:new Date().toISOString()});
 save();render();toast('Registros liberados');
};
window.bfLiberarTirar=function(pid,para){
 const p=pac(pid),quem=I.eu();if(!p||!quem)return;
 p.bfLiberado=(p.bfLiberado||[]).filter(l=>!(mesmo(l.de,quem)&&l.para===para));save();render();toast('Liberação retirada');
};
})();
