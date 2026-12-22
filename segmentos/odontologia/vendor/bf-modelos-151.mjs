/* Visualização local de GLB; malhas de referência CC0. Sem acesso a dados clínicos. */
import * as T from './three.module.min.js';
import {GLTFLoader} from './GLTFLoader-169.mjs';
const base=new URL('../modelos-clinicos/',import.meta.url);
const loader=new GLTFLoader();
const load=async n=>(await loader.loadAsync(new URL(n+'.glb',base).href)).scene;
const dispose=o=>o?.traverse(x=>{if(x.isMesh){x.geometry?.dispose();for(const m of [].concat(x.material||[])){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}}});
export async function criar(stage,{type,decidua=false}){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
 renderer.setSize(560,type==='body'?650:430,false);
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
 const scene=new T.Scene();scene.background=new T.Color(0xe8edf4);
 scene.add(new T.HemisphereLight(0xfff5eb,0x9cabc0,1.15));
 for(const [x,y,z,p] of [[3,5,6,2.35],[-4,2,1,1.0],[1,4,-4,1.7]]){const l=new T.DirectionalLight(0xffffff,p);l.position.set(x,y,z);scene.add(l)}
 // Ambiente de estúdio procedural local; reflexos suaves em pele, olhos e esmalte.
 const studio=document.createElement('canvas');studio.width=512;studio.height=256;
 const sc=studio.getContext('2d');let grad=sc.createLinearGradient(0,0,0,256);
 grad.addColorStop(0,'#cfd8e4');grad.addColorStop(.42,'#9aa9ba');grad.addColorStop(1,'#5d6672');sc.fillStyle=grad;sc.fillRect(0,0,512,256);
 for(const [x,y,r,c] of [[120,92,82,'rgba(255,248,235,0.96)'],[362,105,64,'rgba(220,236,255,0.88)'],[251,20,86,'rgba(255,255,255,0.80)']]){
  const g=sc.createRadialGradient(x,y,4,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'rgba(255,255,255,0)');sc.fillStyle=g;sc.fillRect(0,0,512,256);
 }
 const env=new T.CanvasTexture(studio);env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace;
 const pmrem=new T.PMREMGenerator(renderer),envTarget=pmrem.fromEquirectangular(env);scene.environment=envTarget.texture;scene.environmentIntensity=.65;
 env.dispose();pmrem.dispose();
 const camera=new T.PerspectiveCamera(36,560/(type==='body'?650:430),.001,100);
 const group=new T.Group();scene.add(group);
 let body,decor=[],currentSex='',serial=0,closed=false,last=null,target=new T.Vector3(),distance=3,shapeKey='',bounds=null;const skins=[];let updating=null;
 const isDental=type==='dental';
 const canvas=renderer.domElement;canvas.style.cssText='width:100%;height:auto;display:block;touch-action:none;cursor:grab';
 canvas.setAttribute('aria-label','Modelo tridimensional texturizado de referência');
 function release(){if(closed)return;closed=true;serial++;dispose(group);envTarget.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();observer.disconnect()}
 const observer=new MutationObserver(()=>{if(!stage.isConnected)release()});observer.observe(document.body,{subtree:true,childList:true});
 try{body=await load(isDental?(decidua?'denticao-decidua':'denticao-permanente'):'base_body');if(closed||!stage.isConnected){dispose(body);throw Error('Visor encerrado');}group.add(body);}catch(e){release();throw e}
 const stems=['nose_width','jaw_width','eye_spacing','lips','cheekbones'];
 function morph(root,s){
  const sex=typeof s==='string'?s:s.sex,shape=typeof s==='string'?{}:s.shape||{};
  root.traverse(o=>{const d=o.morphTargetDictionary,inf=o.morphTargetInfluences;if(!d||!inf)return;
   // Os GLB de origem declaram todos os 92 pesos como 1. Isso soma
   // deformações incompatíveis (idade, altura, peso e expressões faciais).
   // A referência adulta começa neutra; só os controles explícitos atuam.
   inf.fill(0);
   for(const k of ['gender_female','gender_male'])if(d[k]!==undefined)inf[d[k]]=k==='gender_'+(sex==='feminino'?'female':'male')?1:0;
   for(const stem of stems){const v=Math.max(-.7,Math.min(.7,Number(shape[stem])||0));
    for(const suffix of ['decr','incr']){const k='face_'+stem+'_'+suffix;if(d[k]!==undefined)inf[d[k]]=suffix==='incr'?Math.max(0,v):Math.max(0,-v);}
   }
  });
 }
 // Acabamento procedural original: barba curta opcional, restrita à região facial
 // do modelo genérico. Não representa pelos do paciente nem mapeamento clínico.
 if(!isDental)body.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material||[])){
  if(!/skin/i.test(m.name||'')||skins.some(x=>x.m===m))continue;
  const u={bfBeard:{value:0},bfHair:{value:new T.Color('#30251f')},bfHeadMin:{value:new T.Vector3()},bfHeadMax:{value:new T.Vector3(1,1,1)}};
  m.roughness=Math.max(.57,m.roughness||.57);m.metalness=0;if(m.normalScale)m.normalScale.multiplyScalar(.88);
  m.onBeforeCompile=sh=>{
   Object.assign(sh.uniforms,u);
   sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bfPosition;').replace('#include <skinning_vertex>','#include <skinning_vertex>\nbfPosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 bfPosition;uniform float bfBeard;uniform vec3 bfHair;uniform vec3 bfHeadMin;uniform vec3 bfHeadMax;
float bfNoise(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
`).replace('#include <map_fragment>',`#include <map_fragment>
vec3 bp=(bfPosition-bfHeadMin)/max(bfHeadMax-bfHeadMin,vec3(0.0001));
float xx=abs(bp.x-0.5);
float front=smoothstep(0.43,0.68,bp.z);
float chin=smoothstep(0.10,0.21,bp.y)*(1.0-smoothstep(0.39,0.51,bp.y))*(1.0-smoothstep(0.40,0.49,xx));
float cheeks=smoothstep(0.12,0.29,xx)*(1.0-smoothstep(0.43,0.50,xx))*smoothstep(0.25,0.34,bp.y)*(1.0-smoothstep(0.54,0.64,bp.y));
float moustache=smoothstep(0.40,0.44,bp.y)*(1.0-smoothstep(0.49,0.53,bp.y))*(1.0-smoothstep(0.19,0.26,xx))*smoothstep(0.015,0.055,xx);
float mask=clamp(max(max(chin,cheeks),moustache)*front,0.0,1.0);
float grain=bfNoise(floor(bp*vec3(290.0,340.0,250.0)));
float hairs=smoothstep(0.27,0.74,grain);
diffuseColor.rgb=mix(diffuseColor.rgb,bfHair*(0.60+0.55*grain),bfBeard*mask*(0.32+0.61*hairs));
`);
  };
  m.customProgramCacheKey=()=> 'bf-skin-studio-152';m.needsUpdate=true;skins.push({m,u});
 }});
 function headBounds(box){
  const h=box.max.y-box.min.y,b=new T.Box3(),p=new T.Vector3();
  body.updateMatrixWorld(true);
  body.traverse(o=>{if(!o.isMesh||!([].concat(o.material||[]).some(m=>/skin/i.test(m.name||''))))return;
   const n=o.geometry.attributes.position.count;
   for(let i=0;i<n;i++){o.getVertexPosition(i,p);p.applyMatrix4(o.matrixWorld);if(p.y>=box.max.y-h*.15)b.expandByPoint(p);}
  });
  if(b.isEmpty()){b.copy(box);b.min.y=box.max.y-h*.15;}
  return b;
 }
 function tint(root,skin,hair){
  root.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material||[])){if(!m.color)continue;const n=m.name||'',g=m.userData?.tint?.gain;if(/skin/i.test(n)&&Number.isFinite(g))m.color.set(skin).multiplyScalar(g);else if(/hair|eyebrow|eyelash/i.test(n)&&Number.isFinite(g))m.color.set(hair).multiplyScalar(g);}});
 }
 async function roupa(sex){
  // Na referência facial, não carregar o acessório de cabelo. A franja
  // disponível cobre olho e região lateral; mantenha a anatomia à vista.
  const cabelo=type==='face'?[]:[sex==='feminino'?'hair_bob02':'hair_short02'];
  const seq=++serial,files=[...cabelo,'clothing_tshirt','clothing_shorts',...(sex==='feminino'?['clothing_panties','clothing_bra']:['clothing_briefs'])];
  const settled=await Promise.allSettled(files.map(load));
  if(settled.some(x=>x.status==='rejected')){settled.filter(x=>x.status==='fulfilled').forEach(x=>dispose(x.value));throw Error('Vestuário ou cabelo indisponível');}
  const loaded=settled.map(x=>x.value);
  if(closed||seq!==serial){loaded.forEach(dispose);return}
  decor.forEach(o=>{group.remove(o);dispose(o)});decor=loaded;
  decor.forEach((o,i)=>{
   morph(o,sex);
   // Material clínico neutro, sem logotipos nem texturas de roupa manchadas.
   // O pequeno afastamento pela normal reduz a interseção da roupa com a
   // pele após a deformação; não modifica a malha anatômica.
   if(files[i]==='clothing_tshirt'||files[i]==='clothing_shorts')o.traverse(mesh=>{
    if(!mesh.isMesh)return;
    for(const m of [].concat(mesh.material||[])){
     for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','bumpMap','displacementMap']){
      m[k]?.dispose();m[k]=null;
     }
     m.color.set(files[i]==='clothing_tshirt'?'#657d87':'#485967');m.roughness=.9;m.metalness=0;
     m.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <skinning_vertex>','#include <skinning_vertex>\ntransformed += normalize(objectNormal) * 0.014;');};
     m.customProgramCacheKey=()=> 'bf-cloth-fit-20261129';m.needsUpdate=true;
    }
   });
   group.add(o);
  });
  currentSex=sex;shapeKey='';
 }
 function fit(s){
  group.updateMatrixWorld(true);
  const key=isDental?'dental':JSON.stringify([s.sex,s.shape||{}]);
  if(key!==shapeKey||!bounds){bounds=new T.Box3().setFromObject(body,true);if(!isDental){const b=headBounds(bounds);for(const {u} of skins){u.bfHeadMin.value.copy(b.min);u.bfHeadMax.value.copy(b.max);}}shapeKey=key;}
  const box=bounds,size=box.getSize(new T.Vector3());box.getCenter(target);
  if(!Number.isFinite(size.y)||size.length()===0)throw Error('Dimensão inválida');
  const h=Math.max(size.y,size.x/(camera.aspect||1));
  if(type==='face'){target.y=box.max.y-size.y*.072;distance=size.y*.37;}
  else if(isDental){distance=Math.max(size.x,size.y,size.z)*2.15;}
  else distance=h*1.75;
 }
 function draw(s){
  if(closed)return;last=s;
  if(!isDental){morph(body,s);tint(body,s.skin,s.hair);decor.forEach(o=>{morph(o,s);tint(o,s.skin,s.hair)});for(const {u} of skins){u.bfBeard.value=type==='face'&&s.sex==='masculino'&&s.beard?1:0;u.bfHair.value.set(s.hair);}}
  fit(s);const angle=s.angle*Math.PI/180,tilt=s.tilt*Math.PI/180,d=distance/s.zoom;
  camera.position.copy(target).add(new T.Vector3(Math.sin(angle)*Math.cos(tilt)*d,Math.sin(tilt)*d,Math.cos(angle)*Math.cos(tilt)*d));camera.lookAt(target);
  camera.near=Math.max(.001,d*.005);camera.far=Math.max(10,d*20);camera.updateProjectionMatrix();
  renderer.render(scene,camera);stage.dataset.bfRenderedSex=isDental?'denticao':s.sex;stage.dataset.bfRenderedHair=String(!isDental&&type!=='face');stage.dataset.bfRenderedBeard=String(!isDental&&type==='face'&&s.sex==='masculino'&&!!s.beard);stage.dataset.bfRenderedShape=JSON.stringify(s.shape||{});if(!isDental){let max=0,unexpected=0;group.traverse(o=>{const d=o.morphTargetDictionary,inf=o.morphTargetInfluences;if(!d||!inf)return;let active=0;for(const [key,i] of Object.entries(d)){if(!inf[i])continue;active++;if(!['gender_female','gender_male'].includes(key)&&!stems.some(stem=>key==='face_'+stem+'_decr'||key==='face_'+stem+'_incr'))unexpected++;}max=Math.max(max,active);});stage.dataset.bfActiveMorphs=String(max);stage.dataset.bfUnexpectedMorphs=String(unexpected);}
 }
 async function update(s){
  if(closed)return;last=s;
  if(isDental){draw(s);return;}
  if(!updating&&s.sex===currentSex){draw(s);return;}
  if(!updating)updating=(async()=>{
   try{
    while(!closed&&last.sex!==currentSex){const sex=last.sex;await roupa(sex);}
    if(!closed&&last)draw(last);
   }finally{updating=null;}
  })();
  return updating;
 }
 stage.replaceChildren(canvas);
 return {canvas,update,release};
}
