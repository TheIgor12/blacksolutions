/* OS 022, item 4: monta uma versao nova com o conteudo de uma versao boa.
   Nao apaga historico e nao publica: so prepara os arquivos. Quem chama e o
   fluxo .github/workflows/voltar.yml, que testa e abre um ramo.
   node ops/voltar-versao.mjs <pasta com a versao boa> [pasta do codigo atual]
   O numero sobe sempre: e ele que faz o aparelho da clinica trocar os arquivos. */
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const boa=path.resolve(process.argv[2]||''),aqui=path.resolve(process.argv[3]||'.');
assert.ok(process.argv[2]&&boa!==aqui,'informe a pasta com a versao boa');
const J=(r,f)=>JSON.parse(fs.readFileSync(path.join(r,f),'utf8')),num=v=>v.split('.').map(Number);
const V=J(boa,'versao.json').versao,atual=J(aqui,'versao.json').versao;
for(const v of [V,atual])assert.match(v,/^\d+\.\d+\.\d+$/);
const [a,b,c]=num(atual),N=`${a}.${b}.${c+1}`,[x,y,z]=num(V);
assert.ok(x<a||(x===a&&(y<b||(y===b&&z<=c))),'a versao boa nao pode ser mais nova que a atual');
/* Fica como esta hoje: os fluxos, este programa, o registro do que foi feito,
   a lista de segmentos liberados e o que o banco ja recebeu. */
const FICA=['.git','.github','ops','docs','auditorias','sql','supabase/migrations','PROGRESSO.md','PENDENCIAS.md','segmentos/liberacao.json','node_modules'];
const fica=f=>FICA.some(p=>f===p||f.startsWith(p+'/'));
const lista=(r,d='')=>fs.readdirSync(path.join(r,d),{withFileTypes:true}).flatMap(e=>{const f=d?d+'/'+e.name:e.name;return fica(f)?[]:e.isDirectory()?lista(r,f):[f]});
const antes=new Set(lista(aqui)),bons=lista(boa);
for(const f of antes)if(!bons.includes(f))fs.rmSync(path.join(aqui,f));
for(const f of bons){fs.mkdirSync(path.dirname(path.join(aqui,f)),{recursive:true});fs.copyFileSync(path.join(boa,f),path.join(aqui,f))}
/* sql/ fica, mas o que a versao boa conferia por impressao volta junto com ela. */
for(const f of Object.keys(J(boa,'registro-facial/manifesto.json').sha256))if(f.startsWith('sql/'))fs.copyFileSync(path.join(boa,f),path.join(aqui,f));
const hoje=new Date(Date.now()-3*36e5).toISOString().slice(0,10),aviso='Voltamos à versão anterior enquanto um ajuste é refeito. Seus registros continuam todos aqui.';
const E=s=>s.replace(/\./g,'\\.'),curto=v=>'v'+v.split('.').slice(1).join('');
const muda=(f,regras)=>{const p=path.join(aqui,f);let t=fs.readFileSync(p,'utf8');for(const [de,para] of regras){assert.ok(de.test(t),`${f}: nao achei ${de}`);de.lastIndex=0;t=t.replace(de,para)}fs.writeFileSync(p,t)};
const tela=[[new RegExp('\\?v='+E(V)+'(?!\\d)','g'),'?v='+N],[new RegExp("const VERSAO_APP='"+E(V)+"'"),`const VERSAO_APP='${N}'`],
 [new RegExp("const BF_RECONCILIAR='[\\d.]+'"),`const BF_RECONCILIAR='${N}'`],
 [new RegExp("const NOVIDADES=\\{versao:'"+E(V)+"',itens:\\["),`const NOVIDADES={versao:'${N}',itens:[\n {t:'Voltamos à versão anterior',d:'${aviso}'},`]];
for(const f of ['index.html','app/index.html'])muda(f,tela);
for(const f of ['sw.js','app/sw.js'])muda(f,[[new RegExp('\\?v='+E(V)+'(?!\\d)','g'),'?v='+N],[new RegExp('blackflow-'+curto(V)+'-'),'blackflow-'+curto(N)+'-']]);
muda('scripts/separar-segmentos.mjs',[[new RegExp('blackflow-'+curto(V)+'-'),'blackflow-'+curto(N)+'-']]);
const grava=(f,o,fim='\n')=>fs.writeFileSync(path.join(aqui,f),JSON.stringify({...o,versao:N,data:hoje,novidades:aviso})+fim);
grava('versao.json',J(aqui,'versao.json'));
for(const s of fs.readdirSync(path.join(aqui,'segmentos'))){
 const d='segmentos/'+s;if(!fs.existsSync(path.join(aqui,d,'versao.json')))continue;
 muda(d+'/index.html',tela);
 muda(d+'/sw.js',[[new RegExp('\\?v='+E(V)+'(?!\\d)','g'),'?v='+N],[new RegExp("PREFIXO\\+'v"+E(V)+"'"),`PREFIXO+'v${N}'`]]);
 grava(d+'/versao.json',J(aqui,d+'/versao.json'));
}
console.log(JSON.stringify({atual,boa:V,nova:N,arquivos:bons.length,retirados:[...antes].filter(f=>!bons.includes(f)).length}));