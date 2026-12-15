/* Dono: visibilidade da sincronização (1.61.0).
   Garante que cada aparelho avisa onde está, que esse aviso não carrega dado de
   paciente, e que registro parado aparece com a quantidade na tela. */
import fs from 'node:fs';

const raiz = new URL('..', import.meta.url).pathname;
const index = fs.readFileSync(raiz + 'index.html', 'utf8');
const sql = fs.readFileSync(raiz + 'sql/012_dispositivos_sincronia.sql', 'utf8');

let falhas = 0;
const caso = (nome, fn) => {
  try { fn(); console.log('  ok   ' + nome) }
  catch (e) { falhas++; console.log('  FALHA ' + nome + ': ' + e.message) }
};
const exigir = (c, m) => { if (!c) throw new Error(m) };

console.log('Visibilidade da sincronização, versão 1.61.0');

caso('o aviso do aparelho manda só contagem, nunca o conteúdo', () => {
  const i = index.indexOf('async function bfPing(');
  exigir(i > 0, 'não existe o aviso do aparelho');
  const t = index.slice(i, i + 1200);
  exigir(/Array\.isArray\(S\[k\]\)\)contagens\[k\]=S\[k\]\.length/.test(t), 'não envia contagem');
  for (const proibido of ['dados', 'paciente', 'nome', 'cpf', 'valor', 'dados:']) {
    exigir(!new RegExp('p_[a-z]*' + proibido, 'i').test(t), 'o aviso carrega ' + proibido);
  }
  exigir(/catch\(_\)\{/.test(t), 'uma falha no aviso pode atrapalhar o trabalho');
});

caso('o banco recusa qualquer coisa que não seja número nas contagens', () => {
  exigir(/jsonb_typeof\(e\.value\) <> 'number'/.test(sql), 'aceita conteúdo que não é número');
  exigir(/security definer/.test(sql), 'a função não é security definer');
  exigir(/set search_path to ''/.test(sql), 'a função não fixa o search_path');
  exigir(/p_clinica not in \(select public\.minhas_clinicas\(\)\)/.test(sql), 'não confere a clínica da sessão');
});

caso('ninguém escreve direto na tabela de aparelhos', () => {
  exigir(/revoke insert, update, delete on public\.bf_dispositivos from authenticated/.test(sql), 'a tabela aceita escrita direta');
  exigir(/enable row level security/.test(sql), 'a tabela está sem proteção de linha');
});

caso('o identificador do aparelho não depende da clínica nem da pessoa', () => {
  const i = index.indexOf('function bfAparelhoId(');
  const t = index.slice(i, i + 400);
  exigir(/localStorage\.getItem\('bf_aparelho'\)/.test(t), 'não guarda o identificador');
  exigir(/catch\(_\)\{return 'sem-armazenamento'\}/.test(t), 'quebra quando não há armazenamento');
});

caso('o aviso no alto mostra quantos registros estão parados', () => {
  exigir(/function bfParados\(\)/.test(index), 'não conta os registros parados');
  exigir(/const txt=n\?m\[1\]\+' \('\+n\+'\)':m\[1\]/.test(index), 'não mostra a quantidade');
});

caso('o aviso abre a janela de sincronização num toque', () => {
  const i = index.indexOf('<span id="sync"');
  const t = index.slice(i, i + 400);
  exigir(/bfJanelaSincronia\(\)/.test(t), 'não abre a janela de sincronização');
  exigir(/cursor:pointer/.test(t), 'não parece clicável');
  /* E dentro dela continua havendo caminho para os registros em conferência. */
  /* Antes isto cortava a funcao em 3000 caracteres. Em 15/12/2026 a janela
     ganhou um paragrafo explicando por que nada estava subindo, o caminho para
     a conferencia passou do corte, e o teste reprovou um produto que estava
     certo. Agora a fatia vai ate o fim da funcao, que e o que o teste queria
     dizer desde o comeco. */
  const inicioJanela = index.indexOf('async function bfJanelaSincronia');
  const fimJanela = index.indexOf('function rotuloColecao(', inicioJanela);
  exigir(fimJanela > inicioJanela, 'não achei o fim da janela de sincronização');
  exigir(/bfConflitosAbrir/.test(index.slice(inicioJanela, fimJanela)),
    'a janela não leva aos registros em conferência');
});

caso('esta versão manda os aparelhos lerem a clínica de novo', () => {
  const versao = JSON.parse(fs.readFileSync(raiz + 'versao.json', 'utf8')).versao;
  exigir(index.includes("const BF_RECONCILIAR='" + versao + "'"),
    'a marca de releitura não acompanhou a versão');
});

caso('o aviso só sai depois que a leitura termina', () => {
  const i = index.indexOf('NV.reconc=BF_RECONCILIAR;persistirNuvem();bfPing(true)');
  exigir(i > 0, 'o aviso não é disparado ao fim da leitura');
  const antes = index.lastIndexOf('if(!data||data.length<250)break;', i);
  exigir(antes > 0 && antes < i, 'o aviso sairia antes de a leitura terminar');
});

console.log(falhas ? '\n' + falhas + ' verificação(ões) falharam' : '\n8 verificações passaram');
process.exit(falhas ? 1 : 0);
