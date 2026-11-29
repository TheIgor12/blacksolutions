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
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 const scene=new T.Scene();scene.background=new T.Color(0xe8edf4);
 scene.add(new T.HemisphereLight(0xffffff,0x8898ac,2.4));
 for(const [x,y,z,p] of [[3,5,6,3],[-4,2,1,1.4],[1,4,-4,2]]){const l=new T.DirectionalLight(0xffffff,p);l.position.set(x,y,z);scene.add(l)}
 const camera=new T.PerspectiveCamera(36,560/(type==='body'?650:430),.001,100);
 const group=new T.Group();scene.add(group);
 let body,decor=[],currentSex='',serial=0,closed=false,last=null,target=new T.Vector3(),distance=3;
 const isDental=type==='dental';
 const canvas=renderer.domElement;canvas.style.cssText='width:100%;height:auto;display:block;touch-action:none;cursor:grab';
 canvas.setAttribute('aria-label','Modelo tridimensional texturizado de referência');
 function release(){if(closed)return;closed=true;serial++;dispose(group);renderer.dispose();renderer.forceContextLoss();canvas.remove();observer.disconnect()}
 const observer=new MutationObserver(()=>{if(!stage.isConnected)release()});observer.observe(document.body,{subtree:true,childList:true});
 try{body=await load(isDental?(decidua?'denticao-decidua':'denticao-permanente'):'base_body');if(closed||!stage.isConnected)throw Error('Visor encerrado');group.add(body);}catch(e){release();throw e}
 function morph(root,sex){
  root.traverse(o=>{const d=o.morphTargetDictionary,inf=o.morphTargetInfluences;if(!d||!inf)return;for(const k of ['gender_female','gender_male'])if(d[k]!==undefined)inf[d[k]]=k==='gender_'+(sex==='feminino'?'female':'male')?1:0});
 }
 function tint(root,skin,hair){
  root.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material||[])){if(!m.color)continue;const n=m.name||'',g=m.userData?.tint?.gain;if(/skin/i.test(n)&&Number.isFinite(g))m.color.set(skin).multiplyScalar(g);else if(/hair|eyebrow|eyelash/i.test(n)&&Number.isFinite(g))m.color.set(hair).multiplyScalar(g);}});
 }
 async function roupa(sex){
  const seq=++serial,files=[sex==='feminino'?'hair_bob02':'hair_short02','clothing_tshirt','clothing_shorts',...(sex==='feminino'?['clothing_panties','clothing_bra']:['clothing_briefs'])];
  const loaded=await Promise.all(files.map(load));
  if(closed||seq!==serial){loaded.forEach(dispose);return}
  decor.forEach(o=>{group.remove(o);dispose(o)});decor=loaded;
  decor.forEach(o=>{morph(o,sex);group.add(o)});
  currentSex=sex;if(last)draw(last);
 }
 function fit(){
  group.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(body),size=box.getSize(new T.Vector3());box.getCenter(target);
  if(!Number.isFinite(size.y)||size.length()===0)throw Error('Dimensão inválida');
  const h=Math.max(size.y,size.x/(camera.aspect||1));
  if(type==='face'){target.y=box.max.y-size.y*.085;distance=size.y*.54;}
  else if(isDental){distance=Math.max(size.x,size.y,size.z)*2.15;}
  else distance=h*1.75;
 }
 function draw(s){
  if(closed)return;last=s;
  if(!isDental){morph(body,s.sex);tint(body,s.skin,s.hair);decor.forEach(o=>{morph(o,s.sex);tint(o,s.skin,s.hair)})}
  fit();const angle=s.angle*Math.PI/180,tilt=s.tilt*Math.PI/180,d=distance/s.zoom;
  camera.position.copy(target).add(new T.Vector3(Math.sin(angle)*Math.cos(tilt)*d,Math.sin(tilt)*d,Math.cos(angle)*Math.cos(tilt)*d));camera.lookAt(target);
  camera.near=Math.max(.001,d*.005);camera.far=Math.max(10,d*20);camera.updateProjectionMatrix();
  renderer.render(scene,camera);
 }
 let requested='';
 async function update(s){
  if(closed)return;last=s;
  if(!isDental&&s.sex!==currentSex){
   if(requested===s.sex)return;
   requested=s.sex;
   try{await roupa(s.sex)}finally{requested=''}
  }
  if(!closed&&last)draw(last);
 }
 stage.replaceChildren(canvas);
 return {canvas,update,release};
}
