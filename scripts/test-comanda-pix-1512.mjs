/* Ensaio local com dados sintéticos e rede externa bloqueada. */
const {chromium}=await import(process.env.BF_PLAYWRIGHT||'playwright');import a from 'node:assert/strict';
const bs=await chromium.launch({...(process.env.BF_CHROMIUM?{executablePath:process.env.BF_CHROMIUM}:{})}),o=(process.env.BF_ORIGEM||'http://127.0.0.1:8099');
try{const p=await bs.newPage({serviceWorkers:'block'});p.setDefaultTimeout(3500);
await p.route('**/*',r=>r.request().url().startsWith(o+'/')?r.continue():r.abort());
for(const entry of ['/','/app/']){
await p.goto(o+entry);await p.evaluate(()=>{NV.ativa=false;NV.sb=null;NV.clinicaId=null;UI.auth=null;S=defaultState();Object.assign(S.config,{segmento:'beleza',plano:'completo',clinica:'QA',pixChave:'ficticio@example.test'});S.pacientes.push({id:'qa',nome:'Pessoa fictícia',ativo:true});S.comandas.push({id:'cmd-sintetica',numero:99,clienteId:'qa',status:'Aberta',itens:[{id:'i1',descricao:'Item sintético',tipo:'servico',qtd:1,valor:150}],desconto:15,pagamentos:[{forma:'Dinheiro',valor:100,parcelas:1}],agendamentos:[]});comandaModal('cmd-sintetica')});
const pix=p.getByRole('button',{name:'Pix R$ 35,00',exact:true});await pix.click();
a.match(await p.locator('#pixVal').inputValue(),/35,00/);a.equal(await p.locator('#pixVal').getAttribute('readonly'),'');a.equal(await p.locator('#pixSug').count(),0);
await p.evaluate(()=>{S.comandas[0].pagamentos[0].valor=101;});await p.getByRole('button',{name:'Recebi, registrar'}).click();
a.equal(await p.evaluate(()=>S.comandas[0].pagamentos.length),1);
await p.getByRole('button',{name:'Voltar para a comanda'}).click();await p.evaluate(()=>{S.comandas[0].pagamentos[0].valor=100;comandaModal('cmd-sintetica')});await pix.click();
await p.getByRole('button',{name:'Recebi, registrar'}).click();await p.evaluate(()=>pixRecebido());
a.deepEqual(await p.evaluate(()=>[S.comandas[0].pagamentos.length,S.lancamentos.length,S.comandas[0].pagamentos[1].valor]),[2,0,35]);
a(await p.getByRole('button',{name:'Pix R$ 0,00',exact:true}).isDisabled());
await p.getByRole('button',{name:'Fechar o caixa para este cliente'}).click();await p.evaluate(()=>cmdFechar('cmd-sintetica'));
a.deepEqual(await p.evaluate(()=>[S.comandas[0].status,S.lancamentos.length,entradasList().reduce((s,x)=>s+x.valor,0)]),['Fechada',2,135]);
console.log('PASS',entry,'Pix R$35 bound to exact Comanda, stale blocked, repeat ignored, closed revenue R$135 once');
}}finally{await bs.close()}
