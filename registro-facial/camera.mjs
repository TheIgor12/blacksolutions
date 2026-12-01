import {entradaDeAnalise,reducaoFps} from './analise.mjs?v=1.52.1';
import {openDetector} from '/laboratorio-facial/runtime.mjs?v=1.52.1';
import {poses,ordem,rotulo,pose,quadro,instrucaoEnquadramento,guia,estabilidade,MS_FIRME,TAM} from './pose.mjs?v=1.52.1';
import {MAX_FOTO} from './arquivo.mjs?v=1.52.1';
const q=id=>document.getElementById(id),v=q('v'),anel=q('anel'),seta=q('seta'),hold=estabilidade();
const PONTA={esquerda:'\u2190',direita:'\u2192',cima:'\u2191',baixo:'\u2193'};
const LADOS=['esquerda','direita','cima','baixo'];
/* Mostra para onde virar. Sem isto a tela so dizia a frase e ficava vermelha. */
function aponta(lado){
 if(!seta)return;
 LADOS.forEach(x=>seta.classList.toggle(x,x===lado));
 seta.textContent=PONTA[lado]||'';
 seta.hidden=!lado;
}
function pinta(estado){
 anel.classList.toggle('ok',estado==='ok');
 anel.classList.toggle('quase',estado==='quase');
}
/* O disparo manual existe por dois motivos. O primeiro é que a pessoa pode
   simplesmente querer tirar na hora que ela escolher. O segundo é que, sem
   ele, um aparelho que não feche a sequência sozinha deixa a tela presa num
   "mantenha a posição" eterno, sem saída nenhuma. */
let ultimoQuadro=null;
function manualPronto(pronto){
 const b=q('tirar');if(!b)return;
 b.hidden=!ativo;b.disabled=!pronto;
}
const origen=location.origin;
const fps=reducaoFps();let analise;
let stream,detector,n=0,fotos=Array(11),ativo=false,iniciando=false,rod=0,seq,travado=false,ultimo=-1,desde=0,frame=0,framePrevia=0,previewMs=-1,detectorMs=-1,firstGreen=null;
const diz=t=>{if(q('instrucao').textContent!==t)q('instrucao').textContent=t;};
const envia=(tipo,a={})=>parent.postMessage({canal:'bf-registro-facial',tipo,...a},origen);
const cancelarPrevia=()=>{
 if(framePrevia){if(v.cancelVideoFrameCallback)v.cancelVideoFrameCallback(framePrevia);else cancelAnimationFrame(framePrevia);framePrevia=0;}
};
function medirPrevia(k,toque){
 const presented=(t,nativo)=>{
  framePrevia=0;if(k!==rod)return;
  if(v.videoWidth&&v.videoHeight&&(nativo||v.readyState>=2)){previewMs=Math.max(0,Math.round(t-toque));return;}
  agendar();
 };
 const agendar=()=>{framePrevia=v.requestVideoFrameCallback?v.requestVideoFrameCallback(t=>presented(t,true)):requestAnimationFrame(t=>presented(t,false));};
 agendar();
}
const encerra=()=>{ativo=false;iniciando=false;travado=false;rod++;hold.limpar();fps.reset();if(analise)analise.width=analise.height=0;analise=null;cancelarPrevia();stream?.getTracks().forEach(t=>t.stop());stream=null;v.pause();v.srcObject=null;
 try{detector?.close();}catch{}detector=null;
 if(v.cancelVideoFrameCallback&&frame)v.cancelVideoFrameCallback(frame);else cancelAnimationFrame(frame);frame=0;pinta('longe');aponta('');ultimoQuadro=null;manualPronto(false);};
