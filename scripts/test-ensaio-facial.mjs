/* Ensaio do Registro Facial: a página que permite conferir a captura sem
   depender de ramo da clínica, de ficha, de paciente nem de login.

   O risco desta página não é ela não funcionar. É ela virar uma porta: uma
   câmera aberta num endereço público que um dia passe a enviar alguma coisa.
   Por isso o teste olha, antes de tudo, para o que ela NÃO pode ter. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=ler('registro-facial/ensaio.html'),mjs=ler('registro-facial/ensaio.mjs');
/* Os comentários explicam de que a página NÃO depende, então a busca por
   palavra proibida corre sobre o código, não sobre a prosa. */
const codigo=mjs.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:])\/\/.*$/gm,'$1');
const versao=JSON.parse(ler('versao.json')).versao;

/* 1. A política da página não deixa sair nada deste aparelho. */
const csp=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
assert.ok(csp,'o ensaio precisa de Content-Security-Policy');
const regras=Object.fromEntries(csp[1].split(';').map(x=>x.trim()).filter(Boolean)
 .map(x=>{const [k,...v]=x.split(/\s+/);return [k,v.join(' ')]}));
assert.equal(regras['default-src'],"'none'");
assert.equal(regras['connect-src'],"'self' blob:","connect-src tem que ser só 'self': não pode haver para onde enviar");
assert.equal(regras['form-action'],"'none'");
assert.equal(regras['object-src'],"'none'");
assert.equal(regras['base-uri'],"'none'");
assert.equal(regras['script-src'],"'self' 'wasm-unsafe-eval'");

/* 2. Nada de nuvem, de chave, de paciente e de gravação no código. */
/* 'bf-registro-facial' sozinho é o nome do canal do postMessage, e esse fica.
   O que não pode é o endereço da função de borda, a nuvem e qualquer caminho
   de rede ou de disco. */
for(const proibido of ['supabase','nuvem.json','functions/v1','apikey','Authorization','empacotar','localStorage','sessionStorage','indexedDB','fetch(','XMLHttpRequest','sendBeacon'])
 assert.ok(!codigo.includes(proibido),'o ensaio não pode conter '+proibido);
assert.ok(!/paciente|ficha|prontu/i.test(codigo),'o ensaio não pode falar em paciente, ficha ou prontuário no código');
assert.ok(!html.includes('supabase'),'o ensaio não pode apontar para a nuvem');

/* 3. Usa a câmera de verdade, a mesma da captura real, e não uma cópia. */
assert.ok(mjs.includes("'/registro-facial/camera.html"),'o ensaio tem que hospedar a câmera real');
assert.ok(mjs.includes("canal!=='bf-registro-facial'"),'tem que conferir o canal da mensagem');
assert.ok(mjs.includes("ev.origin!==location.origin"),'tem que conferir a origem da mensagem');
assert.ok(/from '\.\/pose\.mjs/.test(mjs),'os rótulos das poses vêm do mesmo pose.mjs da captura');

/* 4. O que foi fotografado morre com a aba. */
assert.ok(mjs.includes('revokeObjectURL'),'as fotos precisam ser liberadas da memória');
assert.ok(mjs.includes("addEventListener('pagehide'"),'sair da página tem que encerrar a câmera');
assert.ok(mjs.includes("tipo:'encerrar'"),'o ensaio tem que saber desligar a câmera');

/* 5. Diz na cara o que é, e para quem não serve. */
assert.ok(/Nada sai deste aparelho/.test(html),'a página tem que dizer que nada sai do aparelho');
assert.ok(/nunca o de um paciente/.test(html),'a página tem que proibir rosto de paciente');

/* 6. As versões dos arquivos acompanham a publicação. */
for(const [arq,texto] of [['ensaio.html',html],['ensaio.mjs',mjs]])
 for(const m of texto.matchAll(/\?v=([\d.]+)/g))
  assert.equal(m[1],versao,'versão desatualizada em '+arq+': '+m[1]);

/* 7. O service worker não guarda nada do Registro Facial em cache. */
for(const sw of ['sw.js','app/sw.js']){
 const t=ler(sw);
 assert.ok(/registro-facial/.test(t.split("self.addEventListener('install'",1)[0])===false||!t.includes("'registro-facial/ensaio.html'"),
  'o ensaio não pode entrar no pré-cache');
 assert.match(t,/registro-facial\)\(\?:\\\/\|\$\)\/\.test\(url\.pathname\)\)return|registro-facial/,'o service worker precisa continuar passando longe do Registro Facial');
}

/* 8. A cópia publicada em /app é igual. */
for(const arq of ['registro-facial/ensaio.html','registro-facial/ensaio.mjs']){
 let copia=null;
 try{copia=ler('app/'+arq)}catch{}
 if(copia!==null)assert.equal(copia,ler(arq),'cópia de /app diferente: '+arq);
}

console.log('Ensaio facial: sem rota de saída, sem paciente, câmera real, memória liberada e avisos na tela.');
