/* Nenhum arquivo pode ficar na versao anterior.
 *
 * O numero da versao mora em mais de 130 lugares, entre o index, a copia em
 * app/ e os dois service workers. Em 15/12/2026 a subida para 1.66.0 pegou
 * index.html, app/index.html e sw.js, e deixou app/sw.js para tras. O efeito:
 * o service worker de /app/ guardava os modulos com ?v=1.65.0 enquanto a
 * pagina pedia ?v=1.66.0, entao nada batia e o aplicativo deixava de funcionar
 * sem rede. O teste de cache pegou, por sorte de existir.
 *
 * Este teste nao depende de sorte: ele le a versao de versao.json e cobra que
 * os quatro arquivos que servem o sistema digam a mesma coisa.
 */
import { readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (n) => readFileSync(new URL(n, raiz), 'utf8');
const VERSAO = JSON.parse(ler('versao.json')).versao;

let falhas = 0;
const ok = (nome, cond, porque) => {
  if (cond) { console.log('ok    ' + nome); return; }
  falhas++; console.log('FALHA ' + nome + (porque ? ' :: ' + porque : ''));
};

console.log('versao.json diz ' + VERSAO);

for (const arquivo of ['index.html', 'app/index.html', 'sw.js', 'app/sw.js']) {
  const texto = ler(arquivo);
  ok(arquivo + ' esta na versao de versao.json', texto.includes(VERSAO));
  // So conta o que o navegador usa de verdade: a marca ?v= de cada modulo e a
  // constante da versao. Numero de versao citado em comentario ou em nota de
  // novidades e historia, nao defeito, e um teste que acusa historia cansa e
  // acaba desligado.
  const marcas = [...new Set([
    ...(texto.match(/\?v=(\d+\.\d+\.\d+)/g) || []).map((m) => m.slice(3)),
    ...(texto.match(/versao:'(\d+\.\d+\.\d+)'/g) || []).map((m) => m.slice(8, -1)),
    ...(texto.match(/VERSAO_APP\s*=\s*'(\d+\.\d+\.\d+)'/g) || [])
      .map((m) => m.split("'")[1]),
  ])];
  const outras = marcas.filter((v) => v !== VERSAO);
  ok(arquivo + ' sem marca de versao antiga', outras.length === 0,
     'ficou para tras: ' + outras.join(', '));
}

// O cache do service worker precisa mudar de nome a cada versao, senao o
// navegador continua servindo o conteudo guardado do cache anterior.
const nomes = ['sw.js', 'app/sw.js'].map((n) => {
  const m = ler(n).match(/const CACHE='([^']+)'/);
  return m ? m[1] : '';
});
ok('os dois service workers usam o mesmo nome de cache', nomes[0] === nomes[1],
   nomes.join(' contra '));
// O nome do cache vem da versao, nao de um contador: 1.66.0 vira v660. Com
// contador, duas versoes podem acabar com o mesmo nome e o navegador continua
// servindo o conteudo antigo.
const [, menor, correcao] = VERSAO.split('.');
const esperado = 'blackflow-v' + menor + correcao + '-';   // 1.66.0 vira v660
ok('o nome do cache vem da versao', nomes[0].startsWith(esperado),
   nomes[0] + ' deveria comecar com ' + esperado);

// As duas copias da pagina servem o mesmo sistema. Deixar uma para tras faz
// metade dos usuarios rodarem a versao anterior sem ninguem perceber.
ok('index.html e app/index.html sao identicos',
   ler('index.html') === ler('app/index.html'),
   'a copia de app/ ficou diferente da raiz');

console.log(falhas ? '\n' + falhas + ' falha(s)' : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
