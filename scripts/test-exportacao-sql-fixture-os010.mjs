import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {mkdtemp,readFile,writeFile,open,stat,rm} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {criarExportacaoIntegral} from './lib-exportacao-integral-os010.mjs';

const SHA=b=>createHash('sha256').update(b).digest('hex');
const uuid=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12);
const [A,B,ADMIN,OUTRA,SA,SB]=[1,2,3,4,5,6].map(uuid);
const MIB=1024*1024, MAX=64*MIB, NOW=Date.parse('2026-12-03T01:00:00Z');
const TOKEN='Bearer sessao-fixture-clinica-A', TOKEN_B='Bearer sessao-fixture-clinica-B';
const root=fileURLToPath(new URL('..',import.meta.url));
const expected='orcamentos receitasDocs combos vouchers documentos pacientes lancamentos tratamentos anamneses agendamentos contasPagar evolucoes profissionais importacoes servicos produtos movEstoque comandas caixas avaliacoes fotos contratos termos fichas protocolos equipamentos pesMapas registrosFaciais'.split(' ');
const nome=n=>n.replace(/[A-Z]/g,m=>'_'+m.toLowerCase());
for(const p of ['index.html','app/index.html']){
 const src=await readFile(join(root,p),'utf8'), line=src.match(/const COLS=(\[(?:'[A-Za-z]+'(?:,|(?=\]))){1,100}\]);/);
 assert.ok(line,'Não foi possível provar as coleções em '+p);
 const real=JSON.parse(line[1].replaceAll("'",'"'));
 assert.deepEqual(real,expected,'Catálogo mudou em '+p+'; não exporte parcialmente sem revisar.');
}
const dir=await mkdtemp(join(tmpdir(),'bf-os010-sql-fixture-'));
const dbFile=join(dir,'fixture.sqlite'), key=randomBytes(32), db=new DatabaseSync(dbFile);
let reads=0, mediaBytes=0, agora=NOW;
function tx(fn){db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x}catch(e){db.exec('ROLLBACK');throw e}}
try {
 db.exec("PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY");
 db.exec(
  'CREATE TABLE clinics(id TEXT PRIMARY KEY,motivo TEXT NOT NULL);'+
  'CREATE TABLE members(clinic TEXT REFERENCES clinics(id),uid TEXT,papel TEXT,PRIMARY KEY(clinic,uid));'+
  'CREATE TABLE auth(token_hash TEXT PRIMARY KEY,uid TEXT,sessao TEXT,vigente INTEGER);'+
  'CREATE TABLE records(clinic TEXT REFERENCES clinics(id),colecao TEXT,id TEXT,dados TEXT,ativo INTEGER,PRIMARY KEY(clinic,colecao,id));'+
  'CREATE TABLE media(clinic TEXT REFERENCES clinics(id),ref TEXT,path TEXT,sha TEXT,n INTEGER,PRIMARY KEY(clinic,ref));'+
  'CREATE TABLE grants(code_hash TEXT PRIMARY KEY,clinic TEXT,uid TEXT,sessao TEXT,expira INTEGER,sha TEXT,iv BLOB,tag BLOB,payload BLOB,linhas INTEGER,anexos INTEGER);'+
  "CREATE TABLE audit(code_hash TEXT PRIMARY KEY,clinic TEXT,uid TEXT,sessao TEXT,quando INTEGER,linhas INTEGER,anexos INTEGER CHECK(anexos>=0));");
 const insert=(table,...args)=>db.prepare('INSERT INTO '+table+' VALUES('+args.map(()=>'?').join(',')+')').run(...args);
 for(const [clinic,u,ss,t] of [[A,ADMIN,SA,TOKEN],[B,OUTRA,SB,TOKEN_B]]){
  insert('clinics',clinic,'ativa');insert('members',clinic,u,'admin');insert('auth',SHA(t),u,ss,1);
  for(const n of expected)insert('records',clinic,n,'identificador-repetido',JSON.stringify({fixture:clinic===A?'ALFA_FICTICIA':'BETA_FICTICIA',colecao:n}),1);
 }
 // A configuração local contém segredos no app; fica explicitamente fora do catálogo testado.
 insert('records',A,'config','config',JSON.stringify({token:'SEGREDO_CONFIG_SINTETICO_NUNCA_EXPORTAR'}),1);
 insert('records',A,'pacientes','ficha-excluida',JSON.stringify({fixture:'TOMBSTONE_SINTETICO_NUNCA_EXPORTAR'}),0);

 for(const [ref,bytes] of [['foto',Buffer.alloc(5*MIB,0x1a)],['termo',Buffer.alloc(3*MIB,0x2b)]]){
  const p=join(dir,'obj-'+ref+'.bin');await writeFile(p,bytes,{mode:0o600});
  insert('media',A,ref,p,SHA(bytes),bytes.length);
 }
 const bPath=join(dir,'obj-outro-tenant.bin');await writeFile(bPath,'BETA_ANEXO_PRIVADO_FICTICIO',{mode:0o600});
 insert('media',B,'foto',bPath,SHA('BETA_ANEXO_PRIVADO_FICTICIO'),(await stat(bPath)).size);

 const acesso=e=>db.prepare('SELECT m.clinic AS clinica,m.uid AS usuario,m.papel,c.motivo AS estado FROM members m JOIN clinics c ON c.id=m.clinic WHERE m.clinic=? AND m.uid=?').get(e.clinica,e.usuario);
 const scope=(e,r)=>r?.clinic===e.clinica&&r.uid===e.usuario&&r.sessao===e.sessao;
 const aad=r=>Buffer.from([r.clinic,r.uid,r.sessao,r.expira,r.sha].join('|'));
 const grantN=()=>db.prepare('SELECT count(*) AS n FROM grants').get().n;
 const auditN=()=>db.prepare('SELECT count(*) AS n FROM audit').get().n;
 const expire=()=>db.prepare('DELETE FROM grants WHERE expira<=?').run(agora);
 const handle=criarExportacaoIntegral({
  catalogo:expected.map(nome),limiteBytes:MAX,clock:()=>agora,
  verificarSessao:async token=>db.prepare('SELECT uid AS id,sessao FROM auth WHERE token_hash=? AND vigente=1').get(SHA(token)),
  consultarAcesso:async e=>acesso(e),
  lerSnapshot:async e=>tx(()=>{
   const conjuntos=expected.map(n=>{const rs=db.prepare('SELECT clinic AS clinica_id,id,dados FROM records WHERE clinic=? AND colecao=? AND ativo=1 ORDER BY id').all(e.clinica,n);
    return {nome:nome(n),total:rs.length,completo:true,linhas:rs.map(r=>({...r,dados:JSON.parse(r.dados),excluido:false}))};
   });
   const arquivos=db.prepare('SELECT clinic AS clinica_id,ref,sha AS sha256,n AS bytes FROM media WHERE clinic=? ORDER BY ref').all(e.clinica).map(r=>({...r,exportavel:true}));
   return {clinica:e.clinica,corte:new Date(agora).toISOString(),consistente:true,totalArquivos:arquivos.length,conjuntos,arquivos};
  }),
  lerArquivo:async(e,_s,a,n)=>{
   const r=db.prepare('SELECT path,n,sha FROM media WHERE clinic=? AND ref=?').get(e.clinica,a.ref);
   assert.ok(r);assert.equal(r.n,n);assert.equal(r.sha,a.sha256);
   const st=await stat(r.path);if(st.size!==n)return null;
   reads++;let sum=0;const h=createHash('sha256'),all=[];
   for await(const b of createReadStream(r.path,{highWaterMark:128*1024})){
    sum+=b.length;mediaBytes+=b.length;if(sum>n)return null;h.update(b);all.push(b);
   }
   if(sum!==n||h.digest('hex')!==r.sha)return null;
   return Buffer.concat(all,sum);
  },
  reservarPrivado:async({bytes,codigoHash,clinica,usuario,sessao,expira,arquivoHash:sha,linhas,anexos})=>tx(()=>{
   expire();
   const r={clinic:clinica,uid:usuario,sessao,expira,sha},iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
   cipher.setAAD(aad(r));const payload=Buffer.concat([cipher.update(bytes),cipher.final()]);
   insert('grants',codigoHash,clinica,usuario,sessao,expira,sha,iv,cipher.getAuthTag(),payload,linhas,anexos);
   return true;
  }),
  consumirComTrilha:async e=>{
   if(!await e.revalidar())return null;
   return tx(()=>{
    expire();const row=db.prepare('SELECT * FROM grants WHERE code_hash=?').get(e.codigoHash);
    const a=acesso(e),sess=db.prepare('SELECT vigente FROM auth WHERE uid=? AND sessao=?').get(e.usuario,e.sessao);
    if(!scope(e,row)||row.expira<=agora||!sess?.vigente||a?.papel!=='admin'||a?.estado!=='bloqueada_por_inadimplencia')return null;
    const dec=createDecipheriv('aes-256-gcm',key,row.iv);dec.setAAD(aad(row));dec.setAuthTag(row.tag);
    const bytes=Buffer.concat([dec.update(row.payload),dec.final()]);assert.equal(SHA(bytes),row.sha);
    insert('audit',e.codigoHash,row.clinic,row.uid,row.sessao,agora,row.linhas,row.anexos);
    assert.equal(db.prepare('DELETE FROM grants WHERE code_hash=?').run(e.codigoHash).changes,1);
    return {...e,bytes,arquivoHash:row.sha,expira:row.expira,auditada:true};
   });
  }
 });
 const call=(acao,token=TOKEN,clinica=A,codigo)=>handle(new Request('https://fixture.invalid/exportacao',{method:'POST',headers:{authorization:token},body:JSON.stringify({acao,clinica,codigo})}));
 const block=x=>db.prepare('UPDATE clinics SET motivo=? WHERE id=?').run(x,A);
 const issue=async()=>{const g=await call('gerar');assert.equal(g.status,201);return (await g.json()).codigo};
 assert.equal((await call('gerar')).status,403);
 block('suspensao_administrativa');assert.equal((await call('gerar')).status,403);
 assert.equal(reads,0);
 block('bloqueada_por_inadimplencia');
 assert.equal((await call('gerar',TOKEN_B)).status,403);
 const c=await issue();
 const path='dados/contas_pagar.json';
 const rs=await Promise.all([call('baixar',TOKEN,A,c),call('baixar',TOKEN,A,c)]);
 assert.deepEqual(rs.map(r=>r.status).sort(),[200,404]);
 const b=Buffer.from(await rs.find(r=>r.ok).arrayBuffer());let pos=0;const files=new Map();
 while(b.readUInt32LE(pos)===0x04034b50){const n=b.readUInt16LE(pos+26),sz=b.readUInt32LE(pos+18),file=b.toString('utf8',pos+30,pos+30+n);const start=pos+30+n+b.readUInt16LE(pos+28);files.set(file,b.subarray(start,start+sz));pos=start+sz}
 const man=JSON.parse(files.get('manifesto.json'));
 assert.equal(man.conjuntos.length,28);assert.equal(man.anexos.length,2);assert.ok(files.has(path));
 for(const item of [...man.conjuntos,...man.anexos]){
  const g=files.get(item.arquivo);assert.ok(g);assert.equal(g.length,item.bytes);assert.equal(SHA(g),item.sha256);
 }
 for(const nomeColecao of expected){
  assert.deepEqual(JSON.parse(files.get('dados/'+nome(nomeColecao)+'.json')), [{id:'identificador-repetido',dados:{fixture:'ALFA_FICTICIA',colecao:nomeColecao}}]);
 }
 assert.equal(files.get('anexos/00001.bin').length+files.get('anexos/00002.bin').length,8*MIB);
 for(const s of ['BETA_FICTICIA','BETA_ANEXO_PRIVADO_FICTICIO','SEGREDO_CONFIG_SINTETICO_NUNCA_EXPORTAR','TOMBSTONE_SINTETICO_NUNCA_EXPORTAR'])assert.equal(b.includes(s),false);
 assert.equal(grantN(),0);assert.equal(auditN(),1);
 const a=db.prepare('SELECT linhas,anexos FROM audit').get();assert.equal(a.linhas,28);assert.equal(a.anexos,2);
 assert.equal(reads,2);assert.equal(mediaBytes,8*MIB);
 console.log('PASS SQL/disco: bloqueio explícito, 28/28 coleções do checkout, 2 anexos (8 MiB), hashes, isolamento e consumo/trilha atômicos.');
 const rollback=await issue();
 db.exec("CREATE TEMP TRIGGER fail_audit BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'falha simulada'); END");
 assert.equal((await call('baixar',TOKEN,A,rollback)).status,503);
 assert.equal(auditN(),1);assert.equal(grantN(),1);
 db.exec('DROP TRIGGER fail_audit');
 block('ativa');assert.equal((await call('baixar',TOKEN,A,rollback)).status,403);
 agora+=600000;expire();assert.equal(grantN(),0);
 block('bloqueada_por_inadimplencia');
 assert.equal((await call('baixar',TOKEN,A,rollback)).status,404);
 const noRead=reads, huge=join(dir,'representativo-ficticio-esparso.bin'), fh=await open(huge,'w',0o600);
 try {await fh.truncate(391*MIB)} finally {await fh.close()}
 const size=(await stat(huge)).size;
 insert('media',A,'00-representativo',huge,'0'.repeat(64),size);
 const oversized=await call('gerar');assert.equal(oversized.status,413);assert.equal('codigo' in await oversized.json(),false);
 assert.equal(reads,noRead);assert.equal(grantN(),0);assert.equal(auditN(),1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM records').get().n,58);
 console.log('PASS rollback da trilha, proteção ao regularizar, expurgo de bilhete vencido e guarda antes de ler anexo esparso de '+size+' bytes (391 MiB), sem ZIP parcial.');
} finally {db.close();await rm(dir,{recursive:true,force:true})}
