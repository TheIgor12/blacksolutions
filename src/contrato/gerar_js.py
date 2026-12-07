# -*- coding: utf-8 -*-
import importlib.util, json, io
spec=importlib.util.spec_from_file_location('c','/home/claude/work/contrato_texto.py')
C=importlib.util.module_from_spec(spec); spec.loader.exec_module(C)

dados={"versao":C.VERSAO,"data":C.DATA,"titulo":C.TITULO,"abertura":C.ABERTURA,
       "aviso":C.DESTAQUE_AVISO,
       "secoes":[{"t":t,"itens":[{"n":n,"x":x} for n,x in v]} for t,v in C.CLAUSULAS]}

js = """/* ===========================================================================
 * Contrato de licenca e termo de tratamento de dados.
 *
 * Por que a tela e feita deste jeito
 * ----------------------------------
 * Um contrato que a pessoa nao teve como conhecer antes de aceitar nao obriga
 * (Codigo de Defesa do Consumidor, artigo 46). Uma tela desenhada para ser
 * pulada em dois segundos e justamente a que um juiz anula. Por isso aqui o
 * botao de aceitar so liga quando o texto chega ao fim, as clausulas que
 * limitam direito aparecem em destaque (artigo 54, paragrafo 4) e o texto fica
 * disponivel para baixar antes e depois do aceite.
 *
 * A prova do aceite nao e o clique. E o conjunto guardado no servidor: versao,
 * resumo criptografico do texto que foi mostrado, hora do servidor, conta,
 * endereco de rede e navegador. Sem o resumo nao se demonstra depois QUAL
 * texto a pessoa leu.
 *
 * Gerado por src/contrato/gerar_js.py. Nao edite este arquivo a mao: edite o
 * texto no gerador, senao o resumo criptografico deixa de bater com o que foi
 * aceito.
 * ========================================================================= */
(function(){
'use strict';

var CONTRATO = __DADOS__;
window.BF_CONTRATO = CONTRATO;

function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){
 return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

/* O texto puro e o que entra no resumo criptografico. Tem que ser montado
   sempre da mesma forma, senao o resumo muda sem o contrato mudar. */
function textoPuro(){
 var L=[CONTRATO.titulo,'Versao '+CONTRATO.versao+' de '+CONTRATO.data,CONTRATO.abertura];
 CONTRATO.secoes.forEach(function(s){
  L.push(s.t);
  s.itens.forEach(function(i){L.push(i.n+' '+i.x.replace(/<\\/?b>/g,''))});
 });
 L.push(CONTRATO.aviso);
 return L.join('\\n');
}
window.bfContratoTexto = textoPuro;

async function resumo(){
 var b=new TextEncoder().encode(textoPuro());
 var h=await crypto.subtle.digest('SHA-256',b);
 return [].map.call(new Uint8Array(h),function(x){return x.toString(16).padStart(2,'0')}).join('');
}
window.bfContratoHash = resumo;

function corpoHTML(){
 var h='<p style="margin:0 0 14px;font-size:13px;line-height:1.7">'+esc(CONTRATO.abertura)+'</p>';
 CONTRATO.secoes.forEach(function(s){
  h+='<h4 style="margin:18px 0 6px;font-size:13.5px">'+esc(s.t)+'</h4>';
  s.itens.forEach(function(i){
   h+='<p style="margin:0 0 8px;font-size:12.5px;line-height:1.7"><b style="color:var(--mut)">'+esc(i.n)+'</b> '+i.x+'</p>';
  });
 });
 h+='<p id="bfCtrFim" style="margin:20px 0 0;padding:10px 12px;border-radius:8px;background:var(--line,#eef);font-size:12px;line-height:1.6">'+esc(CONTRATO.aviso)+'</p>';
 return h;
}

/* Baixar o texto antes de aceitar. Nao e enfeite: e o que prova que a pessoa
   teve como conhecer o conteudo previamente. */
function baixar(){
 var t=textoPuro();
 var a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([t],{type:'text/plain;charset=utf-8'}));
 a.download='Contrato_BlackFlow_v'+CONTRATO.versao+'.txt';
 document.body.appendChild(a);a.click();
 setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000);
}
window.bfContratoBaixar = baixar;

/* Ja aceito? Pergunta ao servidor, nao ao aparelho. */
async function aceito(){
 try{
  if(!window.NV||!NV.sb||!NV.clinicaId)return null;
  var r=await NV.sb.from('bs_contrato_aceite').select('versao,aceito_em,email')
        .eq('clinica_id',NV.clinicaId).eq('versao',CONTRATO.versao)
        .order('aceito_em',{ascending:false}).limit(1).maybeSingle();
  if(r.error)return null;
  return r.data||false;
 }catch(e){return null}
}
window.bfContratoAceito = aceito;

var abrindo=false;

function abrir(somenteLeitura){
 if(abrindo)return; abrindo=true;
 var pronto=!!somenteLeitura;
 var html=
  '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">'+
  '<div><h3 style="margin:0">'+esc(CONTRATO.titulo)+'</h3>'+
  '<p class="sub" style="margin:4px 0 0">Versao '+esc(CONTRATO.versao)+', de '+esc(CONTRATO.data)+'</p></div>'+
  '<button class="btn ghost sm" onclick="bfContratoBaixar()">Baixar o texto</button></div>'+
  (somenteLeitura?'':'<div class="note" style="margin:12px 0 0">Leia ate o fim. O botao de aceitar liga quando o texto terminar.</div>')+
  '<div id="bfCtrBox" style="max-height:52vh;overflow:auto;border:1px solid var(--line,#e6e6ef);border-radius:12px;padding:16px 18px;margin:12px 0 0">'+
   corpoHTML()+
  '</div>'+
  '<div class="mact" style="align-items:center;gap:10px;flex-wrap:wrap">'+
   (somenteLeitura
     ? '<button class="btn" onclick="closeModal()">Fechar</button>'
     : '<span id="bfCtrAviso" class="sub" style="margin-right:auto">Role o texto ate o fim para liberar o aceite.</span>'+
       '<button class="btn" id="bfCtrOk" disabled onclick="bfContratoAceitar(this)">Li e aceito o contrato</button>')+
  '</div>';

 openModal(html,'900px');

 if(!somenteLeitura){
  var cx=document.getElementById('bfCtrBox');
  var bt=document.getElementById('bfCtrOk');
  var av=document.getElementById('bfCtrAviso');
  var liberar=function(){
   if(pronto)return; pronto=true;
   if(bt)bt.disabled=false;
   if(av)av.textContent='Texto lido ate o fim.';
  };
  if(cx){
   /* Se o texto couber inteiro na tela, nao ha o que rolar: ja esta lido. */
   if(cx.scrollHeight<=cx.clientHeight+4)liberar();
   cx.addEventListener('scroll',function(){
    if(cx.scrollTop+cx.clientHeight>=cx.scrollHeight-24)liberar();
   });
  }
 }
 abrindo=false;
}
window.bfContratoAbrir = abrir;

async function aceitar(bt){
 if(bt)bt.disabled=true;
 try{
  var h=await resumo();
  var nome=(window.S&&S.config&&S.config.clinica)||'';
  var doc=(window.S&&S.config&&(S.config.cnpj||S.config.cpf))||'';
  var r=await NV.sb.rpc('bf_contrato_aceitar',{
   p_clinica:NV.clinicaId,p_versao:CONTRATO.versao,p_hash:h,
   p_nome:nome||null,p_documento:doc||null});
  if(r.error)throw r.error;
  closeModal();
  if(window.toast)toast('Contrato aceito e registrado.');
  if(window.render)render();
 }catch(e){
  if(bt)bt.disabled=false;
  if(window.toast)toast((window.traduz?traduz(e):(e&&e.message))||'Nao foi possivel registrar o aceite.');
 }
}
window.bfContratoAceitar = aceitar;

/* Depois que a clinica abre, confere uma vez. Nao insiste em cima de outra
   janela aberta: espera a tela ficar livre, como o aviso de novidades faz. */
var jaConferiu=false;
async function conferir(){
 if(jaConferiu)return; 
 if(!window.NV||!NV.ativa||!NV.clinicaId||!NV.sb)return;
 jaConferiu=true;
 var r=await aceito();
 if(r===null||r)return;                 /* erro de leitura, ou ja aceito */
 var t=0;
 var id=setInterval(function(){
  if(++t>240){clearInterval(id);return}
  if(window.UI&&(UI.auth||UI.view==='registrofacial'))return;
  if(document.body.classList.contains('bf-modal-open'))return;
  if(document.getElementById('modalRoot')&&document.getElementById('modalRoot').innerHTML)return;
  clearInterval(id);abrir(false);
 },2500);
}
window.bfContratoConferir = conferir;
window.bfContratoReconferir = function(){jaConferiu=false;conferir()};
})();
"""
js = js.replace("__DADOS__", json.dumps(dados, ensure_ascii=False))
io.open('/home/claude/blacksolutions/bf-contrato-153.js','w',encoding='utf-8').write(js)
print("escrito, bytes:", len(js))
