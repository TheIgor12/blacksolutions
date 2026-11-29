const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const code=fs.readFileSync(require('node:path').join(__dirname,'..','bf-barbearia-129.js'),'utf8');let writes=0,seq=0;
const ctx={window:{},S:{config:{segmento:'beleza'},servicos:[{id:'original',nome:'Manicure',preco:37,duracao:45,ativo:true}]},UI:{auth:null},NV:{ativa:true,clinicaId:'ficticia',offline:false,papel:'admin'},podeTela:()=>true,vServicos:()=>'<div class="page"><h1>Servicos</h1></div>',norm:s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),uid:()=>String(++seq),save:()=>writes++,render:()=>{},toast:()=>{},setInterval:()=>0,setTimeout:()=>0};
vm.runInNewContext(code,ctx);assert.match(ctx.vServicos(),/Adicionar servi/);
ctx.window.bfSalaoImportarCatalogo();assert.equal(ctx.S.servicos.length,95);assert.equal(ctx.S.servicos[0].preco,37);assert.equal(ctx.S.servicos[0].duracao,45);assert.equal(writes,1);
ctx.window.bfSalaoImportarCatalogo();assert.equal(ctx.S.servicos.length,95);assert.equal(writes,1);
for(const seg of ['podologia','odontologia','biomedicina','barbearia']){ctx.S.config.segmento=seg;assert.doesNotMatch(ctx.vServicos(),/Adicionar servi/);ctx.window.bfSalaoImportarCatalogo();assert.equal(writes,1);}
ctx.S.config.segmento='beleza';ctx.NV.papel='membro';assert.doesNotMatch(ctx.vServicos(),/Adicionar servi/);ctx.window.bfSalaoImportarCatalogo();assert.equal(writes,1);
console.log('PASS: 95 serviços de salão; importação idempotente, preços preservados, outros segmentos e membro bloqueados.');
