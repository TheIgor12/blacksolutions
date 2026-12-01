/* A janela de ajuda da Tati.

   Estava torta por três motivos somados: abria com 900px de largura para
   pouquíssimo conteúdo, o que jogava os botões "Ver" para longe do texto a
   que pertenciam; o campo de pergunta era um label solto, e o rótulo e o
   campo ficavam na mesma linha, com o campo espremido num pedaço da largura;
   e os botões se amontoavam no canto de baixo.

   O teste mede a janela montada num navegador, e não só o texto do código. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const exigir=createRequire('/opt/npm-tools/node_modules/');
const {chromium}=exigir('playwright');
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const tut=ler('bf-tutorial-136.js'),folha=ler('bf-assinante-135.css'),html=ler('index.html');

/* 1. O que não pode voltar. */
assert.ok(!/openModal\(h, true\)/.test(tut),'a janela de ajuda não pode voltar a abrir com 900px');
assert.ok(/openModal\(h, '560px'\)/.test(tut),'a janela abre no tamanho do que mostra');
assert.ok(!/<label>Ou escreva a sua dúvida<input/.test(tut),'o campo não pode voltar a ser label solto');

/* 2. A estrutura nova existe, e o Perguntar pertence ao campo. */
for(const classe of ['bf-tati-topo','bf-tati-rosto','bf-tati-bloco','bf-tati-itens','bf-tati-item','bf-tati-campo','bf-tati-linha']){
 assert.ok(tut.includes(classe),'falta a classe '+classe+' na janela');
 assert.ok(folha.includes('.'+classe),'falta o estilo de .'+classe);
}
const linha=tut.slice(tut.indexOf('bf-tati-linha'),tut.indexOf('</div></div>',tut.indexOf('bf-tati-linha')));
assert.ok(/id="bfTatiQ"/.test(linha)&&/bfTatiPerguntar\(\)">Perguntar/.test(linha),
 'Perguntar tem que ficar ao lado do campo, não perdido entre os botões de tutorial');

/* 3. A janela montada, medida num navegador. */
const estilos=[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n')+'\n'+folha;
const corpo=`<div class="bf-tati-topo"><img class="bf-tati-rosto" alt="Tati"><div><h3>Em que eu ajudo?</h3><p class="sub">Você está em Tela de início.</p></div></div>
<div class="bf-tati-bloco"><b>Assuntos desta tela</b><div class="bf-tati-itens">
<div class="bf-tati-item"><span>O resumo do dia</span><button class="btn sm ghost">Ver</button></div>
<div class="bf-tati-item"><span>Busca de tudo</span><button class="btn sm ghost">Ver</button></div>
</div></div>
<div class="bf-tati-campo"><label for="bfTatiQ">Ou escreva a sua dúvida</label>
<div class="bf-tati-linha"><input id="bfTatiQ" placeholder="Exemplo: como mando o link para o cliente"><button class="btn" id="perg">Perguntar</button></div></div>
<div id="bfTatiR"></div>
<div class="mact"><button class="btn ghost">Ver do começo</button><button class="btn ghost" id="fechar">Fechar</button></div>`;
const pagina=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${estilos}</style><body style="margin:0"><div id="modalRoot"><div class="modalw"><div class="modal" style="max-width:560px">${corpo}</div></div></div>`;

const nav=await chromium.launch();
const falhas=[];
for(const [largura,altura] of [[1600,900],[1024,800],[390,860]]){
 const pag=await nav.newPage({viewport:{width:largura,height:altura}});
 await pag.setContent(pagina,{waitUntil:'load'});
 const m=await pag.evaluate(()=>{
  const cx=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();
   return {x:Math.round(r.left),y:Math.round(r.top),dir:Math.round(r.right),base:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height)}};
  return {janela:cx('.modal'),campo:cx('#bfTatiQ'),perguntar:cx('#perg'),
   rotulo:cx('.bf-tati-campo > label'),item:cx('.bf-tati-item'),verBt:cx('.bf-tati-item .btn'),
   rolagem:document.documentElement.scrollWidth>document.documentElement.clientWidth};
 });
 const nome=largura+'px: ';
 if(m.rolagem)falhas.push(nome+'a janela criou rolagem lateral');
 /* O campo não pode voltar a ser um pedacinho da largura. */
 const fatia=m.campo.w/m.janela.w;
 if(fatia<0.55)falhas.push(nome+'o campo ocupa só '+Math.round(fatia*100)+'% da janela');
 /* Rótulo em cima do campo, nunca ao lado. */
 if(m.rotulo.base>m.campo.y+1)falhas.push(nome+'o rótulo ficou na mesma linha do campo');
 /* O botão do item fica dentro do item e perto dele. */
 if(m.verBt.dir>m.item.dir+1)falhas.push(nome+'o botão Ver saiu do item');
 /* Nada pode transbordar a janela. */
 for(const [k,c] of Object.entries(m)){
  if(!c||typeof c!=='object')continue;
  if(k==='janela')continue;
  if(c.dir>m.janela.dir+1||c.x<m.janela.x-1)falhas.push(nome+k+' transbordou a janela');
 }
 if(largura>560){
  /* Perguntar ao lado do campo, mesma linha. */
  if(m.perguntar.x<m.campo.dir)falhas.push(nome+'Perguntar não ficou ao lado do campo');
  if(Math.abs(m.perguntar.base-m.campo.base)>2)falhas.push(nome+'Perguntar desalinhado do campo');
 }else{
  /* Em tela estreita, empilha e ocupa a largura toda. */
  if(m.perguntar.y<m.campo.base)falhas.push(nome+'em tela estreita Perguntar tinha que descer');
  if(m.perguntar.w<m.campo.w-2)falhas.push(nome+'em tela estreita Perguntar tinha que ocupar a largura');
 }
 await pag.close();
}
await nav.close();
assert.deepEqual(falhas,[],'\n - '+falhas.join('\n - '));
console.log('Janela de ajuda: campo inteiro com Perguntar ao lado, nada transborda, e empilha no celular.');
