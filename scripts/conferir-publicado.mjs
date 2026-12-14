/* Toda atualizacao parte da ultima versao que foi publicada de verdade.
   Esse e o principio. Sem ele, uma correcao pode nascer em cima de um estado
   que nunca subiu: o arquivo na maquina diz uma coisa, o GitHub diz outra, e o
   que o navegador da pessoa baixa diz uma terceira. Quando isso acontece, a
   correcao seguinte apaga a anterior sem ninguem perceber, e sobra o rastro.
   Rode antes de comecar: node scripts/conferir-publicado.mjs
   Rode depois de publicar: node scripts/conferir-publicado.mjs --depois
   Sem rede, confere o que da para conferir e diz o que ficou de fora. */
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const raiz = new URL('../', import.meta.url);
const ler = n => fs.readFileSync(new URL(n, raiz), 'utf8');
const base = fileURLToPath(raiz);
const git = (...a) => execFileSync('git', a, {cwd: base, encoding: 'utf8'}).trim();
const depois = process.argv.includes('--depois');
const SITE = 'https://blackflow.app.br';

const falhas = [], avisos = [];
const cobrar = (ok, certo, errado) => ok ? console.log('  ok   ' + certo) : falhas.push(errado);
const naoDeuPara = texto => { avisos.push(texto); console.log('  ...  ' + texto) };

const versao = JSON.parse(ler('versao.json')).versao;
console.log('Versao na pasta: ' + versao + '\n');

/* 1. A pasta nao pode ter mudanca solta. O que esta so aqui nao existe para
      mais ninguem, e some na primeira troca de maquina. */
console.log('Pasta de trabalho');
const sujo = git('status', '--porcelain').split('\n').filter(Boolean)
  .filter(l => !/\snode_modules/.test(l));
cobrar(sujo.length === 0, 'nada alterado fora do que ja foi enviado',
  sujo.length + ' arquivo(s) alterado(s) e nao enviado(s):\n       ' + sujo.slice(0, 8).join('\n       '));

/* 2. index.html e app/index.html sao servidos como se fossem o mesmo arquivo.
      Se divergirem, metade das pessoas fica numa versao e metade na outra. */
cobrar(ler('index.html') === ler('app/index.html'),
  'index.html e app/index.html sao iguais', 'index.html e app/index.html estao diferentes');

/* 3. O nome do cache do service worker carrega a versao. Se nao carregar,
      quem ja instalou o aplicativo continua na versao velha para sempre. */
/* O nome do cache segue a mesma conta da auditoria: a versao sem o 1 da
   frente. 1.58.0 vira v580. */
const marca = 'blackflow-v' + versao.split('.').slice(1).join('') + '-';
for (const sw of ['sw.js', 'app/sw.js'])
  cobrar(ler(sw).includes("const CACHE='" + marca), sw + ' carrega o cache ' + marca + '...',
    sw + ' nao tem o cache ' + marca + '...: quem instalou o aplicativo ficaria na versao velha');

/* 4. Nenhum arquivo pode continuar pedindo a versao anterior. */
const antigas = [...new Set([...ler('index.html').matchAll(/\?v=(\d+\.\d+\.\d+)/g)]
  .map(m => m[1]).filter(v => v !== versao))];
cobrar(antigas.length === 0, 'nenhum arquivo pede versao anterior',
  'index.html ainda pede versao antiga: ' + antigas.join(', '));

/* 4b. Nenhum link simbolico pode estar versionado. Em 14/12/2026 um
       node_modules apontando para fora do repositorio foi enviado sem querer:
       no servidor que publica o site esse caminho nao existe, o empacotamento
       quebrou, e o site ficou parado na versao anterior enquanto os testes
       diziam que estava tudo certo. A regra do .gitignore tinha barra no fim,
       que so casa com pasta, e um link nao e pasta. */
const links = git('ls-files', '-s').split('\n')
  .filter(l => l.startsWith('120000')).map(l => l.split('\t').pop());
cobrar(links.length === 0, 'nenhum link simbolico versionado',
  'link(s) simbolico(s) no repositorio, que quebram a publicacao do site: ' + links.join(', '));

/* 5. O que esta aqui tem de ser o que esta no GitHub. */
console.log('\nGitHub');
let remoto = '';
try {
  execFileSync('git', ['fetch', 'origin', '--quiet'], {cwd: base, timeout: 30000});
  remoto = git('rev-parse', 'origin/main');
  const aqui = git('rev-parse', 'HEAD');
  cobrar(aqui === remoto, 'a pasta e o GitHub estao no mesmo ponto (' + aqui.slice(0, 7) + ')',
    'a pasta esta em ' + aqui.slice(0, 7) + ' e o GitHub em ' + remoto.slice(0, 7) +
    ': uma das duas nao e a ultima versao');
} catch (e) { naoDeuPara('falar com o GitHub (' + String(e.message).split('\n')[0].slice(0, 60) + ')') }

/* 6. E o que o site serve tem de ser o que o GitHub tem. Publicar leva alguns
      minutos, entao fora do modo --depois uma diferenca aqui e so um aviso. */
console.log('\nO que o site serve');
try {
  const r = await fetch(SITE + '/versao.json?conferir=' + Date.now(), {cache: 'no-store'});
  const noAr = (await r.json()).versao;
  if (noAr === versao) console.log('  ok   o site serve a versao ' + noAr);
  else if (depois) falhas.push('o site ainda serve ' + noAr + ' e a pasta esta em ' + versao +
    '. Espere a publicacao terminar e confira de novo');
  else falhas.push('o site serve ' + noAr + ' e a pasta esta em ' + versao +
    '. Comece pela versao que esta no ar, nunca por uma que ninguem recebeu');
} catch (e) { naoDeuPara('abrir ' + SITE + '/versao.json daqui (' + String(e.message).slice(0, 50) + ')') }

console.log('');
if (avisos.length) console.log('Nao deu para conferir ' + avisos.length + ' ponto(s) acima.\n');
if (falhas.length) {
  console.error('A pasta nao esta na ultima versao publicada:\n');
  falhas.forEach(f => console.error('  - ' + f));
  console.error('\nResolva antes de mexer em qualquer coisa. Comecar por um estado que');
  console.error('ninguem recebeu e como a correcao de hoje apaga a de ontem.\n');
  process.exit(1);
}
console.log('A pasta esta na ultima versao publicada. Pode comecar.');
