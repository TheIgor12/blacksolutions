/* A fileira do canto inferior direito: Tati, Flow e Chat.

   O que quebrou: os três flutuavam no mesmo canto e cada um era posicionado
   no seu próprio arquivo, sem saber da existência dos outros. O Flow caía em
   cima da Tati, 22px contra 16px da borda direita, dois círculos de quase
   60px no mesmo ponto.

   Este teste mede de verdade, num navegador, em três larguras. Não confere
   texto de CSS: confere retângulo. Se dois voltarem a se sobrepor, ou se um
   sair da tela, ele quebra. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
/* O Playwright é global nesta máquina, não dependência do repositório. Se não
   houver navegador, o teste diz isso em vez de fingir que passou. */
const exigir=createRequire('/opt/npm-tools/node_modules/');
const {chromium}=exigir('playwright');
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');

/* Um lugar só manda na posição. Se outro arquivo voltar a cravar right/bottom
   nestes três, o problema volta junto. */
for(const arq of ['bf-mobile-126.css','bf-mobile-photos.js','bf-workflow-123.js','bf-workflow-124.js']){
 const t=ler(arq);
 for(const alvo of ['#bf-tati-root','#bfchat']){
  /* Só o seletor do próprio elemento conta. Posicionar o balão de dentro
     dele, como `#bf-tati-root .tati-dialog`, é legítimo e continua valendo. */
  const re=new RegExp('(^|[,\\s])'+alvo+'(?::[a-z-]+(?:\\([^)]*\\))?)*\\s*\\{([^}]*)\\}','g');
  const blocos=[...t.matchAll(re)].map(m=>m[2]);
  for(const b of blocos)
   assert.ok(!/(^|;)\s*(right|bottom)\s*:/.test(b),
    arq+' voltou a posicionar '+alvo+'; a fileira é definida em bf-assinante-135.css');
 }
}
const folha=ler('bf-assinante-135.css');
assert.ok(/--bf-canto-passo/.test(folha),'as medidas da fileira saíram de bf-assinante-135.css');

/* O estilo que o bf-mobile-photos.js injeta em tempo de execução entra depois
   das folhas ligadas, igual ao que acontece no sistema. */
/* Pega o CSS de dentro da string JS, começando pela aspa que abre ANTES da
   marca. Procurar a aspa depois da marca acha a que fecha, e o teste lê lixo. */
const trecho=(arq,marca)=>{
 const t=ler(arq),i=t.indexOf(marca);
 assert.notEqual(i,-1,'não achei '+marca+' em '+arq);
 let ini=-1,aspa='';
 for(const c of ["'",'"','`']){const k=t.lastIndexOf(c,i);if(k>ini){ini=k;aspa=c}}
 assert.notEqual(ini,-1,'não achei a abertura da string em '+arq);
 let out='',k=ini+1;
 while(k<t.length){const c=t[k];
  if(c==='\\'){out+=t[k+1]==='n'?'\n':t[k+1];k+=2;continue}
  if(c===aspa)break;out+=c;k++}
 assert.ok(out.includes(marca),'a extração do CSS de '+arq+' saiu errada');
 return out;
};
const cssFlow=trecho('bf-mobile-photos.js','#bf-tati-root{position:fixed');
const cssChat=trecho('bf-workflow-123.js','#bfchat{position:fixed');

const pagina=`<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${ler('bf-mobile-126.css')}</style>
<style>${ler('bf-assinante-135.css')}</style>
<body style="margin:0;height:1200px">
<button class="bf-tati-bt" id="bfTatiBt"><img alt=""></button>
<div id="bf-tati-root"><button class="tati-fab" id="tati-trigger" aria-expanded="false"><img alt=""><span>?</span></button></div>
<div id="bfchat"><button class="bf-launch">Chat</button></div>
<style>${cssFlow}</style>
<style>${cssChat}</style>`;

const navegador=await chromium.launch();
const falhas=[];
for(const [largura,altura] of [[1920,911],[1280,800],[800,700],[430,860],[390,844]]){
 const pag=await navegador.newPage({viewport:{width:largura,height:altura}});
 await pag.setContent(pagina,{waitUntil:'load'});
 const caixas=await pag.evaluate(()=>['bfTatiBt','bf-tati-root','bfchat'].map(id=>{
  const e=document.getElementById(id),r=e.getBoundingClientRect();
  return {id,x:Math.round(r.left),y:Math.round(r.top),
   dir:Math.round(r.right),base:Math.round(r.bottom),
   w:Math.round(r.width),h:Math.round(r.height)};
 }));
 for(const c of caixas){
  if(c.w<20||c.h<20)falhas.push(largura+'px: '+c.id+' sumiu ('+c.w+'x'+c.h+')');
  if(c.dir>largura+1||c.x<0)falhas.push(largura+'px: '+c.id+' saiu da tela');
  if(c.base>altura+1)falhas.push(largura+'px: '+c.id+' passou do rodapé');
 }
 for(let i=0;i<caixas.length;i++)for(let j=i+1;j<caixas.length;j++){
  const a=caixas[i],b=caixas[j];
  const cruzaX=a.x<b.dir&&b.x<a.dir, cruzaY=a.y<b.base&&b.y<a.base;
  if(cruzaX&&cruzaY)falhas.push(largura+'px: '+a.id+' em cima de '+b.id);
 }
 /* Até 430px de largura os três ficam na mesma linha de base. */
 if(largura>430){
  const bases=[...new Set(caixas.map(c=>c.base))];
  if(bases.length!==1)falhas.push(largura+'px: a fileira perdeu a linha de base ('+bases.join(', ')+')');
  const alturas=[...new Set(caixas.map(c=>c.h))];
  if(alturas.length!==1)falhas.push(largura+'px: alturas diferentes na fileira ('+alturas.join(', ')+')');
 }
 await pag.close();
}
await navegador.close();
assert.deepEqual(falhas,[],'\n - '+falhas.join('\n - '));
console.log('Canto inferior direito: Tati, Flow e Chat lado a lado, sem sobreposição, em 5 larguras.');
