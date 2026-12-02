import assert from 'node:assert/strict';
import fs from 'node:fs';
/* Catálogo em JSON gerado pela consulta documentada em docs/os007-operacao.md.
   Não faz testes ofensivos nem envia requisições contra serviços publicados. */
export function verificar(data){
 const publicavel=new Set(['bs_teste_dias()']);
 const esperado=[
 'criar_clinica(text,text,text,text,jsonb)','criar_clinica(text,text,text,text,jsonb,text)',
 'bs_cfg(text,integer)','bs_painel()','bs_painel_contas()','bs_conectados()','bs_pagamentos_pendentes()',
 'bs_auditoria(uuid,integer,integer)','lm_mestre_escritorios()','bs_promocao_painel()','bs_vagas_campanha()'];
 const m=new Map(data.map(x=>[x.assinatura,x]));
 for(const f of esperado){assert.equal(m.get(f)?.anonimo,false,f);assert.equal(m.get(f)?.conectado,true,f);}
 for(const f of publicavel){assert.equal(m.get(f)?.anonimo,true,f);assert.equal(m.get(f)?.conectado,true,f);}
}
if(process.env.BF_CATALOGO_OS007){verificar(JSON.parse(fs.readFileSync(process.env.BF_CATALOGO_OS007,'utf8')));console.log('11 permissões fechadas ao anônimo e preservadas com login.');}
else{
 const sql=fs.readFileSync(new URL('../docs/os007-operacao.md',import.meta.url),'utf8');
 for(const marca of ["has_function_privilege('anon'","has_function_privilege('authenticated'"])assert(sql.includes(marca));
 console.log('Superfície: consulta de privilégios pronta. Catálogo live requer BF_CATALOGO_OS007.');
}
