import {ordem,total,QUEIXO_CIMA} from './plano-ensaio.mjs?v=os006-candidato-sete';
import {criarEstabilidade,avisoDaPose} from './estabilidade.mjs?v=os006-candidato-sete';
import {entradaDeAnalise} from './analise.mjs?v=os006-candidato-sete';
import {openDetector} from '/laboratorio-facial/runtime.mjs?v=os006-candidato-sete';
import {poses,rotulo,pose,quadro,instrucaoEnquadramento,guia,orientacaoDaPose,FRENTE,TAM} from './pose.mjs?v=os006-candidato-sete';
import {MAX_FOTO} from './arquivo.mjs?v=os006-candidato-sete';
const q=id=>document.getElementById(id),v=q('v'),anel=q('anel'),seta=q('seta');
const PONTA={esquerda:'\u2190',direita:'\u2192',cima:'\u2191',baixo:'\u2193','giro-horario':'↻','giro-anti':'↺'};
const LADOS=Object.keys(PONTA);
/* Mostra para onde virar. Sem isto a tela so dizia a frase e ficava vermelha. */
function aponta(lado){
 if(!seta)return;
 LADOS.forEach(x=>seta.classList.toggle(x,x===lado));
 seta.textContent=PONTA[lado]||'';
 seta.hidden=!lado;
}
function pinta(estado){
 anel.classList.toggle('ok',estado==='ok');

}
/* Quem tira a foto é a pessoa. O disparo automático foi removido: ele falhou
   em celular lento contando quadros, passou a depender de rosto imóvel
   contando tempo, e exigia um portão de enquadramento rígido que prendia a
   tela no vermelho. A regra agora é vermelho, verde, e o dedo de quem está
   atendendo. */
let ultimoQuadro=null,fonte,fonteCtx;
function manualPronto(pronto){
 const b=q('tirar');if(!b)return;
 b.hidden=!ativo;b.disabled=!pronto;trocar.disabled=iniciando||travado;
}
const origen=location.origin;
let analise;
let modo='user',ladoReal='user';
const trocar=q('trocar'),abrir=q('abrir'),lado=q('lado-camera');
const nomeCamera=m=>m==='environment'?'traseira':'frontal';
const outro=m=>m==='user'?'environment':'user';
const setaNaTela=s=>ladoReal==='environment'&&['esquerda','direita'].includes(s)?(s==='esquerda'?'direita':'esquerda'):s;
const INTERVALO_ANALISE=100;
let ultimaAnalise=-Infinity;
let stream,detector,n=0,fotos=Array(total),ativo=false,iniciando=false,rod=0,seq,travado=false,desde=0,frame=0,framePrevia=0,previewMs=-1,detectorMs=-1,estabilidade=criarEstabilidade();
const diz=t=>{if(q('instrucao').textContent!==t)q('instrucao').textContent=t;};
function saldo(texto='',estado=''){
 const p=q('saldo-fotos');p.textContent=texto;p.dataset.estado=estado;p.hidden=!texto;
}
function guiaGiro(alvo){
 const g=q('guia-giro');g.hidden=!alvo||alvo.pitch!==0||alvo.yaw===0;
 for(const ponto of g.children)ponto.classList.toggle('alvo',!g.hidden&&Number(ponto.dataset.yaw)===alvo.yaw);
}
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
const encerra=()=>{ativo=false;iniciando=false;travado=false;rod++;ultimaAnalise=-Infinity;if(fonte)fonte.width=fonte.height=0;fonte=fonteCtx=null;if(analise)analise.width=analise.height=0;analise=null;cancelarPrevia();stream?.getTracks().forEach(t=>t.stop());stream=null;v.pause();v.srcObject=null;
 try{detector?.close();}catch{}detector=null;
 if(frame)cancelAnimationFrame(frame);frame=0;pinta('longe');aponta('');ultimoQuadro=null;manualPronto(false);};
