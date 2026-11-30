import {poses} from './pose.mjs?v=1.51.0';
// Diagnóstico apenas na homologação. O CSV não leva paciente, operador,
// clínica, horário absoluto, foto, token ou identificador de prontuário.
const cols=['indice','primeiroVerdeMs','verdeEstavelMs','disparoMs','previewMs','detectorMs','centroBrutoX','centroBrutoY','larguraFonte','alturaFonte','centroFinalY','bruto','guinada','inclinacao','rolagem'];
export const orientacaoDeTela=()=>(innerWidth>innerHeight?'horizontal':'vertical');
export function validarMedicoes(a){
 if(!Array.isArray(a)||a.length!==11)return null;
 const o=[];
 for(let i=0;i<11;i++){
  const x=a[i];
  if(!x||x.indice!==i||cols.some(k=>!Number.isFinite(x[k])||(['guinada','inclinacao','rolagem'].includes(k)?Math.abs(x[k])>180:!Number.isInteger(x[k]))))return null;
  if(x.primeiroVerdeMs<0||x.verdeEstavelMs<x.primeiroVerdeMs||x.disparoMs<x.verdeEstavelMs||x.previewMs< -1||x.detectorMs<0||x.larguraFonte<1||x.alturaFonte<1||![0,1].includes(x.bruto)|| (x.bruto===1 ? [x.centroBrutoX,x.centroBrutoY,x.centroFinalY].some(n=>n!==-1) : x.centroBrutoX<0||x.centroBrutoX>x.larguraFonte||x.centroBrutoY<0||x.centroBrutoY>x.alturaFonte||x.centroFinalY<0||x.centroFinalY>10000))return null;
  o.push(Object.fromEntries(cols.map(k=>[k,x[k]])));
 }
 return o;
}
export function tipoDeAparelho(ua){
 if(!/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)&&/iPhone.+Safari\//.test(ua))return 'iPhone Safari';
 if(/Android.+Chrome\//.test(ua)&&!/SamsungBrowser|EdgA|OPR|Vivaldi|; wv\)/.test(ua))return 'Android Chrome';
 return 'Outro navegador';
}
export function csv(a,{versao,arquivoSha,manifesto,aparelho,orientacao}){
 const rows=validarMedicoes(a);
 if(!rows||!/^\d+(\.\d+){2}$/.test(versao)||!/^[0-9a-f]{64}$/.test(arquivoSha)||!/^[0-9a-f]{64}$/.test(manifesto)||
 !['iPhone Safari','Android Chrome','Outro navegador'].includes(aparelho)||!['horizontal','vertical'].includes(orientacao))throw Error('Medições inválidas.');
 return '\uFEFF'+[
  'versao;sha256_camera;manifesto_sha256;perfil_navegador;orientacao;guinada_alvo_graus;inclinacao_alvo_graus;primeiro_verde_ms;inicio_verde_estavel_ms;disparo_ms;toque_ate_previa_ms;toque_ate_detector_ms;centro_x_bruto_px;centro_y_bruto_px;largura_fonte_px;altura_fonte_px;centro_final_y_x10000;bruto;guinada_graus;inclinacao_graus;rolagem_graus',
  ...rows.map(x=>[versao,arquivoSha,manifesto,aparelho,orientacao,poses[x.indice].yaw,poses[x.indice].pitch,...cols.slice(1).map(k=>x[k])].join(';')),
 ].join('\r\n')+'\r\n';
}
