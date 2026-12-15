/* A tela de aparelhos da clinica, e os dois defeitos do puxar.
 *
 * Por que esta tela existe: desde a 1.61.0 cada aparelho conta para a nuvem
 * onde ele esta, e desde a migracao 012 isso fica pronto numa visao do banco.
 * So que ninguem conseguia olhar. Para responder "o celular dela sincronizou?"
 * era preciso estar com o celular dela na mao, e por isso toda reclamacao de
 * agenda que nao sincroniza virava adivinhacao.
 */
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const SQL = readFileSync(new URL('../sql/013_ping_com_falhas.sql', import.meta.url), 'utf8');

let falhas = 0;
const ok = (nome, cond, porque) => {
  if (cond) { console.log('ok    ' + nome); return; }
  falhas++; console.log('FALHA ' + nome + (porque ? ' :: ' + porque : ''));
};

/* ------------------------------------------------- defeito 1: a fila travada */
const puxar = HTML.slice(HTML.indexOf('async function puxar('),
                         HTML.indexOf('let envioTimer'));

ok('um registro ruim nao para a fila inteira',
   /forEach\(r=>\{\s*try\{aplicarRemoto\(r\)\}/.test(puxar),
   'sem try por registro, um erro derrubava o forEach, o cursor nao avancava, '
   + 'e a mesma pagina voltava para sempre: do lado de quem usa, a agenda '
   + 'simplesmente parava de sincronizar');

ok('o registro recusado vira divergencia e nao some',
   puxar.includes('bfRegistrarConflito') && puxar.includes('nao conseguiu ler'));

ok('o registro recusado entra no diario de falhas',
   puxar.includes("bfRegistrarFalha('ler registro da nuvem'"));

/* ------------------------------------------------ defeito 2: o cursor pulando */
ok('o cursor anda pelo maior seq, nao pela ultima linha',
   /let maior=NV\.cursor\|\|0;/.test(puxar) && /q>maior\)maior=q/.test(puxar),
   'o caminho de equipe e uma funcao com union all, que nao garante ordem: '
   + 'bastava uma linha fora de ordem para o cursor pular registros');

ok('a ultima linha nao e mais usada como cursor',
   !puxar.includes('NV.cursor=data[data.length-1].seq'));

ok('seq que nao e numero nao estraga o cursor',
   puxar.includes('Number.isFinite(q)'));

/* --------------------------------------------------------- a tela em si */
const tela = HTML.slice(HTML.indexOf('async function bfJanelaAparelhos('),
                        HTML.indexOf('let bfPingEm=0'));

ok('a tela existe', tela.length > 500);

ok('so o administrador ve os aparelhos',
   tela.includes("NV.papel!=='admin'"),
   'situacao de aparelho e informacao de administracao da clinica');

ok('le a visao do banco e filtra pela clinica',
   tela.includes("from('bf_dispositivos_situacao')") && tela.includes("eq('clinica_id',NV.clinicaId)"));

ok('nao pede nome de paciente nem valor',
   !/\bnome\b|\bvalor\b|paciente/.test(tela.slice(tela.indexOf('.select('), tela.indexOf('.eq('))),
   'a tela e de contagem, como o ping');

ok('aparelho em versao antiga e apontado',
   tela.includes("String(l.versao||'')!==VERSAO_APP"));

ok('falha anotada aparece mesmo com atraso zero',
   tela.includes('Atraso zero não quer dizer saudável'),
   'foi a armadilha de 14/12/2026: os dois aparelhos mostravam atraso zero e '
   + 'mesmo assim um agendamento nao existia em lugar nenhum');

ok('a ordem do veredito poe falha antes de atraso',
   tela.indexOf('falhas>0') < tela.indexOf('atraso>0'),
   'atraso e o sintoma mais fraco: se vier primeiro, esconde o mais grave');

ok('banco sem a migracao da recado em vez de erro cru',
   tela.includes('falta aplicar a migração do banco'));

ok('da para abrir de dentro da janela de sincronizacao',
   HTML.includes('>Ver os outros aparelhos</button>'));

ok('da para abrir pela Minha conta',
   HTML.includes('>Ver os aparelhos da clínica</button>'));

/* --------------------------------------------------------- a migracao 013 */
ok('a funcao antiga de oito parametros e derrubada antes',
   SQL.indexOf('drop function if exists public.bf_dispositivo_ping(uuid, text, text, text, bigint, jsonb, integer, integer)')
     < SQL.indexOf('create or replace function public.bf_dispositivo_ping'),
   'create or replace com numero de parametros diferente cria uma SEGUNDA '
   + 'funcao; a chamada com oito argumentos ficaria ambigua e todo aparelho '
   + 'nao atualizado pararia de pingar');

ok('o novo parametro tem valor padrao',
   /p_falhas integer default 0/.test(SQL),
   'sem padrao, aparelho em versao antiga quebraria no ping');

ok('a concessao e refeita na funcao nova',
   SQL.includes('grant  execute on function public.bf_dispositivo_ping(uuid,text,text,text,bigint,jsonb,integer,integer,integer) to authenticated'));

ok('anon continua de fora',
   /revoke execute on function public\.bf_dispositivo_ping\([^)]*\) from public, anon/.test(SQL));

ok('o ping continua recusando o que nao e numero',
   SQL.includes('least(greatest(coalesce(p_falhas, 0), 0), 100000)'));

ok('a visao passa a mostrar falhas',
   /create or replace view public\.bf_dispositivos_situacao[\s\S]*d\.falhas/.test(SQL));

ok('o ping do aparelho manda a contagem de falhas',
   HTML.includes('p_falhas:') && HTML.includes('bfFalhasLista()||[]'));

console.log(falhas ? '\n' + falhas + ' falha(s)' : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
