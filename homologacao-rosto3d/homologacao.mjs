'use strict';
const el=id=>document.getElementById(id);
let geracao=0;
const amostrar=(video,t)=>new Promise((resolve,reject)=>{
 const ok=()=>{limpar();resolve();},falhou=()=>{limpar();reject(new Error('O navegador não conseguiu ler um trecho do vídeo.'));};
 const timer=setTimeout(falhou,2500);
 function limpar(){clearTimeout(timer);video.removeEventListener('seeked',ok);video.removeEventListener('error',falhou);}
 if(Math.abs(video.currentTime-t)<.002&&video.readyState>=2){ok();return;}
 video.addEventListener('seeked',ok,{once:true});video.addEventListener('error',falhou,{once:true});
 try{video.currentTime=t;}catch(_){falhou();}
});
function medir(ctx,w,h){
 const rgba=ctx.getImageData(0,0,w,h).data, gray=new Float32Array(w*h);
 let brilho=0,estouro=0;
 for(let j=0;j<gray.length;j++){
  let i=j*4,v=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];gray[j]=v;brilho+=v;if(v>247||v<10)estouro++;
 }
 brilho/=gray.length;
 let energia=0,n=0;
 for(let y=2;y<h-2;y+=2)for(let x=2;x<w-2;x+=2){
  const i=y*w+x,v=4*gray[i]-gray[i-w]-gray[i+w]-gray[i-1]-gray[i+1];energia+=v*v;n++;
 }
 return {nota:energia/n*(1-estouro/gray.length),brilho,estouro:estouro/gray.length};
}
async function preparar(file){
 if(!file)return;
 const g=++geracao, out=el('aviso'), lista=el('quadros');
 lista.replaceChildren();el('limpar').hidden=false;out.textContent='Conferindo o vídeo…';
 let url,v;
 try{
  if(file.size>160*1024*1024)throw Error('Use um vídeo de até 160 MB.');
  url=URL.createObjectURL(file);v=document.createElement('video');
  v.preload='metadata';v.muted=true;v.playsInline=true;
  // O Safari precisa do elemento de vídeo no documento durante algumas leituras.
  v.style.cssText='position:fixed;left:-3px;bottom:0;width:2px;height:2px;pointer-events:none;opacity:.01';
  v.setAttribute('aria-hidden','true');document.body.append(v);
  await new Promise((resolve,reject)=>{
   const t=setTimeout(()=>reject(Error('Não foi possível abrir o vídeo. Escolha outro arquivo.')),7000);
   v.onloadedmetadata=()=>{clearTimeout(t);resolve();};
   v.onerror=()=>{clearTimeout(t);reject(Error('O navegador não reconheceu este vídeo.'));};
   v.src=url;
  });
  const dur=v.duration;
  if(!Number.isFinite(dur)||dur<1.5||dur>60||!v.videoWidth)throw Error('Grave um vídeo de pelo menos 2 segundos e até 1 minuto.');
  const c=document.createElement('canvas'),k=Math.min(1,240/Math.max(v.videoWidth,v.videoHeight));
  c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);
  const ctx=c.getContext('2d',{willReadFrequently:true}),n=Math.min(12,Math.max(4,Math.round(dur)));
  let anterior='',iniciais=0,fracos=0;
  for(let i=0;i<n;i++){
   let melhor=null;
   for(const frac of [.32,.68]){
    await amostrar(v,Math.max(.02,Math.min(dur-.03,(i+frac)*dur/n)));
    if(g!==geracao)return;
    ctx.drawImage(v,0,0,c.width,c.height);const m=medir(ctx,c.width,c.height);
    if(!melhor||m.nota>melhor.nota)melhor={...m,url:c.toDataURL('image/jpeg',.78)};
   }
   if(melhor.brilho<18||melhor.brilho>240||melhor.estouro>.82||melhor.nota<3||melhor.url===anterior){fracos++;continue;}
   anterior=melhor.url;iniciais++;
   const img=new Image();img.alt='Trecho '+(i+1)+' do vídeo';img.src=melhor.url;lista.append(img);
   out.textContent='Analisando o trecho '+(i+1)+' de '+n+'…';
  }
  if(g!==geracao)return;
  out.textContent=iniciais===0?'Não encontrei quadros úteis. Grave novamente com boa luz e mova a câmera devagar.':
    iniciais+' quadros selecionados no aparelho.'+(fracos?' '+fracos+' trechos ficaram escuros, pouco nítidos ou repetidos.':' Confira se todos os lados aparecem.');
 }catch(e){if(g===geracao)out.textContent=e.message||'O vídeo não pôde ser analisado.';}
 finally{if(v){v.removeAttribute('src');v.load();v.remove();}if(url)URL.revokeObjectURL(url);}
}
for(const id of ['camera','arquivo'])el(id).addEventListener('change',ev=>{const f=ev.currentTarget.files[0];ev.currentTarget.value='';preparar(f);});
el('gravar').onclick=()=>el('camera').click();
el('enviar').onclick=()=>el('arquivo').click();
el('limpar').onclick=()=>{geracao++;el('quadros').replaceChildren();el('aviso').textContent='Vídeo removido do teste.';el('limpar').hidden=true;};

