/* Nenhum teste pode ficar sem dono.
   Em 14/12/2026 o repositorio tinha 72 scripts em scripts/ e apenas 13 eram
   executados quando o BlackFlow era publicado. Os outros 59 tinham sido
   escritos para alguma versao e esquecidos: nao rodavam na auditoria, nao
   eram citados por nenhum workflow de push, e ninguem sabia se ainda
   passavam. O que eles protegiam estava descoberto em silencio, que e o
   pior jeito de ficar descoberto.
   Este teste cobra que todo script esteja no registro, com dono declarado, e
   que o registro nao cite arquivo que nao existe mais. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const raiz = new URL('../', import.meta.url);
const pasta = new URL('./', import.meta.url);
const registro = JSON.parse(fs.readFileSync(new URL('registro-de-testes.json', pasta), 'utf8'));

const noDisco = fs.readdirSync(pasta).filter(n => /\.(mjs|cjs)$/.test(n)).sort();
const noRegistro = Object.keys(registro.scripts).sort();

const semDono = noDisco.filter(n => !registro.scripts[n]);
const fantasmas = noRegistro.filter(n => !noDisco.includes(n));

if (semDono.length) console.error('\nScripts sem dono no registro:\n  ' + semDono.join('\n  ') + '\n');
assert.deepEqual(semDono, [],
  semDono.length + ' script(s) em scripts/ fora de registro-de-testes.json. ' +
  'Acrescente cada um com "como": auditoria, workflow, ferramenta ou pendente.');

if (fantasmas.length) console.error('\nNo registro mas nao existem mais:\n  ' + fantasmas.join('\n  ') + '\n');
assert.deepEqual(fantasmas, [], 'o registro cita arquivo que nao existe');

const COMO = ['auditoria', 'workflow', 'ferramenta', 'pendente'];
for (const [nome, v] of Object.entries(registro.scripts)) {
  assert.ok(COMO.includes(v.como), nome + ': "como" tem de ser um de ' + COMO.join(', '));
  if (v.como === 'pendente')
    assert.ok(String(v.nota || '').length > 20,
      nome + ' esta pendente sem explicar o motivo. Pendencia sem motivo vira orfao de novo.');
  if (v.como === 'workflow') {
    assert.ok(Array.isArray(v.onde) && v.onde.length, nome + ': diga em qual workflow ele roda');
    for (const w of v.onde) {
      const arq = new URL('../.github/workflows/' + w, import.meta.url);
      assert.ok(fs.existsSync(arq), nome + ' aponta para o workflow ' + w + ', que nao existe');
      assert.ok(fs.readFileSync(arq, 'utf8').includes('scripts/' + nome),
        nome + ' diz rodar em ' + w + ', mas o workflow nao o chama');
    }
  }
}

/* A auditoria tem de executar exatamente quem o registro diz. */
const auditoria = fs.readFileSync(new URL('auditar-release.mjs', pasta), 'utf8');
assert.ok(/registro-de-testes\.json/.test(auditoria),
  'a auditoria precisa tirar a lista do registro, nao de uma lista escrita a mao');

const daAuditoria = noRegistro.filter(n => registro.scripts[n].como === 'auditoria');
assert.ok(daAuditoria.length >= 55,
  'so ' + daAuditoria.length + ' scripts rodariam na publicacao; em 14/12/2026 eram 60');
assert.ok(!daAuditoria.includes('auditar-release.mjs'), 'a auditoria nao pode chamar a si mesma');

const pendentes = noRegistro.filter(n => registro.scripts[n].como === 'pendente');
console.log('Nenhum teste orfao: ' + noDisco.length + ' scripts, ' + daAuditoria.length +
  ' na publicacao, ' + pendentes.length + ' pendentes com motivo escrito.');
