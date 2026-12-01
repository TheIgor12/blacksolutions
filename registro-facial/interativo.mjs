/* Prévia local, sem alterar originais, inferir procedimento ou transmitir imagens. */
const ARCO=[0,1,2,3,4,5,6,7,8],nomes=['Perfil esquerdo','Quase perfil esquerdo','40° à esquerda','20° à esquerda','De frente','20° à direita','40° à direita','Quase perfil direito','Perfil direito','Queixo para cima','Queixo para baixo'];
const OPCOES={labios:'Preenchimento labial',mento:'Preenchimento de mento',macas:'Harmonização · maçãs do rosto',testa:'Marcas de expressão · testa',glabela:'Marcas de expressão · entre as sobrancelhas',sulcos:'Marcas de expressão · ao lado da boca'};
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const el=(tag,text)=>Object.assign(document.createElement(tag),text?{textContent:text}:{});
const botao=(text,fn)=>Object.assign(el('button',text),{type:'button',onclick:fn});
const imagem=async blob=>{
 const url=URL.createObjectURL(blob);
 try{const i=new Image();i.src=url;await i.decode();return i;}finally{URL.revokeObjectURL(url);}
};
export function zonas(p,w,h){
 const pt=i=>{const x=p?.[i]?.x*w,y=p?.[i]?.y*h;if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Marcos indisponíveis.');return [x,y]};
 const meio=(...v)=>v[0].map((_,i)=>v.reduce((s,a)=>s+a[i],0)/v.length);
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const f=dist(pt(10),pt(152));
 if(f<80)throw Error('Rosto pequeno para a prévia.');
 const zona=(pts,rx,ry)=>[...meio(...pts.map(pt)),rx,ry];
 const boca=dist(pt(61),pt(291));
 if(boca<f*.12)throw Error('Marcos insuficientes para editar esta vista.');
 return {labios:[zona([13,14],boca*.65,f*.10)],mento:[zona([152,200],f*.16,f*.11)],
  macas:[zona([50,101],f*.14,f*.12),zona([280,330],f*.14,f*.12)],
  testa:[zona([10,151,9],f*.20,f*.083)],glabela:[zona([9,168],f*.09,f*.08)],
  sulcos:[zona([98,216],f*.075,f*.10),zona([327,436],f*.075,f*.10)]};
}
export function previaPixels(src,saida,w,h,regioes,forca,modo){
 saida.set(src);const a=clamp(Number(forca)||0,0,1);if(!a)return;
 const blur=modo==='textura';
 for(const [cx,cy,rx,ry] of regioes){
  if(![cx,cy,rx,ry].every(Number.isFinite)||rx<2||ry<2)continue;
  for(let y=Math.max(0,Math.floor(cy-ry));y<=Math.min(h-1,Math.ceil(cy+ry));y++)
   for(let x=Math.max(0,Math.floor(cx-rx));x<=Math.min(w-1,Math.ceil(cx+rx));x++){
    const dx=x-cx,dy=y-cy,d=(dx/rx)**2+(dy/ry)**2;
    if(d>=1)continue;const k=a*(1-d)**2;const dst=(y*w+x)*4;
    if(blur){
     const step=2;
     for(let c=0;c<3;c++){
      const ponto=(i,j)=>src[(clamp(j,0,h-1)*w+clamp(i,0,w-1))*4+c];
      const media=(ponto(x-step,y)+ponto(x+step,y)+ponto(x,y-step)+ponto(x,y+step))*0.25;
      saida[dst+c]=src[dst+c]+(media-src[dst+c])*k*.8;
     }
    }else{
     const sx=clamp(x-dx*k*.35,0,w-1),sy=clamp(y-dy*k*.35,0,h-1),ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy;
     const i=(iy*w+ix)*4,j=(iy*w+Math.min(ix+1,w-1))*4,m=(Math.min(iy+1,h-1)*w+ix)*4,n=(Math.min(iy+1,h-1)*w+Math.min(ix+1,w-1))*4;
     for(let c=0;c<3;c++)saida[dst+c]=(src[i+c]*(1-fx)+src[j+c]*fx)*(1-fy)+(src[m+c]*(1-fx)+src[n+c]*fx)*fy;
    }
   }
 }
}
export function montarInterativo(root,lista,{vigente=()=>true}={}){
 const fotos=new Map(lista.filter(x=>Number.isInteger(x?.id)&&nomes[x.id]&&x.blob instanceof Blob&&x.blob.type==='image/jpeg'&&x.blob.size>0&&x.blob.size<=220000).map(x=>[x.id,x.blob]));
 if(!root||!fotos.has(4))return ()=>{};
 const arco=ARCO.filter(x=>fotos.has(x)),vis=el('canvas'),msg=el('p'),estado=el('p');
 const wrap=el('section');wrap.className='bf-if';const guard=()=>!fechado&&root.isConnected&&vigente();
 msg.setAttribute('role','status');estado.setAttribute('role','status');vis.setAttribute('aria-label','Foto no ângulo selecionado');
 const controles=el('div');controles.className='bf-if-controles';
 const label=el('label','Região e efeito visual');const menu=el('select');label.append(menu);
 for(const [id,nome] of Object.entries(OPCOES)){const o=el('option',nome);o.value=id;menu.append(o);}
 const l=el('label','Intensidade visual, não é dose');const slider=el('input');slider.type='range';slider.min='0';slider.max='100';slider.value='0';l.append(slider);
 const original=botao('Mostrar original',()=>{mostrarOriginal=!mostrarOriginal;pintar();});
 const limpar=botao('Zerar prévia',()=>{slider.value='0';mostrarOriginal=false;pintar();});
 let fechado=false,alvo=4,rev=0,revisaoMapa=0,mostrarOriginal=false,base=null,dest=null,regioes=null,modelo=null,pend=null,raf=0,gesto=null;
 const g=vis.getContext('2d',{alpha:false,willReadFrequently:true});if(!g)return ()=>{};
 const rotas=el('div');rotas.className='bf-if-rotas';
 const escolhas=new Map();
 for(const id of [...arco,...[9,10].filter(i=>fotos.has(i))]){const b=botao(nomes[id],()=>escolher(id));escolhas.set(id,b);rotas.append(b);}
 const reset=()=>{base=dest=regioes=null;}; 
 async function escolher(id){
  if(!guard()||!fotos.has(id))return;
  const atual=++rev;revisaoMapa++;alvo=id;reset();g.clearRect(0,0,vis.width,vis.height);
  for(const [i,b] of escolhas)b.setAttribute('aria-pressed',String(i===id));
  msg.textContent=nomes[id];estado.textContent='Abrindo foto…';
  try{
   const i=await imagem(fotos.get(id));if(!guard()||atual!==rev)return;
   if(i.naturalWidth!==720||i.naturalHeight!==720)throw Error('Dimensões inesperadas.');
   vis.width=vis.height=480;g.drawImage(i,0,0,480,480);
   base=g.getImageData(0,0,480,480);dest=g.createImageData(480,480);pintar();
  }catch{if(guard()&&atual===rev)estado.textContent='Não foi possível abrir esta fotografia.';}
 }
 async function marcos(atual,mapa){
  if(!pend)pend=import('/laboratorio-facial/runtime.mjs').then(async m=>{
    const d=await m.openDetector('IMAGE');
    if(fechado){d.close();return null;}modelo=d;return d;
   }).catch(()=>{pend=null;return null;});
  const d=await pend;if(!d||!guard()||atual!==rev||mapa!==revisaoMapa)return null;
  const fonte=document.createElement('canvas');fonte.width=vis.width;fonte.height=vis.height;
  try{fonte.getContext('2d').putImageData(base,0,0);const x=d.detect(fonte).faceLandmarks;
   return x?.length===1?zonas(x[0],vis.width,vis.height):null;
  }finally{fonte.width=fonte.height=0;}
 }
 function pintar(){
  if(raf)cancelAnimationFrame(raf);
  raf=requestAnimationFrame(async()=>{
   raf=0;if(!guard()||!base)return;const atual=rev,mapa=++revisaoMapa;
   const intensidade=Number(slider.value)/100;
   original.setAttribute('aria-pressed',String(mostrarOriginal));
   original.textContent=mostrarOriginal?'Mostrar prévia':'Mostrar original';
   if(!intensidade||mostrarOriginal){g.putImageData(base,0,0);estado.textContent='Foto original, sem alterações.';return;}
   if(!regioes){
    estado.textContent='Localizando a região no rosto…';
    try{const r=await marcos(atual,mapa);if(!guard()||atual!==rev||mapa!==revisaoMapa)return;regioes=r;}catch{if(!guard()||atual!==rev||mapa!==revisaoMapa)return;}
   }
   if(!regioes){g.putImageData(base,0,0);estado.textContent='Prévia indisponível neste ângulo. A foto original continua visível.';return;}
   const tipo=menu.value;previaPixels(base.data,dest.data,vis.width,vis.height,regioes[tipo],intensidade,['testa','glabela','sulcos'].includes(tipo)?'textura':'volume');
   g.putImageData(dest,0,0);estado.textContent='Prévia ilustrativa ativa. Original preservada.';
  });
 }
 slider.oninput=menu.onchange=()=>{mostrarOriginal=false;pintar();};
 vis.onpointerdown=e=>{
  if(!guard())return;const i=arco.indexOf(alvo);if(i<0)return;
  gesto={id:e.pointerId,x:e.clientX,i};vis.setPointerCapture(e.pointerId);
 };
 vis.onpointermove=e=>{
  if(e.pointerId!==gesto?.id)return;const passo=Math.max(18,vis.clientWidth/arco.length);
  const id=arco[clamp(gesto.i+Math.round((gesto.x-e.clientX)/passo),0,arco.length-1)];
  if(id!==alvo)escolher(id);
 };
 vis.onpointercancel=vis.onpointerup=vis.onlostpointercapture=()=>{gesto=null;};
 controles.append(label,l,original,limpar);
 const aviso=el('p','Prévia 2D ilustrativa, não prevê resultado nem indica técnica, região de aplicação ou dose. As originais não são alteradas.');
 wrap.append(el('h2','Rosto interativo'),el('p','Arraste sobre a foto ou escolha um ângulo. Só aparecem as vistas fotografadas. Não é uma reconstrução 3D em 360°.'),msg,vis,rotas,controles,estado,aviso);
 root.replaceChildren(wrap);escolher(4);
 return ()=>{if(fechado)return;fechado=true;rev++;revisaoMapa++;if(raf)cancelAnimationFrame(raf);try{modelo?.close();}catch{}reset();fotos.clear();vis.width=vis.height=0;wrap.remove();};
}
