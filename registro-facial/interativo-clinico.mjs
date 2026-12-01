import {montarInterativo} from './interativo.mjs?v=os006-candidato';
const host=document.getElementById('bf-if-clinico');
let fechar=null;
function limpar(){fechar?.();fechar=null;}
addEventListener('pagehide',limpar);
addEventListener('message',ev=>{
 if(parent===window||ev.source!==parent||ev.origin!==location.origin||ev.data?.canal!=='bf-rf-previa-v1')return;
 if(ev.data.tipo==='encerrar'){limpar();host.replaceChildren();return;}
 const fotos=ev.data.fotos;
 if(ev.data.tipo!=='abrir'||fechar||!Array.isArray(fotos)||![7,11].includes(fotos.length))return;
 fechar=montarInterativo(host,fotos);
});
