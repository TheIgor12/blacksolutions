/* Registro Facial, Biomedicina. Captura fotografias em ângulos do arco frontal.
   Não identifica pessoas, não diagnostica, não indica tratamento nem prevê resultado.
   Fotos e autorizações são lidas diretamente do servidor clínico, nunca do cache local. */
(function () {
 'use strict';
 if(window.__bfRegistroFacial1520)return;
 window.__bfRegistroFacial1520=true;
 const TELA='registrofacial',E=x=>esc(String(x??'')), origem=location.origin;
 /* Auditoria de 30/11/2026: o visor é um canvas de 720 por 720 e o iframe da
    câmera não tinham largura máxima, e o aplicativo não traz regra global para
    canvas nem para iframe. Em tela de celular isso empurrava a página para o
    lado. O estilo entra uma vez só, pelo próprio módulo, sem tocar no index. */
 (function estilo(){
  if(document.getElementById('bf-rf-estilo'))return;
  const s=document.createElement('style');s.id='bf-rf-estilo';
  s.textContent=
   '.bf-rf-canvas{max-width:100%;height:auto;display:block;margin:0 auto;'+
   'background:#0d0f16;border-radius:12px;touch-action:none}'+
   '.bf-rf-camera{width:100%;max-width:100%;height:min(76vh,720px);border:1px solid #ddddee;'+
   'border-radius:14px;background:#fff;display:block}'+
   '.bf-rf-mini{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:8px}'+
   '.bf-rf-pagina input[type=range]{width:100%;max-width:100%}'+
   '.bf-rf-qr{display:flex;flex-direction:column;align-items:center;gap:10px;margin:12px 0}'+
   '.bf-rf-qr canvas{width:min(260px,70vw);height:auto;image-rendering:pixelated;'+
   'background:#fff;padding:12px;border-radius:12px;border:1px solid #ddddee}'+
   '.bf-rf-qr p{margin:0;text-align:center;font-size:.92rem;max-width:30rem}'+
   '.bf-rf-qr .bf-rf-prazo{font-weight:700}';
  document.head.append(s);
 })();
 const pasta='/registro-facial/', kit=()=>import(pasta+'arquivo.mjs?v=os006-candidato-sete');
 const poses=()=>import(pasta+'pose.mjs?v=1.51.6');
 const projetoDeTeste='https://dkjdklpnacbwdrauujsh.supabase.co';
 const homologacao=r=>r.sb.supabaseUrl?.replace(/\/$/,'')===projetoDeTeste;
 let R=null;
 const cabe=()=>!UI.auth&&!soAgenda()&&S.config.segmento==='biomedicina'&&pode('clinico')&&podeTela(TELA);
 const valido=r=>!!r&&cabe()&&NV.ativa&&!NV.offline&&r.clinica===String(NV.clinicaId)&&r.usuario===String(NV.sessao?.user?.id)&&r.sb===NV.sb&&r.vinculo();
 const atual=r=>R===r&&UI.view===TELA&&valido(r);
 const q=id=>document.getElementById('bf-rf-'+id);
 const btn=(id,t)=>'<button type="button" class="btn ghost" id="bf-rf-'+id+'">'+t+'</button>';
 const limpar=r=>{r?.ctrl?.abort();if(r){try{r.pararQR?.();}catch{}clearInterval(r.vigia);
  try{r.fecharPrevia?.();}catch{}r.fecharPrevia=null; r.pararQR=null;r.vigia=null;r.fotos=null;r.idPendente=null;r.frame=null;r.serie=null;r.csvMedicoes=null;}};
 async function requisitar(r,acao,{id,body}={}){
  if(!valido(r))throw Error('O vínculo clínico desta ficha não está disponível.');
  const s=await r.sb.auth.getSession(),token=s.data?.session?.access_token;
  if(!token||!valido(r))throw Error('Entre novamente no BlackFlow.');
  const base=r.sb.supabaseUrl||NUVEM.url;
  const chave=r.sb.supabaseKey||NUVEM.chave;
  const headers={apikey:chave,Authorization:'Bearer '+token,
   'X-BF-Acao':acao,'X-BF-Clinica':r.clinica,'X-BF-Ficha':r.ficha,'X-BF-Paciente':r.pessoa};
  if(id)headers['X-BF-Registro']=id;
  if(acao==='consentir'||body)headers['X-BF-Consentimento']='rf-v1';
  if(body)headers['Content-Type']='application/octet-stream';
  const res=await bfCloudFetch(base+'/functions/v1/bf-registro-facial',{method:'POST',headers,body,cache:'no-store',signal:r.ctrl?.signal});
  if(!res.ok)throw Error((await res.json().catch(()=>null))?.erro||'Não foi possível confirmar o registro no Supabase.');
  if(!valido(r))throw Error('A ficha selecionada mudou.');
  return acao==='ler'?new Uint8Array(await res.arrayBuffer()):res.json();
 }
 async function desenhar(r,canvas,anuncio,rotulo){
  const k=++r.desenho,i=r.indice,s=r.serie;
  if(!s||!canvas?.isConnected||!valido(r))return;
  try{
   const b=await createImageBitmap(new Blob([s[i]],{type:'image/jpeg'}));
   try{if(k===r.desenho&&valido(r)&&canvas.isConnected){canvas.getContext('2d').drawImage(b,0,0,720,720);anuncio.textContent=rotulo(i);}}finally{b.close();}
  }catch{anuncio.textContent='Não foi possível abrir esta fotografia.';}
 }
 async function montarVisor(el,r){
  r.fecharPrevia?.();r.fecharPrevia=null;el.replaceChildren();
  const {ARCO,FRENTE,MS_GIRO,rotulo}=await poses();
  if(!el.isConnected||!r.serie||!valido(r))return;
  const c=document.createElement('canvas'),a=document.createElement('p'),pos=document.createElement('input');
  c.width=c.height=720;c.className='bf-rf-canvas';c.setAttribute('aria-label','Fotografia do rosto do paciente no ângulo selecionado');
  const ids=r.serie.flatMap((bytes,i)=>bytes?[i]:[]),arc=ids.filter(i=>i<ARCO);
  a.setAttribute('role','status');pos.type='range';pos.min=0;pos.max=ids.length-1;pos.setAttribute('aria-label','Ângulo da fotografia');
  const muda=i=>{if(!valido(r)||!el.isConnected||!ids.includes(i))return;r.indice=i;pos.value=ids.indexOf(i);desenhar(r,c,a,j=>{
    const m=r.serie.medidas?.[j];return rotulo(j)+(r.serie.brutos&(1<<j)?' · foto sem recorte por marcos':'')+
      (m?.every(Number.isFinite)?' · guinada '+m[0]/10+'° · inclinação '+m[1]/10+'° · rolagem '+m[2]/10+'°':r.serie.protocolo===5&&j===9?' · captura sem medição de ângulo':'');
  });};
  let ini,base,timer,passo=1;
  const rodar=document.createElement('button');rodar.type='button';rodar.className='btn ghost';rodar.textContent='Reproduzir giro';
  const parar=()=>{clearInterval(timer);timer=null;rodar.textContent='Reproduzir giro';};
  const ligar=()=>{parar();passo=1;muda(FRENTE);rodar.textContent='Pausar giro';timer=setInterval(()=>{
   if(document.hidden||!el.isConnected||!c.isConnected||!valido(r)){parar();return;}
   let j=arc.indexOf(r.indice)+passo;if(j<0||j>=arc.length){passo=-passo;j=arc.indexOf(r.indice)+passo;}muda(arc[j]);
  },MS_GIRO);};
  rodar.onclick=()=>timer?parar():ligar();
  c.addEventListener('pointerdown',e=>{parar();ini=e.clientX;base=ids.indexOf(r.indice);c.setPointerCapture(e.pointerId);});
  /* Auditoria de 30/11/2026: o passo era fixo em 26 pixels, então o visor
     girava mais rápido no celular que no notebook. Agora a largura inteira
     do visor percorre os onze ângulos, igual em qualquer tela. */
  const passoPx=()=>Math.max(14,(c.getBoundingClientRect().width||286)/ids.length);
  c.addEventListener('pointermove',e=>{if(ini!=null)muda(ids[Math.max(0,Math.min(ids.length-1,base+Math.round((ini-e.clientX)/passoPx())))]);});
  const solta=()=>{ini=null;};c.addEventListener('pointerup',solta);c.addEventListener('pointercancel',solta);c.addEventListener('lostpointercapture',solta);
  pos.addEventListener('input',()=>{parar();muda(ids[+pos.value]);});
  const mini=document.createElement('div');for(const i of ids.filter(i=>i>=ARCO)){const b=document.createElement('button');b.type='button';b.className='btn ghost';b.textContent=rotulo(i);b.onclick=()=>{parar();muda(i);};mini.append(b);}
  const painel=document.createElement('div'),previa=document.createElement('button');
  previa.type='button';previa.className='btn ghost';previa.textContent='Abrir prévia visual';previa.setAttribute('aria-expanded','false');
  previa.onclick=()=>{
   if(!valido(r)||!painel.isConnected)return;
   if(r.fecharPrevia){r.fecharPrevia();return;}
   parar();
   const serie=r.serie,frame=document.createElement('iframe');
   frame.src=pasta+'interativo-clinico.html?v=os006-candidato';
   frame.title='Prévia visual local nesta ficha';frame.className='bf-rf-frame-previa';
   frame.allow="camera 'none'; microphone 'none'";
   frame.style.cssText='display:block;width:100%;height:min(900px,86vh);min-height:500px;border:0';
   const fechar=()=>{
    try{frame.contentWindow?.postMessage({canal:'bf-rf-previa-v1',tipo:'encerrar'},origem);}catch{}
    frame.remove();r.fecharPrevia=null;previa.setAttribute('aria-expanded','false');previa.textContent='Abrir prévia visual';
   };
   r.fecharPrevia=fechar;
   frame.onload=()=>{
    if(r.fecharPrevia!==fechar)return;
    if(!frame.isConnected||!valido(r)||r.serie!==serie){fechar();return;}
    const fotos=serie.flatMap((bytes,id)=>bytes?[{id,blob:new Blob([bytes],{type:'image/jpeg'})}]:[]);
    frame.contentWindow?.postMessage({canal:'bf-rf-previa-v1',tipo:'abrir',fotos},origem);
   };
   painel.append(frame);previa.setAttribute('aria-expanded','true');previa.textContent='Fechar prévia visual';
  };
  el.append(c,pos,a,rodar,mini,previa,painel);muda(r.indice);
  if(r.autoPrevia&&r.serie.protocolo===5){r.autoPrevia=false;previa.click();}
 }
 function pintar(r){
  if(!atual(r))return;
  document.getElementById('app').innerHTML=shell('<div class="page bf-rf-pagina"><h1>Registro Facial</h1>'+
   '<p>Paciente: <b>'+E(r.nome)+'</b>. A captura usa até 40° para cada lado e duas fotografias com o queixo inclinado. O registro apenas documenta os ângulos fotografados.</p>'+
   '<p id="bf-rf-aviso" role="status">'+E(r.aviso||'')+'</p><div id="bf-rf-visor"></div>'+
   (r.fotos?'<p>As fotos ainda não foram enviadas. Confira o paciente e os ângulos antes de guardar.</p>'+btn('gravar','Guardar no prontuário'):'')+
   (!r.fotos&&!r.ocupado?'<div id="bf-rf-captura">'+(r.consentiu?btn('iniciar','Preparar câmera')+' '+btn('celular','Abrir no celular por QR Code')+'<div id="bf-rf-par"></div>':'<label><input type="checkbox" id="bf-rf-consentir"> Registro que o paciente autorizou a captura e o armazenamento das fotografias no prontuário.</label><br>'+btn('registrar','Registrar autorização'))+'</div>':'')+
   (homologacao(r)&&r.csvMedicoes&&!r.ocupado?btn('medir','Baixar medição da homologação'):'')+
   (r.idSalvo&&!r.fotos&&!r.ocupado?btn('excluir','Excluir o registro exibido'):'')+
   ' '+btn('voltar','Voltar ao Mapa estético')+'</div>');
  if(r.serie)montarVisor(q('visor'),r);
  if(r.ocupado&&q('voltar'))q('voltar').disabled=true;
  q('voltar').onclick=()=>voltar(r);if(q('iniciar'))q('iniciar').onclick=()=>camera(r);if(q('registrar'))q('registrar').onclick=()=>consentir(r);
  if(q('celular'))q('celular').onclick=()=>celular(r);
  if(q('gravar')){q('gravar').disabled=!!r.ocupado;q('gravar').onclick=()=>gravar(r);}
  if(q('excluir'))q('excluir').onclick=()=>confirmarExclusao(r);
  if(q('medir'))q('medir').onclick=()=>exportarMedicoes(r);
 }
 async function consentir(r){
  if(!atual(r)||r.ocupado||!q('consentir')?.checked){if(atual(r))q('aviso').textContent='Confirme a autorização específica antes de continuar.';return;}
  r.ocupado=true;q('registrar').disabled=true;
  try{r.consentiu=(await requisitar(r,'consentir')).consentiu===true;if(!r.consentiu)throw Error('A autorização não foi confirmada.');r.aviso='Autorização registrada. A câmera continua desligada.';}
  catch(e){r.aviso=e.message;}finally{r.ocupado=false;if(atual(r))pintar(r);}
 }
 function camera(r){
  if(!atual(r)||r.frame||r.ocupado||!r.consentiu)return;
  encerrarPar(r);
  r.serie=null;r.idSalvo=null;r.csvMedicoes=null;q('aviso').textContent='';q('visor').replaceChildren();
  const f=document.createElement('iframe');f.src=pasta+'camera.html?v=os006-candidato-camera-dupla';f.allow="camera 'self'; microphone 'none'";
  f.title='Câmera do Registro Facial';f.className='bf-rf-camera';q('captura').replaceChildren(f);r.frame=f;
 }
 /* Pareamento por QR Code. A profissional continua nesta tela; o celular lê o
    código, fotografa e as onze imagens aparecem aqui sozinhas.
    O código vale três minutos e serve uma única vez. */
 async function celular(r){
  if(!atual(r)||r.frame||r.ocupado||r.qrPreparando||!r.consentiu)return;
  encerrarPar(r);
  const alvo=q('par');if(!alvo)return;
  r.qrPreparando=true;
  const botao=q('celular');if(botao)botao.disabled=true;
  q('aviso').textContent='Preparando o código.';
  try{
   const m=await import(pasta+'par.mjs?v=1.51.6');
   if(!atual(r)||!alvo.isConnected)return;
   const anterior=(await requisitar(r,'ultimo')).registro?.id??null;
   if(!atual(r)||!alvo.isConnected)return;
   const parar=await m.montarQR(alvo,r,()=>{if(atual(r))q('aviso').textContent='O código expirou. Toque de novo em Abrir no celular.';});
   if(!atual(r)||!alvo.isConnected){parar?.();return;}
   r.pararQR=parar;
   q('aviso').textContent='Leia o código com a câmera do celular. Esta tela avisa quando as fotos chegarem.';
   vigiar(r,anterior);
  }catch(e){
   if(atual(r))q('aviso').textContent=String(e?.message||'Não foi possível preparar o código.');
  }finally{r.qrPreparando=false;if(botao?.isConnected)botao.disabled=false;}
 }
 function encerrarPar(r){
  try{r.pararQR?.();}catch{}
  r.pararQR=null;
  clearInterval(r.vigia);r.vigia=null;
  const alvo=q('par');if(alvo)alvo.replaceChildren();
 }
 /* Espera as fotos do celular sem apertar o servidor: uma consulta a cada
    seis segundos, por no máximo vinte minutos, e para sozinha ao sair. */
 function vigiar(r,anterior){
  clearInterval(r.vigia);
  const fim=Date.now()+20*60*1000;
  let consultando=false;
  const ciclo=setInterval(async()=>{
   if(!atual(r)||r.fotos||r.frame||r.ocupado||Date.now()>fim){
    clearInterval(ciclo);if(r.vigia===ciclo)r.vigia=null;return;
   }
   if(consultando)return;
   consultando=true;
   try{
    const item=(await requisitar(r,'ultimo')).registro;
    if(!item?.id||item.id===anterior||item.excluindo||!atual(r)||r.vigia!==ciclo)return;
    const k=await kit(),bytes=await requisitar(r,'ler',{id:item.id});
    if(!atual(r)||r.vigia!==ciclo||r.fotos||r.frame)return;
    const serie=k.separar(bytes); // Não interrompe a espera antes de ler e conferir o registro.
    encerrarPar(r);
    r.idSalvo=item.id;r.salvoNestaTela=item.id;r.serie=serie;r.indice=4;
    r.aviso='As fotografias chegaram do celular e estão neste prontuário.';
    r.autoPrevia=true;pintar(r);
   }catch{}finally{consultando=false;}
  },6000);
  r.vigia=ciclo;
 }
 function voltar(r){
  if(!atual(r)||r.ocupado)return;
  encerrarPar(r);
  if(r.frame)r.frame.contentWindow?.postMessage({canal:'bf-registro-facial',tipo:'encerrar'},origem);
  limpar(r);R=null;go('estetmapa',r.ficha);
  r.salvou?.(r.salvoNestaTela);
 }
 addEventListener('message',async ev=>{
  const r=R,d=ev.data;
  if(!atual(r)||!r?.frame||ev.origin!==origem||ev.source!==r.frame.contentWindow||d?.canal!=='bf-registro-facial')return;
  if(!['cancelar','capturado'].includes(d.tipo))return;
  r.frame.remove();r.frame=null;
  if(d.tipo==='cancelar'){r.aviso='Captura cancelada. Nenhuma imagem foi enviada.';pintar(r);carregar(r);return;}
  try{
   const k=await kit(),arq=await k.empacotar(d.fotos||[],d.medicoes),b=new Uint8Array(await arq.arrayBuffer()),f=k.separar(b);
   if(!atual(r))return;
   if(r.frame)return;
   r.fotos=arq;r.idPendente=null;r.serie=f;r.indice=4;r.autoPrevia=true;r.aviso='Fotografias prontas para revisão.';pintar(r);
   if(homologacao(r))prepararMedicoes(r,d.medicoes);
  }catch{if(atual(r)){r.aviso='A sequência não pôde ser conferida. Repita a captura.';pintar(r);}}
 });
 async function prepararMedicoes(r,medicoes){
  const registro=r.serie;
  try{
   const m=await import(pasta+'medicoes.mjs?v=1.51.6'),dados=m.validarMedicoes(medicoes);
   if(!dados)return;
   const orientacao=m.orientacaoDeTela();
   const op={cache:'no-store',signal:r.ctrl.signal},n=await fetch(pasta+'manifesto.json?v=1.51.6',op);
   if(!n.ok)throw Error();
   const publicado=await n.json(),hashBytes=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
   const {versao,id,sha256}=publicado;
   const manifestoValido=versao===VERSAO_APP&&id===await hashBytes(new TextEncoder().encode(JSON.stringify({versao,sha256})));
   if(!manifestoValido)throw Error();
   const essenciais=['registro-facial/camera.mjs','registro-facial/pose.mjs','registro-facial/analise.mjs','laboratorio-facial/runtime.mjs'];
   await Promise.all(essenciais.map(async f=>{
    const u=await fetch('/'+f+'?v=1.51.6',op);
    if(!u.ok||sha256[f]!==await hashBytes(await u.arrayBuffer()))throw Error();
   }));
   if(!atual(r)||!homologacao(r)||r.serie!==registro||r.frame)return;
   r.csvMedicoes=m.csv(dados,{versao,arquivoSha:sha256[essenciais[0]],manifesto:id,aparelho:m.tipoDeAparelho(navigator.userAgent),orientacao});
   if(!r.ocupado)pintar(r);
  }catch{if(atual(r)&&r.serie===registro&&!r.frame&&!r.ocupado&&homologacao(r)){r.aviso='As fotos estão prontas, mas a medição não foi exportada: a versão da câmera não pôde ser conferida.';pintar(r);}}
 }
 function exportarMedicoes(r){
  if(!atual(r)||!homologacao(r)||!r.csvMedicoes)return;
  const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(r.csvMedicoes);
  a.download='BlackFlow-OS003-medicao.csv';document.body.append(a);a.click();a.remove();
 }
 async function carregar(r){
  if(!atual(r)||r.fotos)return;
  try{
   const item=(await requisitar(r,'ultimo')).registro;
   if(!atual(r)||r.fotos||r.frame||r.qrPreparando||r.vigia||!item)return;
   if(item.excluindo){r.idSalvo=item.id;r.aviso='A exclusão anterior ainda não terminou. Confirme novamente para concluir.';pintar(r);return;}
   const k=await kit(),bytes=await requisitar(r,'ler',{id:item.id});
   if(!atual(r)||r.fotos||r.frame||r.qrPreparando||r.vigia)return;
   r.serie=k.separar(bytes);r.idSalvo=item.id;r.indice=4;
   r.aviso='Registro de '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(item.data))+'.';pintar(r);
  }catch(e){if(atual(r)&&!r.frame&&!r.fotos){r.aviso=e.message;pintar(r);}}
 }
 async function gravar(r){
  if(!atual(r)||r.ocupado||!r.fotos)return;
  r.ocupado=true;r.aviso='Guardando as fotografias…';pintar(r);
  try{
   const id=r.idPendente||(r.idPendente=crypto.randomUUID());
   const ok=await requisitar(r,'gravar',{id,body:r.fotos});
   if(!atual(r))return;
   if(ok.id!==id)throw Error('O prontuário não confirmou o registro.');
   r.fotos=null;r.idPendente=null;r.idSalvo=id;r.salvoNestaTela=id;r.aviso='Registro guardado neste prontuário.';
  }catch(e){if(atual(r))r.aviso=e.message;}
  finally{r.ocupado=false;if(atual(r))pintar(r);}
 }
 function confirmarExclusao(r){
  if(!atual(r)||!r.idSalvo||r.ocupado)return;
  const a=q('aviso');a.replaceChildren(document.createTextNode('Excluir de forma permanente as fotos deste registro? '));
  const b=document.createElement('button');b.type='button';b.textContent='Confirmar exclusão';a.append(b);
  b.onclick=async()=>{
   if(!atual(r)||!r.idSalvo)return;
   const id=r.idSalvo;r.ocupado=true;r.aviso='Excluindo os arquivos…';pintar(r);
   try{
    await requisitar(r,'excluir',{id});
    if(atual(r)){r.idSalvo=null;if(r.salvoNestaTela===id)r.salvoNestaTela=null;r.serie=null;r.csvMedicoes=null;r.aviso='As fotografias foram removidas do armazenamento ativo do prontuário.';}
   }catch(e){if(atual(r))r.aviso=e.message;}
   finally{r.ocupado=false;if(atual(r))pintar(r);}
  };
 }
 function abrir(ctx){
  if(!valido(ctx)||UI.view!=='estetmapa')return;
  limpar(R);R={...ctx,ctrl:new AbortController(),indice:4,desenho:0};
  go(TELA);if(atual(R))pintar(R);carregar(R);
 }
 const anterior=render;
 render=function(){
  if(UI.view===TELA){
   if(atual(R))return document.querySelector('.bf-rf-pagina')?undefined:pintar(R);
   limpar(R);R=null;UI.view='agenda';UI.param=null;
  }else if(R){limpar(R);R=null;}
  return anterior.apply(this,arguments);
 };
 function mini(el,ctx){
  if(!el||!valido(ctx))return ()=>{};
  const r={...ctx,ctrl:new AbortController(),indice:4,desenho:0};
  let fechado=false;
  (async()=>{
   try{
    const item=(await requisitar(r,'ultimo')).registro;
    if(!item||item.excluindo||fechado||!el.isConnected||!valido(r))return;
    const k=await kit(),b=await requisitar(r,'ler',{id:item.id});
    if(fechado||!el.isConnected||!valido(r))return;
    r.serie=k.separar(b);montarVisor(el,r);
   }catch{}
  })();
  return ()=>{fechado=true;limpar(r);el.replaceChildren();};
 }
 document.head.insertAdjacentHTML('beforeend','<style>.bf-rf-pagina{max-width:740px}.bf-rf-camera{width:100%;height:460px;border:0;border-radius:12px;margin:8px 0}.bf-rf-canvas{display:block;width:min(100%,480px);height:auto;touch-action:pan-y;border-radius:12px}.bf-rf-pagina input[type=range],.bf-rf-mini input[type=range]{width:min(100%,480px);min-height:44px}.bf-rf-pagina .btn{min-height:44px;margin:6px 4px 6px 0}</style>');
 window.BFRegistroFacial1520=Object.freeze({abrir,mini,cabe});
})();
