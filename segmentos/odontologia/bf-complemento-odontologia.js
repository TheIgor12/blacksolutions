/* BlackFlow Odontologia: funcoes proprias que antes moravam no arquivo de outro segmento. */
(function(){
'use strict';
let provisao='';
async function provisionar(){
 if(!NV.ativa||NV.offline||!NV.sb||!NV.clinicaId||!NV.sessao?.user?.id||NV.papel!=='admin')return;
 const seg=S.config.segmento;if(!['biomedicina','odontologia'].includes(seg))return;
 const chave=NV.clinicaId+'|'+NV.sessao.user.id+'|'+seg;if(provisao===chave)return;provisao=chave;
 try{
  const r=await NV.sb.from('bf_profissionais').select('id,ativo').eq('clinica_id',NV.clinicaId).eq('user_id',NV.sessao.user.id).eq('segmento',seg).limit(1);
  if(r.error||r.data?.length)return;
  const nome=(typeof nomeUsuario==='function'&&nomeUsuario())||S.config.clinica||'Profissional';
  const i=await NV.sb.from('bf_profissionais').insert({clinica_id:NV.clinicaId,user_id:NV.sessao.user.id,segmento:seg,nome:String(nome).slice(0,120),
   conselho:seg==='odontologia'?'CRO':'CRBM',inscricao:'',uf:'',habilitacoes:[],ativo:true});
  if(i.error){provisao='';return}
  render();
 }catch(_){provisao=''}
}
window.bfProvisionarProfissional=provisionar;
const antes=render;render=function(){if(!UI.auth)provisionar();return antes.apply(this,arguments)};
})();
