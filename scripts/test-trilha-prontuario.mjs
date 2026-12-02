/* Teste local obrigatório. A integração real usa somente fixture descartável de homologação.
   BF_AUDITORIA_QA_STDIN=1 node scripts/test-trilha-prontuario.mjs < provisionamento JSON protegido */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const index=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sql=fs.readFileSync(new URL('../sql/bf_acessos_prontuario_os007.sql',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../bf-acessos-prontuario-149.js',import.meta.url),'utf8');
assert.match(sql,/before update or delete or truncate\s+on public\.bf_acessos_prontuario/);
assert.match(sql,/for select to authenticated using \(exists\(select 1 from public\.membros/);
assert.match(sql,/m\.clinica_id=bf_acessos_prontuario\.clinica_id and m\.user_id=\(select auth\.uid\(\)\)/);
assert.match(sql,/security definer set search_path=''/);
assert.match(index,/TELAS_CLINICAS=\[.*'acessosprontuario'/);
const eventos=[];let texto='',repinturas=0,success=true;
const sb={rpc:async (nome,args)=>{eventos.push([nome,args]);return {data:success,error:null};}};
const win={};
const c=vm.createContext({window:win,UI:{view:'paciente',param:'qa_a',pacTab:'evolucao'},NV:{ativa:true,papel:'admin',clinicaId:'qa',sessao:{user:{id:'qa_user'}},sb},S:{pacientes:[]},pac:id=>({id}),soAgenda:()=>false,pode:()=>true,
 vPaciente:()=>'<b>Conteúdo da ficha</b>',render:()=>{repinturas++;},toast:t=>{texto=t;},AbortSignal});
new vm.Script(js).runInContext(c);
assert.doesNotMatch(c.vPaciente(),/Conteúdo/);
await new Promise(r=>setImmediate(r));
assert.doesNotMatch(c.vPaciente(),/Conteúdo/);
await new Promise(r=>setImmediate(r));
assert.match(c.vPaciente(),/Conteúdo/);
assert.deepEqual(eventos.map(x=>x[1].ac),['ficha_aberta','evolucao_lida']);
assert.equal(eventos.length,2);
assert.equal(eventos[0][1].p,'qa_a');
assert.equal(repinturas,2);
c.NV.clinicaId='qa2';success=false;
assert.doesNotMatch(c.vPaciente(),/Conteúdo/);
await new Promise(r=>setImmediate(r));
assert.match(c.vPaciente(),/Tentar novamente/);
assert.equal(await win.bfAuditarDocumentoPaciente('qa_a'),false);assert.match(texto,/registro de acesso/);
console.log('Trilha: a ficha espera o registro, evolução distinta, troca de clínica reinicia, falha não libera a ficha ou exportação.');

if(process.env.BF_AUDITORIA_QA_STDIN==='1'){
 let input='';for await(const x of process.stdin)input+=x;
 const f=JSON.parse(input);
 assert.match(f.e,/^qa-os007-[\da-f]{8}@example\.invalid$/);assert.match(f.e2,/^qa-os007-[\da-f]{8}@example\.invalid$/);
 const base='https://dkjdklpnacbwdrauujsh.supabase.co';
 async function call(path,{tok,method='POST',body,headers={}}={}){
  const result=await fetch(base+path,{method,
   headers:{apikey:f.key,...(tok?{Authorization:'Bearer '+tok}:{}),...headers,...(body?{'Content-Type':'application/json'}:{})},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
  const j=await result.json().catch(()=>null);
  assert(result.ok,path.split('?')[0]+' HTTP '+result.status+': '+(j?.code??''));
  return j;
 }
 async function sign(email){return (await call('/auth/v1/token?grant_type=password',{body:{email,password:f.pass}})).access_token;}
 const a=await sign(f.e),b=await sign(f.e2);
 const leitura=(tok,c,p,prontuario,ac='ficha_aberta')=>call('/rest/v1/rpc/bf_auditar_leitura_prontuario',{tok,body:{c,p,f:prontuario,ac,fonte:'navegador'}});
 try{
  const start=Date.now();
  assert.equal(await leitura(a,f.c,f.r,null),true);
  assert(Date.now()-start<5000,'Demorou mais de 5 segundos para gravar a abertura');
  assert.equal(await leitura(a,f.c,null,f.f,'evolucao_lida'),true);
  assert.equal(await leitura(b,f.c2,f.r2,null),true);
  await call('/rest/v1/bf_evolucoes',{tok:a,body:{clinica_id:f.c,prontuario_id:f.f,conteudo:'Dado inteiramente fictício para a trilha',intercorrencia:false,profissional_id:f.u}});
  const consultar=(tok,c)=>call('/rest/v1/rpc/bf_consultar_trilha_prontuario',{tok,body:{c,de:null,ate:null,p:null,u:null,anterior:null}});
  const x=await consultar(a,f.c),y=await consultar(b,f.c2);
  assert.deepEqual(new Set(x.map(x=>x.acao)),new Set(['ficha_aberta','evolucao_lida','evolucao_gravada']));
  assert(x.every(x=>x.paciente_nome==='Paciente fictício A'&&x.usuario_nome==='Profissional teste A'));
  assert(y.every(x=>x.paciente_nome==='Paciente fictício B'&&x.usuario_nome==='Profissional teste B'));
  const na=await call('/rest/v1/bf_acessos_prontuario?select=clinica_id',{tok:a,method:'GET'});
  const nb=await call('/rest/v1/bf_acessos_prontuario?select=clinica_id',{tok:b,method:'GET'});
  assert(na.length>=3&&na.every(x=>x.clinica_id===f.c));assert(nb.length>=1&&nb.every(x=>x.clinica_id===f.c2));
  console.log('Supabase real de homologação: dois logins, gravação em menos de 5 s, consulta nomeada, evolução e isolamento.');
 }finally{for(const tok of [a,b])await call('/auth/v1/logout',{tok}).catch(()=>{});}
}
