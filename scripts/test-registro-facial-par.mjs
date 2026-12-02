/* Pareamento por QR Code, 1.51.6. Sem dependencia e sem credencial. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handler} from '../supabase/functions/bf-registro-facial-par/handler.mjs';
import {empacotar} from '../registro-facial/arquivo.mjs';

const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ORIGEM='https://blackflow.app.br';
const BASE='https://exemplo.supabase.co';
const U=n=>('0000000'+n).slice(-8)+'-0000-4000-8000-000000000000';

/* ------------------------------------------------------------------ */
/* 1. A nuvem do celular nao pode divergir da nuvem do aplicativo       */
/* ------------------------------------------------------------------ */
{
 const n=JSON.parse(ler('registro-facial/nuvem.json'));
 const html=ler('index.html');
 assert.ok(html.includes("url:'"+n.url+"'"),'nuvem.json com url diferente do index.html');
 assert.ok(html.includes("chave:'"+n.chave+"'"),'nuvem.json com chave diferente do index.html');
}

/* ------------------------------------------------------------------ */
/* 2. A pagina do celular so fala com a propria origem e com a nuvem    */
/* ------------------------------------------------------------------ */
{
 const h=ler('registro-facial/entrada.html');
 const n=JSON.parse(ler('registro-facial/nuvem.json'));
 const csp=(h.match(/Content-Security-Policy"\s+content="([^"]+)"/)||[])[1]||'';
 assert.ok(csp.includes("default-src 'none'"),'entrada.html sem default-src none');
 assert.ok(csp.includes("connect-src 'self' "+n.url),'entrada.html nao libera exatamente a nuvem');
 assert.ok(csp.includes("frame-src 'self'"),'entrada.html precisa do proprio quadro da camera');
 assert.ok(!/connect-src[^;]*\*/.test(csp),'entrada.html nao pode liberar destino curinga');
 assert.ok(h.includes('noindex'),'a pagina do celular nao pode ser indexada');
}

/* ------------------------------------------------------------------ */
/* 3. O endereco do QR e o apagamento do codigo da barra               */
/* ------------------------------------------------------------------ */
{
 const src=ler('registro-facial/par.mjs');
 const ctx={location:{origin:ORIGEM}};
 const regra=src.match(/^const UUID=.*$/m)[0];
 const fn=new vm.Script(regra+';('+src.match(/export function endereco\(codigo\)\{[\s\S]*?\n\}/)[0]
  .replace('export function endereco','function endereco')+')').runInNewContext(ctx);
 const bom=U(7);
 assert.equal(fn(bom),ORIGEM+'/registro-facial/entrada.html#p='+bom);
 for(const ruim of ['','abc','1234',U(7).slice(0,-1)+'zz'])
  assert.throws(()=>fn(ruim),/formato/,'aceitou codigo fora do formato: '+ruim);

 const ent=ler('registro-facial/entrada.mjs');
 assert.ok(ent.includes('history.replaceState'),'o codigo tem de sair da barra e do historico');
 assert.ok(ent.indexOf('history.replaceState')<ent.indexOf('async function nuvem'),
  'o codigo tem de sair da barra antes de qualquer ida a rede');
}

/* ------------------------------------------------------------------ */
/* 4. A queda do facingMode so ocorre no erro certo                     */
/* ------------------------------------------------------------------ */
{
 const src=ler('registro-facial/camera.mjs');
 const trecho=src.match(/const VIDEO_BASE[\s\S]*?\n\}/)[0];
 const chamadas=[];
 const faz=(erro)=>{
  let n=0;
  const ctx={navigator:{mediaDevices:{getUserMedia:async(c)=>{
   chamadas.push(c.video.facingMode);
   if(n++===0&&erro){const e=Error('x');e.name=erro;throw e;}
   return {marca:'fluxo',getVideoTracks:()=>[{getSettings:()=>({facingMode:'user'})}]};
  }}}};
  return new vm.Script(trecho+";requisitarCamera('user',true)").runInNewContext(ctx);
 };
 /* objetos nascem dentro da maquina virtual, com outro prototipo:
    a comparacao e pelo conteudo serializado, nao pela identidade */
 const serie=()=>JSON.stringify(chamadas);
 chamadas.length=0;
 assert.equal((await faz(null)).stream.marca,'fluxo');
 assert.equal(serie(),'[{"exact":"user"}]','sem erro nao pode haver segunda tentativa');

 chamadas.length=0;
 assert.equal((await faz('OverconstrainedError')).stream.marca,'fluxo');
 assert.equal(serie(),'[{"exact":"user"},{"ideal":"user"}]','OverconstrainedError tem de cair para user sem exact');

 chamadas.length=0;
 await assert.rejects(faz('NotAllowedError'),/x/,'permissao negada nao pode gerar segunda tentativa');
 assert.equal(serie(),'[{"exact":"user"}]','so pode haver uma tentativa quando o erro e de permissao');
}

/* ------------------------------------------------------------------ */
/* 5. A funcao de borda do pareamento                                   */
/* ------------------------------------------------------------------ */
function servidor({conferir,gravarOk=true,registra=[]}){
 return handler({base:BASE,anon:'anon',secret:'segredo',origin:ORIGEM,fetcher:async(url,opt)=>{
  const corpo=opt?.body&&typeof opt.body==='string'?JSON.parse(opt.body):null;
  registra.push({url:url.replace(BASE,''),op:corpo?.op,c:corpo?.c,u:corpo?.u});
  if(url.endsWith('/rest/v1/rpc/bf_rf_par_operar')){
   if(corpo.op==='resgatar')return corpo.cod===U(1)
    ?new Response(JSON.stringify({ticket:U(2),segundos:1200}),{status:200,headers:{'content-type':'application/json'}})
    :new Response(JSON.stringify({code:'P0002'}),{status:400,headers:{'content-type':'application/json'}});
   if(corpo.op==='conferir')return conferir
    ?new Response(JSON.stringify(conferir),{status:200,headers:{'content-type':'application/json'}})
    :new Response(JSON.stringify({code:'P0002'}),{status:400,headers:{'content-type':'application/json'}});
   return new Response(JSON.stringify({ok:true}),{status:200,headers:{'content-type':'application/json'}});
  }
  if(url.endsWith('/rest/v1/rpc/bf_rf_operar'))
   return new Response(JSON.stringify(corpo.op==='reservar'?{pronto:false}:{}),{status:200,headers:{'content-type':'application/json'}});
  if(url.includes('/storage/v1/object/'))
   return new Response('',{status:gravarOk?200:500});
  return new Response('{}',{status:200,headers:{'content-type':'application/json'}});
 }});
}
const pede=(h,corpo=null)=>new Request(ORIGEM+'/x',{method:'POST',headers:{origin:ORIGEM,...h},body:corpo});

{
 const srv=servidor({});
 /* acao desconhecida nao passa */
 assert.equal((await srv(pede({'x-bf-par-acao':'ler'}))).status,400);
 assert.equal((await srv(pede({'x-bf-par-acao':'excluir'}))).status,400);
 /* origem de fora nao passa */
 const outra=new Request(ORIGEM+'/x',{method:'POST',headers:{origin:'https://invasor.exemplo','x-bf-par-acao':'resgatar'}});
 assert.equal((await srv(outra)).status,403);
 /* parear exige token do profissional */
 assert.equal((await srv(pede({'x-bf-par-acao':'parear','x-bf-clinica':U(3),'x-bf-ficha':U(4),'x-bf-paciente':'p1'}))).status,401);
 /* codigo fora do formato nao vira bilhete */
 assert.equal((await srv(pede({'x-bf-par-acao':'resgatar','x-bf-par-codigo':'1234'}))).status,400);
 /* codigo desconhecido devolve 404, nao 500 */
 assert.equal((await srv(pede({'x-bf-par-acao':'resgatar','x-bf-par-codigo':U(9)}))).status,404);
 /* codigo bom devolve bilhete e nada mais */
 const r=await srv(pede({'x-bf-par-acao':'resgatar','x-bf-par-codigo':U(1)}));
 assert.equal(r.status,200);
 const d=await r.json();
 assert.deepEqual(Object.keys(d).sort(),['segundos','ticket']);
}

/* 5.1 A clinica, a ficha e o paciente vem do banco, nunca do celular */
{
 const registra=[];
 const srv=servidor({conferir:{clinica:U(3),ficha:U(4),paciente:'pac-real',operador:U(5)},registra});
 const fotos=Array.from({length:11},()=>new Blob([new Uint8Array(400)],{type:'image/jpeg'}));
 const medicoes=Array.from({length:11},(_,i)=>({indice:i,bruto:0,guinada:0,inclinacao:0,rolagem:0}));
 /* empacotar exige jpeg de verdade; aqui so interessa o roteamento, entao
    mandamos bytes quaisquer e esperamos a recusa de formato, nao de contexto */
 const corpo=new Uint8Array(500);
 const r=await srv(pede({'x-bf-par-acao':'gravar','x-bf-par-ticket':U(2),
  'x-bf-par-registro':U(6),'content-type':'application/octet-stream',
  /* cabecalhos maliciosos: clinica e paciente de outra gente */
  'x-bf-clinica':U(99),'x-bf-paciente':'vitima'},corpo));
 assert.equal(r.status,400,'arquivo invalido tem de ser recusado');
 const usados=registra.filter(x=>x.op==='autorizar');
 assert.equal(usados.length,1);
 assert.equal(usados[0].c,U(3),'a clinica tem de vir do pareamento, nao do cabecalho');
 assert.equal(usados[0].u,U(5),'o operador tem de vir do pareamento, nao do cabecalho');
 assert.ok(!registra.some(x=>x.c===U(99)),'cabecalho do celular nao pode escolher a clinica');
}

/* 5.2 Bilhete invalido nao chega a tocar no registro */
{
 const registra=[];
 const srv=servidor({conferir:null,registra});
 const r=await srv(pede({'x-bf-par-acao':'gravar','x-bf-par-ticket':U(2),
  'x-bf-par-registro':U(6),'content-type':'application/octet-stream'},new Uint8Array(500)));
 assert.equal(r.status,404);
 assert.ok(!registra.some(x=>x.url.includes('bf_rf_operar')),'bilhete invalido nao pode acionar bf_rf_operar');
 assert.ok(!registra.some(x=>x.url.includes('/storage/')),'bilhete invalido nao pode tocar no armazenamento');
}

/* 5.3 O caminho feliz encerra o bilhete depois de confirmar */
{
 const registra=[];
 const srv=servidor({conferir:{clinica:U(3),ficha:U(4),paciente:'pac',operador:U(5)},registra});
 const fotos=[],cab=new Uint8Array(118);
 /* jpeg minimo de 720 por 720 aceito por separar() */
 const jpeg=()=>{
  const corpo=new Uint8Array(420);
  corpo.set([255,216],0);
  corpo.set([255,192,0,11,8,2,208,2,208,1,1,17,0],2);
  corpo.set([255,218,0,2,0,0],15);
  corpo[corpo.length-2]=255;corpo[corpo.length-1]=217;
  return new Blob([corpo],{type:'image/jpeg'});
 };
 for(let i=0;i<11;i++)fotos.push(jpeg());
 const med=Array.from({length:11},(_,i)=>({indice:i,bruto:0,guinada:1,inclinacao:2,rolagem:3}));
 const pacote=new Uint8Array(await (await empacotar(fotos,med)).arrayBuffer());
 const r=await srv(pede({'x-bf-par-acao':'gravar','x-bf-par-ticket':U(2),
  'x-bf-par-registro':U(6),'content-type':'application/octet-stream'},pacote));
 assert.equal(r.status,201,'o caminho completo tem de gravar');
 const ops=registra.filter(x=>x.url.includes('bf_rf_operar')).map(x=>x.op);
 assert.deepEqual(ops,['autorizar','reservar','enviar','confirmar'],'sequencia de gravacao fora de ordem');
 assert.equal(registra.filter(x=>x.op==='encerrar').length,1,'o bilhete tem de ser encerrado ao final');
 assert.ok(!registra.some(x=>x.op==='ler'||x.op==='excluir'||x.op==='ultimo'),
  'o pareamento nao pode ler, listar nem excluir registro');
}

/* ------------------------------------------------------------------ */
/* 6. A ordem dos scripts de banco esta declarada                       */
/* ------------------------------------------------------------------ */
{
 const ordem=ler('sql/00-ORDEM-REGISTRO-FACIAL.md');
 for(const f of ['bf_registro_facial_os003.sql','bf_registro_facial_adendo_151.sql',
                 'bf_registro_facial_medidas_151.sql','bf_registro_facial_pareamento_1511.sql'])
  assert.ok(ordem.includes(f),'ordem sem o arquivo '+f);
 const par=ler('sql/bf_registro_facial_pareamento_1511.sql');
 assert.ok(!/create or replace function public\.bf_rf_operar/.test(par),
  'o pareamento NAO pode redefinir a funcao que ja esta viva');
 assert.ok(par.includes("perform public.bf_rf_operar('autorizar'"),
  'a autorizacao tem de ser delegada a funcao existente, sem copia da regra');
 assert.ok(/revoke all on function public\.bf_rf_par_operar/.test(par),
  'a concessao padrao do Postgres tem de ser revogada');
 assert.ok(/grant execute on function public\.bf_rf_par_operar[^;]*to service_role/.test(par),
  'so o papel de servico pode executar');
}

/* ------------------------------------------------------------------ */
/* 7. O sincronizador leva pasta dentro de vendor                       */
/* ------------------------------------------------------------------ */
{
 const sh=ler('sincronizar-app.sh');
 assert.ok(/cp -R vendor\/\. app\/vendor\//.test(sh),
  'a copia de vendor tem de ser recursiva, senao pasta nova some em silencio');
 assert.ok(fs.existsSync(new URL('../app/vendor/qrcode/qrcode.mjs',import.meta.url)),
  'app/vendor/qrcode/qrcode.mjs ausente: quem entra por /app/ fica sem o QR');
}

console.log('OS 003 · QR: nuvem igual, origem fechada, código fora da barra, queda do facingMode, contexto vindo do banco, bilhete de uso único e ordem dos scripts conferidos.');
