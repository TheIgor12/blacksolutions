// OS 003 · Anexo I, §§4, 7–9, 12. A lateralidade física ainda exige homologação.
const nomes=['Perfil esquerdo','Quase perfil esquerdo','Três quartos esquerdo','Levemente à esquerda','De frente','Levemente à direita','Três quartos direito','Quase perfil direito','Perfil direito','Queixo para cima','Queixo para baixo'];
const spec=[[-80,0,10,8,7],[-60,0,8,8,7],[-40,0,8,8,7],[-20,0,7,8,7],[0,0,6,6,5],[20,0,7,8,7],[40,0,8,8,7],[60,0,8,8,7],[80,0,10,8,7],[0,-22,8,8,7],[0,22,8,8,7]];
export const poses=Object.freeze(spec.map(([yaw,pitch,tolG,tolI,tolR],i)=>Object.freeze({yaw,pitch,tolG,tolI,tolR,nome:nomes[i]})));
/* ---- Ordem das onze poses ----
   Antes esta lista começava no índice 0, que é o perfil esquerdo, a 80 graus
   do rosto de frente. A pessoa abria a câmera olhando para a tela e a primeira
   foto já exigia o extremo: o anel ficava vermelho desde o primeiro quadro e
   não havia como ficar verde sem adivinhar o que o sistema queria. Era o que
   fazia o ensaio parecer parado.

   Agora começa em FRENTE, que é onde a pessoa já está, e por isso a primeira
   foto sai quase na hora. Depois vai uma vez só até o perfil esquerdo e varre
   até o perfil direito em passos de 20 graus, que é o jeito como alguém de
   fato vira a cabeça. Queixo para cima e para baixo ficam no fim, com o rosto
   de volta ao centro. */
export const ordem=Object.freeze([4,0,1,2,3,5,6,7,8,9,10]);
export const FRENTE=4,ARCO=9,MS_GIRO=190;
/* A foto sai quando o rosto fica parado na posição por este tempo. Antes a
   conta era por quadro, oito seguidos, com folga fixa de 250ms entre eles.
   Num iPhone o detector entrega poucos quadros por segundo: a folga estourava
   a cada quadro, a contagem zerava sempre e a sequência nunca fechava. O anel
   ficava verde, a tela dizia "mantenha a posição" e a foto não saía nunca.
   Agora a conta é de tempo, e a folga acompanha o ritmo real do aparelho. */
export const MS_FIRME=520,QUADROS_MIN=3,FOLGA_MIN=400,TETO_PAUSA=1500,TAM=720;
const D=180/Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const rotulo=i=>poses[i]?.nome??'';
export function proximoGiro(i,passo){
 const n=i+passo;
 return n>=ARCO?[ARCO-2,-1]:n<0?[1,1]:[n,passo];
}
// A saída plana do pacote fixado foi inspecionada em execução. Está em
// row-major; transpusemos os índices do Anexo I, que descreve column-major.
export function pose(m){
 if(m?.rows!==4||m?.columns!==4||m.data?.length!==16)return null;
 const d=m.data,s=Math.hypot(d[0],d[4],d[8]);
 if(!Number.isFinite(s)||s<.001||!Array.from(d).every(Number.isFinite))return null;
 return {yaw:Math.atan2(-d[8],Math.hypot(d[0],d[4]))*D,pitch:Math.atan2(d[9],d[10])*D,roll:Math.atan2(d[4],d[0])*D};
}
export function quadro(m,w,h){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1)return null;
 const ids=[10,152,234,454],lim=Math.min(w,h);
 if(!m||!ids.every(i=>Number.isFinite(m[i]?.x)&&Number.isFinite(m[i]?.y))){
  return {x:(w-lim)/2,y:clamp(h*.40-lim/2,0,h-lim),s:lim,modo:'bruto',centro:null};
 }
 const [a,b,l,r]=ids.map(i=>({x:m[i].x*w,y:m[i].y*h}));
 const centro={x:(l.x+r.x)/2,y:(a.y+b.y)/2};
 const lado=Math.max(Math.abs(b.y-a.y)/.62,Math.abs(r.x-l.x)/.80);
 if(!Number.isFinite(lado)||lado<1||centro.x<0||centro.x>w||centro.y<0||centro.y>h)return null;
 const s=Math.min(lado,lim);
 return {x:clamp(centro.x-s/2,0,w-s),y:clamp(centro.y-s*.45,0,h-s),s,centro,modo:'marcos'};
}
export function instrucaoEnquadramento(f){
 if(!f?.centro)return '';
 const z=(f.centro.y-f.y)/f.s;
 return Math.abs(z-.45)>.019?'Centralize o rosto no anel.':'';
}
/* A tela é espelhada, como um espelho de banheiro: quem vira a cabeça para a
   própria esquerda vê a imagem andar para o lado direito da tela. Por isso a
   seta aponta para o lado oposto ao nome falado. Se na homologação a seta sair
   invertida, é este valor que muda, e só ele. */
