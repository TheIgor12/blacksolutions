import assert from 'node:assert/strict';
import fs from 'node:fs';
import {poses,ordem,pose,quadro,instrucaoEnquadramento,instrucao,guia,estabilidade,proximoGiro,FRENTE,ESPELHO,MS_FIRME} from '../registro-facial/pose.mjs';
import {empacotar,separar} from '../registro-facial/arquivo.mjs';
import {handler} from '../supabase/functions/bf-registro-facial/handler.mjs';
const mat=(y,p=0,r=0)=>{const [a,b,c]=[y,p,r].map(n=>Math.cos(n*Math.PI/180)),[u,v,w]=[y,p,r].map(n=>Math.sin(n*Math.PI/180));
 return {rows:4,columns:4,data:[a*c,c*u*v-w*b,c*u*b+w*v,0,a*w,w*u*v+c*b,w*u*b-c*v,0,-u,a*v,a*b,-48,0,0,0,1]};};
assert.equal(new Set(ordem).size,11);
/* A primeira foto tem que ser a de frente, que e onde a pessoa ja esta quando
   abre a camera. Comecando no perfil, a 80 graus, o anel nascia vermelho e so
   ficava verde por adivinhacao: foi o que fez o ensaio parecer parado. */
assert.equal(ordem[0],FRENTE,'a sequencia tem que comecar de frente');
/* Depois do primeiro acerto, uma varredura so, de um perfil ao outro, em
   passos de 20 graus. Os dois do queixo ficam no fim. */
assert.deepEqual(ordem.slice(1,9),[0,1,2,3,5,6,7,8],'a varredura tem que ser continua');
assert.deepEqual(ordem.slice(9),[9,10],'queixo para cima e para baixo ficam no fim');
{const passos=[];for(let i=2;i<9;i++)passos.push(Math.round(Math.abs(poses[ordem[i]].yaw-poses[ordem[i-1]].yaw)));
 /* A varredura anda de 20 em 20. O unico passo de 40 e o que atravessa o
    centro, porque a pose de frente ja foi usada como primeira foto: a cabeca
    passa pelo meio sem precisar parar la de novo. */
 assert.deepEqual(passos.filter(d=>d!==20),[40],'so pode haver um passo maior, o que cruza o centro: '+passos.join(','));}
for(const z of [...poses,{yaw:75,pitch:-20}, {yaw:35,pitch:-15}, {yaw:-60,pitch:10}]){
 const q=pose(mat(z.yaw,z.pitch,3));assert.ok(Math.abs(q.yaw-z.yaw)<1e-8&&Math.abs(q.pitch-z.pitch)<1e-8&&Math.abs(q.roll-3)<1e-8);}
assert.equal(pose({rows:3}),null);
const amostras=[[.08,.38],[.30,.60],[.55,.85],[.34,.52],[.12,.72]];
const centers=[];
for(const [top,bottom] of amostras){
 const landmarks=[];for(const [i,x,y] of [[10,.5,top],[152,.5,bottom],[234,.36,.5],[454,.64,.5]])landmarks[i]={x,y};
 const f=quadro(landmarks,1280,1280);assert.equal(f.modo,'marcos');assert.ok(f.y>=0&&f.y+f.s<=1280.00001);centers.push((f.centro.y-f.y)/f.s);
}
assert.ok(Math.max(...centers)-Math.min(...centers)<.04);
const extremos=[220,940,1085].map(y=>{
 const marcos=[];for(const [i,x,b] of [[10,640,y-190],[152,640,y+190],[234,410,y],[454,870,y]])marcos[i]={x:x/1280,y:b/1280};
 const f=quadro(marcos,1280,1280);return instrucaoEnquadramento(f);
});
assert.deepEqual(extremos,['Centralize o rosto no anel.','','Centralize o rosto no anel.']);
assert.equal(quadro([],720,960).modo,'bruto');
assert.equal(instrucao(pose(mat(0)),poses[5]),'Vire um pouco para a sua direita.');
assert.equal(instrucao(pose(mat(0)),poses[3]),'Vire um pouco para a sua esquerda.');
assert.equal(instrucao(pose(mat(20,0)),poses[5]),'');
assert.equal(instrucao(pose(mat(20,45)),poses[4]),'Levante bastante o queixo.');
/* O tamanho do pedido acompanha o tamanho do erro. "um pouco" para 80 graus
   era instrucao errada: a pessoa gira de menos, volta, e nunca fecha.
   Guinada negativa e a esquerda da pessoa, igual ao nome da pose 0. */
