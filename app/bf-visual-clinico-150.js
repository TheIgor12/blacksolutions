/* BlackFlow: visualizador 3D de referência para os módulos clínicos.
   Modelos geométricos genéricos, não são anatomia individual nem orientação de aplicação.
   Sem rede, foto de paciente, armazenamento local, indicação de via, dose ou técnica.
   A marcação clínica continua no odontograma e nos mapas validados existentes. */
(function(){
'use strict';
if(window.BFVisualClinico150)return;
const perfis=Object.freeze({
 neutro:{nome:'Neutro',pele:'#c28d73',cabelo:'#49372e'},
 branco:{nome:'Branco',pele:'#e4b99f',cabelo:'#735039'},
 negro:{nome:'Negro',pele:'#75482f',cabelo:'#241b19'},
 indigena:{nome:'Indígena',pele:'#ad7652',cabelo:'#282222'},
 japones:{nome:'Japonês',pele:'#d4a586',cabelo:'#292727'},
 leste_asiatico:{nome:'Leste asiático',pele:'#cfa27c',cabelo:'#312927'},
 paquistanes:{nome:'Paquistanês',pele:'#ac7757',cabelo:'#302521'}
});
const formas=Object.freeze({nose_width:'Largura do nariz',jaw_width:'Largura da mandíbula',eye_spacing:'Distância entre os olhos',lips:'Volume dos lábios',cheekbones:'Maçãs do rosto'});
const vias=Object.freeze({im:'Intramuscular',ev:'Endovenosa',sc:'Subcutânea',id:'Intradérmica',an:'Anestesia'});
const dispositivos=['Não se aplica','Seringa','Scalp (agulha com asas)','Cateter periférico (Jelco)','Equipo','Cânula','Outro'];
const anestesias=['Tópica','Local infiltrativa','Bloqueio regional','Outra registrada'];
const lados=['Direito','Esquerdo','Central','Bilateral','Não se aplica'];
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options=(a,blank='Escolher')=>'<option value="">'+E(blank)+'</option>'+a.map(x=>'<option>'+E(x)+'</option>').join('');
const normalize=a=>((Number(a)%360)+360)%360;
const assetBase=typeof document!=='undefined'&&document.currentScript?.src?new URL('.',document.currentScript.src):null;
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
function mount(root,opts={}){
 if(!root||root.dataset.bfVisualReady)return;
 root.dataset.bfVisualReady='1';
 const type=opts.type||'face',dental=type==='dental',body=type==='body';
 let profile='neutro',sex='feminino',beard=false,angle=0,tilt=0,zoom=1,polys=[],drawn=[],drag=null,shape={};
 root.innerHTML='<div class="bfvc-controls">'+(dental?'':'<label>Modelo<select data-bfvc-sex><option value="feminino">Feminino</option><option value="masculino">Masculino</option></select></label><label>Perfil visual de referência<select data-bfvc-profile>'+Object.entries(perfis).map(([k,v])=>'<option value="'+k+'">'+E(v.nome)+'</option>').join('')+'</select></label>'+(body?'':'<label data-bfvc-beard-wrap hidden>Barba<select data-bfvc-beard><option value="0">Sem barba</option><option value="1">Com barba curta</option></select></label>'))+
 '<label>Rotação horizontal <span data-bfvc-angle>0°</span><input type="range" min="0" max="359" step="1" value="0" data-bfvc-rotate></label></div>'+(!dental&&!body?'<details class="bfvc-shape"><summary>Personalizar traços faciais</summary><p class="sub">Ajustes estéticos livres, independentes do perfil de pele. Não correspondem à etnia ou ao rosto real de um paciente.</p><div class="bfvc-controls">'+Object.entries(formas).map(([k,n])=>'<label>'+E(n)+'<input type="range" min="-0.7" max="0.7" step="0.1" value="0" data-bfvc-shape="'+k+'"></label>').join('')+'</div></details>':'')+'<canvas width="560" height="'+(body?650:430)+'" tabindex="0" aria-label="Modelo tridimensional de referência. Setas giram o modelo." data-bfvc-canvas></canvas><div data-bfvc-detailed hidden style="min-width:0;max-width:100%"></div><div class="bfvc-buttons"><button type="button" class="btn ghost" data-bfvc-real>Modelo texturizado</button><button type="button" class="btn ghost" data-bfvc-map>Mapa de marcação</button></div><p role="status" data-bfvc-model-status></p><div class="bfvc-buttons"><button type="button" class="btn ghost" data-bfvc-view="0">Frente</button><button type="button" class="btn ghost" data-bfvc-view="90">Perfil</button><button type="button" class="btn ghost" data-bfvc-view="180">Costas</button><button type="button" class="btn ghost" data-bfvc-view="270">Outro perfil</button><button type="button" class="btn ghost" data-bfvc-zoom="-1">− Zoom</button><button type="button" class="btn ghost" data-bfvc-zoom="1">+ Zoom</button><button type="button" class="btn ghost" data-bfvc-reset>Redefinir</button></div><p class="sub">Arraste para girar 360° no eixo horizontal. Os modelos são referências visuais genéricas, não reproduzem a anatomia do paciente. '+(dental?'Para abrir o registro de um dente, use o odontograma ou Mapa de marcação.':body?'A marcação corporal identifica uma região informada pela profissional, não um local indicado de aplicação.':'Para registrar regiões faciais, use o mapa validado abaixo. O perfil visual não é salvo no cadastro do paciente.')+'</p>';
 const cv=root.querySelector('canvas'),ctx=cv.getContext('2d');if(!ctx)return;
 const q=s=>root.querySelector(s);
 let detailed=null,loading=false,mode='map';
 const stage=q('[data-bfvc-detailed]'),status=q('[data-bfvc-model-status]');
 const state=()=>({angle,tilt,zoom,sex,beard,shape:{...shape},skin:perfis[profile].pele,hair:perfis[profile].cabelo});
 const showMap=(msg='Mapa de referência para selecionar regiões ou dentes.')=>{mode='map';stage.hidden=true;cv.hidden=false;status.textContent=msg;q('[data-bfvc-map]').setAttribute('aria-pressed','true');q('[data-bfvc-real]').setAttribute('aria-pressed','false');};
 const fail=()=>{detailed?.release();detailed=null;loading=false;showMap('Modelo texturizado indisponível neste dispositivo. Mapa anterior preservado.');};
 async function showDetail(){
  if(loading||!assetBase||!root.isConnected)return;
  mode='detail';loading=true;status.textContent='Carregando modelo 3D local…';q('[data-bfvc-map]').setAttribute('aria-pressed','false');q('[data-bfvc-real]').setAttribute('aria-pressed','true');
  try{if(!detailed){const mod=await import(new URL('vendor/bf-modelos-151.mjs',assetBase).href);if(!root.isConnected)return;detailed=await mod.criar(stage,{type,decidua:!!opts.order&&opts.order.flat().length===20});const c=detailed.canvas;c.tabIndex=0;bindDrag(c,false);}
  await detailed.update(state());if(!root.isConnected||mode!=='detail')return;await detailed.update(state());if(!root.isConnected||mode!=='detail')return;stage.hidden=false;cv.hidden=true;status.textContent='Modelo texturizado genérico. Para registrar marcas, use Mapa de marcação ou os campos clínicos.';
  }catch(_){fail()}finally{loading=false;}
 }
 q('[data-bfvc-real]').onclick=showDetail;q('[data-bfvc-map]').onclick=()=>showMap();
 function ell(x,y,z,rx,ry,rz,color,id='',roll=0){
  const vertices=[],N=24,M=16,c=Math.cos(roll),s=Math.sin(roll),base=rgb(color);
  for(let j=0;j<=M;j++)for(let i=0;i<N;i++){
   const t=Math.PI*j/M,a=2*Math.PI*i/N,xx=rx*Math.sin(t)*Math.cos(a),yy=ry*Math.cos(t),zz=rz*Math.sin(t)*Math.sin(a);
   vertices.push([x+xx*c-yy*s,y+xx*s+yy*c,z+zz]);
  }
  for(let j=0;j<M;j++)for(let i=0;i<N;i++){let k=j*N+i,l=j*N+(i+1)%N;
   polys.push({v:[vertices[k],vertices[k+N],vertices[l+N],vertices[l]],color:base,id});
  }
 }
 function head(scale=1,Y=0,Z=0){
  const p=perfis[profile],m=sex==='masculino',w=m?.65:.59,skin=p.pele;
  const e=(x,y,z,a,b,c,col,id='')=>ell(x*scale,Y+y*scale,Z+z*scale,a*scale,b*scale,c*scale,col,id);
  e(0,-.88,-.04,.29,.55,.30,skin,'Pescoço');
  e(0,0,0,w,.89,.62,skin,'Cabeça');
  e(0,-.39,.17,m?.49:.43,.44,.44,skin,'Cabeça');
  e(0,-.62,.30,.27,.22,.26,skin,'Cabeça');
  for(const sign of [-1,1]){
   e(sign*(w+.025),-.04,0,.14,.25,.13,skin,'Cabeça');
   e(sign*.23,.10,.536,.14,.078,.087,'#f0e6d8');
   e(sign*.23,.10,.606,.061,.064,.023,'#392f28');
   e(sign*.23,.10,.624,.029,.034,.012,'#171719');
   e(sign*.23,.235,.523,.16,.032,.036,p.cabelo);
  }
  e(0,-.045,.58,.107,.25,.185,skin,'Cabeça');
  e(0,-.23,.63,.157,.093,.14,skin,'Cabeça');
  e(0,-.43,.535,.22,.045,.085,'#9c625b');
  e(0,-.485,.53,.19,.043,.076,'#b67b72');
  e(0,.59,-.07,w*1.04,.43,.64,p.cabelo,'Cabeça');
  if(!m){e(-w*.86,.02,-.20,.15,.73,.40,p.cabelo,'Cabeça');e(w*.86,.02,-.20,.15,.73,.40,p.cabelo,'Cabeça');}
  if(m&&beard){e(0,-.62,.28,.38,.23,.27,p.cabelo,'Cabeça');e(-.36,-.36,.21,.17,.26,.26,p.cabelo,'Cabeça');e(.36,-.36,.21,.17,.26,.26,p.cabelo,'Cabeça');e(0,-.43,.54,.20,.045,.08,'#9c625b');}
 }
 function build(){
  polys=[];
  if(dental){
   const orders=opts.order||[[18,17,16,15,14,13,12,11],[21,22,23,24,25,26,27,28],[48,47,46,45,44,43,42,41],[31,32,33,34,35,36,37,38]];
   orders.forEach((row,q)=>{const upper=q<2,right=q%2===0;
    row.forEach((n,i)=>{let fromMid=right?row.length-i:i+1,a=fromMid/(row.length+1)*1.42,sign=right?-1:1;
     let x=sign*Math.sin(a)*1.43,z=Math.cos(a)*1.20,y=upper?.48:-.48;
     const c=opts.colors?.[n]||'#ede9da',w=n%10>=6?.18:.14;
     ell(x,y,z,w,.25,.19,c,String(n));
     ell(x,y+(upper?.17:-.17),z,w,.13,.2,c,String(n));
    });
   });
  }else if(body){
   const skin=perfis[profile].pele,m=sex==='masculino',w=m?.65:.56,top='#8395a5',shorts='#596c80';
   head(.44,2.68);
   ell(0,1.72,0,w,.79,.34,top,'Tronco');
   ell(0,.83,0,m?.46:.53,.51,.33,shorts,'Quadril');
   for(const sign of [-1,1]){
    const side=sign<0?'Direito':'Esquerdo';
    ell(sign*.43,2.04,0,.23,.24,.23,top,'Ombro '+side);
    ell(sign*.72,1.53,0,.18,.53,.18,skin,'Braço '+side,sign*.26);
    ell(sign*.88,.70,0,.15,.44,.14,skin,'Antebraço '+side,sign*.12);
    ell(sign*.92,.23,0,.13,.24,.12,skin,'Mão '+side);
    ell(sign*.29,.14,0,.25,.71,.24,shorts,'Coxa '+side);
    ell(sign*.29,-.56,0,.18,.24,.19,skin,'Joelho '+side);
    ell(sign*.30,-1.14,0,.17,.58,.19,skin,'Perna '+side);
    ell(sign*.30,-1.80,.12,.20,.13,.33,skin,'Pé '+side);
   }
  }else head();
 }
 function render(){
  const a=angle*Math.PI/180,t=tilt*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),ct=Math.cos(t),st=Math.sin(t),unit=(body?cv.height/5.6:dental?cv.width/4.1:cv.height/2.75)*zoom;
  const shift=body?.56:dental?0:-.15;
  const transform=p=>{const x=p[0]*ca+p[2]*sa,z=p[2]*ca-p[0]*sa,y=p[1]-shift;return [x,y*ct-z*st,z*ct+y*st]};
  const project=p=>[cv.width/2+p[0]*unit,cv.height/2-p[1]*unit];
  ctx.fillStyle='#edf1f6';ctx.fillRect(0,0,cv.width,cv.height);
  const visible=[];
  for(const p of polys){
   const v=p.v.map(transform),u=v[1].map((n,i)=>n-v[0][i]),w=v[2].map((n,i)=>n-v[0][i]);
   const normal=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
   const mag=Math.hypot(...normal);if(mag<1e-8)continue;
   normal[0]*=-1;normal[1]*=-1;normal[2]*=-1;if(normal[2]<0)continue;
   const light=.58+.42*Math.max(0,(normal[0]*-.25+normal[1]*.4+normal[2]*.88)/mag);
   visible.push({p:p.v,id:p.id,v:v.map(project),z:v.reduce((n,x)=>n+x[2],0)/4,color:'rgb('+p.color.map(x=>Math.round(x*light)).join(',')+')'});
  }
  visible.sort((a,b)=>a.z-b.z);drawn=visible;
  for(const p of visible){ctx.beginPath();p.v.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));ctx.closePath();ctx.fillStyle=p.color;ctx.strokeStyle=p.color;ctx.lineWidth=.65;ctx.fill();ctx.stroke();}
  q('[data-bfvc-angle]').textContent=Math.round(angle)+'°';q('[data-bfvc-rotate]').value=String(Math.round(angle)%360);
  if(mode==='detail'&&detailed&&!loading)detailed.update(state()).catch(fail);
 }
 function rotate(a){angle=normalize(a);render();}
 function selectAt(e){if(!opts.onPick)return;const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*cv.width/r.width,y=(e.clientY-r.top)*cv.height/r.height;
  for(let i=drawn.length-1;i>=0;i--){const p=drawn[i];if(!p.id)continue;ctx.beginPath();p.v.forEach((v,j)=>j?ctx.lineTo(...v):ctx.moveTo(...v));ctx.closePath();if(ctx.isPointInPath(x,y)){opts.onPick(p.id);break;}}
 }
 q('[data-bfvc-rotate]').addEventListener('input',e=>rotate(e.target.value));
 q('[data-bfvc-sex]')?.addEventListener('change',e=>{sex=e.target.value;const b=q('[data-bfvc-beard-wrap]');if(b)b.hidden=sex!=='masculino';build();render()});
 q('[data-bfvc-profile]')?.addEventListener('change',e=>{if(perfis[e.target.value])profile=e.target.value;build();render()});
 q('[data-bfvc-beard]')?.addEventListener('change',e=>{beard=e.target.value==='1';build();render()});
 root.querySelectorAll('[data-bfvc-shape]').forEach(el=>el.addEventListener('change',()=>{shape[el.dataset.bfvcShape]=Number(el.value);render();}));
 root.querySelectorAll('[data-bfvc-view]').forEach(b=>b.onclick=()=>rotate(b.dataset.bfvcView));
 root.querySelectorAll('[data-bfvc-zoom]').forEach(b=>b.onclick=()=>{zoom=Math.max(.7,Math.min(1.6,zoom+.15*Number(b.dataset.bfvcZoom)));render()});
 q('[data-bfvc-reset]').onclick=()=>{tilt=0;zoom=1;rotate(0)};
 function bindDrag(surface,pick){
 surface.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,a:angle,t:tilt,moved:false};surface.setPointerCapture?.(e.pointerId)});
 surface.addEventListener('pointermove',e=>{if(!drag)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved){tilt=Math.max(-35,Math.min(35,drag.t+dy*.3));rotate(drag.a+dx*.9)}});
 surface.addEventListener('pointerup',e=>{if(pick&&drag&&!drag.moved)selectAt(e);drag=null});surface.addEventListener('pointercancel',()=>{drag=null});
 surface.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowUp'||e.key==='ArrowDown'){tilt=Math.max(-35,Math.min(35,tilt+(e.key==='ArrowUp'?5:-5)));render()}else rotate(angle+(e.key==='ArrowRight'?15:-15))}});
 }
 bindDrag(cv,true);build();render();
 // Carrega o modelo texturizado como padrão; o mapa de marcação permanece a um clique.
 showDetail();
}
function html(type){
 if(type==='face'||type==='body')return ''; // Não exibe modelos humanos reprovados; mapas clínicos existentes permanecem.
 return '<details class="bfvc-panel" data-bfvc-panel="'+type+'"><summary>Visualizador 3D • 360°</summary><div data-bfvc-model></div></details>';
}
function attach(root,opts){
 if(!root)return;
 const run=()=>{if(root.open)mount(root.querySelector('[data-bfvc-model]'),opts)};
 root.addEventListener('toggle',run);run();
}
function routeHTML(){
 return '<section class="card bf-em-bloco bfvc-panel" id="bfvc-routes"><h2>Aplicações realizadas</h2><p>Registro retrospectivo na evolução clínica. Não recomenda locais, produtos, doses, dispositivos ou técnicas.</p><div class="bfvc-controls"><label>Via / categoria<select name="via">'+options(Object.values(vias))+'</select></label><label data-bfvc-anesthesia hidden>Tipo de anestesia<select name="anestesia">'+options(anestesias)+'</select></label></div><div data-bfvc-body></div><form data-bfvc-note><div class="bfvc-controls"><label>Região informada<input name="regiao" maxlength="100" required></label><label>Lado<select name="lado" required>'+options(lados)+'</select></label><label>Produto utilizado<input name="produto" maxlength="180" required></label><label>Quantidade registrada<input name="quantidade" maxlength="30" required></label><label>Unidade informada<input name="unidade" maxlength="24" required></label><label>Lote<input name="lote" maxlength="100" required></label><label>Validade<input name="validade" type="date" required></label><label>Dispositivo<select name="dispositivo" required>'+options(dispositivos)+'</select></label></div><label>Observações<textarea name="obs" rows="3" maxlength="900"></textarea></label><label class="bfvc-check"><input type="checkbox" name="realizada" required> Confirmo que este procedimento foi realizado e revisei os dados.</label><button type="submit" class="btn">Confirmar na evolução clínica</button><p role="status" data-bfvc-status></p></form></section>';
}
function attachRoutes(root,opts){
 if(!root)return;
 const form=root.querySelector('form'),via=root.querySelector('[name=via]'),an=root.querySelector('[name=anestesia]'),status=root.querySelector('[data-bfvc-status]'),button=form.querySelector('button');
 let pending=null,busy=false;
 via.onchange=()=>{an.closest('label').hidden=via.value!==vias.an;if(via.value!==vias.an)an.value='';const model=root.querySelector('[data-bfvc-body]');model.hidden=!via.value;if(via.value&&!model.dataset.ready){model.dataset.ready='1';model.innerHTML='<p class="sub">Referência corporal temporária em vistas fixas. Toque na região de referência ou informe a região efetivamente tratada no campo abaixo. A figura não indica locais seguros de aplicação.</p><div class="bfvc-buttons"><button class="btn ghost" type="button" data-bfvc-vista="frente" aria-pressed="true">Frente</button><button class="btn ghost" type="button" data-bfvc-vista="costas" aria-pressed="false">Costas</button></div><figure style="margin:8px auto;text-align:center"><img alt="Referência corporal frontal" src="estetmapa/corpo_frente.webp" style="width:min(100%,300px);height:auto"></figure>';const img=model.querySelector('img');img.style.cursor='pointer';img.addEventListener('click',async e=>{if(busy||pending||!opts.pickRegion)return;const r=img.getBoundingClientRect(),v=img.getAttribute('src').includes('costas')?'corpo_costas':'corpo_frente';try{const n=await opts.pickRegion(v,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);if(n&&root.isConnected&&!busy&&!pending)form.elements.regiao.value=n}catch(_){status.textContent='Informe a região manualmente.'}});model.querySelectorAll('[data-bfvc-vista]').forEach(b=>b.onclick=()=>{const v=b.dataset.bfvcVista;img.src='estetmapa/corpo_'+v+'.webp';img.alt='Referência corporal: '+v;model.querySelectorAll('[data-bfvc-vista]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});}};via.onchange();
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!opts.current())return;
  const v=Object.fromEntries(new FormData(form));v.via=via.value;v.anestesia=an.value;
  if(!Object.values(vias).includes(v.via)||v.via===vias.an&&!anestesias.includes(v.anestesia)||!form.reportValidity()||!v.realizada){status.textContent='Preencha os campos e confirme a realização.';return}
  const prod=String(v.produto||'').trim();
  if(!prod||opts.blocked(prod)){status.textContent='Produto não disponível para registro.';return}
  for(const k of ['regiao','quantidade','unidade','lote'])if(!String(v[k]||'').trim()){status.textContent='Preencha os campos obrigatórios.';return}
  const text='Aplicação já realizada | '+v.via+(v.anestesia?' / '+v.anestesia:'')+'\nRegião: '+v.regiao+' | Lado: '+v.lado+'\nProduto: '+prod+'\nQuantidade informada: '+v.quantidade+' '+v.unidade+'\nLote: '+v.lote+' | Validade: '+v.validade+'\nDispositivo: '+v.dispositivo+'\nObservações: '+(v.obs||'');
  if(pending&&pending.text!==text){status.textContent='Confira o histórico antes de alterar uma gravação ainda não confirmada.';return}
  if(!pending)pending={id:crypto.randomUUID(),text};
  busy=true;button.disabled=true;status.textContent='Confirmando no prontuário…';
  try{await opts.save(pending);if(!opts.current()||!root.isConnected)return;pending=null;form.reset();via.value='';via.onchange();status.textContent='Registro confirmado na evolução clínica.';}
  catch(_){if(root.isConnected)status.textContent='Não foi possível confirmar. Verifique a conexão e tente novamente sem modificar os dados.';}
  finally{busy=false;button.disabled=false;}
 });
}
window.BFVisualClinico150=Object.freeze({html,attach,routeHTML,attachRoutes,normalize,perfis,vias});
if(typeof document!=='undefined')document.head.insertAdjacentHTML('beforeend','<style>.bfvc-panel{border:1px solid var(--line,#dce3ed);border-radius:12px;padding:12px;margin:12px 0;min-width:0}.bfvc-panel summary{cursor:pointer;font-weight:650;min-height:40px}.bfvc-panel canvas{display:block;width:100%;max-width:560px;height:auto;margin:10px auto;background:#edf1f6;border-radius:10px;touch-action:none;cursor:grab}.bfvc-panel canvas:active{cursor:grabbing}.bfvc-controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:8px}.bfvc-controls label,.bfvc-panel form label{display:flex;flex-direction:column;min-width:0;gap:4px}.bfvc-panel select,.bfvc-panel input:not([type=checkbox]):not([type=range]),.bfvc-panel textarea{width:100%;min-width:0;box-sizing:border-box;font:inherit;font-size:16px;min-height:46px}.bfvc-panel input[type=range]{width:100%;min-width:0}.bfvc-buttons{display:flex;flex-wrap:wrap;gap:6px}.bfvc-buttons .btn{flex:1 1 100px;min-height:44px;width:auto!important}.bfvc-panel [hidden]{display:none!important}.bfvc-panel .bfvc-check{display:flex;flex-direction:row;align-items:center;gap:8px;margin:10px 0}.bfvc-panel .bfvc-check input{width:22px;height:22px}.bfvc-panel,.bfvc-panel form,.bfvc-panel [data-bfvc-model],.bfvc-panel [data-bfvc-body],.bfvc-controls,.bfvc-buttons{min-width:0;max-width:100%;box-sizing:border-box}.bfvc-panel canvas{max-width:min(100%,560px)}.bfvc-panel select,.bfvc-panel input,.bfvc-panel textarea{max-width:100%;min-inline-size:0;max-inline-size:100%}.bfvc-panel form label{overflow-wrap:anywhere}.bfvc-panel .bfvc-check input{flex:0 0 22px}.bfvc-shape{border:1px solid var(--line,#dce3ed);border-radius:10px;padding:8px;margin:8px 0}.bfvc-shape summary{min-height:30px}.bfvc-buttons [aria-pressed=true]{border-color:#315ce7;color:#244bc8;background:#edf2ff}@media(max-width:520px){.bfvc-controls{grid-template-columns:minmax(0,1fr)}.bfvc-panel .bfvc-buttons .btn{flex:1 1 calc(50% - 6px);min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere}.bfvc-panel input[type=date]{display:block;width:100%;min-width:0;-webkit-appearance:none;appearance:none}}</style>');
})();