el('abrir-modelo').addEventListener('click',async()=>{
 const b=el('abrir-modelo'),out=el('modelo-status'),visor=el('visor3d'),angulo=el('angulo');
 b.disabled=true;out.textContent='Abrindo modelo fictício…';
 let renderer;
 try{
  const [{GLTFLoader},T]=await Promise.all([import('../vendor/GLTFLoader-169.mjs'),import('../vendor/three.module.min.js')]);
  renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  const gltf=await new GLTFLoader().loadAsync('./rosto-ficticio.glb');
  const model=gltf.scene, bounds=new T.Box3().setFromObject(model),size=new T.Vector3(), center=new T.Vector3();
  bounds.getSize(size); bounds.getCenter(center);model.position.sub(center);
  const scene=new T.Scene(), group=new T.Group();
  model.rotation.y=Math.PI;group.add(model);scene.add(group);
  const light=new T.HemisphereLight(0xffffff,0xddd4ff,2.65);scene.add(light);
  const camera=new T.PerspectiveCamera(34,1,.001,100);
  const max=Math.max(size.x,size.y,size.z);camera.position.set(0,0,max*2.5);camera.lookAt(0,0,0);
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  visor.hidden=false;angulo.hidden=false;el('rotulo-giro').hidden=false;
  visor.append(renderer.domElement);renderer.domElement.style.cssText='display:block;touch-action:pan-y';
  const paint=()=>{
   const w=visor.clientWidth,h=visor.clientHeight;
   if(!w||!h)return;
   camera.aspect=w/h;camera.position.z=(w<h?1.1:1)*max*2.5;camera.updateProjectionMatrix();
   if(renderer.domElement.clientWidth!==w||renderer.domElement.clientHeight!==h)renderer.setSize(w,h);
   const degrees=Number(angulo.value)%360;visor.dataset.angulo=String(degrees);group.rotation.y=degrees*Math.PI/180;renderer.render(scene,camera);
  };
  const resize=new ResizeObserver(paint);resize.observe(visor);
  let start;
  visor.addEventListener('pointerdown',e=>{start=[e.clientX,Number(angulo.value)];visor.setPointerCapture(e.pointerId);});
  visor.addEventListener('pointermove',e=>{if(start){angulo.value=(start[1]+Math.round(e.clientX-start[0])+3600)%360;paint();}});
  for(const event of ['pointerup','pointercancel'])visor.addEventListener(event,()=>{start=null;});
  angulo.addEventListener('input',paint);
  paint();out.textContent='Modelo fictício aberto. Faça uma volta completa para conferir todos os lados.';b.hidden=true;
 }catch(_){renderer?.dispose();out.textContent='O visor 3D não abriu neste navegador. O teste de câmera continua disponível.';b.disabled=false;}
});