assert.equal(instrucao(pose(mat(0)),poses[0]),'Vire bastante para a sua esquerda.');
assert.equal(instrucao(pose(mat(-67)),poses[0]),'Vire só mais um pouquinho para a sua esquerda.');
assert.equal(instrucao(pose(mat(0)),poses[8]),'Vire bastante para a sua direita.');
/* O guia alimenta a tela: frase, lado da seta, graus que faltam e se ja esta
   perto, para o anel ter um estado entre o vermelho e o verde. */
{
 const longe=guia(pose(mat(0)),poses[0]);
 assert.equal(longe.estado,'longe');
 assert.equal(longe.falta,80);
 assert.match(longe.texto,/Faltam cerca de 80°/);
 assert.equal(longe.seta,ESPELHO?'direita':'esquerda','a tela e espelhada: a seta vai para o lado oposto ao nome falado');
 const quase=guia(pose(mat(9)),poses[4]);
 assert.equal(quase.estado,'quase');
 assert.ok(!/Faltam/.test(quase.texto),'a poucos graus nao precisa anunciar o numero: '+quase.texto);
 const certo=guia(pose(mat(-80)),poses[0]);
 assert.deepEqual([certo.texto,certo.seta,certo.estado],['','','ok']);
 const queixo=guia(pose(mat(0,45)),poses[4]);
 assert.equal(queixo.seta,'cima','queixo para cima aponta para cima, espelho nao inverte altura');
 const semRosto=guia(null,poses[4]);
 assert.equal(semRosto.seta,'');
 assert.match(semRosto.texto,/Enquadre/);
 /* A seta nunca pode sair sem frase, nem frase de giro sem seta. */
 for(const alvo of poses)for(const y of [-80,-40,0,40,80])for(const pt of [-22,0,22]){
  const g=guia(pose(mat(y,pt)),alvo);
  if(g.estado==='ok'){assert.equal(g.texto,'');assert.equal(g.seta,'')}
  else{assert.ok(g.texto,'estado '+g.estado+' sem frase');
   if(/Vire|queixo/.test(g.texto))assert.ok(g.seta,'frase de direcao sem seta: '+g.texto)}
 }
}
/* A tela tem que usar o guia de verdade, nao so existir a funcao. */
{
 const lerArq=x=>fs.readFileSync(new URL('../registro-facial/'+x,import.meta.url),'utf8');
 const cam=lerArq('camera.mjs'),chtml=lerArq('camera.html'),ccss=lerArq('camera.css');
 assert.ok(/import \{[^}]*\bguia\b/.test(cam),'a camera tem que importar o guia');
 /* q('instrucao') e o paragrafo da tela e pode ficar. O que nao pode voltar e
    a chamada instrucao(), que devolve frase sem seta e sem estado. */
 assert.ok(!/[^a-zA-Z]instrucao\(/.test(cam.replace(/instrucaoEnquadramento/g,'X').replace(/q\('instrucao'\)/g,'X')),
  'a camera nao pode mais chamar instrucao(): a tela ficaria sem seta');
 assert.ok(cam.includes("aponta(aviso?g.seta:'')"),'a camera tem que desenhar a seta');
 assert.ok(cam.includes("pinta(aviso?g.estado:'ok')"),'o anel tem que ter o estado do guia');
 assert.ok(chtml.includes('id="seta"'),'falta a seta no quadro da camera');
 for(const classe of ['#anel.quase','#seta.esquerda','#seta.direita','#seta.cima','#seta.baixo'])
  assert.ok(ccss.includes(classe),'falta estilo '+classe);
 assert.ok(/prefers-reduced-motion/.test(ccss),'a seta pisca: precisa respeitar quem pediu menos animacao');
}
let giro=FRENTE,passo=1;const ordemGiro=[giro];for(let n=0;n<21;n++){[giro,passo]=proximoGiro(giro,passo);ordemGiro.push(giro);}
assert.deepEqual(ordemGiro,[4,5,6,7,8,7,6,5,4,3,2,1,0,1,2,3,4,5,6,7,8,7]);
/* A regra de estabilidade deixou de contar quadros e passou a contar tempo.
   Contando oito quadros com folga fixa de 250ms, um celular que entrega
   poucos quadros por segundo nunca fechava a sequência: o anel ficava verde
   e a foto não saía nunca. O ritmo do aparelho agora entra na conta.
   Os ritmos lentos estão presos em test-disparo-camera.mjs. */
{
 const held=estabilidade();
 for(let i=0;i<6;i++)assert.equal(held.atual(true,i*34),false,'não pode disparar antes do tempo');
 assert.equal(held.atual(false,238),false,'perder o verde zera');
 assert.equal(held.progresso(238),0);
 let disparo=null;
 for(let t=300;t<=1200;t+=36)if(held.atual(true,t)){disparo=t;break}
 assert.ok(disparo!==null,'tem que disparar');
 assert.equal(held.inicio(),300,'a contagem começa no primeiro verde da sequência');
 assert.ok(disparo-300>=MS_FIRME&&disparo-300<MS_FIRME+80,'disparou com '+(disparo-300)+'ms de rosto parado');
 held.limpar();assert.equal(held.atual(true,1300),false,'depois de limpar, recomeça');
}
// Structural mock JPEG; browser test uses actual drawable screenshots.
const jpg=new Uint8Array([255,216,255,224,0,12,74,70,73,70,0,0,0,0,0,0,255,192,0,8,8,2,208,2,208,1,255,218,0,4,0,0,0,255,217]);
const b=await empacotar(Array.from({length:11},()=>new Blob([jpg],{type:'image/jpeg'})),Array.from({length:11},(_,indice)=>({indice,bruto:indice===3?1:0,guinada:indice-5.2,inclinacao:0.5,rolagem:-0.2})));
const bytes=new Uint8Array(await b.arrayBuffer());assert.equal(separar(bytes).length,11);assert.equal(separar(bytes).brutos,8);assert.deepEqual(separar(bytes).medidas[0],[-52,5,-2]);
const legado=new Uint8Array(bytes.length-66);legado.set(bytes.subarray(0,52));legado[4]=3;legado.set(bytes.subarray(118),52);
assert.equal(separar(legado).medidas,null);assert.equal(separar(legado).brutos,8);
const alterada=bytes.slice();alterada[53]^=1;assert.notDeepEqual(separar(alterada).medidas,separar(bytes).medidas);
const poseInvalida=bytes.slice();poseInvalida[52]=127;assert.throws(()=>separar(poseInvalida));
const bad=bytes.slice();bad[50]=255;assert.throws(()=>separar(bad));assert.throws(()=>separar(bytes.slice(0,-1)));
const C='a1111111-1111-1111-1111-111111111111',P='a2222222-2222-2222-2222-222222222222',U='a3333333-3333-3333-3333-333333333333',I='a4444444-4444-4444-4444-444444444444';
const hist=[],objs=new Map();let autorizado=true,aceite=false,estado='reservado',falhaExclusao=false;
const mock=async(url,opts)=>{
 if(url.includes('/auth/v1/'))return new Response(JSON.stringify({id:U}));
 if(url.includes('/rpc/')){
  const v=JSON.parse(opts.body);hist.push(v.op);
  if(!autorizado||v.c!==C||v.p!==P||v.r!=='ficticio')return Response.json({code:'42501'},{status:403});
  if(v.op==='consentir'){aceite=true;return Response.json({consentiu:true});}
  if(v.op==='autorizar'&&!aceite)return Response.json({code:'42501'},{status:403});
  if(v.op==='confirmar'){assert.equal(v.brutos,8);assert.deepEqual(v.medidas[0],[-52,5,-2]);estado='pronto';}
  if(v.op==='reservar')return Response.json({pronto:estado==='pronto'});
  if(v.op==='ultimo')return Response.json({registro:estado==='pronto'?{id:I}:null});
  if(v.op==='ler'&&estado!=='pronto')return Response.json({code:'P0002'},{status:404});
  if(v.op==='excluir')estado='excluindo';
  if(v.op==='excluido')estado='excluido';
  return Response.json({});
 }
 if(opts.method==='DELETE'){hist.push('storage-delete');if(falhaExclusao)return new Response('',{status:503});objs.clear();return new Response('[]');}
 if(opts.method==='POST'){hist.push('storage-gravar');objs.set(url,opts.body);return new Response('ok');}
 hist.push('storage-ler');return objs.has(url)?new Response(objs.get(url)):new Response(null,{status:404});
};
const O='https://blackflow.invalid',call=handler({base:'https://supa.invalid',anon:'fake',secret:'fake-service',origin:O,fetcher:mock});
const req=(a,mais={},body)=>call(new Request('https://supa.invalid/fun',{method:'POST',headers:{Origin:O,Authorization:'Bearer fake','x-bf-acao':a,'x-bf-clinica':C,'x-bf-ficha':P,'x-bf-paciente':'ficticio',...(['ultimo','consentir'].includes(a)?{}:{'x-bf-registro':I}),...mais},body}));
assert.equal((await req('gravar',{},b)).status,400);assert.equal(objs.size,0);
const consent={'content-type':'application/octet-stream','x-bf-consentimento':'rf-v1'};
assert.equal((await req('gravar',consent,b)).status,404);
assert.equal((await req('consentir')).status,400);
assert.equal((await req('consentir',{'x-bf-consentimento':'rf-v1'})).status,200);
assert.equal((await req('gravar',consent,bad)).status,400);
assert.equal((await req('gravar',consent,legado)).status,400);
assert.equal((await req('gravar',consent,b)).status,201);
assert.equal((await req('gravar',consent,b)).status,200);assert.equal(hist.filter(x=>x==='storage-gravar').length,1);
assert.equal((await req('ultimo')).status,200);
assert.equal((await req('ler',{'x-bf-paciente':'outro'})).status,404);
const valid=await req('ler');assert.equal(valid.status,200);assert.equal(separar(new Uint8Array(await valid.arrayBuffer())).length,11);
assert.deepEqual(hist.slice(-2),['ler','storage-ler']);assert.match(valid.headers.get('cache-control'),/no-store/);
autorizado=false;assert.equal((await req('ler')).status,404);autorizado=true;
falhaExclusao=true;assert.equal((await req('excluir')).status,503);assert.equal(objs.size,1);assert.equal((await req('ler')).status,404);
falhaExclusao=false;assert.equal((await req('excluir')).status,200);assert.equal(objs.size,0);assert.equal((await req('ler')).status,404);
assert.deepEqual(hist.slice(-4),['excluir','storage-delete','excluido','ler']);
console.log('OS 003: 11 poses, rosto parado por tempo, formato, consentimento, isolamento, log anterior aos bytes, exclusão física simulada.');
