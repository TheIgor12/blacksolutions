import assert from 'node:assert/strict';
import {createDemo,SEGMENTOS} from './ensaio-os010.mjs';
import {once} from 'node:events';
import vm from 'node:vm';

const checkout=process.argv[2];
const {server,stats,resetToken}=await createDemo({checkout});
try{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const get=path=>fetch(base+path);
 const enc=JSON.stringify;
 async function post(path,body,token,origin=base){
  const r=await fetch(base+'/__demo/'+path,{method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+(token||'')},body:enc(body)});
  return await r.json();
 }
 const ok=async(...x)=>{const r=await post(...x);assert.equal(r.error,null,JSON.stringify(r));return r.data};
 const auth=(q,t)=>ok('auth',q,t);
 const rpc=(name,args,t)=>ok('rpc',{name,args},t);
 const table=(name,action,extra,t)=>ok('table',{table:name,action,...extra},t);
 assert.equal(stats().contas,0);
 const h=await get('/app/'); const html=await h.text();
 assert.equal(h.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
 assert.match(h.headers.get('content-security-policy'),/connect-src 'self'/);
 assert.match(html,/const NUVEM=\{url:location.origin,chave:'somente-demo'\}/);
 assert.doesNotMatch(html,/<script\b[^>]+\bsrc="https?:/);
 const ag=await (await get('/a/demo-podologia')).text();
 assert.match(ag,/supabase\.createClient\(location.origin/);
 assert.match(ag,/location\.pathname\.match/);
 for(const page of [html,ag])for(const x of page.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(x[1]);
 assert.equal((await get('/painel-mestre/')).status,404);
 assert.equal((await get('/app/sw.js')).status,404);
 assert.equal((await get('/__demo/reset')).status,404);
 assert.match(await (await get('/')).text(),/somente|fictício/i);
 const logins=[];
 for(const ramo of Object.keys(SEGMENTOS)){
  const email=ramo+'@os010.test',password='Somente-Teste-OS010!',
   session=(await auth({method:'signUp',email,password,options:{data:{nome:'DEMO Operador',celular:'00000000000'}}})).session;
  const t=session.access_token;
  assert.deepEqual(await table('membros','select',{},t),[]);
  assert.equal(await rpc('lm_e_mestre',{},t),false);
  const clinicId=await rpc('criar_clinica',{p_nome:'DEMO '+ramo,p_cpf:'12345678909'},t);
  assert.deepEqual(await rpc('bs_segmento_definir_para',{p_clinica:clinicId,p_segmento:ramo},t),{segmento:ramo});
  assert.deepEqual(await table('registros','select',{},t),[]);
  logins.push([ramo,t,clinicId]);
  console.log('PASS conta zerada, ramo selecionado, sem acesso mestre:',ramo);
 }
 assert.equal(stats().clinicas,6); assert.equal(stats().registros,0);
 const [ramo,token,clinica_id]=logins[0], slug='demo-'+ramo;
 assert.ok((await post('auth',{method:'signUp',email:'pessoa@real.example',password:'Ficticio456'},null)).error);
 assert.ok((await post('rpc',{name:'criar_clinica',args:{}},null)).error);
 assert.ok((await post('rpc',{name:'agenda_publica',args:{p_slug:slug}},null,'http://not-local.invalid')).error);
 await table('registros','insert',{payload:{clinica_id,colecao:'profissionais',id:'demo-p1',dados:{id:'demo-p1',nome:'DEMO Profissional'},excluido:false}},token);
 for(let i=1;i<=3;i++)await table('registros','insert',{payload:{clinica_id,colecao:'servicos',id:'demo-s'+i,dados:{id:'demo-s'+i,nome:'DEMO Serviço '+i,preco:i*30,duracao:30},excluido:false}},token);
 assert.equal((await table('registros','select',{},token)).length,4);
 for(const [,other] of logins.slice(1))assert.equal((await table('registros','select',{},other)).length,0);
 const config={titulo:'DEMO Podologia',horarios:Object.fromEntries(Array.from({length:7},(_,i)=>[i,[['08:00','17:00']]])),profissionais:['DEMO Profissional'],servicos:[{nome:'DEMO Serviço 1',preco:30,duracao:30}],diasMax:7};
 await table('agenda_online','upsert',{payload:{clinica_id,slug,ativo:true,config}},token);
 const pub=await rpc('agenda_publica',{p_slug:slug},null);
 assert.deepEqual(pub.ocupados,[]);assert.equal(pub.config.whatsapp,'');
 const reserva={p_slug:slug,p_data:pub.hoje,p_hora:'10:30',p_profissional:'DEMO Profissional',p_nome:'DEMO Cliente',p_telefone:'00000000000',p_servicos:[{servico:'DEMO Serviço 1'}]};
 assert.equal((await rpc('agendar_online_multi',reserva)).itens[0].hora,'10:30');
 assert.ok((await post('rpc',{name:'agendar_online_multi',args:reserva})).error);
 const rows=await table('registros','select',{filters:[['eq','colecao','agendamentos']]},token);
 assert.equal(rows.length,1);assert.equal(rows[0].dados.origem,'online');
 const pubAfter=await rpc('agenda_publica',{p_slug:slug},null);
 assert.equal(pubAfter.ocupados.length,1);assert.equal(JSON.stringify(pubAfter).includes('DEMO Cliente'),false);
 assert.match(await (await get('/__demo/whatsapp?texto='+encodeURIComponent('Agende '+base+'/a/'+slug))).text(),/Nada foi enviado/);
 assert.equal(stats().registros,5);
 const first=stats().rodada;
 const reset=await fetch(base+'/__demo/reset?chave='+resetToken,{method:'POST',headers:{origin:base}});
 assert.match(reset.headers.get('clear-site-data'),/"storage"/);
 assert.notEqual(first,stats().rodada);
 assert.deepEqual([stats().contas,stats().clinicas,stats().agendas,stats().registros],[0,0,0,0]);
 assert.equal(await rpc('agenda_publica',{p_slug:slug},null),null);
 assert.equal((await auth({method:'getSession'},token)).session,null);
 console.log('PASS: cadastro, isolamento entre seis ramos, profissionais/serviços, agenda pública, conflito de horário, WhatsApp simulado e reinício.');
}finally{await new Promise(r=>server.close(r))}
