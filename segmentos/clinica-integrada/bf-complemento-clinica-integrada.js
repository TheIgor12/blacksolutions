/* BlackFlow Clínica Integrada: funcoes proprias que antes moravam no arquivo de outro segmento. */
(function(){
'use strict';
const cid=()=>NV.clinicaId,person=id=>(S.pacientes||[]).find(p=>String(p.id)===String(id)),fail=e=>toast('Não foi possível concluir: '+String(e&&e.message||e).slice(0,190));
window.bfNfseWhatsApp=async notaId=>{
 try{
  if(!NV.sb||!cid())throw Error('Entre na clínica.');
  const r=await NV.sb.from('bf_fiscal_notas').select('id,clinica_id,paciente_ref,tomador_nome,status,chave_acesso,numero_nfse').eq('id',notaId).eq('clinica_id',cid()).single();
  if(r.error)throw r.error;const n=r.data;
  if(n.status!=='autorizada'||!n.chave_acesso||!n.numero_nfse)throw Error('Nota ainda não autorizada. Rascunhos não podem ser enviados como NFS-e.');
  const p=person(n.paciente_ref);if(!p?.celular)throw Error('Cadastre o WhatsApp do tomador na ficha.');
  const url='https://www.nfse.gov.br/consultapublica/?chave='+encodeURIComponent(n.chave_acesso)+'&tpc=1';
  const msg='Olá, '+(n.tomador_nome||p.nome)+'. Sua NFS-e nº '+n.numero_nfse+' está disponível para consulta: '+url+'\nChave: '+n.chave_acesso;
  window.open(waLink(p.celular,msg),'_blank','noopener,noreferrer');
 }catch(e){fail(e)}
};
})();
