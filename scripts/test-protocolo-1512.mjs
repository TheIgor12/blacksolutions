/* Ensaio local com dados sintéticos e rede externa bloqueada. */
const {chromium}=await import(process.env.BF_PLAYWRIGHT||'playwright');import a from 'node:assert/strict';
const o=(process.env.BF_ORIGEM||'http://127.0.0.1:8099'),b=await chromium.launch({...(process.env.BF_CHROMIUM?{executablePath:process.env.BF_CHROMIUM}:{})});
try{const p=await b.newPage({serviceWorkers:'block'});p.setDefaultTimeout(3500);await p.route('**/*',r=>r.request().url().startsWith(o+'/')?r.continue():r.abort());
for(const entry of ['/','/app/']){
await p.goto(o+entry);await p.evaluate(()=>{NV.ativa=false;NV.sb=null;NV.clinicaId=null;UI.auth=null;S=defaultState();Object.assign(S.config,{segmento:'estetica',plano:'completo',clinica:'QA'});S.protocolos.push({id:'fixture',nome:'Protocolo fictício',servico:'Serviço fictício',sessoes:3,intervalo:1,duracao:45,valor:300});S.agendamentos.push({id:'ocupado',data:'2026-11-30',hora:'09:30',duracao:30,profissional:'',status:'Confirmado'});go('protocolos')});
const snapshot=()=>p.evaluate(()=>[S.pacientes.length,S.profissionais.length,S.tratamentos.length,S.agendamentos.length,S.lancamentos.length]);
const t=await snapshot();a.deepEqual(t,[0,0,0,1,0]);const field=n=>p.locator('#mf [name="'+n+'"]');
await p.getByRole('button',{name:'Aplicar a um cliente'}).click();
await field('cliente').fill('Pessoa fictícia do protocolo');await field('profissional').fill('Profissional fictício');await field('inicio').fill('2026-11-28');await field('hora').selectOption('09:00');
await p.getByRole('button',{name:'Salvar',exact:true}).click();await p.getByText(/sessão 2 de 30\/11\/2026/).waitFor();a.deepEqual(await snapshot(),t);
await field('hora').selectOption('10:15');await p.getByRole('button',{name:'Salvar',exact:true}).click();
a.deepEqual(await snapshot(),[1,1,1,4,1]);a.deepEqual(await p.evaluate(()=>S.agendamentos.filter(x=>x.protocoloGrupo).map(x=>[x.data,x.hora,x.duracao])),[['2026-11-28','10:15',45],['2026-11-30','10:15',45],['2026-12-01','10:15',45]]);a.equal(await p.evaluate(()=>S.lancamentos[0].valor),300);
console.log('PASS',entry,'second slot conflict leaves all objects and money unchanged; corrected retry creates 3 sessions (Sunday skipped), package and one R$300 receivable.');
}}finally{await b.close()}
