import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const i=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const name='async function authClinica(){';
const a=i.indexOf(name), b=i.indexOf('async function entrar(',a);
assert(a>=0&&b>a);
const runs=[];
const fields={'#au_endereco':'Rua de Teste, 10','#au_municipio':'São Paulo','#au_uf':''};
let falha=null;
const c=vm.createContext({
 NV:{sessao:null,sb:{rpc:async(n,p)=>{runs.push([n,p]);return {error:falha}}}},
 UI:{auth:{clin:'Clínica fictícia',temCnpj:0,cpf:'qa',seg:'podologia'}},window:{},
 $:()=>null,authMsg:()=>{},authGuardar:()=>{},val:seletor=>fields[seletor]||'',
 soDig:x=>x,soAlnum:x=>x,cpfValido:()=>true,cnpjValido:()=>true,traduz:erro=>erro.message,
 entrar:async s=>runs.push(['entrou',s.user.id]),ASSINATURA:null,CAD:null
});
vm.runInContext(i.slice(a,b),c);
await c.authClinica();
assert.equal(runs.length,0);
c.NV.sessao={user:{id:'logado'}};
await c.authClinica();
assert.equal(runs.length,0);
fields['#au_uf']='SP';
falha={message:'Cadastro rejeitado'};
await c.authClinica();
assert.deepEqual(runs.map(x=>x[0]),['bf_criar_clinica_connect']);
falha=null;
await c.authClinica();
assert.deepEqual(runs.map(x=>x[0]),['bf_criar_clinica_connect','bf_criar_clinica_connect','entrou']);
assert.equal(runs[1][1].p_endereco,'Rua de Teste, 10');
assert.equal(runs[1][1].p_municipio,'São Paulo');
assert.equal(runs[1][1].p_uf,'SP');
assert.equal(runs[1][1].p_segmento,'podologia');
console.log('Cadastro: sessão e endereço são obrigatórios, a criação usa a operação conjunta e a clínica só abre após o sucesso.');
