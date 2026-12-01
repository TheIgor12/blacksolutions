/* Ensaio do Registro Facial.

   Existe por um motivo prático: conferir a captura sem depender de ramo da
   clínica, de ficha, de paciente nem de login. A mesma câmera, o mesmo
   detector, o mesmo anel e as mesmas onze poses da captura de verdade, só que
   sem destino. O que é fotografado fica na memória desta aba e morre com ela.

   A política da página não deixa sair nada: connect-src é 'self', então não há
   para onde enviar, nem por engano, nem por código futuro distraído. */
import {desenhar} from './par.mjs?v=1.52.1';
import {rotulo} from './pose.mjs?v=1.52.1';

const $=id=>document.getElementById(id);
const estado=$('estado'),aviso=$('aviso'),palco=$('palco'),saida=$('saida'),botao=$('abrir'),caixaQR=$('qr');
const diz=t=>{estado.textContent=t};
const alerta=t=>{aviso.hidden=false;aviso.textContent=t};
const endereco=location.origin+location.pathname;
let urls=[];

function limparUrls(){urls.forEach(u=>{try{URL.revokeObjectURL(u)}catch{}});urls=[]}

function encerrarPalco(){
 const f=palco.querySelector('iframe');
 try{f?.contentWindow?.postMessage({canal:'bf-registro-facial',tipo:'encerrar'},location.origin)}catch{}
 palco.replaceChildren();palco.hidden=true;
}

function abrirCamera(){
 limparUrls();saida.hidden=true;saida.replaceChildren();
 palco.hidden=false;palco.replaceChildren();
 const f=document.createElement('iframe');
 f.src='/registro-facial/camera.html?v=1.52.1';
 f.title='Câmera do Registro Facial';
 f.allow='camera';
 f.className='bf-pa-camera';
 palco.append(f);
 diz('Toque em Abrir câmera dentro do quadro e siga as instruções.');
}

const grau=n=>(Number(n)||0).toFixed(1).replace('.',',')+'°';

function mostrar(fotos,medicoes){
 limparUrls();
 saida.hidden=false;saida.replaceChildren();
 const h=document.createElement('h2');h.textContent='Onze fotografias deste ensaio';saida.append(h);
 const grade=document.createElement('div');grade.className='bf-en-grade';
 fotos.forEach((b,i)=>{
  const m=medicoes[i]||{};
  const cart=document.createElement('figure');cart.className='bf-en-cart';
  const img=document.createElement('img');
  const u=URL.createObjectURL(b);urls.push(u);
  img.src=u;img.alt='Pose '+(i+1)+': '+rotulo(i);img.width=160;img.height=160;
  const cap=document.createElement('figcaption');
  cap.textContent=(i+1)+'. '+rotulo(i)+' · giro '+grau(m.guinada)+' · inclinação '+grau(m.inclinacao)+' · rotação '+grau(m.rolagem)+(m.bruto?' · sem corte':'')+(m.manual?' · disparo manual':' · automática');
  cart.append(img,cap);grade.append(cart);
 });
 saida.append(grade);
 const kb=Math.round(fotos.reduce((a,b)=>a+b.size,0)/1024);
 const p=document.createElement('p');
 p.textContent='Total '+kb+' KB, só na memória desta aba. Recarregar a página apaga tudo.';
 saida.append(p);
 diz('Ensaio concluído. Confira os ângulos abaixo.');
 botao.hidden=false;botao.textContent='Repetir o ensaio';
}

addEventListener('message',ev=>{
 if(ev.origin!==location.origin||ev.data?.canal!=='bf-registro-facial')return;
 if(ev.data.tipo==='cancelar'){encerrarPalco();diz('Ensaio cancelado.');botao.hidden=false;return}
 if(ev.data.tipo!=='capturado')return;
 encerrarPalco();
 try{mostrar(ev.data.fotos||[],ev.data.medicoes||[])}
 catch(e){diz('Não deu para mostrar o resultado.');alerta(String(e?.message||e))}
});

addEventListener('pagehide',()=>{encerrarPalco();limparUrls()});

botao.onclick=abrirCamera;

async function iniciar(){
 const temCamera=!!navigator.mediaDevices?.getUserMedia;
 const noDedo=matchMedia('(pointer:coarse)').matches;
 if(!temCamera){
  diz('Este navegador não abre a câmera.');
  alerta('Abra esta página pelo Safari no iPhone ou pelo Chrome no Android.');
 }else{
  botao.hidden=false;
  diz(noDedo?'Toque em Abrir câmera para começar o ensaio.':'Clique em Abrir câmera, ou leia o QR Code para fazer o ensaio no celular.');
 }
 if(!noDedo||!temCamera){
  caixaQR.hidden=false;
  $('qrend').textContent=endereco;
  try{await desenhar($('qrc'),endereco,260)}
  catch(e){caixaQR.hidden=true}
 }
}
iniciar();
