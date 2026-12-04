import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const catalog=JSON.parse(fs.readFileSync(new URL('../assinatura.json',import.meta.url),'utf8'));
const cents=(v)=>Math.round(v*100);
assert.equal(cents(catalog.planos.upgrade.valor),cents(catalog.planos.completo.valor)-cents(catalog.planos.agenda.valor));
for (const file of ['index.html','app/index.html']){
 const html=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const first=html.indexOf('const ramoBarbearia='),last=html.indexOf('const planoK=',first);
 assert.ok(first>0&&last>first);
 const sandbox={S:{config:{segmento:'podologia'}},ASSINATURA:structuredClone(catalog)};
 vm.createContext(sandbox);
 vm.runInContext(html.slice(first,last),sandbox);
 const p=(k,g=false)=>sandbox.planoInfo(k,g);
 assert.equal(p('upgrade').valor,50);
 assert.equal(p('upgrade').preco,'R$ 50,00');
 sandbox.S.config.segmento='barbearia';
 assert.equal(p('upgrade').valor,5);
 assert.equal(p('completo').valor,34.90);
 sandbox.ASSINATURA.planos.upgrade_barbearia={valor:999,preco:'incompatível'};
 assert.equal(p('upgrade').valor,5);
 sandbox.S.config.segmento='podologia';
 sandbox.ASSINATURA.planos.upgrade.valor=50.09;
 assert.equal(p('upgrade').valor,50);
 sandbox.ASSINATURA.planos.completo.valor=83.34;
 sandbox.ASSINATURA.planos.agenda.valor=32.11;
 assert.equal(p('upgrade').valor,51.23);
 sandbox.ASSINATURA.planos.completo.valor='indisponível';
 assert.equal(p('upgrade').valor,null);
 assert.equal(p('upgrade').preco,'Preço em definição');
 for (const [seg,value] of [['biomedicina',104.90],['odontologia',114.90]]){
  sandbox.S.config.segmento=seg;
  assert.equal(p('completo').valor,value);
 }
 console.log('PASS',file,'diferença em centavos, ramos e preços clínicos preservados.');
}