const limpar=()=>{encerra();fotos=Array(11);seq=null;};
const cancelar=()=>{limpar();envia('cancelar');};
q('cancelar').onclick=cancelar;
const suspender=()=>{
 if(!iniciando&&!ativo&&!stream)return;
 limpar();q('previa').hidden=true;q('passo').textContent='';q('abrir').disabled=false;
 diz('A câmera foi fechada. Toque em Abrir câmera para começar de novo.');
};
addEventListener('pagehide',suspender);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspender();});
addEventListener('message',ev=>{if(ev.origin===origen&&ev.source===parent&&ev.data?.canal==='bf-registro-facial'&&ev.data.tipo==='encerrar')cancelar();});
const prox=()=>{q('passo').textContent='Ângulo '+(n+1)+' de 11: '+rotulo(ordem[n])+'.';desde=performance.now();firstGreen=null;};
const captura=(f)=>new Promise(ok=>{
 const c=document.createElement('canvas');c.width=c.height=TAM;
 const ctx=c.getContext('2d',{alpha:false});
 ctx.drawImage(v,f.x,f.y,f.s,f.s,0,0,TAM,TAM);
 c.toBlob(b=>{if(!b||b.size<=MAX_FOTO){c.width=c.height=0;ok(b);}
 else c.toBlob(t=>{c.width=c.height=0;ok(t&&t.size<=MAX_FOTO?t:null);},'image/jpeg',.70);},'image/jpeg',.86);
});
/* Auditoria de 30/11/2026: facingMode exact não tinha queda. Aparelho sem
   câmera rotulada como frontal lançava OverconstrainedError e a tela só dizia
   que não foi possível abrir. Agora tenta exact e, só nesse erro, repete uma
   vez sem exact. Qualquer outro erro sobe direto, sem segunda tentativa. */
const VIDEO_BASE={width:{ideal:1280},height:{ideal:1280},frameRate:{ideal:30}};
async function abrirFrontal(){
 try{
  return await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{exact:'user'},...VIDEO_BASE}});
 }catch(e){
  if(e?.name!=='OverconstrainedError'&&e?.name!=='NotFoundError')throw e;
  return await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',...VIDEO_BASE}});
 }
}
/* Agendar cancela o pedido anterior. Com o disparo manual existe um quadro
   ja pedido no momento do toque: sem cancelar, o laco corria duas vezes em
   paralelo, ou morria sem reagendar quando caia no travado. */
function agenda(){
 if(frame){try{if(v.cancelVideoFrameCallback)v.cancelVideoFrameCallback(frame);else cancelAnimationFrame(frame);}catch(e){}}
 frame=v.requestVideoFrameCallback?v.requestVideoFrameCallback((t,m)=>{frame=0;analisar(t,m.mediaTime);}):requestAnimationFrame(t=>{frame=0;analisar(t,v.currentTime);});
}
async function analisar(t,mediaTime){
 if(!ativo||travado)return;const k=rod;
 if(!v.videoWidth||!v.videoHeight||mediaTime===ultimo){agenda();return;}ultimo=mediaTime;
 try{
  const entrada=entradaDeAnalise(v,fps.medir(t),()=>analise??=document.createElement('canvas'));
  const r=detector.detectForVideo(entrada,t),a=ordem[n],m=r.facialTransformationMatrixes;
  const p=m?.length===1&&(r.faceLandmarks?.length??0)<=1?pose(m[0]):null;
  const f=p&&quadro(r.faceLandmarks?.[0],v.videoWidth,v.videoHeight);
  const enq=instrucaoEnquadramento(f);
  const g=enq?{texto:enq,seta:'',estado:'longe'}:guia(f?p:null,poses[a]);
  const aviso=g.texto;
  if(!aviso&&firstGreen===null)firstGreen=t;
  diz(aviso||'Mantenha a posição.');
  pinta(aviso?g.estado:'ok');
  aponta(aviso?g.seta:'');
  /* Guarda o último quadro aproveitável para o disparo manual: rosto achado
     e enquadramento certo, mesmo que o ângulo ainda não esteja no ponto. */
  ultimoQuadro=(!enq&&f&&p)?{f,p,t}:null;
  manualPronto(!!ultimoQuadro);
  if(!aviso){
   const seg=hold.segurando(t);
   diz(seg>MS_FIRME*4
    ?'O anel está verde. Se a foto não sair, toque em Tirar foto agora.'
    :'Mantenha a posição. '+Math.round(hold.progresso(t)*100)+'%');
  }
  if(hold.atual(!aviso,t)){
   if(await guardar(f,p,t,hold.inicio(),k,0))return;
  }
  agenda();
 }catch{if(k!==rod)return;limpar();diz('A câmera foi fechada porque não foi possível ler a posição. Tente novamente.');q('abrir').disabled=false;}
}
/* Um caminho só para guardar a foto, usado pelo disparo automático e pelo
   manual. As medições gravadas são sempre as medidas de verdade naquele
   quadro: o disparo manual não inventa ângulo, só escolhe a hora. */
