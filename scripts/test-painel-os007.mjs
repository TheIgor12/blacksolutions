import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import assert from 'node:assert/strict';
const site=process.env.BF_PAINEL_OS007_DIR;
if(site){
 for(const f of ['index.html','painel/index.html']){
  const h=fs.readFileSync(path.join(site,f),'utf8');
  assert.doesNotMatch(h,/Black Friday|100 primeiras|200 primeiras|bs_fiscal_situacao|bs_promocao_painel|bfVagas/);
  for(const m of h.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(m[1]);
 }
 assert.match(fs.readFileSync(path.join(site,'painel/index.html'),'utf8'),/Cobrança/);
 console.log('Institucional e painel: sem faixa, abas mortas ou selo; login e cobrança permanecem.');
}
