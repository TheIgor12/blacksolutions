/* Entrada do celular, aberta pela leitura do QR Code.

   O endereco traz so o codigo de uso unico, depois do sinal de sustenido:
   fragmento nao viaja no pedido ao servidor e nao entra em registro de acesso
   de servidor nenhum. Mesmo assim ele e apagado da barra e do historico assim
   que e lido, para nao voltar pelo botao de voltar.

   A pagina nao decide clinica, ficha nem paciente. Tudo isso esta preso ao
   pareamento guardado no banco e o celular nunca ve nem escolhe. */
import {empacotar} from './arquivo.mjs?v=os006-candidato-camera-dupla';

const $=id=>document.getElementById(id);
const estado=$('estado'), palco=$('palco'), aviso=$('aviso');
const diz=t=>{estado.textContent=t;};
const alerta=t=>{aviso.hidden=false;aviso.textContent=t;};

function codigoDoEndereco(){
 const h=new URLSearchParams((location.hash||'').replace(/^#/,''));
 const c=h.get('p')||'';
 /* Some da barra e do historico na mesma batida em que e lido. */
 if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(c)?c:'';
}

let NUVEM=null;
async function nuvem(){
 if(NUVEM)return NUVEM;
 const r=await fetch('/registro-facial/nuvem.json?v=1.52.3',{cache:'no-store'});
 if(!r.ok)throw Error('rede');
 NUVEM=await r.json();
 return NUVEM;
}
async function chamar(acao,cabecalhos={},corpo=null){
 const n=await nuvem();
 const r=await fetch(n.url+'/functions/v1/bf-registro-facial-par',{
  method:'POST',cache:'no-store',
  headers:{apikey:n.chave,'x-bf-par-acao':acao,...cabecalhos},
  body:corpo});
 const ct=r.headers.get('content-type')||'';
 const d=ct.includes('json')?await r.json().catch(()=>null):null;
 if(!r.ok)throw Error(d?.erro||'O serviço não respondeu. Tente de novo.');
 return d;
}

/* uuid v4 sem depender de crypto.randomUUID, que falta em Safari antigo */
function uuid(){
 const b=crypto.getRandomValues(new Uint8Array(16));
 b[6]=(b[6]&0x0f)|0x40;b[8]=(b[8]&0x3f)|0x80;
 const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}

let ticket=null, enviando=false, prazo=0, relogio=null;

function contagem(){
 clearInterval(relogio);
 relogio=setInterval(()=>{
  const resta=Math.max(0,Math.round((prazo-Date.now())/1000));
  if(!enviando)diz(resta>0
   ?'Pronto para fotografar. Esta sessão vale por mais '+Math.ceil(resta/60)+' minuto(s).'
   :'A sessão expirou. Peça um código novo no computador.');
  if(resta<=0){clearInterval(relogio);encerrarPalco();}
 },1000);
}
function encerrarPalco(){
 const f=palco.querySelector('iframe');
 try{f?.contentWindow?.postMessage({canal:'bf-registro-facial',tipo:'encerrar'},location.origin);}catch{}
 palco.replaceChildren();palco.hidden=true;
}

function abrirCamera(){
 palco.hidden=false;palco.replaceChildren();
 const f=document.createElement('iframe');
 f.src='/registro-facial/camera.html?v=os006-candidato-camera-dupla';
 f.title='Câmera do Registro Facial';
 f.allow='camera';
 f.className='bf-pa-camera';
 palco.append(f);
}

addEventListener('message',async ev=>{
 if(ev.origin!==location.origin||ev.source!==palco.querySelector('iframe')?.contentWindow||ev.data?.canal!=='bf-registro-facial')return;
 if(ev.data.tipo==='cancelar'){diz('Captura cancelada. Recarregue a página para começar de novo.');encerrarPalco();return;}
 if(ev.data.tipo!=='capturado'||enviando||!ticket)return;
 enviando=true;clearInterval(relogio);
 encerrarPalco();
 diz('Enviando as fotografias para o prontuário. Não feche esta página.');
 try{
  const pacote=await empacotar(ev.data.fotos,ev.data.medicoes);
  const bytes=new Uint8Array(await pacote.arrayBuffer());
  await chamar('gravar',{'x-bf-par-ticket':ticket,'x-bf-par-registro':uuid(),
   'Content-Type':'application/octet-stream'},bytes);
  ticket=null;
  diz('Fotos guardadas no prontuário. A tela do computador vai buscá-las automaticamente.');
  alerta('Pode devolver o celular. Esta sessão foi encerrada e o código não serve mais.');
 }catch(e){
  enviando=false;
  diz('Não deu para enviar.');
  alerta(String(e?.message||e));
 }
});

/* Se a pessoa já estiver com esta página aberta e ler outro QR, o navegador
   troca só o fragmento e NÃO reexecuta o módulo. Aqui a leitura recomeça. */
addEventListener('hashchange',()=>{
 if(!location.hash||enviando)return;
 encerrarPalco();clearInterval(relogio);
 ticket=null;aviso.hidden=true;aviso.textContent='';
 iniciar();
});

async function iniciar(){
 const cod=codigoDoEndereco();
 if(!cod){
  diz('Abra esta página lendo o QR Code que aparece no computador.');
  alerta('O código não veio no endereço, ou já foi usado. Peça outro na ficha do paciente.');
  return;
 }
 if(!navigator.mediaDevices?.getUserMedia){
  diz('Este navegador não abre a câmera.');
  alerta('Abra o QR Code pelo Safari no iPhone ou pelo Chrome no Android.');
  return;
 }
 try{
  const d=await chamar('resgatar',{'x-bf-par-codigo':cod});
  ticket=d.ticket;
  prazo=Date.now()+(d.segundos||1200)*1000;
  diz('Tudo certo. Toque em Abrir câmera.');
  contagem();
  abrirCamera();
 }catch(e){
  diz('Não foi possível usar este código.');
  alerta(String(e?.message||e));
 }
}
iniciar();
