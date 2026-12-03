import assert from 'node:assert/strict';
import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto';
import {criarExportacaoIntegral} from './lib-exportacao-integral-os010.mjs';
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12);
const A=id(1), B=id(2), U=id(3), V=id(4), SK=id(5), SK2=id(6);
const h=b=>createHash('sha256').update(b).digest('hex');
const foto=Buffer.from('imagem de laboratório sintética — não é foto de pessoa');
const termo=Buffer.from('termo de laboratório sintético, sem dados reais');
const repos=new Map([['foto-1',foto],['termo-2',termo]]);
const catalogo=['registros','termos_assinados','trilha_de_acessos'];
const token='Bearer sessao-sintetica-e-vigente', tokenB='Bearer sessao-sintetica-de-outro-usuario', tokenNew='Bearer nova-sessao-mesmo-usuario';
const makeRow=(id,dados)=>({id,dados,excluido:false,clinica_id:A});
const row=makeRow('ficha-ensaio',{nome:'PESSOA EXCLUSIVAMENTE FICTÍCIA',foto:'foto-1'});
const snap=()=>({clinica:A,consistente:true,corte:'2026-12-03T00:00:00.000Z',totalArquivos:2,
 conjuntos:[{nome:'registros',total:1,linhas:[row],completo:true},
  {nome:'termos_assinados',total:1,linhas:[makeRow('edu-1',{ref:'termo-2'})],completo:true},
  {nome:'trilha_de_acessos',total:0,linhas:[],completo:true}],
 arquivos:[...repos].map(([ref,b])=>({clinica_id:A,ref,bytes:b.length,sha256:h(b),exportavel:true})),
});
function arqInfo(z){
 const out=new Map(); let off=0;
 while(z.readUInt32LE(off)===0x04034b50){
  const size=z.readUInt32LE(off+18), n=z.readUInt16LE(off+26), more=z.readUInt16LE(off+28), ptr=off+30+n+more;
  const path=z.subarray(off+30,off+30+n).toString('ascii');
  assert.match(path,/^(manifesto\.json|dados\/[a-z_]+\.json|anexos\/[0-9]{5}\.bin)$/);
  out.set(path,z.subarray(ptr,ptr+size));off=ptr+size;
 }
 assert.equal(z.readUInt32LE(off),0x02014b50); assert.equal(z.readUInt32LE(z.length-22),0x06054b50);
 assert.equal(z.readUInt16LE(z.length-12),out.size);
 return out;
}
function fixture(op={}){
 let agora=1760000000000, acessos=0, leituras=0, anexos=0, autenticacoes=0;
 const chave=randomBytes(32), privados=new Map(), ledger=[];
 let status='bloqueada_por_inadimplencia', sessaoValida=true;
 const aad=r=>Buffer.from([r.clinica,r.usuario,r.sessao,r.expira,r.arquivoHash].join('|'));
 const purge=t=>{for(const [k,r] of privados)if(r.expira<=t)privados.delete(k)};
 const handle=criarExportacaoIntegral({
  catalogo,clock:()=>agora,limiteBytes:op.limiteBytes||undefined,
  verificarSessao:async a=>{
   autenticacoes++;
   if(!sessaoValida||(op.revogaSessao&&autenticacoes>1))return null;
   if(a===token)return {id:U,sessao:SK};
   if(a===tokenB)return {id:V,sessao:SK2};
   if(a===tokenNew)return {id:U,sessao:SK2};
   return null;
  },
  consultarAcesso:async s=>{
   acessos++; if(s.clinica!==A||s.usuario!==U||(op.revogaAcesso&&acessos>1))return null;
   return {...s,papel:op.papel||'admin',estado:op.estado||status};
  },
  lerSnapshot:async(e,l)=>{leituras++;assert.equal(e.clinica,A);assert.equal(Object.isFrozen(e),true);assert.ok(l.limiteBytes>0);
   return op.mut?op.mut(snap()):snap();
  },
  lerArquivo:async(e,_s,a,max)=>{
   anexos++;assert.equal(e.clinica,A);assert.equal(a.clinica_id,A);assert.equal(max,a.bytes);
   return op.arquivo?op.arquivo(a):Buffer.from(repos.get(a.ref));
  },
  reservarPrivado:async({bytes,codigoHash,...r})=>{
   if(op.falhaReserva)return false;
   purge(agora);
   assert.match(codigoHash,/^[\da-f]{64}$/);
   const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',chave,iv);cipher.setAAD(aad(r));
   const cifrado=Buffer.concat([cipher.update(bytes),cipher.final()]);
   assert.notDeepEqual(cifrado,bytes);
   privados.set(codigoHash,{...r,iv,cifrado,tag:cipher.getAuthTag(),usando:false});
   return true;
  },
  consumirComTrilha:async(e)=>{
   purge(agora);
   const r=privados.get(e.codigoHash);
   if(!r||r.usando||r.clinica!==e.clinica||r.usuario!==e.usuario||r.sessao!==e.sessao||r.expira<=e.agora)return null;
   r.usando=true;
   try{
    if(!await e.revalidar())return null;
    if(op.falhaTrilha)throw new Error('não gravou');
    const dec=createDecipheriv('aes-256-gcm',chave,r.iv);dec.setAAD(aad(r));dec.setAuthTag(r.tag);
    const bytes=Buffer.concat([dec.update(r.cifrado),dec.final()]);
    if(h(bytes)!==r.arquivoHash)throw new Error('hash');
    ledger.push({evento:e.evento,clinica:r.clinica,usuario:r.usuario,hora:agora,registros:r.linhas,anexos:r.anexos});
    privados.delete(e.codigoHash);
    return {...r,bytes,auditada:!op.trilhaNegada};
   }finally{r.usando=false}
  },
 });
 const req=(x,auth=token)=>handle(new Request('http://127.0.0.1:8990/exportar',{method:'POST',headers:{authorization:auth,'content-type':'application/json'},body:JSON.stringify(x)}));
 const gen=(clinica=A,auth=token)=>req({acao:'gerar',clinica},auth);
 const get=(codigo,clinica=A,auth=token)=>req({acao:'baixar',clinica,codigo},auth);
 return {gen,get,req,ledger,privados,advance:n=>{agora+=n;purge(agora)},estado:x=>{status=x},revogar:()=>{sessaoValida=false},calls:()=>({leituras,anexos})};
}
{
 const f=fixture();
 const r=await f.gen();assert.equal(r.status,201);
 assert.match(r.headers.get('cache-control'),/private, no-store/); assert.equal(r.headers.get('location'),null);
 const {codigo,expiraEm}=await r.json(), k=h(codigo);
 assert.equal(Date.parse(expiraEm)-1760000000000,600000);
 assert.equal(f.privados.has(codigo),false);assert.equal(f.privados.has(k),true);
 assert.deepEqual(f.ledger,[]);
 assert.equal((await f.get(codigo,A,tokenNew)).status,404);
 assert.equal((await f.get(codigo,A,tokenB)).status,403);
 assert.equal((await f.get(codigo,B)).status,403);
 const resultados=await Promise.all([f.get(codigo),f.get(codigo)]);
 assert.deepEqual(resultados.map(z=>z.status).sort(),[200,404]);
 const zip=resultados.find(z=>z.status===200);
 assert.equal(zip.headers.get('content-type'),'application/zip');
 assert.match(zip.headers.get('content-disposition'),/attachment/);
 const pacote=Buffer.from(await zip.arrayBuffer()), contents=arqInfo(pacote), mf=JSON.parse(contents.get('manifesto.json'));
 assert.equal(mf.clinica,A); assert.equal(mf.conjuntos.length,3); assert.equal(mf.anexos.length,2);
 for(const m of [...mf.conjuntos,...mf.anexos]){assert.equal(m.sha256,h(contents.get(m.arquivo)));assert.equal(m.bytes,contents.get(m.arquivo).length)}
 assert.deepEqual(contents.get('anexos/00001.bin'),foto); assert.deepEqual(contents.get('anexos/00002.bin'),termo);
 assert.equal(f.privados.size,0);
 assert.equal(f.ledger.length,1);assert.equal(f.ledger[0].registros,2);assert.equal(f.ledger[0].anexos,2);
 assert.equal((await f.get(codigo)).status,404);
 if(process.env.ZIP_TEST_FILE){const {writeFile}=await import('node:fs/promises');await writeFile(process.env.ZIP_TEST_FILE,pacote)}
 console.log('PASS ZIP e manifesto: 3 conjuntos, 2 linhas, 2 anexos, SHA-256 idênticos, só um download, trilha.');
}
for(const [op,status] of [
 [{papel:'recepcao'},403],[{estado:'suspensao_seguranca'},403],[{estado:'cancelada'},403],[{estado:'ativa'},403],
 [{revogaSessao:true},401],[{revogaAcesso:true},403],[{falhaReserva:true},503],
 [{mut:s=>({...s,clinica:B})},503],
 [{mut:s=>({...s,consistente:false})},503],
 [{mut:s=>({...s,conjuntos:s.conjuntos.slice(1)})},503],
 [{mut:s=>{s.conjuntos[0].total++;return s}},503],
 [{mut:s=>{s.conjuntos[0].linhas=[{...row,clinica_id:B}];return s}},503],
 [{mut:s=>{s.conjuntos[0].linhas=[{...row,excluido:true}];return s}},503],
 [{mut:s=>{s.arquivos[0].clinica_id=B;return s}},503],
 [{mut:s=>{s.arquivos[0].sha256=h(Buffer.from('arquivo alterado'));return s}},503],
 [{mut:s=>{s.arquivos.pop();return s}},503],
 [{arquivo:()=>null},503],[{limiteBytes:300},413],[{mut:s=>({...s,limiteExcedido:true})},413],
]){
 const f=fixture(op), r=await f.gen();
 assert.equal(r.status,status,JSON.stringify(op));
 assert.equal(f.privados.size,0);
 assert.equal(f.ledger.length,0);
 assert.equal('codigo' in await r.json(),false);
 if(op.papel||op.estado)assert.deepEqual(f.calls(),{leituras:0,anexos:0});
}
for(const action of ['expirou','sessao','regularizada','trilha','trilha_sem_confirmacao']){
 const f=fixture({falhaTrilha:action==='trilha',trilhaNegada:action==='trilha_sem_confirmacao'});
 const {codigo}=await (await f.gen()).json();
 if(action==='expirou'){f.advance(600000);assert.equal(f.privados.size,0)}
 if(action==='sessao')f.revogar();
 if(action==='regularizada')f.estado('ativa');
 const r=await f.get(codigo);assert.equal(r.status,{expirou:404,sessao:401,regularizada:403,trilha:503,trilha_sem_confirmacao:503}[action]);
 assert.match(r.headers.get('content-type'),/json/);
}
{
 const f=fixture();
 assert.equal((await f.gen(B)).status,403);
 assert.equal((await f.gen(A,'')).status,401);assert.equal((await f.gen(A,tokenB)).status,403);
 assert.equal((await f.req({acao:'gerar',clinica:A,extra:'x'.repeat(8000)})).status,400);
 assert.deepEqual(f.calls(),{leituras:0,anexos:0});
}
console.log('PASS: falha fechada para sessão, motivo de suspensão, tenant, catálogo, anexos, limites, expiração e trilha.');