const limpar=()=>{encerra();n=0;fotos=Array(total);seq=null;trocar.hidden=lado.hidden=true;};
const cancelar=()=>{limpar();envia('cancelar');};
q('cancelar').onclick=cancelar;
const suspender=()=>{
 if(!iniciando&&!ativo&&!stream&&!seq)return;
 limpar();saldo();guiaGiro(null);q('previa').hidden=true;q('passo').textContent='';q('orientacao').textContent='';q('orientacao').hidden=true;q('abrir').disabled=false;
 diz('A câmera foi fechada. Toque em Abrir câmera para começar de novo.');
};
addEventListener('pagehide',suspender);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspender();});
addEventListener('message',ev=>{if(ev.origin===origen&&ev.source===parent&&ev.data?.canal==='bf-registro-facial'&&ev.data.tipo==='encerrar')cancelar();});
const prox=()=>{
 const a=ordem[n],poseAlvo=poses[a],alvo=orientacaoDaPose(poseAlvo);
 const anterior=n?poses[ordem[n-1]]:null;
 const mesmoLado=poseAlvo.yaw&&anterior?.yaw&&Math.sign(poseAlvo.yaw)===Math.sign(anterior.yaw);
 q('passo').textContent='Ângulo '+(n+1)+' de '+total+': '+rotulo(a)+'.';
 q('orientacao').textContent=a===QUEIXO_CIMA?'Levante só um pouco o queixo. Mantenha o rosto de frente.':mesmoLado
  ?'Continue virando para a sua '+(poseAlvo.yaw<0?'esquerda':'direita')+' até '+Math.abs(poseAlvo.yaw)+'°.'
  :alvo.texto;
 q('orientacao').hidden=false;
 guiaGiro(poseAlvo);
 saldo(n?'Foto '+n+' de '+total+' salva. Siga o próximo alvo.':'0 de '+total+' fotos salvas.',n?'salva':'');
 pinta('longe');aponta(setaNaTela(alvo.seta));manualPronto(false);ultimoQuadro=null;
 diz(a===QUEIXO_CIMA?'Capture quando estiver na posição. Sem medição de ângulo.':a===FRENTE?'Aguardando o rosto de frente.':'Aguardando a posição indicada.');
 desde=performance.now();estabilidade=criarEstabilidade();ultimaAnalise=-Infinity;
};
// A fila só avança quando há um JPEG válido, sem ficar presa se o canvas não responder.
const captura=(origem,f)=>new Promise(ok=>{
 const c=document.createElement('canvas');c.width=c.height=TAM;
 let terminou=false;
 const fim=b=>{if(terminou)return;terminou=true;clearTimeout(prazo);c.width=c.height=0;ok(b);};
 const prazo=setTimeout(()=>fim(null),2500);
 const valido=b=>b?.type==='image/jpeg'&&b.size>0&&b.size<=MAX_FOTO;
 try{
  const ctx=c.getContext('2d',{alpha:false});
  ctx.drawImage(origem,f.x,f.y,f.s,f.s,0,0,TAM,TAM);
  c.toBlob(b=>{
   if(terminou)return;
   if(valido(b))return fim(b);
   if(!b||b.size<=MAX_FOTO)return fim(null);
   try{c.toBlob(t=>fim(valido(t)?t:null),'image/jpeg',.70);}catch{fim(null);}
  },'image/jpeg',.86);
 }catch{fim(null);}
});
const VIDEO_BASE={width:{ideal:1280},height:{ideal:1280},frameRate:{ideal:30}};
async function requisitarCamera(alvo,aceitarDesconhecida){
 const pedir=facingMode=>navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode,...VIDEO_BASE}});
 try{return {stream:await pedir({exact:alvo}),real:alvo};}
 catch(e){
  if(!['OverconstrainedError','NotFoundError'].includes(e?.name))throw e;
  const tentativa=await pedir({ideal:alvo});
  const informada=tentativa.getVideoTracks()[0]?.getSettings?.().facingMode;
  if(informada===alvo || (aceitarDesconhecida&&!informada))return {stream:tentativa,real:informada||'desconhecida'};
  tentativa.getTracks().forEach(t=>t.stop());
  throw new DOMException('Câmera escolhida indisponível.','NotFoundError');
 }
}
/* O vídeo pode continuar ao vivo no iPhone mesmo quando o callback de vídeo
   não volta após a foto. O laço de análise usa o relógio do navegador e
   amostra a imagem no máximo 10 vezes por segundo. Nunca comanda o disparo. */
