import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../registro-facial/camera.mjs',import.meta.url),'utf8').replace(/^import .*\r?\n/gm,'');
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};
function banco(){
 const ui=Object.fromEntries(['v','anel','instrucao','passo','previa','abrir','cancelar','tirar','seta','trocar','lado-camera','saldo-fotos','orientacao','guia-giro'].map(k=>[k,{textContent:'',children:[],dataset:{},hidden:k==='previa'||k==='tirar'||k==='seta',disabled:false,classList:{toggle(){},remove(){},add(){}}}]));
 const docListeners={},windowListeners={},calls=[],plays=[],loads=[],msgs=[];
 let pauses=0,frames=0,stops=0,closed=0,cancelledFrames=0;
 const media=()=>({getTracks:()=>[{stop:()=>stops++}]});
 const detector=()=>({close:()=>closed++});
 Object.assign(ui.v,{srcObject:null,setAttribute(){},play(){const d=defer();plays.push(d);return d.promise;},pause(){pauses++;},requestVideoFrameCallback(){frames++;return frames;},cancelVideoFrameCallback(){cancelledFrames++;}});
 ui.anel.classList={remove(){},toggle(){}};
 const document={hidden:false,getElementById:k=>ui[k],addEventListener:(k,f)=>{docListeners[k]=f}};
 const parent={postMessage:x=>msgs.push(x)};
 vm.runInNewContext(src,{
  document,window:{},parent,location:{origin:'https://stage.invalid'},performance:{now:()=>0},
  navigator:{mediaDevices:{getUserMedia(){const d=defer();calls.push(d);return d.promise}}},
  addEventListener:(k,f)=>{windowListeners[k]=f},cancelAnimationFrame(){},openDetector(mode){assert.equal(mode,'VIDEO');const d=defer();loads.push(d);return d.promise;},
  criarEstabilidade:()=>({}),ordem:[4],total:1,QUEIXO_CIMA:9,FRENTE:4,poses:{4:{yaw:0,pitch:0}},orientacaoDaPose:()=>({seta:'',texto:'Olhe em frente'}),rotulo:()=> 'Frente',requestAnimationFrame:()=>100
 },{filename:'registro-facial/camera.mjs'});
 return {start:()=>ui.abrir.onclick(),ui,calls,plays,loads,media,detector,msgs,stats:()=>({pauses,frames,stops,closed,cancelledFrames}),
  hide(v=true){document.hidden=v;docListeners.visibilitychange()},leave(){windowListeners.pagehide()}};
}
// Permissão ainda pendente: não é possível descartar a caixa nativa, mas
// qualquer MediaStream entregue depois deve ser parado sem ser anexado.
{
 const t=banco(),p=t.start();assert.equal(t.calls.length,1);
 t.hide();t.calls[0].resolve(t.media());await p;
 assert.equal(t.stats().stops,1);assert.equal(t.ui.v.srcObject,null);assert.equal(t.plays.length,0);
 await t.start();assert.equal(t.calls.length,1);
 t.hide(false);assert.equal(t.calls.length,1);
 assert.equal(t.ui.abrir.disabled,false);
}
{
 const t=banco(),p=t.start();t.calls[0].resolve(t.media());await flush();
 assert.ok(t.ui.v.srcObject);
 t.hide();assert.equal(t.stats().stops,1);assert.equal(t.ui.v.srcObject,null);
 t.plays[0].resolve();await p;assert.equal(t.loads.length,0);assert.equal(t.stats().frames,0);
}
{
 const t=banco(),p=t.start();t.calls[0].resolve(t.media());await flush();t.plays[0].resolve();await flush();
 assert.equal(t.loads.length,1);assert.equal(t.ui.previa.hidden,false);
 t.hide();assert.equal(t.stats().stops,1);assert.equal(t.ui.v.srcObject,null);assert.equal(t.ui.previa.hidden,true);
 t.hide(false);assert.equal(t.calls.length,1);
 const newStart=t.start();t.calls[1].resolve(t.media());await flush();t.plays[1].resolve();await flush();
 t.loads[0].resolve(t.detector());await p;assert.equal(t.stats().closed,1);assert.equal(t.stats().frames,2);
 t.loads[1].resolve(t.detector());await newStart;assert.equal(t.stats().frames,2);
 t.leave();assert.equal(t.stats().stops,2);assert.equal(t.stats().closed,2);assert.equal(t.stats().cancelledFrames,2);
 assert.equal(t.ui.abrir.disabled,false);assert.equal(t.ui.v.srcObject,null);assert.deepEqual(t.msgs,[]);
}
console.log('OS 003: ocultação durante permissão, playback e detector; descarte de resoluções antigas, parada no pagehide e novo toque.');
const {validarMedicoes,tipoDeAparelho,csv}=await import('../registro-facial/medicoes.mjs');
const medidas=Array.from({length:11},(_,indice)=>({indice,primeiroVerdeMs:120,verdeEstavelMs:150,disparoMs:400,previewMs:500,detectorMs:750,centroBrutoX:480,centroBrutoY:350,larguraFonte:960,alturaFonte:720,centroFinalY:4500,bruto:0,guinada:indice<9?(indice-4)*20:0,inclinacao:0,rolagem:0,paciente:'NÃO EXPORTAR',token:'NÃO EXPORTAR',foto:'NÃO EXPORTAR'}));
const opts={versao:'1.51.0',arquivoSha:'c'.repeat(64),manifesto:'a'.repeat(64),aparelho:'iPhone Safari',orientacao:'vertical'};
assert.equal(tipoDeAparelho('Mozilla iPhone Mobile Safari/605.1'),'iPhone Safari');
assert.equal(tipoDeAparelho('Mozilla iPhone CriOS/142 Mobile Safari/604.1'),'Outro navegador');
assert.equal(tipoDeAparelho('Mozilla Android Chrome/143 Mobile Safari/537.36'),'Android Chrome');
assert.equal(tipoDeAparelho('Mozilla Android Chrome/143 SamsungBrowser/18'),'Outro navegador');
assert.match(csv(medidas,opts),/vertical;-80;0;120;150;400;500;750;480;350;960;720;4500;0;-80;0;0/);
assert.equal(csv(medidas,opts).trim().split('\r\n').length,12);
assert.doesNotMatch(csv(medidas,opts),/NÃO EXPORTAR|paciente|token|foto/);
assert.equal(validarMedicoes(medidas.slice(1)),null);
assert.equal(validarMedicoes([{...medidas[0],verdeEstavelMs:110},...medidas.slice(1)]),null);
assert.throws(()=>csv(medidas,{...opts,aparelho:'=PARTICIPANTE()'}));
console.log('OS 003: diagnóstico numérico de homologação filtra campos, valores, quantidade e rótulo de navegador.');
