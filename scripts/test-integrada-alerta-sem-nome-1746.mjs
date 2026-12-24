import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
/* Clínica Integrada, 1.74.6: a profissional sem nome da equipe ligado ao acesso
   não via o alerta de alergia da colega nem o aviso de que ele faltava. Roda os
   dois módulos de verdade, sem navegador, com nuvem falsa e dados fictícios. */
const ler=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const pega=(t,ini)=>{const a=t.indexOf('\n'+ini)+1;assert.ok(a>0,'sumiu do index.html: '+ini);const f=['\nfunction ','\nconst ','\n/*','\nasync '].map(x=>t.indexOf(x,a+1)).filter(x=>x>0);return t.slice(a,Math.min(...f))};
async function caso(pasta,{nome,clinico=true,dela=true,nuvem='ok'}){
 const idx=ler(pasta+'index.html'),chamadas=[],guardado={};
 const w={console,Date,setTimeout,localStorage:{getItem:k=>k in guardado?guardado[k]:null,setItem:(k,v)=>{guardado[k]=String(v)}},navigator:{onLine:true}};
 w.window=w;w.rpcFalsa=async(n,p)=>{chamadas.push([n,p.p_clinica]);if(nuvem!=='ok')return {error:{message:'x'}};return {data:{alertas:{c1:[{q:'Tem alergia?',a:'Sim',det:'DIPIRONA'}]},fora:{c1:1}}}};
 vm.createContext(w);const r=s=>vm.runInContext(s,w);
 r(['const norm=','const str=','function anaEhAlerta(','function bfAnamOrdem(','function anaFaixa('].map(x=>pega(idx,x)).join('\n')+`
 var esc=x=>x,UI={},NV={ativa:true,clinicaId:'C',papel:'usuario',sessao:{user:{id:'u'}},hashes:{},sb:{rpc:rpcFalsa}};
 var S={pacientes:[{id:'c1'}],anamneses:[],profissionais:[],comandas:[],lancamentos:[],contasPagar:[],agendamentos:[],repasses:[]};
 function pac(i){return S.pacientes.find(p=>p.id===i)}function pode(k){return k!=='clinico'||${clinico}}function ehSeg(k){return k==='beleza'}
 function perfilAtual(){return {id:'profissional',telas:['pacientes'],extras:{soMinhaAgenda:true,clinico:${clinico}}}}
 function persistirNuvem(){}function podeRedesenhar(){return false}function render(){}function save(){}function sincronizar(){return Promise.resolve()}
 var bfMesmoNome=(a,b)=>!!norm(a)&&norm(a)===norm(b),bfComTudo=f=>f(),bfComVisao=f=>f();
 var bfIntegrada={soDela:()=>${dela},eu:()=>${JSON.stringify(nome)},profsAtivos:()=>[]};
 var bfSoIntegrada=(n,c)=>{window[n]=c(window[n]||(()=>''))};`);
 r(ler(pasta+'bf-integrada-prontuario-174.js'));r(ler(pasta+'bf-integrada-nuvem-174.js'));
 const tela=()=>{const h=r(`anaFaixa('c1')`);return [/DIPIRONA/.test(h),/data-bf-falta-alerta/.test(h)]};
 const antes=tela();await r('sincronizar()');return {antes,depois:tela(),chamadas:chamadas.filter(c=>c[0]==='bf_integrada_resumo_clinico').length};
}
for(const pasta of ['','app/','segmentos/clinica-integrada/']){
 const aviso=[false,true],alerta=[true,false],nada=[false,false];
 assert.deepEqual(await caso(pasta,{nome:'Ana'}),{antes:aviso,depois:alerta,chamadas:1},pasta+' com nome');
 assert.deepEqual(await caso(pasta,{nome:''}),{antes:aviso,depois:alerta,chamadas:1},pasta+' SEM nome: antes avisa, depois mostra');
 assert.deepEqual(await caso(pasta,{nome:'',nuvem:'fora'}),{antes:aviso,depois:aviso,chamadas:1},pasta+' sem nome e sem resposta: o aviso continua');
 assert.deepEqual(await caso(pasta,{nome:'',clinico:false}),{antes:nada,depois:nada,chamadas:0},pasta+' sem acesso clínico não recebe nada');
 assert.deepEqual(await caso(pasta,{nome:'',dela:false}),{antes:nada,depois:nada,chamadas:0},pasta+' quem vê tudo não precisa do resumo');
}
console.log('PASS alerta de alergia chega também a quem não tem nome ligado ao acesso');
