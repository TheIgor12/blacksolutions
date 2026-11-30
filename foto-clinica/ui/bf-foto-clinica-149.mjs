/* BlackFlow: foto clínica normalizada. Corrige orientação, preserva o arquivo
   de origem sem transmiti-lo e grava apenas a cópia sem metadados. Não simula. */
import {cleanPng,sha256,verifyPng,maxPngBytes,maxFotoLado,maxFotoPixels} from '../api/png.mjs?v=1.50.17';
export const vistas={frontal:'Frontal',perfil_direito:'Perfil direito',perfil_esquerdo:'Perfil esquerdo',obliqua_direita:'Três quartos à direita',obliqua_esquerda:'Três quartos à esquerda'};
export function podeCompararFotos(a,b){
 return !!a?.foto_vista&&a.foto_vista===b?.foto_vista&&
   (a.foto_vista!=='frontal'||(['repouso','contracao'].includes(a.foto_expressao)&&a.foto_expressao===b.foto_expressao));
}
const fotoUuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const expLabel={repouso:'Em repouso',contracao:'Em contração'};
function fotoNormalizada(f,c){
 return f?.tipo==='fotografia'&&fotoUuid.test(f.id)&&Object.hasOwn(vistas,f.foto_vista)&&(f.foto_vista==='frontal'?podeCompararFotos(f,f):f.foto_expressao==null)&&
   f.storage_path===c.clinica+'/'+c.ficha+'/foto-clinica/'+f.id+'.png';
}
function descricaoFoto(f){
 const d=new Date(f.criado_em);
 const data=Number.isFinite(+d)?d.toLocaleString('pt-BR'):'Data não informada';
 return [data,vistas[f.foto_vista],expLabel[f.foto_expressao]].filter(Boolean).join(' · ');
}
function urlPrivada(s,c,f){
 const base=new URL(c.sb.supabaseUrl);
 const u=new URL(s);
 if(u.origin!==base.origin||u.username||u.password||u.protocol!=='https:'||
   u.pathname!=='/storage/v1/object/sign/bf-prontuarios/'+f.storage_path||!u.searchParams.has('token'))throw Error('Endereço de foto inválido');
 return u.href;
}
export function montarComparacaoClinica(el,{contexto}){
 const inicial=contexto();
 if(!inicial)return ()=>{};
 const vigente=()=>{const c=contexto();return c&&c.clinica===inicial.clinica&&c.ficha===inicial.ficha&&
   c.paciente===inicial.paciente&&c.usuario===inicial.usuario&&c.sb===inicial.sb&&el.isConnected;};
 el.innerHTML=`<details><summary>Comparar fotos de evolução</summary>
 <p>Mostra até 100 anexos recentes desta ficha. Use fotos da mesma vista e, na frontal, da mesma expressão.</p>
 <p data-fc-comparar-status role="status">Abra para carregar as fotos.</p>
 <div data-fc-escolha hidden>
  <label>Primeira foto <select data-fc-a style="width:100%;height:46px;font-size:16px"></select></label>
  <label>Segunda foto <select data-fc-b style="width:100%;height:46px;font-size:16px"></select></label>
  <button type="button" class="btn ghost" data-fc-ver disabled>Comparar fotos</button>
 </div>
 <div data-fc-fotos hidden><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
  <figure style="margin:0;min-width:0"><img alt="Primeira foto de evolução" referrerpolicy="no-referrer" style="width:100%;object-fit:contain"><figcaption></figcaption></figure>
  <figure style="margin:0;min-width:0"><img alt="Segunda foto de evolução" referrerpolicy="no-referrer" style="width:100%;object-fit:contain"><figcaption></figcaption></figure>
 </div></div></details>`;
 const q=s=>el.querySelector(s), details=q('details'), status=q('[data-fc-comparar-status]'), escolha=q('[data-fc-escolha]');
 const a=q('[data-fc-a]'), b=q('[data-fc-b]'), ver=q('[data-fc-ver]'), fotos=q('[data-fc-fotos]');
 const imgs=Array.from(fotos.querySelectorAll('img')), caps=Array.from(fotos.querySelectorAll('figcaption'));
 let n=0,lista=null,lendo=false,ativa=true;
 const clear=()=>{n++;fotos.hidden=true;imgs.forEach(i=>i.removeAttribute('src'));caps.forEach(c=>{c.textContent='';});};
 const pares=()=>[a.value,b.value].map(id=>lista?.find(f=>f.id===id));
 function escolhaMudou(){
  clear();const [x,y]=pares();
  ver.disabled=!x||!y||x.id===y.id||!podeCompararFotos(x,y)||!vigente();
  status.textContent=x&&y&&ver.disabled?'Escolha duas fotos diferentes da mesma vista e expressão.':'Selecione duas fotos do mesmo tipo de captura.';
 }
 async function carregar(){
  if(!ativa||!details.open){clear();lista=null;return;}
  if(lista||lendo||!vigente())return;
  lendo=true;status.textContent='Carregando fotos desta ficha…';
  try{
   const r=await inicial.sb.from('bf_anexos_clinicos').select('id,tipo,storage_path,criado_em,foto_vista,foto_expressao')
    .eq('clinica_id',inicial.clinica).eq('prontuario_id',inicial.ficha).eq('tipo','fotografia')
    .order('criado_em',{ascending:false}).order('id',{ascending:false}).limit(100);
   if(!ativa||!vigente())return;
   if(r.error)throw r.error;
   lista=(r.data||[]).filter(f=>fotoNormalizada(f,inicial));
   if(!lista.length){status.textContent='Nenhuma foto de evolução com vista registrada nesta ficha.';return;}
   for(const s of [a,b]){
    s.replaceChildren(new Option('Escolher foto',''));
    lista.forEach(f=>s.add(new Option(descricaoFoto(f),f.id)));
   }
   escolha.hidden=false;escolhaMudou();
  }catch(_){if(ativa&&vigente())status.textContent='A comparação não está disponível para esta ficha.';}
  finally{lendo=false;}
 }
 details.addEventListener('toggle',carregar);
 a.onchange=b.onchange=escolhaMudou;
 ver.onclick=async()=>{
  const fs=pares(), [x,y]=fs;
  if(!ativa||!details.open||!vigente()||!x||!y||x.id===y.id||!podeCompararFotos(x,y))return;
  clear();const rodada=n;
  ver.disabled=true;status.textContent='Abrindo duas fotos clínicas privadas…';
  try{
   const urls=await Promise.all(fs.map(async f=>{
    const r=await inicial.sb.storage.from('bf-prontuarios').createSignedUrl(f.storage_path,60);
    if(r.error||!r.data?.signedUrl)throw Error('Foto indisponível');
    return urlPrivada(r.data.signedUrl,inicial,f);
   }));
   if(!ativa||rodada!==n||!details.open||!vigente())return;
   urls.forEach((url,i)=>{imgs[i].src=url;caps[i].textContent=descricaoFoto(fs[i]);});
   fotos.hidden=false;status.textContent='Fotos lado a lado, sem avaliação automática do tratamento.';
  }catch(_){if(ativa&&rodada===n&&vigente())status.textContent='Não foi possível abrir as duas fotos privadas.';}
  finally{if(ativa&&rodada===n&&vigente())ver.disabled=false;}
 };
 return ()=>{ativa=false;details.removeEventListener('toggle',carregar);clear();el.replaceChildren();};
}
export async function normalizar(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file?.type)||!file.size||file.size>maxPngBytes)throw Error('Escolha JPG, PNG ou WebP de até 20 MB.');
 const fonte=await sha256(await file.arrayBuffer());
 const url=URL.createObjectURL(file);
 try{
  const i=new Image();i.src=url;await i.decode();
  if(!i.naturalWidth||!i.naturalHeight||Math.max(i.naturalWidth,i.naturalHeight)>maxFotoLado||i.naturalWidth*i.naturalHeight>maxFotoPixels)
   throw Error('Imagem acima de 24 megapixels ou de 8.192 pixels por lado. Nenhuma foto foi gravada.');
  const c=document.createElement('canvas');
  c.width=i.naturalWidth;c.height=i.naturalHeight;
  const ctx=c.getContext('2d',{alpha:false});
  ctx.fillStyle='#f2f0f6';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(i,0,0,c.width,c.height);
  const png=await new Promise((ok,fail)=>c.toBlob(b=>b?ok(b):fail(Error('Não foi possível normalizar.')),'image/png'));
  if(png.size>maxPngBytes)throw Error('A cópia sem redução passou de 20 MB. Use uma foto no modo padrão da câmera. Nenhuma foto foi gravada.');
  const clean=cleanPng(new Uint8Array(await png.arrayBuffer()));
  const dim=await verifyPng(clean);
  return {...dim,bytes:clean,fonte};
 }finally{URL.revokeObjectURL(url);}
}
export function montarFotoClinica(el,{contexto,enviar,concluiu=()=>{},previa=()=>{}}){
 el.innerHTML=`<section aria-labelledby="titulo-foto-clinica" class="card">
 <h2 id="titulo-foto-clinica">Foto de evolução</h2><p>Guardar somente o registro clínico do atendimento. Simulações não são aceitas neste fluxo.</p>
 <details><summary>Padronizar a captura</summary><p>Use a marca fixa a cerca de 1,20 m, a lente principal, luz difusa frontal ou duas fontes a 45 graus e fundo liso sem branco puro. Sem flash direto. Mantenha os olhos na altura da câmera, sem maquiagem, com cabelo preso e sem brincos grandes.</p></details>
 <div style="display:grid;gap:8px;margin-bottom:12px"><button id="bfFCTirar" type="button" class="btn" style="min-height:44px">Tirar foto com a câmera</button>
 <input id="bfFCCamera" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden>
 <label for="bfFCArquivo">Ou escolher foto da galeria</label><input id="bfFCArquivo" type="file" accept="image/jpeg,image/png,image/webp" style="width:100%;min-height:46px;font-size:16px"></div>
 <label for="bfFCVista">Vista</label><select id="bfFCVista" style="width:100%;min-height:46px;font-size:16px"><option value="">Escolher</option>${Object.entries(vistas).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select>
 <div id="bfFCExpCaixa" hidden><label for="bfFCExp">Expressão frontal</label><select id="bfFCExp" style="width:100%;min-height:46px;font-size:16px"><option value="">Escolher</option><option value="repouso">Em repouso</option><option value="contracao">Em contração</option></select></div>
 <figure id="bfFCPreview" tabindex="-1" hidden><img alt="Prévia da cópia clínica sem metadados" style="display:block;max-width:100%;max-height:420px;width:auto;height:auto"><figcaption>Cópia com a resolução da captura, sem os metadados da câmera. O original fica intacto no aparelho.</figcaption></figure>
 <label><input id="bfFCConfirma" type="checkbox"> Conferi o paciente, a vista, o lado quando houver e confirmei que esta é uma foto clínica, não uma simulação.</label>
 <div><button id="bfFCGuardar" class="btn" style="min-height:44px" type="button" disabled>Guardar foto no prontuário</button><button id="bfFCLimpar" class="btn ghost" style="min-height:44px" type="button">Limpar</button></div>
 <p id="bfFCStatus" role="status">Selecione a foto e confira a vista.</p></section>`;
 const fields=new Map([...el.querySelectorAll('[id^=bfFC]')].map(x=>[x.id.slice(4),x]));
 const $=k=>fields.get(k);
 let generation=0,prepared=null,busy=false,preview='',valid=true;
 const foto=$('Preview').querySelector('img');
 const status=t=>{$('Status').textContent=t;};
 const same=c=>{const x=contexto();return valid&&!!x&&!!c&&c.ficha===x.ficha&&c.paciente===x.paciente&&c.clinica===x.clinica&&c.usuario===x.usuario&&c.sb===x.sb;};
 const form=()=>[$('Vista').value,$('Exp').value];
 function habilitar(){
  const [v,e]=form();
  $('Guardar').disabled=busy||!prepared||!v||(v==='frontal'&&!e)||!$('Confirma').checked||!same(prepared?.c);
 }
 function apagar(){
  generation++;prepared=null;if(preview)URL.revokeObjectURL(preview);preview='';
  $('Preview').hidden=true;foto.removeAttribute('src');$('Confirma').checked=false;habilitar();
 }
 $('Tirar').onclick=()=>{if(!busy&&contexto())$('Camera').click();};
 $('Arquivo').onchange=$('Camera').onchange=async ev=>{
  const src=ev.target.files[0];ev.target.value='';apagar();const g=generation,c=contexto();
  if(!src||!c)return;
  status('Preparando cópia sem metadados…');
  try{
   const a=await normalizar(src);
   if(g!==generation||!same(c))return;
   prepared={...a,c};preview=URL.createObjectURL(new Blob([a.bytes],{type:'image/png'}));foto.src=preview;$('Preview').hidden=false;
   status('Confira a cópia e a vista antes de guardar.');previa($('Preview'));
  }catch(e){if(g===generation&&same(c))status(/^Imagem acima|^A cópia sem redução|^Escolha JPG/.test(String(e?.message))?e.message:'Não foi possível abrir a foto. Escolha JPG, PNG ou WebP.');}
  finally{habilitar();}
 };
 $('Vista').onchange=()=>{$('ExpCaixa').hidden=$('Vista').value!=='frontal';$('Exp').value='';$('Confirma').checked=false;habilitar();};
 $('Exp').onchange=()=>{$('Confirma').checked=false;habilitar();};
 $('Confirma').onchange=habilitar;
 $('Limpar').onclick=()=>{if(!busy){apagar();status('Foto removida da prévia.');}};
 $('Guardar').onclick=async()=>{
  const a=prepared,[v,e]=form();
  if(busy||!a||!same(a.c)||!$('Confirma').checked||!Object.hasOwn(vistas,v)||(v==='frontal'&&!['repouso','contracao'].includes(e)))return;
  busy=true;['Tirar','Camera','Arquivo','Vista','Exp','Confirma','Limpar'].forEach(k=>{$(k).disabled=true;});habilitar();
  status('Guardando foto no prontuário privado…');
  try{
   const r=await enviar(a.c,a.bytes,v,v==='frontal'?e:null,a.fonte);
   if(!same(a.c))return;
   if(!r?.id)throw Error('Não confirmado');
   apagar();status('Foto de evolução guardada neste prontuário.');concluiu(r.id);
  }catch(_){if(same(a.c)){apagar();status('Não foi possível confirmar a gravação. Confira os anexos do prontuário antes de repetir.');}}
  finally{busy=false;['Tirar','Camera','Arquivo','Vista','Exp','Confirma','Limpar'].forEach(k=>{$(k).disabled=false;});habilitar();}
 };
 return ()=>{valid=false;apagar();el.replaceChildren();};
}
export async function enviarFotoClinica(sb,c,bytes,v,e,h){
 const {data,error}=await sb.functions.invoke('bf-foto-clinica',{body:new Blob([bytes],{type:'image/png'}),headers:{
  'Content-Type':'image/png','x-bf-clinica':c.clinica,'x-bf-ficha':c.ficha,'x-bf-paciente':c.paciente,'x-bf-vista':v,'x-bf-expressao':e||'','x-bf-fonte-sha':h
 }});
 if(error)throw error;return data;
}