async function guardar(f,p,t,inicioVerde,k,manual){
 travado=true;
 const b=await captura(f);
 if(!ativo||k!==rod)return true;
 travado=false;
 hold.limpar();
 if(!b){diz('Não foi possível gerar esta foto. Mantenha a posição.');return false;}
 const a=ordem[n];
 fotos[a]=b;seq[a]={indice:a,primeiroVerdeMs:Math.max(0,Math.round(firstGreen-desde)),verdeEstavelMs:Math.max(0,Math.round((inicioVerde??t)-desde)),disparoMs:Math.max(0,Math.round(t-desde)),
  centroBrutoX:f.centro?Math.round(f.centro.x):-1,centroBrutoY:f.centro?Math.round(f.centro.y):-1,
  larguraFonte:v.videoWidth,alturaFonte:v.videoHeight,centroFinalY:f.centro?Math.round(10000*(f.centro.y-f.y)/f.s):-1,bruto:f.modo==='bruto'?1:0,
  manual,guinada:Math.round(p.yaw*10)/10,inclinacao:Math.round(p.pitch*10)/10,rolagem:Math.round(p.roll*10)/10};
 n++;
 if(n===11){diz('Fotos concluídas.');encerra();envia('capturado',{fotos,medicoes:seq.map(m=>({...m,previewMs,detectorMs}))});fotos=Array(11);seq=null;return true;}
 pinta('longe');aponta('');manualPronto(false);ultimoQuadro=null;prox();
 return false;
}
q('tirar').onclick=async()=>{
 if(!ativo||travado||!ultimoQuadro)return;
 const {f,p,t}=ultimoQuadro;ultimoQuadro=null;manualPronto(false);
 const k=rod;
 if(await guardar(f,p,t,hold.inicio(),k,1))return;
 agenda();
};
q('abrir').onclick=async()=>{
 if(document.hidden||iniciando||ativo)return;
 if(window===parent||!navigator.mediaDevices?.getUserMedia){diz('Abra a câmera a partir do Registro Facial do BlackFlow.');return;}
 iniciando=true;q('abrir').disabled=true;diz('Aguardando permissão da câmera.');
 const k=++rod,toque=performance.now();previewMs=detectorMs=-1;
 try{
  const entrada=await abrirFrontal();
  if(k!==rod){entrada.getTracks().forEach(t=>t.stop());return;}
  stream=entrada;v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');v.srcObject=stream;
  await v.play();if(k!==rod)return;
  q('previa').hidden=false;medirPrevia(k,toque);diz('Preparando a leitura do rosto neste aparelho.');
  const d=await openDetector('VIDEO',{preferirGpu:true});if(k!==rod){d.close();return;}
  detectorMs=Math.max(0,Math.round(performance.now()-toque));iniciando=false;detector=d;n=0;seq=Array(11);fotos=Array(11);ultimo=-1;ativo=true;travado=false;hold.limpar();prox();agenda();
 }catch(e){if(k===rod){encerra();diz(e?.name==='NotAllowedError'?'Autorize a câmera do BlackFlow no navegador para continuar.':'Não foi possível abrir a câmera frontal. Confira a câmera e tente novamente.');q('abrir').disabled=false;}}
};
