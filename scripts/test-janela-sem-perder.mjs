/* A janela não pode mais engolir o que foi digitado.

   O que acontecia: um clique no fundo escuro, ao lado da janela, valia como
   pedido de saída. Numa janela estreita no meio de uma tela larga sobra muito
   fundo, e um clique perdido ao ir de um campo para outro fazia aparecer
   "sair sem salvar". Quem respondia que sim perdia o agendamento inteiro,
   com os dados do paciente junto.

   A regra passou a ser: só o X e o Esc perguntam. O fundo fecha quando não há
   nada digitado e, quando há, não fecha e não pergunta.

   O teste roda num navegador de verdade, clicando e digitando. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const exigir=createRequire('/opt/npm-tools/node_modules/');
const {chromium}=exigir('playwright');
const ler=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');

const pagina=`<!doctype html><meta charset="utf-8"><style>
 body{margin:0;font:14px system-ui}
 #modalRoot:empty{display:none}
 .modalw{position:fixed;inset:0;background:#0006;display:flex;align-items:center;justify-content:center}
 .modal{background:#fff;width:420px;padding:20px;border-radius:12px}
 .bf-sair-fundo{position:fixed;inset:0;background:#0008;display:grid;place-items:center}
 .bf-sair-cx{background:#fff;padding:18px;border-radius:12px}
</style>
<body><div id="modalRoot"></div>
<script>
 window.__fechouDeVerdade=0;
 window.__avisos=[];
 window.toast=function(t){window.__avisos.push(t)};
 window.openModal=function(html){document.getElementById('modalRoot').innerHTML=
  '<div class="modalw"><div class="modal">'+html+'</div></div>'};
 window.closeModal=function(){document.getElementById('modalRoot').innerHTML='';window.__fechouDeVerdade++};
</script>
<script>${ler('bf-navegacao-128.js')}</script>`;

const JANELA='<h3>Novo agendamento</h3>'+
 '<button type="button" class="bf-modal-close" id="xis">×</button>'+
 '<label>Paciente <input id="pac" name="paciente"></label>'+
 '<label>CEP <input id="cep" name="cep"></label>';

const nav=await chromium.launch();
const pag=await nav.newPage({viewport:{width:1600,height:900}});
await pag.setContent(pagina,{waitUntil:'load'});
const abrir=async()=>{await pag.evaluate(j=>{window.__fechouDeVerdade=0;window.__avisos=[];window.openModal(j)},JANELA)};
const perguntou=()=>pag.evaluate(()=>!!document.querySelector('.bf-sair-cx'));
const aberta=()=>pag.evaluate(()=>!!document.querySelector('#modalRoot .modal'));
const avisos=()=>pag.evaluate(()=>window.__avisos.slice());
/* Clica no fundo, longe da janela: é o clique perdido que causava o estrago. */
const clicarNoFundo=()=>pag.mouse.click(60,450);

/* 1. Com dados digitados, o clique no fundo não fecha e não pergunta. */
{
 await abrir();
 await pag.fill('#pac','Geraldo Rekowsky');
 await pag.fill('#cep','89256-090');
 await clicarNoFundo();
 assert.equal(await perguntou(),false,'o clique no fundo não pode mais perguntar nada');
 assert.equal(await aberta(),true,'o clique no fundo não pode fechar com dados digitados');
 assert.deepEqual(await pag.inputValue('#pac'),'Geraldo Rekowsky','o que foi digitado tem que continuar lá');
 assert.deepEqual(await pag.inputValue('#cep'),'89256-090');
 const av=await avisos();
 assert.ok(av.some(t=>/Cancelar|X/.test(t)),'precisa lembrar como se fecha: '+JSON.stringify(av));
}

/* 2. Sem nada digitado, o fundo continua fechando, que é cômodo e não custa nada. */
{
 await abrir();
 await clicarNoFundo();
 assert.equal(await aberta(),false,'janela vazia pode fechar pelo fundo');
 assert.equal(await perguntou(),false,'janela vazia não pergunta nada');
}

/* 3. O X pergunta, e só ele e o Esc podem perguntar. */
{
 await abrir();
 await pag.fill('#pac','Maria de Teste');
 await pag.click('#xis');
 assert.equal(await perguntou(),true,'o X tem que perguntar quando há dados');
 await pag.click('.bf-sair-ghost');
 assert.equal(await aberta(),true,'"Continuar aqui" tem que manter a janela');
 assert.equal(await pag.inputValue('#pac'),'Maria de Teste','e manter o que foi digitado');
}

/* 4. O Esc também é gesto deliberado de sair. */
{
 await abrir();
 await pag.fill('#pac','João de Teste');
 await pag.keyboard.press('Escape');
 assert.equal(await perguntou(),true,'o Esc tem que perguntar quando há dados');
 await pag.click('.bf-sair-ok');
 assert.equal(await aberta(),false,'"Sair sem salvar" fecha, porque foi pedido');
}

/* 5. Mexer nos campos, apagar e redigitar não dispara nada.
      Era isto que estava quebrado: trabalhar na janela virava pedido de saída. */
{
 await abrir();
 await pag.fill('#pac','Geraldo');
 await pag.fill('#cep','89256090');
 await pag.fill('#cep','');
 await pag.fill('#cep','89254-238');
 await pag.click('#pac');
 await pag.fill('#pac','Geraldo Rekowsky');
 await pag.click('#cep');
 assert.equal(await perguntou(),false,'trabalhar nos campos não pode perguntar nada');
 assert.equal(await aberta(),true);
 assert.equal(await pag.evaluate(()=>window.__fechouDeVerdade),0,'nada pode ter fechado');
}

await nav.close();
console.log('Janela: o fundo não perde mais dado; só o X e o Esc perguntam, e trabalhar nos campos não dispara nada.');
