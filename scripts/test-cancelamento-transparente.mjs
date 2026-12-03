
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src = readFileSync(new URL('../bf-cobranca-138.js', import.meta.url), 'utf8');
assert.equal(src, readFileSync(new URL('../app/bf-cobranca-138.js', import.meta.url), 'utf8'));
let html='',toasts=[],reloads=0,closes=0,requests=[];
const window={bfAssinanteRecarregar:()=>{reloads++}};
const box={window,NV:{papel:'admin',clinicaId:'qa'},UI:{view:'assinante'},assinanteAcesso:()=>true,
openModal:(s)=>{html=s},closeModal:()=>{closes++},toast:(s)=>toasts.push(s)};
vm.runInNewContext(src,box);
window.bfCobChamar=async p=>{requests.push(p.acao);return {cancelada:true,aviso:'Estorno feito (mensagem de função antiga)'}};
window.bfCobrancaCancelar();
assert.match(html,/não solicita estorno/);
await window.bfCobrancaCancelarConfirmar();
assert.deepEqual(requests,['cancelar']);
assert.match(toasts.at(-1),/Nenhum estorno foi solicitado/);
assert.equal(closes,1);assert.equal(reloads,1);
window.bfCobChamar=async()=>({cancelada:false});
await window.bfCobrancaCancelarConfirmar();
assert.match(toasts.at(-1),/Não foi possível confirmar/);
assert.equal(closes,1);assert.equal(reloads,1);
console.log('PASS interface distingue cancelamento confirmado, devolução e resposta incerta');
