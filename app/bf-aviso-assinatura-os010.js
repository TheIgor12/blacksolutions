/* OS010: pop-up interno; registra ação no pop-up; nunca inicia cobrança. */
(() => {
 'use strict';
 if(window.bfAvisoAssinaturaVerificar)return;
 let escopo=null, consulta=0, vistoNaSessao='', atual=null, dialogo=null, pedindo=false;
 const sessao=()=>typeof assinanteAcesso==='function'&&assinanteAcesso()
  ? String(NV.clinicaId)+'|'+String(NV.sessao.user.id) : null;
 function fechar(){if(dialogo){dialogo.close();dialogo.remove();dialogo=null}}
 const dias=n=>n===1?'1 dia':n+' dias';
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
 const valido=d=>d&&uuid(d.id)&&Number.isInteger(d.dias)&&d.dias>=1&&d.dias<=90;
 function elemento(tag,txt){let e=document.createElement(tag);e.textContent=txt;return e}
 function mostrar(d,k){
  if(k!==sessao()||dialogo||document.querySelector('#modalRoot .modalw,#modalRoot2 .modalw,dialog[open]'))return false;
  const box=elemento('dialog','');
  if(typeof box.showModal!=='function')return false;
  box.id='bf-aviso-assinatura-os010';
  box.setAttribute('aria-labelledby','bf-aviso-assinatura-titulo');
  box.style.cssText='box-sizing:border-box;width:min(34rem,calc(100% - 2rem));max-height:85vh;overflow:auto;padding:1.5rem;border-radius:1rem;color:var(--ink,#201c37);background:var(--card,#fff);border:1px solid #c8c1dd;box-shadow:0 12px 48px #12082b66';
  const titulo=elemento('h2','Mensalidade em atraso');titulo.id='bf-aviso-assinatura-titulo';
  const detalhe=elemento('p','Fechar ou confirmar este aviso registra a leitura. A partir daí, sua clínica terá '+dias(d.dias)+' para regularizar. Confirmar não faz nenhum pagamento.');
  const erro=elemento('p','');erro.setAttribute('role','status');
  const depois=elemento('button','Fechar'), confirmar=elemento('button','Confirmar leitura');
  depois.type=confirmar.type='button';depois.className='btn ghost';confirmar.className='btn';
  const acoes=elemento('div','');acoes.style.cssText='display:flex;gap:.75rem;flex-wrap:wrap;justify-content:flex-end;margin-top:1rem';
  let lido=false;
  async function registrar(acao){
   if(k!==sessao()||dialogo!==box||confirmar.disabled)return;
   confirmar.disabled=depois.disabled=true;erro.textContent='Confirmando leitura…';
   try{
    const {data,error}=await NV.sb.rpc('bs_os010_popup_meu',{p_clinica:NV.clinicaId,p_confirmar:d.id,p_acao:acao});
    if(k!==sessao()||dialogo!==box)return;
    if(error||!valido(data)||data.id!==d.id||!data.lido_em||!Number.isFinite(Date.parse(data.regularizar_ate)))throw Error();
    lido=true;atual=null;
    if(acao==='fechou'){fechar();return}
    const ate=new Date(data.regularizar_ate).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
    detalhe.textContent='Leitura confirmada. Prazo para regularizar: '+ate+' (Brasília).';
    erro.textContent='';
    const abrir=elemento('button','Abrir Assinante');abrir.type='button';abrir.className='btn';
    abrir.addEventListener('click',()=>{if(k!==sessao())return;fechar();abrirAssinatura()});
    const fecharConfirmado=elemento('button','Fechar');fecharConfirmado.type='button';fecharConfirmado.className='btn ghost';
    fecharConfirmado.addEventListener('click',fechar);
    acoes.replaceChildren(fecharConfirmado,abrir);abrir.focus();
   }catch(_){if(k!==sessao()||dialogo!==box)return;erro.textContent='Não foi possível verificar o registro da leitura. Tente fechar ou confirmar novamente.';confirmar.disabled=depois.disabled=false}
  }
  depois.addEventListener('click',()=>registrar('fechou'));
  confirmar.addEventListener('click',()=>registrar('confirmou'));
  box.addEventListener('cancel',e=>{e.preventDefault();if(lido)fechar();else registrar('fechou')});
  acoes.append(depois,confirmar);box.append(titulo,detalhe,erro,acoes);
  document.body.append(box);dialogo=box;box.showModal();depois.focus();return true;
 }
 function limpar(){fechar();escopo=null;consulta=0;vistoNaSessao='';atual=null;pedindo=false}
 window.addEventListener('bf-clinica-sessao-encerrada',limpar);
 window.bfAvisoAssinaturaVerificar=()=>{
  const k=sessao();
  if(k!==escopo){limpar();escopo=k}
  if(!k)return;
  if(atual&&atual.id!==vistoNaSessao&&mostrar(atual,k))vistoNaSessao=atual.id;
  if(pedindo||Date.now()-consulta<60000)return;
  consulta=Date.now();pedindo=true;
  const atualizador=consulta;
  Promise.resolve().then(()=>k===sessao()?NV.sb.rpc('bs_os010_popup_meu',{p_clinica:NV.clinicaId}):null)
   .then(r=>{
    if(!r||k!==sessao()||k!==escopo||consulta!==atualizador||r.error)return;
    atual=valido(r.data)&&!r.data.lido_em?r.data:null;
    if(!atual)fechar();else if(atual.id!==vistoNaSessao&&mostrar(atual,k))vistoNaSessao=atual.id;
   }).catch(()=>{}).finally(()=>{if(k===escopo&&consulta===atualizador)pedindo=false});
 };
})();
