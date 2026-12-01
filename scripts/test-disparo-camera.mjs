/* Quem tira a foto é a pessoa.

   O disparo automático foi tentado de duas formas e atrapalhou nas duas.
   Contando oito quadros seguidos, não fechava em celular lento. Contando
   tempo de rosto parado, qualquer tremida reiniciava a conta. E, nas duas, o
   automático exigia um portão de enquadramento rígido, que dizia "Centralize
   o rosto no anel" acima de 1,9% de desvio. Essa mensagem estava errada: o
   corte já se centra sozinho no rosto, e esse desvio só aparece quando o
   rosto está perto demais da câmera. A pessoa centralizava, nada mudava, o
   anel ficava vermelho e o botão continuava desligado.

   A regra agora é a mais simples possível: vermelho é ângulo errado, verde é
   ângulo certo, e o dedo de quem está atendendo é que dispara. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {instrucaoEnquadramento,DESVIO_MAX,guia,poses,FRENTE} from '../registro-facial/pose.mjs';
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pose=ler('registro-facial/pose.mjs'),mjs=ler('registro-facial/camera.mjs'),html=ler('registro-facial/camera.html'),css=ler('registro-facial/camera.css');

/* 1. Não pode existir disparo automático em lugar nenhum. */
assert.ok(!/estabilidade\s*\(/.test(pose.replace(/\/\*[\s\S]*?\*\//g,'')),'estabilidade saiu junto com o automático');
assert.ok(!/MS_FIRME|QUADROS/.test(pose),'as constantes do automático não podem voltar');
for(const proibido of ['hold.','estabilidade','MS_FIRME'])
 assert.ok(!mjs.includes(proibido),'a câmera não pode voltar a disparar sozinha: '+proibido);
assert.ok(!/automaticamente/i.test(html),'a tela não pode mais prometer disparo automático');

/* 2. A única porta de captura é o botão. */
assert.equal((mjs.match(/await guardar\(/g)||[]).length,1,'só pode existir um disparo, o do botão');
assert.ok(/q\('tirar'\)\.onclick/.test(mjs),'o botão tem que disparar a foto');
assert.ok(/id="tirar"[^>]*class="principal"/.test(html),'Tirar foto é a ação principal da tela');
assert.ok(/>Tirar foto</.test(html),'o botão precisa dizer o que faz');
assert.ok(/button\.principal\{/.test(css),'falta o destaque do botão principal');

/* 3. Verde libera o botão, vermelho não. */
assert.ok(/const verde=!aviso&&!!f&&!!p;/.test(mjs),'verde é ângulo certo com rosto achado');
assert.ok(/manualPronto\(verde\)/.test(mjs),'o botão segue o verde');
assert.ok(/ultimoQuadro=verde\?\{f,p,t\}:null/.test(mjs),'sem verde não há quadro para guardar');

/* 4. O enquadramento passou a dizer o que resolve, e a tolerar o que dá para
      aproveitar. O caso do ensaio preso: rosto perto demais da câmera. */
{
 const caso=(z)=>instrucaoEnquadramento({centro:{x:100,y:z*400},y:0,s:400});
 assert.equal(caso(.45),'','no ponto, não reclama');
 assert.equal(caso(.45+DESVIO_MAX*0.9),'','desvio pequeno é aproveitável');
 assert.equal(caso(.45+DESVIO_MAX+.02),'Afaste um pouco o rosto da câmera.','rosto grande demais: afastar é o que resolve');
 assert.equal(caso(.45-DESVIO_MAX-.02),'Aproxime um pouco o rosto da câmera.');
 for(const z of [.45,.47,.50,.52])
  assert.ok(!/Centralize/.test(caso(z)),'a mensagem errada não pode voltar');
 assert.ok(DESVIO_MAX>=.05,'a tolerância antiga de 1,9% prendia a tela no vermelho');
 assert.equal(instrucaoEnquadramento(null),'','sem rosto, o enquadramento não opina');
}

/* 5. O ângulo continua mandando no verde, que é o que o Igor pediu:
      vermelho é ângulo errado, verde é ângulo certo. */
{
 const certo=guia({yaw:0,pitch:0,roll:0},poses[FRENTE]);
 assert.equal(certo.estado,'ok','de frente, no ângulo, é verde');
 const errado=guia({yaw:40,pitch:0,roll:0},poses[FRENTE]);
 assert.notEqual(errado.estado,'ok','fora do ângulo não pode ficar verde');
 assert.ok(errado.texto&&errado.seta,'fora do ângulo tem que dizer para onde virar');
}

/* 6. O que é gravado continua sendo o medido de verdade. */
{
 const corpo=mjs.slice(mjs.indexOf('async function guardar('));
 assert.ok(/guinada:Math\.round\(p\.yaw\*10\)\/10/.test(corpo),'o ângulo gravado é o medido naquele quadro');
 /* manualPronto é o nome do botão e pode aparecer. O que não pode é o campo
    gravado: toda foto é manual agora, marcar seria ruído. */
 assert.ok(!/\bmanual[,:]/.test(corpo),'o campo manual não faz mais sentido no registro');
}

console.log('Captura: sem disparo automático, verde libera o botão, e o enquadramento diz o que resolve.');