function agenda(){
 if(frame||!ativo||travado)return;
 frame=requestAnimationFrame(t=>{
  frame=0;
  if(!ativo||travado)return;
  const videoTime=v.currentTime;
  if(ultimoQuadro&&estabilidade.expirada(t)){
   ultimoQuadro=null;manualPronto(false);pinta('longe');diz('Aguardando um novo quadro da câmera.');
  }
  if(v.readyState>=2&&v.videoWidth&&v.videoHeight&&t-ultimaAnalise>=INTERVALO_ANALISE&&estabilidade.novo(t,videoTime)){
   ultimaAnalise=t;analisar(t,videoTime);
  }
  agenda();
 });
}
function analisar(t,videoTime){
 const k=rod;
 try{
  // Congele os pixels antes da leitura: é este mesmo quadro que o botão
  // poderá salvar, nunca outro quadro vivo com a medição anterior.
  if(!fonte){fonte=document.createElement('canvas');fonteCtx=fonte.getContext('2d',{alpha:false});}
  const escala=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));
  const w=Math.max(1,Math.round(v.videoWidth*escala)),h=Math.max(1,Math.round(v.videoHeight*escala));
  if(fonte.width!==w||fonte.height!==h){fonte.width=w;fonte.height=h;}
  fonteCtx.drawImage(v,0,0,w,h);
  // A exceção é só para queixo para cima. O anel indica câmera pronta,
  // não valida a pose. A decisão continua com quem toca em Tirar foto.
  if(ordem[n]===QUEIXO_CIMA){
   const f=quadro(null,w,h),pronto=estabilidade.ler(t,videoTime,!!f);
   diz(pronto?'Enquadre o rosto e levante o queixo. Toque em Tirar foto quando estiver pronto.':'Aguardando a câmera.');
   pinta(pronto?'ok':'longe');
   ultimoQuadro=pronto?{f,p:null,t,origem:fonte,etapa:n,manual:true}:null;
   manualPronto(pronto);
   return;
  }
  const entrada=entradaDeAnalise(fonte,true,()=>analise??=document.createElement('canvas'));
  const r=detector.detectForVideo(entrada,t),a=ordem[n],m=r.facialTransformationMatrixes;
  const p=m?.length===1&&(r.faceLandmarks?.length??0)<=1?pose(m[0]):null;
  const f=p&&(quadro(r.faceLandmarks?.[0],w,h)||quadro(null,w,h));
  const g=guia(p,poses[a]),enq=instrucaoEnquadramento(f);
  const naFaixa=g.estado==='ok',verde=estabilidade.ler(t,videoTime,naFaixa);
  diz(verde?'Ângulo certo. Toque em Tirar foto.'+(enq?' '+enq:''):avisoDaPose(p,poses[a],naFaixa));
  pinta(verde?'ok':'longe');
  ultimoQuadro=verde?{f,p,t,origem:fonte,etapa:n}:null;
  manualPronto(verde);
 }catch{if(k!==rod)return;limpar();diz('A câmera foi fechada porque não foi possível ler a posição. Tente novamente.');abrir.hidden=false;abrir.disabled=false;}
}
/* Guarda o último quadro aprovado no instante do toque. Seus pixels e
   ângulos vêm da mesma amostra do detector, nunca de um quadro vivo posterior. */
