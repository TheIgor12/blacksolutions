import assert from 'node:assert/strict';
import {mkdtemp,readFile,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {gerar,perfil,buscar} from './gerar.mjs';
const root=await mkdtemp(path.join(tmpdir(),'connect-catalogo-qa-'));
const pub={
 slug:'passo-qa',titulo:'Clínica & <Exemplo>',cidade:'Jaraguá do Sul',uf:'SC',segmento:'podologia',
 capa:'https://blszdbjpxgtloblxlusr.supabase.co/storage/v1/object/public/connect-fotos/10000000-0000-0000-0000-000000000001/capa.webp',
 publicado:true,agenda_ativa:true,servicos:['Avaliação podológica'],profissionais:['Profissional fictício'],
 horarios:[{dia:1,abre:'09:00',fecha:'18:00'}], descricao:'Projeto QA', email_login:'proibido@example.invalid', paciente:'NAO_PUBLICAR_QA'
};
const pausa={...pub,slug:'nao-publicado',publicado:false};
const parse=(p)=>readFile(p,'utf8');
const first=path.join(root,'primeira'); 
assert.deepEqual(await gerar([pub,pausa,{...pub,slug:'sem-servico',servicos:[]}],first,{noindex:false}),{perfis:1,paginasLocais:1,indexadas:2});
const html=await parse(path.join(first,'p/passo-qa/index.html'));
assert.match(html,/Clínica &amp; &lt;Exemplo&gt;/);
assert.match(html,/https:\/\/blackflow\.app\.br\/a\/\?c=passo-qa/);
assert.doesNotMatch(html,/example\.invalid|NAO_PUBLICAR_QA|<Exemplo>/);
const xml=await parse(path.join(first,'sitemap.xml'));
assert.match(xml,/https:\/\/connectblackflow\.app\.br\/p\/passo-qa/);
assert.match(xml,/\/em\/sc\/jaragua-do-sul\/podologia/);
assert.doesNotMatch(xml,/nao-publicado|sem-servico/);
const second=path.join(root,'segunda');
assert.deepEqual(await gerar([{...pub,agenda_ativa:false}],second),{perfis:0,paginasLocais:0,indexadas:0});
await assert.rejects(access(path.join(second,'p/passo-qa/index.html')));
assert.doesNotMatch(await parse(path.join(second,'sitemap.xml')),/<loc>/);
const preview=path.join(root,'preview');
await gerar([pub],preview);
assert.match(await parse(path.join(preview,'p/passo-qa/index.html')), /noindex,nofollow/);
assert.doesNotMatch(await parse(path.join(preview,'sitemap.xml')),/<loc>/);
for(const override of [{profissionais:[]},{horarios:[{dia:1,abre:'18:00',fecha:'09:00'}]},{slug:'../outro'},{capa:pub.capa.replace('connect-fotos','fotos-clinicas')},{capa:pub.capa+'?token=amostra'},{capa:pub.capa.replace('.supabase.co','.supabase.co.example.invalid')}]){
  assert.equal(perfil({...pub,...override}),null);
}
const aprovados=[perfil(pub)];
assert.deepEqual(buscar(aprovados,{cidade:'Jaragua do Sul',termo:'AVALIACAO'}),buscar(aprovados,{cidade:'Jaraguá do Sul',termo:'avaliação'}));
assert.equal(buscar(Array(140).fill(aprovados[0]),{limite:500}).length,100);
await assert.rejects(gerar([pub,pub],path.join(root,'duplo')),/Slug de perfil duplicado/);
await assert.rejects(gerar([pub],first),/EEXIST/);
console.log('Catálogo isolado: opt-in, perfis completos, rota agenda, acentos, limite 100, remoção na próxima geração, sitemap e dados excluídos verificados.');
