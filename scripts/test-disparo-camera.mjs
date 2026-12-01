/* Por que a foto não saía.

   A regra de estabilidade contava QUADROS: oito seguidos, com folga fixa de
   250ms entre um e outro. Num iPhone o detector de rosto entrega poucos
   quadros por segundo. Cada intervalo estourava os 250ms, a contagem zerava,
   e a sequência não fechava nunca. O anel ficava verde, a tela dizia
   "mantenha a posição", e a captura não acontecia em nenhum momento.

   Agora a conta é de tempo, e a folga acompanha o ritmo real do aparelho.
   Além disso existe disparo manual, que era o que faltava para a pessoa ter
   saída quando o automático não fecha. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {estabilidade,MS_FIRME,QUADROS_MIN,FOLGA_MIN} from '../registro-facial/pose.mjs';
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');

/* Alimenta o portão com quadros verdes num ritmo dado e devolve em quantos
   milissegundos a foto disparou, ou null se nunca disparou. */
function aQuantosMs(intervalo,duracao=6000){
 const h=estabilidade();
 for(let t=0;t<=duracao;t+=intervalo) if(h.atual(true,t)) return t;
 return null;
}

/* 1. O caso que quebrou: aparelho lento. Antes, nada abaixo de 4 quadros por
      segundo fechava. Agora fecha até em 2 quadros por segundo. */
for(const [fps,intervalo] of [[30,33],[15,67],[8,125],[5,200],[4,250],[3,333],[2,500]]){
 const ms=aQuantosMs(intervalo);
 assert.notEqual(ms,null,'a '+fps+' quadros por segundo a foto nunca sairia');
 assert.ok(ms>=MS_FIRME,'a '+fps+' qps disparou cedo demais, com '+ms+'ms');
 assert.ok(ms<=MS_FIRME+intervalo*QUADROS_MIN+50,'a '+fps+' qps demorou demais: '+ms+'ms');
}

/* 2. Um quadro de sorte não tira foto, por mais tempo que tenha passado. */
{
 const h=estabilidade();
 assert.equal(h.atual(true,0),false);
 assert.equal(h.atual(true,5000),false,'um salto de cinco segundos não é rosto parado');
}

/* 3. Perder o verde zera. */
{
 const h=estabilidade();
 for(let t=0;t<400;t+=50)h.atual(true,t);
 h.atual(false,450);
 assert.equal(h.progresso(500),0,'depois de perder o verde o progresso volta a zero');
 let disparou=null;
 for(let t=500;t<=2000;t+=50)if(h.atual(true,t)){disparou=t;break}
 assert.ok(disparou>=500+MS_FIRME,'a contagem tem que recomeçar do zero');
}

/* 4. Uma pausa longa no meio zera, porque não foi rosto parado. */
{
 const h=estabilidade();
 h.atual(true,0);h.atual(true,60);
 h.atual(true,60+FOLGA_MIN+400);
 assert.ok(h.progresso(60+FOLGA_MIN+400)===0||h.inicio()===60+FOLGA_MIN+400,
  'pausa maior que a folga tem que recomeçar a contagem');
}

/* 5. O progresso serve para a tela mostrar que algo acontece. */
{
 const h=estabilidade();
 h.atual(true,0);
 assert.equal(h.progresso(0),0);
 assert.ok(h.progresso(MS_FIRME/2)>0.4&&h.progresso(MS_FIRME/2)<0.6);
 assert.equal(h.progresso(MS_FIRME*3),1,'o progresso não passa de um');
 assert.ok(h.segurando(MS_FIRME*3)>MS_FIRME,'segurando mede o tempo em verde');
}

/* 6. Trava contra a volta da regra antiga. */
{
 const fonte=ler('registro-facial/pose.mjs');
 assert.ok(!/\bQUADROS\b\s*=\s*8/.test(fonte),'a contagem por oito quadros não pode voltar');
 assert.ok(!/t-ult>250/.test(fonte),'a folga fixa de 250ms não pode voltar');
 assert.ok(/MS_FIRME/.test(fonte),'a conta tem que ser de tempo');
}

/* ---- Disparo manual ---- */
{
 const html=ler('registro-facial/camera.html'),mjs=ler('registro-facial/camera.mjs');
 assert.ok(html.includes('id="tirar"'),'falta o botão de tirar foto agora');
 assert.ok(/Tirar foto agora/.test(html),'o botão precisa dizer o que faz');
 assert.ok(mjs.includes("q('tirar').onclick"),'o botão precisa estar ligado');
 /* Um caminho só para guardar: o manual não pode ser uma segunda cópia que
    um dia diverge da automática. */
 assert.ok(/async function guardar\(/.test(mjs),'falta o caminho único de guardar');
 assert.equal((mjs.match(/await guardar\(/g)||[]).length,2,'automático e manual têm que usar o mesmo guardar');
 assert.ok(/guardar\(f,p,t,hold\.inicio\(\),k,1\)/.test(mjs),'o manual tem que marcar a foto como manual');
 /* O manual escolhe a hora, não o ângulo: as medições gravadas continuam
    sendo as medidas naquele quadro. */
 const corpo=mjs.slice(mjs.indexOf('async function guardar('));
 assert.ok(/guinada:Math\.round\(p\.yaw\*10\)\/10/.test(corpo),'o ângulo gravado tem que ser o medido');
 /* E só fica disponível com rosto achado e enquadramento certo. */
 assert.ok(/ultimoQuadro=\(!enq&&f&&p\)/.test(mjs),'o manual só pode valer com rosto enquadrado');
 /* Agendar tem que cancelar o pedido anterior, senão o laço duplica ou morre. */
 assert.ok(/cancelVideoFrameCallback\(frame\)[\s\S]{0,120}requestVideoFrameCallback/.test(mjs),
  'agenda tem que cancelar o quadro pendente antes de pedir outro');
}

console.log('Disparo: fecha de 30 a 2 quadros por segundo, não dispara por sorte, e o manual usa o mesmo caminho.');