async function guardar({f,p,t,origem,etapa,manual=false},k){
 travado=true;trocar.disabled=true;
 let b;
 try{b=await captura(origem,f);}catch{b=null;}
 if(!ativo||k!==rod||n!==etapa)return true;
 travado=false;trocar.disabled=false;
 if(!b){estabilidade=criarEstabilidade();pinta('longe');saldo('Foto não salva. Mantenha o mesmo alvo e tente de novo.','erro');return false;}
 const a=ordem[n];
 // Medições distintas: primeiro quadro dentro da faixa e liberação estável. Não disparam a foto.
 fotos[n]=b;seq[n]={indice:a,primeiroVerdeMs:Math.max(0,Math.round((estabilidade.primeiro()??t)-desde)),verdeEstavelMs:Math.max(0,Math.round((estabilidade.primeiroEstavel()??t)-desde)),disparoMs:Math.max(0,Math.round(performance.now()-desde)),
  centroBrutoX:f.centro?Math.round(f.centro.x):-1,centroBrutoY:f.centro?Math.round(f.centro.y):-1,
  larguraFonte:origem.width,alturaFonte:origem.height,centroFinalY:f.centro?Math.round(10000*(f.centro.y-f.y)/f.s):-1,bruto:f.modo==='bruto'?1:0,
  manual,guinada:p?Math.round(p.yaw*10)/10:null,inclinacao:p?Math.round(p.pitch*10)/10:null,rolagem:p?Math.round(p.roll*10)/10:null};
 n++;
 if(n===total){diz('Fotos concluídas.');trocar.hidden=true;encerra();envia('capturado',{fotos,medicoes:seq.map(m=>({...m,previewMs,detectorMs}))});fotos=Array(total);seq=null;return true;}
 prox();
 return false;
}
q('tirar').onclick=async()=>{
 if(!ativo||travado||!ultimoQuadro)return;
 if(estabilidade.expirada(performance.now())){ultimoQuadro=null;manualPronto(false);pinta('longe');diz('Aguardando um novo quadro da câmera.');return;}
 const quadro=ultimoQuadro;ultimoQuadro=null;manualPronto(false);
 const k=rod;
 if(frame){cancelAnimationFrame(frame);frame=0;}
 diz('Salvando esta foto…');
 try{await guardar(quadro,k);}finally{if(k===rod)agenda();}
};
async function iniciar(alvo,trocando=false){
 if(document.hidden||iniciando||travado||(!trocando&&ativo))return;
 if(window===parent||!navigator.mediaDevices?.getUserMedia){diz('Abra a câmera a partir do Registro Facial do BlackFlow.');return;}
 const anterior=modo;
 if(trocando){encerra();q('previa').hidden=true;} // Safari pode exigir desligar a lente anterior primeiro.
 iniciando=true;abrir.disabled=trocar.disabled=true;
 diz(trocando?'Trocando de câmera…':'Aguardando permissão da câmera.');
 const k=++rod,toque=performance.now();let recuperou=false;
 if(!seq){previewMs=detectorMs=-1;n=0;seq=Array(total);fotos=Array(total);}
 try{
  let entrada;
  try{entrada=await requisitarCamera(alvo,!trocando&&alvo==='user');}
  catch(e){
   if(!trocando||k!==rod)throw e;
   entrada=await requisitarCamera(anterior,anterior==='user');recuperou=true;
  }
  if(k!==rod){entrada.stream.getTracks().forEach(t=>t.stop());return;}
  stream=entrada.stream;ladoReal=entrada.real;modo=recuperou?anterior:alvo;
  v.classList.toggle('espelhada',ladoReal==='user'||ladoReal==='desconhecida');
  v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');v.srcObject=stream;
  await v.play();if(k!==rod)return;
  q('previa').hidden=false;if(previewMs<0)medirPrevia(k,toque);
  diz('Preparando a leitura do rosto neste aparelho.');
  const d=await openDetector('VIDEO',{preferirGpu:true});if(k!==rod){d.close();return;}
  if(detectorMs<0)detectorMs=Math.max(0,Math.round(performance.now()-toque));
  iniciando=false;detector=d;ativo=true;travado=false;ultimoQuadro=null;
  abrir.hidden=true;trocar.hidden=false;trocar.textContent='Usar câmera '+nomeCamera(outro(modo));
  lado.hidden=false;lado.textContent=ladoReal==='desconhecida'?'Câmera padrão ativa.':'Câmera '+nomeCamera(ladoReal)+' ativa.';
  if(recuperou)lado.textContent+=' Não foi possível mudar para a câmera '+nomeCamera(alvo)+'.';
  prox();agenda();
 }catch(e){
  if(k!==rod)return;
  encerra();q('previa').hidden=true;trocar.hidden=lado.hidden=true;abrir.hidden=false;abrir.disabled=false;
  diz(e?.name==='NotAllowedError'?'Autorize a câmera do BlackFlow no navegador para continuar.':'Não foi possível abrir a câmera. Toque em Abrir câmera e tente novamente.'+(n?' As fotos desta sessão continuam salvas.':''));
 }
}
abrir.onclick=()=>iniciar(modo);
trocar.onclick=()=>{if(ativo)iniciar(outro(modo),true);};
