import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const tela=read('bf-assinante-138.js'), cobranca=read('bf-cobranca-138.js');
assert.equal(tela,read('app/bf-assinante-138.js'));
assert.equal(cobranca,read('app/bf-cobranca-138.js'));
assert.match(tela,/Asaas pelo servidor do BlackFlow/);
assert.doesNotMatch(tela,/dados vão direto para o prestador/);
assert.match(tela,/campo\('bfCcCvv'.*type="password".*autocomplete="off"/);

const numMock='9999999999999', nomeMock='MARCADOR_DO_TITULAR_TESTE', cvvMock='000';
const ids=['bfCcNum','bfCcNome','bfCcVal','bfCcCvv'];
const fields=new Map();
const fill=()=>{
 for(const [k,v] of Object.entries({
  bfCcNum:numMock,bfCcNome:nomeMock,bfCcVal:'12/2099',bfCcCvv:cvvMock,
  bfCcDoc:'12345678909',bfCcCep:'00000000',bfCcNumEnd:'1',
 }))fields.set(k,{value:v});
};
const erased=()=>ids.forEach(id=>assert.equal(fields.get(id).value,''));
const callbacks=new Map();
const window={addEventListener:(event,callback)=>callbacks.set(event,callback),
 bfAssEstado:()=>({estado:{checkoutHabilitado:true,configurado:true,formas:['cartao'],planos:{completo:{}}}})};
let tx=0,throwOnInvoke=false; const modal=[],toasts=[];
const local=vm.createContext({
 window,document:{getElementById:id=>fields.get(id)},UI:{view:'assinante',auth:true},
 NV:{clinicaId:'ficticia',segmento:'estetica',sessao:{user:{id:'teste'}},
 sb:{functions:{invoke:async (fn,opt)=>{
  tx++;assert.equal(fn,'bf-assinatura');erased();assert.equal(opt.body.cartao.numero,numMock);
  assert.equal(opt.body.cartao.ccv,cvvMock);assert.equal(opt.body.cartao.titular,nomeMock);
  if(throwOnInvoke)throw new Error(nomeMock);
  return {data:{pago:true,cartao:'VISA •••• 9999'}};
 }}}},
 assinanteAcesso:()=>true,esc:x=>x,toast:x=>toasts.push(x),openModal:x=>modal.push(x),
 fetch:()=>{throw Error('rede não permitida no teste')},
 console:{log(){throw Error('checkout não deve imprimir');},error(){throw Error('checkout não deve imprimir');}},
});
for(const storage of ['indexedDB','localStorage','sessionStorage','caches'])Object.defineProperty(local,storage,{get(){throw Error('checkout não deve tocar no armazenamento');}});
vm.runInContext(cobranca,local);
fill();callbacks.get('pagehide')();erased();assert.equal(tx,0);
fill();await window.bfCobrancaCartaoEnviar();erased();assert.equal(tx,1);
assert.match(modal[0],/•••• 9999/);assert(!modal[0].includes(numMock));assert(!modal[0].includes(nomeMock));
fill();throwOnInvoke=true;await window.bfCobrancaCartaoEnviar();erased();assert.equal(tx,2);
assert(!toasts.join(' ').includes(nomeMock));
for(const path of ['sw.js','app/sw.js']){
 const h=new Map();
 vm.runInNewContext(read(path),{URL,self:{location:{origin:'https://blackflow.invalid'},addEventListener:(n,f)=>h.set(n,f)}});
 const reject=()=>{throw Error('requisição de cobrança não deve ser interceptada pelo cache');};
 h.get('fetch')({request:{method:'POST',url:'https://blackflow.invalid/funcoes/assinatura'},respondWith:reject,waitUntil:reject});
 h.get('fetch')({request:{method:'GET',url:'https://provider.invalid/funcoes/assinatura'},respondWith:reject,waitUntil:reject});
}
console.log('PASS privacidade cartão frontend/worker: campos limpos em saída, sucesso e falha; somente POST simulado; sem persistência ou cache pela aplicação.');
