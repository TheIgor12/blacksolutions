/* O aviso que nomeia o registro preso, e o botao Atualizar que parou de mentir.
 *
 * O CASO, em 15/12/2026. A podologa mandou duas fotos. No notebook, a quinta
 * dia 17 tinha um agendamento novo das 10:00 para Celso Anjo da Guarda e um
 * das 11:00 para Michelly. No iPhone dela, a mesma quinta mostrava cinco
 * agendamentos e aqueles dois nao estavam la.
 *
 * O notebook dizia, numa palavra discreta no alto, "Tentando de novo (1)".
 * O iPhone, ao atualizar, dizia "Tudo atualizado".
 *
 * As duas frases eram verdadeiras e juntas davam a conclusao errada. O iPhone
 * estava mesmo em dia COM A NUVEM: o que faltava nunca tinha chegado na
 * nuvem, porque estava preso no notebook. Mas "Tudo atualizado" faz quem le
 * concluir que o proprio aparelho esta certo e o problema e do outro, e foi
 * exatamente o que aconteceu: a reclamacao veio contra o iPhone.
 */
import { readFileSync } from 'node:fs';
const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

let falhas = 0;
const ok = (nome, cond, porque) => {
  if (cond) { console.log('ok    ' + nome); return; }
  falhas++; console.log('FALHA ' + nome + (porque ? ' :: ' + porque : ''));
};

/* ------------------------------------------- o botao que dizia o que queria */
const refrescar = HTML.slice(HTML.indexOf('async function refrescar('),
                             HTML.indexOf('async function refrescar(') + 1400);

ok('o botao Atualizar nao diz Tudo atualizado com registro preso',
   refrescar.indexOf('bfParados') < refrescar.indexOf("toast('Tudo atualizado')"),
   'a frase vira garantia falsa e quem le conclui que o problema e do outro aparelho');

ok('com registro preso, diz quantos sao e onde olhar',
   refrescar.includes('ainda não subiu') && refrescar.includes('Toque no indicador'));

ok('sincronizacao nao confirmada tambem e dita',
   refrescar.includes("NV.status==='err'"));

ok('sem internet e dito sem assustar',
   refrescar.includes("NV.status==='off'") && refrescar.includes('sobe quando voltar'));

ok('Tudo atualizado so sobra para quando e verdade',
   refrescar.lastIndexOf("toast('Tudo atualizado')") > refrescar.indexOf("NV.status==='off'"));

/* ----------------------------------------------------- o aviso que nomeia */
const aviso = HTML.slice(HTML.indexOf('const BF_PRESO_MINUTOS'),
                         HTML.indexOf('function aplicarRemoto'));

ok('o aviso existe', aviso.includes('function bfAvisoPreso'));

ok('o agendamento preso e nomeado com paciente, dia e hora',
   aviso.includes("col==='agendamentos'") && aviso.includes('quem') && aviso.includes('r.hora'),
   'ninguem le "Tentando de novo (1)" como "o agendamento do Celso pode sumir"');

ok('diz que os outros aparelhos nao enxergam',
   aviso.includes('Os outros aparelhos não enxergam isso enquanto não subir'),
   'essa e a frase que liga o aviso tecnico ao paciente batendo na porta');

ok('espera alguns minutos antes de avisar',
   aviso.includes('BF_PRESO_MINUTOS') && /limite=Date\.now\(\)-BF_PRESO_MINUTOS/.test(aviso),
   'avisar no instante em que o registro nasce treina todo mundo a ignorar o aviso');

ok('registro sem data de deteccao entra no aviso',
   aviso.includes('!Number.isFinite(t)||t<=limite'),
   'sem data nao da para saber quando prendeu, e o seguro e avisar');

ok('o aviso nao lista sem limite',
   aviso.includes('presos.slice(0,3)') && aviso.includes('e mais '));

ok('o texto do paciente e escapado',
   aviso.includes('esc(bfDescreverPreso(k))'),
   'nome de paciente e dado de fora: entra como texto, nunca como marcacao');

ok('o aviso nao aparece na tela de entrada',
   aviso.includes('if(!NV.ativa||UI.auth)return'));

ok('tem botao que leva direto a janela de sincronizacao',
   aviso.includes('onclick="bfJanelaSincronia()"'));

/* ------------------------------------------------------- onde ele aparece */
ok('o aviso entra na faixa do alto, acima do conteudo',
   HTML.includes('${promoAviso()}${bfAvisoPreso()}<main>'));

ok('o aviso tem cor de alerta e nao de informacao',
   /\.bfpreso\{[^}]*--bad-soft/.test(HTML),
   'o que esta em jogo e um agendamento que o outro aparelho nao enxerga');

ok('o aviso nao some sozinho como um toast',
   !/\.bfpreso[^}]*animation/.test(HTML));

console.log(falhas ? '\n' + falhas + ' falha(s)' : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
