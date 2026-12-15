/* A trava de exclusao em massa que parava o envio inteiro.
 *
 * O CASO, 15/12/2026, 17h51. A janela de sincronizacao do notebook da clinica
 * mostrou: "15 registro(s) estao so neste aparelho e ainda nao chegaram na
 * nuvem". Entre eles, tres lancamentos com valor, uma anamnese, uma evolucao e
 * oito agendamentos, de 15/12/2026 ate 19/01/2027. A nuvem tinha 6897
 * registros da clinica, ou seja, a leitura funcionava perfeitamente.
 *
 * E "Enviar agora" nao fazia nada. Nem o automatico de 30 em 30 segundos.
 *
 * A CAUSA. A trava de exclusao em massa existe para impedir que um aparelho
 * apague a clinica inteira. Ela estava certa. O errado era o return: ao
 * recusar as exclusoes, ela abortava enviar() por completo e levava junto
 * TODOS os registros novos, que nao tinham nada a ver com exclusao nenhuma.
 *
 * Como a leitura continuava normal, a pessoa via a nuvem cheia e concluia que
 * estava tudo bem. Quem parecia quebrado era o celular, que mostrava a agenda
 * sem aqueles horarios. O celular estava certo.
 *
 * Isso tambem derruba a conclusao que eu tinha escrito em 14/12: eu disse que
 * o agendamento da Kaline Lorencetti nunca tinha sido gravado na maquina. Ele
 * estava gravado. Estava nesta lista, preso, junto com outros catorze.
 */
import { readFileSync } from 'node:fs';
const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

let falhas = 0;
const ok = (nome, cond, porque) => {
  if (cond) { console.log('ok    ' + nome); return; }
  falhas++; console.log('FALHA ' + nome + (porque ? ' :: ' + porque : ''));
};

const enviar = HTML.slice(HTML.indexOf('async function enviar()'),
                          HTML.indexOf('function podeRedesenhar()'));
const trava = enviar.slice(enviar.indexOf('const deletions=[]'),
                           enviar.indexOf('setSync(\'env\')'));

ok('a trava continua existindo',
   /deletions\.length>20/.test(trava) && /deletions\.length>5/.test(trava),
   'ela impede um aparelho de apagar a clinica inteira, e isso tem de continuar valendo');

ok('a trava nao aborta mais o envio inteiro',
   !/exclusão em massa bloqueada[\s\S]{0,200}?return;/.test(trava),
   'era o return que levava junto os agendamentos novos');

ok('as exclusoes recusadas nao entram no envio',
   /\}else\{[\s\S]{0,120}ups\.push\(\.\.\.deletions\)/.test(trava),
   'recusar a exclusao continua sendo o certo');

ok('a recusa fica registrada e nao so no console',
   trava.includes('NV.exclusaoBloqueada={quantos:'));

ok('a recusa entra no diario de falhas',
   trava.includes("bfRegistrarFalha('exclusão em massa bloqueada'"));

ok('a trava e limpa quando deixa de valer',
   trava.includes('NV.exclusaoBloqueada=null'),
   'sem limpar, o aviso ficaria para sempre depois de resolvido');

/* --------------------------------------------------- o alto da tela nao mente */
ok('com exclusao bloqueada o indicador nao diz Sincronizado',
   (enviar.match(/NV\.exclusaoBloqueada\?'err'/g) || []).length === 2,
   'os dois caminhos de setSync precisam contar a trava, o normal e o de nada a enviar');

/* ------------------------------------------------------- a pessoa fica sabendo */
const avisoPreso = HTML.slice(HTML.indexOf('function bfAvisoPreso()'),
                              HTML.indexOf('function aplicarRemoto'));

ok('o aviso da trava vem antes do aviso de registro parado',
   avisoPreso.indexOf('NV.exclusaoBloqueada') < avisoPreso.indexOf('bfPresosAntigos()'),
   'sao doencas diferentes: uma e um registro, a outra e o envio inteiro');

ok('o aviso diz que o aparelho parou de enviar',
   avisoPreso.includes('Este aparelho parou de enviar para a nuvem'));

ok('o aviso diz a consequencia em palavras simples',
   avisoPreso.includes('fica só neste aparelho'),
   'contar isso como "1 registro preso" seria um numero certo sobre o problema errado');

const janela = HTML.slice(HTML.indexOf('async function bfJanelaSincronia('),
                          HTML.indexOf('function rotuloColecao('));

ok('a janela de sincronizacao explica por que nada subia',
   janela.includes('Por que nada estava subindo'),
   'a pessoa abriu a janela com essa pergunta; sair sem a resposta e sair com a duvida');

ok('a janela diz que nada foi apagado da nuvem',
   janela.includes('Nenhum deles foi apagado da nuvem'));

ok('a janela diz o que fazer agora',
   janela.includes('toque em Enviar agora e eles sobem')
   || janela.includes('Enviar agora e eles sobem'));

console.log(falhas ? '\n' + falhas + ' falha(s)' : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
