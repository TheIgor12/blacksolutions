
'use strict';
const el=id=>document.getElementById(id);
const vistas=['Frente','Frente e lado direito','Três quartos à direita','Perfil direito','Atrás à direita','Quase de costas à direita','Costas','Quase de costas à esquerda','Atrás à esquerda','Perfil esquerdo','Três quartos à esquerda','Frente e lado esquerdo'];
const fotos=Array(24).fill(null);
let indice=0, ocupada=false;
function mostrar(){
 const f=fotos[indice];
 el('etapa').textContent='Vista '+(indice+1)+' de 24';
 el('guia').textContent=vistas[indice%12]+' · '+(indice<12?'1ª volta: câmera na altura dos olhos':'2ª volta: câmera um pouco mais alta');
 const n=fotos.filter(Boolean).length;
 el('progresso').value=n;el('contagem').textContent=n+' de 24 vistas incluídas. A cobertura real só pode ser avaliada na reconstrução.';
 el('previa').hidden=!f;el('previa').src=f?.url||'data:,';
 el('voltar').disabled=indice===0||ocupada;el('avancar').disabled=!f||ocupada;
 el('tirar').disabled=el('enviar').disabled=el('limpar').disabled=ocupada;
 el('avancar').textContent=indice===23?'Conferir captura':'Próxima vista';
}
async function arquivo(input){
 const f=input.files[0]; input.value=''; if(!f||ocupada)return;
 ocupada=true;mostrar(); let url;
 try{
  if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>20*1024*1024)throw Error('Escolha JPG, PNG ou WebP de até 20 MB.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))).join(',');
  if(fotos.some((x,i)=>i!==indice&&x?.hash===hash))throw Error('Este arquivo já foi usado em outra vista. Capture um ângulo diferente.');
  url=URL.createObjectURL(f);
  const img=new Image();img.src=url;await img.decode();
  if(Math.min(img.naturalWidth,img.naturalHeight)<320)throw Error('A imagem é pequena demais para o ensaio. Capture novamente.');
  if(fotos[indice])URL.revokeObjectURL(fotos[indice].url);
  fotos[indice]={url,hash};url=null;
  el('aviso').textContent='Imagem incluída. Confira a nitidez e o ângulo antes de avançar.';
 }catch(e){el('aviso').textContent=e.message||'Não foi possível abrir a imagem.';}
 finally{if(url) URL.revokeObjectURL(url);ocupada=false;mostrar();}
}
for(const x of ['camera','arquivo'])el(x).addEventListener('change',e=>arquivo(e.currentTarget));
el('tirar').onclick=()=>el('camera').click();el('enviar').onclick=()=>el('arquivo').click();
el('voltar').onclick=()=>{if(indice>0){indice--;el('aviso').textContent='';mostrar();}};
el('avancar').onclick=()=>{
 if(!fotos[indice])return;
 if(indice<23){indice++;el('aviso').textContent='';mostrar();}
 else el('aviso').textContent=fotos.every(Boolean)?'Captura conferida: 24 arquivos diferentes. Este protótipo não avalia a geometria nem gera um rosto 3D.':'Ainda há vistas faltando.';
};
el('limpar').onclick=()=>{fotos.forEach(f=>{if(f)URL.revokeObjectURL(f.url)});fotos.fill(null);indice=0;el('aviso').textContent='Imagens removidas da sessão.';mostrar();};
mostrar();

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