export const ESPELHO=true;
const espelha=lado=>!ESPELHO?lado:lado==='esquerda'?'direita':lado==='direita'?'esquerda':lado;
/* "um pouco" para um erro de 80 graus é instrução errada: a pessoa gira de
   menos, volta e nunca fecha. O tamanho do pedido acompanha o tamanho do erro. */
const forca=e=>{const a=Math.abs(e);return a>3.2?'bastante':a>1.6?'um pouco':'só mais um pouquinho'};
const EIXOS=[
 {k:'yaw',tol:'tolG',menos:['Vire FORCA para a sua direita.','direita'],mais:['Vire FORCA para a sua esquerda.','esquerda']},
 {k:'pitch',tol:'tolI',menos:['Abaixe FORCA o queixo.','baixo'],mais:['Levante FORCA o queixo.','cima']},
 {k:'roll',tol:'tolR',menos:['Endireite a cabeça, sem inclinar para o ombro.',''],mais:['Endireite a cabeça, sem inclinar para o ombro.','']},
];
function maiorErro(p,alvo){
 return EIXOS.map(x=>({...x,erro:((x.k==='roll'?p.roll:p[x.k]-alvo[x.k]))/alvo[x.tol],
  falta:Math.abs(x.k==='roll'?p.roll:p[x.k]-alvo[x.k])}))
  .sort((a,b)=>Math.abs(b.erro)-Math.abs(a.erro))[0];
}
export function instrucao(p,alvo){
 if(!p)return 'Enquadre o rosto da pessoa dentro do círculo.';
 const e=maiorErro(p,alvo);
 if(Math.abs(e.erro)<=1)return '';
 const [texto]=e.erro>0?e.mais:e.menos;
 return texto.replace('FORCA',forca(e.erro));
}
/* O que a tela precisa para guiar de verdade: a frase, para que lado desenhar
   a seta, quantos graus ainda faltam, para o profissional acompanhar, e se já
   está perto, para o anel deixar de ser só vermelho ou verde. */
export function guia(p,alvo){
 if(!p)return {texto:'Enquadre o rosto da pessoa dentro do círculo.',seta:'',falta:0,estado:'longe'};
 const e=maiorErro(p,alvo),a=Math.abs(e.erro);
 if(a<=1)return {texto:'',seta:'',falta:0,estado:'ok'};
 const [texto,lado]=e.erro>0?e.mais:e.menos;
 const falta=Math.round(e.falta);
 return {texto:texto.replace('FORCA',forca(e.erro))+(falta>=10?' Faltam cerca de '+falta+'°.':''),
  seta:lado==='esquerda'||lado==='direita'?espelha(lado):lado,
  falta,estado:a<=2.2?'quase':'longe'};
}
export function estabilidade(){
 let n=0,ult=null,ini=null,ritmo=0;
 return {
  limpar(){n=0;ult=null;ini=null;ritmo=0;},
  inicio(){return ini;},
  /* Quanto do tempo necessário já foi cumprido, de 0 a 1, para a tela mostrar
     que está acontecendo alguma coisa em vez de uma frase parada. */
  progresso(t){return ini===null||!Number.isFinite(t)?0:Math.min(1,(t-ini)/MS_FIRME);},
  /* Há quanto tempo está verde sem disparar. Passando muito do necessário, é
     porque o aparelho não entrega quadros: a tela avisa e oferece o disparo
     manual, em vez de pedir para manter uma posição que nunca fecha. */
  segurando(t){return ini===null||!Number.isFinite(t)?0:t-ini;},
  atual(ok,t){
   if(!ok||!Number.isFinite(t)){this.limpar();return false;}
   if(ult!==null&&t<=ult)return false;
   const dt=ult===null?0:t-ult;
   /* O ritmo aprende com TODO intervalo plausível, e não só com os que já
      caberiam na folga. Aprendendo só dentro da folga, um aparelho de dois
      quadros por segundo nunca saía do começo: o primeiro intervalo já
      estourava o piso, o ritmo ficava em zero e a contagem zerava para
      sempre. Acima do teto é pausa de verdade, e aí zera mesmo. */
   if(dt>0&&dt<=TETO_PAUSA)ritmo=ritmo?ritmo*0.7+dt*0.3:dt;
   const folga=Math.max(FOLGA_MIN,ritmo*2.5);
   if(ult!==null&&dt>Math.min(folga,TETO_PAUSA)){n=0;ini=null;}
   if(ini===null){ini=t;n=0;}
   ult=t;n++;
   return n>=QUADROS_MIN&&t-ini>=MS_FIRME;
  }
 };
}
