import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {iniciarGatewayQA} from './gateway-homologacao.mjs';
let relogio=0,n=0;
const g=await iniciarGatewayQA({reservar:()=>{n++;return {ok:true};},limite:3,janelaMs:1000,agora:()=>relogio});
const sample={p_chave:randomUUID(),p_slug:'clinica-qa',p_nome:'Fictício QA',p_telefone:'47900000000',p_servicos:['Serviço'],p_profissional:'',p_data:'2099-02-21',p_hora:'09:00'};
const post=(body=JSON.stringify(sample),hdr={})=>fetch(g.url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://blackflow.app.br',...hdr},body});
try{
 assert.equal((await fetch(g.url)).status,405);
 assert.equal((await post(undefined,{Origin:'https://outro.invalid'})).status,403);
 assert.equal((await post(' '.repeat(4097))).status,413);
 assert.equal((await post('{')).status,400);
 assert.equal((await post(JSON.stringify({...sample,origem:'connect'}))).status,400);
 const ok=await post();assert.deepEqual((await ok.json()).data,{ok:true});assert.equal(ok.headers.get('Cache-Control'),'no-store');
 assert.equal((await post(undefined,{'X-Forwarded-For':'192.0.2.1'})).status,429);
 assert.equal(n,1);
 relogio=1001;assert.equal((await post()).status,200);assert.equal(n,2);
 console.log('Gateway HTTP local: limites de corpo e frequência, formato, origem, validação e janela de recuperação verificados.');
}finally{await g.fechar();}
