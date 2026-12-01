/* Black Friday encerrada em 01/12/2026.

   A oferta nunca morou no código: mora no assinatura.json, que o sistema lê
   do GitHub a cada carregamento. Por isso desligar é mudar um campo, e por
   isso é fácil religar sem querer. Este teste existe para isso não acontecer
   por descuido: se a campanha voltar, volta de propósito, mexendo aqui também.

   O que o teste NÃO faz: apagar a maquinaria de promoção. Ela fica de pé para
   uma campanha futura, e fica de pé para honrar quem já tiver comprado uma,
   que é lido do banco e não deste arquivo. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const assinatura=JSON.parse(ler('assinatura.json'));
const html=ler('index.html');
const sobre=ler('sobre/index.html');

/* 1. A oferta está desligada, e sem vaga nenhuma sobrando. */
const pr=assinatura.promocao||{};
assert.equal(pr.ativa,false,'a promoção tem que estar desligada');
assert.equal(pr.vagas,0,'não pode sobrar vaga: nem 100, nem 200, nem 500');
assert.equal(pr.meses,0);
assert.equal(assinatura.planos.completo.preco,'R$ 79,90 por mês','o plano completo volta ao valor cheio');
assert.equal(pr.valor,assinatura.planos.completo.valor,'não pode restar preço promocional no arquivo');

/* 2. O sistema, lendo este arquivo, não oferece promoção a ninguém.
      Testado inclusive com a data ainda dentro do prazo, para o desligamento
      não depender só do calendário. */
{
 const corpo=nome=>{
  const i=html.indexOf('function '+nome+'(');
  assert.notEqual(i,-1,'falta '+nome);
  let n=0;
  for(let k=html.indexOf('{',i);k<html.length;k++){
   if(html[k]==='{')n++;else if(html[k]==='}'&&--n===0)return html.slice(i,k+1);
  }
  throw Error('não fechou: '+nome);
 };
 for(const ate of ['2026-11-30','2099-12-31']){
  const caixa={ASSINATURA:{...assinatura,promocao:{...pr,ate}},
   ramoBarbearia:()=>false,ramoClinico:()=>false,console};
  vm.createContext(caixa);
  new vm.Script(corpo('promoAtiva')+'\n'+corpo('promoVagas')+'\nthis.promoAtiva=promoAtiva;',
   {filename:'index.html:promo'}).runInContext(caixa);
  assert.equal(caixa.promoAtiva(),null,'nenhuma promoção pode ser oferecida, prazo '+ate);
 }
}

/* 3. A maquinaria continua existindo, para uma campanha futura e para honrar
      quem já tenha comprado uma: isso vem do banco, não deste arquivo. */
for(const f of ['promoAtiva','promoFaixa','promoBloco','promoAviso','promoCarregar'])
 assert.ok(html.includes('function '+f+'('),'não apague '+f+': desligar campanha não é remover a maquinaria');
assert.ok(html.includes("NV.sb.rpc('bs_promocao_minha')"),'quem já tiver promoção continua sendo lido do banco');

/* 4. A página pública não anuncia mais nada de Black Friday. */
assert.ok(!/Black ?Friday/i.test(sobre.replace(/\/\*[\s\S]*?\*\//g,'')),'a página pública não pode mais falar em Black Friday');
assert.ok(!/59,90/.test(sobre),'o preço promocional não pode continuar na página');
assert.ok(!/class="bfx"|class="plano pbf/.test(sobre),'a faixa e o cartão da campanha têm que sair');
assert.ok(/R\$ 79,90/.test(sobre),'a página precisa mostrar o valor cheio do plano completo');

/* 5. E nenhum outro arquivo publicado anuncia a campanha. */
for(const arq of ['index.html','app/index.html','sobre/index.html'])
 assert.ok(!/Primeiras <b>100 clínicas|Consultar a promoção/.test(ler(arq)),'sobrou chamada da campanha em '+arq);

console.log('Black Friday encerrada: oferta desligada, página pública no valor cheio e maquinaria preservada.');
