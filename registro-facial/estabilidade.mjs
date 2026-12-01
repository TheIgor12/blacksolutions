// O alvo visual pertence à etapa, não a esta leitura. Este portão só habilita o toque.
export const ESTAVEL_MS=240, LIMITE_QUADRO_MS=250, MIN_QUADROS=3;
export function criarEstabilidade(){
 let inicio=null,ultimo=null,tempoVideo=null,n=0,primeiro=null,liberou=null;
 function limpar(){inicio=null;n=0;}
 return {
  novo(t,video){return Number.isFinite(t)&&Number.isFinite(video)&&video!==tempoVideo;},
  expirada(t){return ultimo===null||t-ultimo>LIMITE_QUADRO_MS;},
  ler(t,video,naFaixa){
   if(!this.novo(t,video))return false;
   if(this.expirada(t)||video<tempoVideo)limpar();
   ultimo=t;tempoVideo=video;
   if(!naFaixa){limpar();return false;}
   primeiro??=t;inicio??=t;n++;
   const pronto=n>=MIN_QUADROS&&t-inicio>=ESTAVEL_MS;
   if(pronto)liberou??=t;
   return pronto;
  },
  primeiro(){return primeiro;},
  primeiroEstavel(){return liberou;}
 };
}

export function avisoDaPose(p,alvo,naFaixa){
 if(!p)return alvo.yaw||alvo.pitch?'Posicione o rosto no círculo e siga a seta.':'Posicione o rosto no círculo.';
 if(naFaixa)return 'Mantenha a posição por um instante.';
 if(alvo.yaw){
  if(Math.sign(alvo.yaw)*p.yaw>Math.abs(alvo.yaw)+alvo.tolG)return 'Você passou do ângulo. Volte um pouco.';
  if(Math.abs(p.yaw-alvo.yaw)<=alvo.tolG)return 'Mantenha o giro, com a cabeça e o queixo retos.';
  return 'Vire devagar até o anel ficar verde.';
 }
 if(alvo.pitch){
  if(Math.sign(alvo.pitch)*p.pitch>Math.abs(alvo.pitch)+alvo.tolI)return 'Você passou do ângulo. Volte um pouco.';
  if(Math.abs(p.pitch-alvo.pitch)<=alvo.tolI)return 'Mantenha o queixo nessa posição e o rosto de frente.';
  return 'Mova o queixo devagar até o anel ficar verde.';
 }
 return 'Aguardando o rosto de frente.';
}