/* Mostra fotos autorizadas deste prontuário. Zoom e arrasto só mudam a tela. */
export function montarGaleriaClinica(el,{contexto,automatico=false}){
 el.innerHTML=`<section class="card"><h2>Fotos do prontuário</h2>
 <p data-bf-galeria-status role="status">Buscando fotos privadas desta ficha…</p>
 <label>Foto salva <select data-bf-galeria-lista style="width:100%;min-height:46px;font-size:16px"><option value="">Escolher foto</option></select></label>
 <button type="button" class="btn ghost" data-bf-galeria-ver disabled style="min-height:44px">Abrir foto</button>
 ${automatico?'<button type="button" class="btn ghost" data-bf-galeria-recentes style="min-height:44px" aria-pressed="true">Acompanhar foto mais recente</button><div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0" data-bf-vistas>'+Object.entries(vistas).map(([v,n])=>'<button type="button" class="btn ghost" style="min-height:44px" data-bf-foto-vista="'+v+'" disabled>'+n+'</button>').join('')+'</div>':''}
 <div data-bf-galeria-visor hidden>
  <div data-bf-galeria-controles style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">
   <button type="button" class="btn ghost" data-z="-1" style="min-height:44px">Reduzir</button>
   <button type="button" class="btn ghost" data-z="1" style="min-height:44px">Ampliar</button>
   <button type="button" class="btn ghost" data-bf-giro="-1" style="min-height:44px">Girar à esquerda</button>
   <button type="button" class="btn ghost" data-bf-giro="1" style="min-height:44px">Girar à direita</button>
   <button type="button" class="btn ghost" data-z="0" style="min-height:44px">Ajustar à tela</button>
  </div>
  ${automatico?'<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0"><label style="flex:1;min-width:140px">Marcação visual temporária <select data-bf-marca-tipo style="width:100%;min-height:46px;font-size:16px"><option value="">Sem marcação</option><option>Lábios</option><option>Mento</option><option>Marcas de expressão</option><option>Harmonização facial</option></select></label><button type="button" class="btn ghost" data-bf-marca-toggle aria-pressed="true" style="min-height:44px">Mostrar ou ocultar marcas</button><button type="button" class="btn ghost" data-bf-marca-apagar style="min-height:44px">Limpar marcas</button><p style="width:100%">Toque na foto para marcar quando houver uma categoria selecionada. As marcas não são salvas e não indicam tratamento.</p></div>':''}
  <div data-bf-galeria-palco tabindex="0" aria-label="Foto clínica. Quando ampliada, use as setas ou arraste para mover."
   style="display:flex;align-items:center;justify-content:center;height:clamp(220px,55vh,540px);overflow:hidden;background:#111321;border-radius:10px;outline-offset:2px">
   <div data-bf-foto-quadro style="position:relative;flex:none;transform-origin:center;width:100%;height:100%">
    <img alt="Foto de evolução desta ficha" referrerpolicy="no-referrer" draggable="false" style="width:100%;height:100%;object-fit:contain;transform-origin:center;user-select:none;display:block;pointer-events:none">
    <div data-bf-marcas aria-hidden="true" style="position:absolute;inset:0;pointer-events:none"></div>
   </div>
  </div>
 </div></section>`;
 const q=s=>el.querySelector(s), status=q('[data-bf-galeria-status]'), sel=q('[data-bf-galeria-lista]');
 const ver=q('[data-bf-galeria-ver]'), visor=q('[data-bf-galeria-visor]'), palco=q('[data-bf-galeria-palco]'), img=q('img');
 const quadro=q('[data-bf-foto-quadro]'), marcasEl=q('[data-bf-marcas]'), tipo=q('[data-bf-marca-tipo]');
 const botoesVista=[...el.querySelectorAll('[data-bf-foto-vista]')];
 const recente=q('[data-bf-galeria-recentes]'), inicial=contexto();
 const vigente=()=>{const c=contexto();return ativa&&el.isConnected&&c&&inicial&&c.clinica===inicial.clinica&&c.ficha===inicial.ficha&&c.paciente===inicial.paciente&&c.usuario===inicial.usuario&&c.sb===inicial.sb;};
 let ativa=true,lista=[],seguindo=automatico,preferida='',restaurar=false,emAbertura=false,carregando=false,carregou=false,pendente=null,rodada=0,zoom=1,x=0,y=0,giro=0,drag=null,marcas=[];
 function mover(){
  const pw=palco.clientWidth,ph=palco.clientHeight, vertical=Math.abs(giro)%180===90;
  const iw=img.naturalWidth,ih=img.naturalHeight, escala=iw&&ih?Math.min((vertical?ph:pw)/iw,(vertical?pw:ph)/ih):0;
  const w=escala*iw,h=escala*ih;
  quadro.style.width=w+'px';quadro.style.height=h+'px';
  const dx=Math.max(0,((vertical?h:w)*zoom-pw)/2),dy=Math.max(0,((vertical?w:h)*zoom-ph)/2);
  x=Math.max(-dx,Math.min(dx,x));y=Math.max(-dy,Math.min(dy,y));
  // Sem moldura de marcas, o comportamento público do visor e dos seus controles não muda.
  quadro.style.transform='translate('+x+'px,'+y+'px) rotate('+giro+'deg) scale('+zoom+')';
  palco.style.touchAction=zoom>1?'none':'pan-y';
 }
 const limpar=()=>{rodada++;emAbertura=false;img.removeAttribute('src');visor.hidden=true;zoom=1;x=0;y=0;giro=0;drag=null;marcas=[];marcasEl.replaceChildren();if(tipo)tipo.value='';mover();};
 function atualizarBotoes(){
  const tem=vigente();ver.disabled=!lista.some(f=>f.id===sel.value)||!tem;
  const vista=lista.find(f=>f.id===sel.value)?.foto_vista;
  botoesVista.forEach(b=>{b.disabled=!tem||!lista.some(f=>f.foto_vista===b.dataset.bfFotoVista);b.setAttribute('aria-pressed',String(vista===b.dataset.bfFotoVista));});
 }
 async function abrir(){
  const f=lista.find(f=>f.id===sel.value);if(!f||!vigente())return;
  limpar();const n=rodada;emAbertura=true;status.textContent='Abrindo foto privada…';
  try{
   const r=await inicial.sb.storage.from('bf-prontuarios').createSignedUrl(f.storage_path,60);
   if(!vigente()||n!==rodada)return;
   if(r.error||!r.data?.signedUrl)throw Error('Foto indisponível');
   img.onload=()=>{if(vigente()&&n===rodada){emAbertura=false;visor.hidden=false;mover();status.textContent='Foto salva: '+descricaoFoto(f)+'. '+img.naturalWidth+' × '+img.naturalHeight+' pixels.';}};
   img.onerror=()=>{if(vigente()&&n===rodada){emAbertura=false;status.textContent='Não foi possível carregar a foto. Toque em Abrir foto para tentar novamente.';}};
   img.src=urlPrivada(r.data.signedUrl,inicial,f);
  }catch(_){if(vigente()&&n===rodada){emAbertura=false;status.textContent='Não foi possível abrir a foto privada.';}}
 }
 async function atualizar(id){
  if(!vigente()){if(ativa){limpar();lista=[];carregou=false;preferida='';restaurar=false;sel.replaceChildren(new Option('Escolher foto',''));atualizarBotoes();status.textContent='Sem acesso a esta foto nesta sessão.';}return;}
  if(!id&&document.hidden)return;
  if(carregando){if(id)pendente=id;return;}
  carregando=true;
  try{
   const r=await inicial.sb.from('bf_anexos_clinicos').select('id,tipo,storage_path,criado_em,foto_vista,foto_expressao')
    .eq('clinica_id',inicial.clinica).eq('prontuario_id',inicial.ficha).eq('tipo','fotografia')
    .order('criado_em',{ascending:false}).order('id',{ascending:false}).limit(100);
   if(!vigente())return;
   if(r.error)throw r.error;
   const nova=(r.data||[]).filter(f=>fotoNormalizada(f,inicial));
   if(!id&&lista.map(f=>f.id).join(',')===nova.map(f=>f.id).join(',')&&lista.length){if(seguindo&&sel.value===nova[0].id&&visor.hidden&&!emAbertura)await abrir();return;}
   const anterior=sel.value, fixa=restaurar&&!seguindo&&nova.find(f=>f.id===preferida), anteriorIds=new Set(lista.map(f=>f.id));
   const chegada=carregou&&nova.find(f=>!anteriorIds.has(f.id));
   carregou=true;restaurar=false;lista=nova;sel.replaceChildren(new Option('Escolher foto',''));
   lista.forEach(f=>sel.add(new Option(descricaoFoto(f),f.id)));
   sel.value=lista.some(f=>f.id===(id||anterior))?(id||anterior):'';
   if(anterior&&!sel.value)limpar();
   atualizarBotoes();
   if(id&&sel.value===id)await abrir();
   else if(seguindo&&nova[0]&&nova[0].id!==anterior){sel.value=nova[0].id;atualizarBotoes();await abrir();}
   else if(fixa&&!id){sel.value=fixa.id;atualizarBotoes();await abrir();}
   else if(!automatico&&chegada&&!anterior&&!id){sel.value=chegada.id;atualizarBotoes();await abrir();}
   else if(visor.hidden)status.textContent=lista.length?(chegada?'Nova foto disponível. Selecione e toque em Abrir foto.':'Escolha uma foto desta ficha.'):'Nenhuma foto de evolução nesta ficha.';
  }catch(_){if(vigente()){restaurar=!!preferida;limpar();lista=[];carregou=false;sel.replaceChildren(new Option('Escolher foto',''));atualizarBotoes();status.textContent='Não foi possível conferir fotos nesta ficha.';}}
  finally{carregando=false;if(pendente){const f=pendente;pendente=null;void atualizar(f);}}
 }
 function acompanhar(valor){seguindo=valor;preferida=valor?'':sel.value;recente?.setAttribute('aria-pressed',String(valor));}
 if(recente)recente.onclick=()=>{
  acompanhar(!seguindo);
  if(seguindo&&lista[0]&&vigente()){sel.value=lista[0].id;atualizarBotoes();void abrir();}
  else if(seguindo)void atualizar();
 };
 sel.onchange=()=>{if(automatico)acompanhar(false);limpar();atualizarBotoes();};
 ver.onclick=abrir;
 botoesVista.forEach(b=>b.onclick=()=>{
  const f=lista.find(x=>x.foto_vista===b.dataset.bfFotoVista);if(!f||!vigente())return;
  sel.value=f.id;acompanhar(false);atualizarBotoes();void abrir();
 });
 const avisador=q('[data-bf-marca-toggle]');
 if(avisador)avisador.onclick=()=>{marcasEl.hidden=!marcasEl.hidden;avisador.setAttribute('aria-pressed',String(!marcasEl.hidden));};
 const apagarMarcas=q('[data-bf-marca-apagar]');
 if(apagarMarcas)apagarMarcas.onclick=()=>{marcas=[];marcasEl.replaceChildren();};
 function marcar(px,py){
  if(!tipo?.value||!vigente()||marcas.length>=20||!quadro.clientWidth||!quadro.clientHeight)return;
  const r=quadro.getBoundingClientRect(), dx=(px-r.left-r.width/2)/zoom,dy=(py-r.top-r.height/2)/zoom;
  const rad=giro*Math.PI/180, cx=(dx*Math.cos(rad)+dy*Math.sin(rad))/quadro.clientWidth+.5,
   cy=(-dx*Math.sin(rad)+dy*Math.cos(rad))/quadro.clientHeight+.5;
  if(cx<0||cx>1||cy<0||cy>1)return;
  marcas.push({cx,cy,nome:tipo.value});
  const m=document.createElement('span');m.textContent='● '+tipo.value;
  m.style.cssText='position:absolute;white-space:nowrap;padding:1px 5px;border-radius:6px;background:#141e3c;color:#fff;border:1px solid #fff;font-size:12px;transform:translate(-5px,-50%)';
  m.style.left=cx*100+'%';m.style.top=cy*100+'%';marcasEl.append(m);
 }
 el.querySelectorAll('[data-bf-giro]').forEach(b=>b.onclick=()=>{if(vigente()){giro=(giro+90*Number(b.dataset.bfGiro))%360;x=y=0;mover();}});
 const resize=new ResizeObserver(()=>{if(vigente()&&!visor.hidden)mover();});resize.observe(palco);
 el.querySelectorAll('[data-z]').forEach(b=>b.onclick=()=>{const d=+b.dataset.z;if(!d){zoom=1;x=y=0;giro=0;}else zoom=Math.max(1,Math.min(4,zoom*(d===1?1.35:1/1.35)));mover();});
 palco.onpointerdown=e=>{if(zoom<=1&&!tipo?.value)return;drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,x,y,moved:false};palco.setPointerCapture?.(e.pointerId);};
 palco.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>4)drag.moved=true;if(zoom>1&&drag.moved){x=drag.x+e.clientX-drag.sx;y=drag.y+e.clientY-drag.sy;mover();}};
 palco.onpointerup=e=>{if(drag?.id===e.pointerId&&!drag.moved)marcar(e.clientX,e.clientY);drag=null;};
 palco.onpointercancel=()=>{drag=null;};
 palco.onkeydown=e=>{if(zoom<=1)return;const d={ArrowLeft:[-25,0],ArrowRight:[25,0],ArrowUp:[0,-25],ArrowDown:[0,25]}[e.key];if(d){e.preventDefault();x+=d[0];y+=d[1];mover();}};
 const foco=()=>atualizar();
 document.addEventListener('visibilitychange',foco);
 const timer=setInterval(foco,12000);foco();
 return {atualizar,limpar:()=>{ativa=false;resize.disconnect();clearInterval(timer);document.removeEventListener('visibilitychange',foco);limpar();el.replaceChildren();}};
}
