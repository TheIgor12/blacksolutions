/* O dedo tem de acertar de primeira.
   Medido em 14/12/2026, a 390px de largura, nas dezesseis telas: 121 controles
   abaixo de 44px de altura. Os piores eram os mais usados. O icone do Pix
   tinha 17px, o de atualizar 27, o do menu 30, cada item do menu lateral 38, o
   botao de salvar dentro de qualquer janela 40, e o icone do WhatsApp na lista
   de pacientes 16. Nenhum deles tinha altura minima: a conta saia do padding.
   Este teste abre cada tela num navegador de verdade e mede.
   Link escrito no meio de uma frase fica de fora de proposito: a norma de
   acessibilidade dispensa alvo minimo nesse caso, e engordar a caixa dele
   desalinha o paragrafo. */
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const MINIMO = 44;
const base = fileURLToPath(new URL('../', import.meta.url));
const tipos = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
 '.mjs':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml',
 '.ico':'image/x-icon','.woff2':'font/woff2','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const srv = http.createServer((q, r) => { try {
  let alvo = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (alvo.endsWith('/')) alvo += 'index.html';
  const arq = path.join(base, alvo);
  if (!arq.startsWith(base)) throw new Error('fora da pasta');
  r.writeHead(200, {'Content-Type': tipos[path.extname(arq)] || 'application/octet-stream'})
   .end(fs.readFileSync(arq));
} catch (e) { r.writeHead(404).end('') } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const origem = 'http://127.0.0.1:' + srv.address().port;

const TELAS = ['inicio','agenda','pacientes','financeiro','caixa','comandas','relatorios','servicos',
 'profissionais','estoque','combos','equipamentos','config','importar'];

const nav = await chromium.launch({headless: true, args: ['--no-sandbox']});
const pag = await nav.newPage({viewport: {width: 390, height: 844}, hasTouch: true, serviceWorkers: 'block'});
await pag.route('**/*', r => new URL(r.request().url()).origin === origem ? r.continue() : r.abort());
await pag.goto(origem + '/app/');
await pag.waitForFunction(() => typeof render === 'function' && typeof defaultState === 'function');
await pag.evaluate(() => {
  S = defaultState(); S.config.segmento = 'podologia'; S.config.plano = 'completo'; S.config.clinica = 'QA';
  S.pacientes = [{id: 'P1', nome: 'Pessoa QA', celular: '47999990000', ativo: true}];
  NV.ativa = false; NV.segmento = 'podologia'; NV.clinicaId = 'QA'; NV.sessao = {user: {id: 'qa'}};
  UI.auth = null; UI.segPerguntado = true; UI.planoPerguntado = true; window.bfTalDetetar = false; render();
});

const pequenos = [];
for (const tela of TELAS) {
  await pag.evaluate(t => { closeModal(); go(t); render() }, tela);
  await pag.waitForTimeout(150);
  const achados = await pag.evaluate(min => {
    const fora = [];
    for (const el of document.querySelectorAll('#app button,#app a,#app select,#app .lnk')) {
      const c = el.getBoundingClientRect();
      if (!c.width || !c.height || c.height >= min) continue;
      /* Link dentro de texto corrido: dispensado pela norma. */
      const pai = el.parentElement;
      if (el.tagName === 'A' && pai && /^(P|SPAN|SMALL|LI|TD)$/.test(pai.tagName) &&
          String(pai.textContent || '').trim().length > String(el.textContent || '').trim().length + 10) continue;
      fora.push({h: Math.round(c.height), html: el.outerHTML.slice(0, 80)});
    }
    return fora;
  }, MINIMO);
  achados.forEach(a => pequenos.push({tela, ...a}));
}
await nav.close(); srv.close();

if (pequenos.length) {
  console.error('\nControles abaixo de ' + MINIMO + 'px de altura, a 390px:\n');
  pequenos.forEach(p => console.error('  ' + p.tela.padEnd(13) + p.h + 'px  ' + p.html));
  console.error('');
}
assert.equal(pequenos.length, 0,
  pequenos.length + ' controle(s) com alvo de toque menor que ' + MINIMO + 'px no celular');
console.log('Alvo de toque: ' + TELAS.length + ' telas conferidas a 390px, nenhum controle abaixo de ' + MINIMO + 'px.');
