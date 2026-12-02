import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const i=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const name='async function authClinica(){';
const a=i.indexOf(name), b=i.indexOf('async function entrar(',a);
assert(a>=0&&b>a);
const runs=[];
const c=vm.createContext({NV:{sessao:null,sb:{rpc:async(n,p)=>{runs.push([n,p]);return {error:runs.length===1?{message:'p_celular não encontrado'}:null}}}},
 UI:{auth:{clin:'Clínica fictícia',temCnpj:0,cpf:'qa',seg:'podologia'}},window:{},
 authMsg:()=>{},authGuardar:()=>{},val:()=>'',soDig:x=>x,soAlnum:x=>x,cpfValido:()=>true,cnpjValido:()=>true,
 entrar:async s=>runs.push(['entrou',s.user.id]),ASSINATURA:null,CAD:null});
vm.runInContext(i.slice(a,b),c);
await c.authClinica();assert.equal(runs.length,0);
c.NV.sessao={user:{id:'logado'}};
await c.authClinica();
assert.deepEqual(runs.map(x=>x[0]),['criar_clinica','criar_clinica','entrou']);
assert(Object.hasOwn(runs[0][1],'p_celular'));assert(!Object.hasOwn(runs[1][1],'p_celular'));
console.log('Cadastro: sem sessão não chama a RPC; com sessão usa as duas assinaturas compatíveis e entra na clínica.');
