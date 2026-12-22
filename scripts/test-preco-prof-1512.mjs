/* Ensaio local com dados sintéticos e rede externa bloqueada. */
const {chromium}=await import(process.env.BF_PLAYWRIGHT||'playwright');
import assert from 'node:assert/strict';
const b=await chromium.launch({headless:true,...(process.env.BF_CHROMIUM?{executablePath:process.env.BF_CHROMIUM}:{})});
const origin=(process.env.BF_ORIGEM||'http://127.0.0.1:8099');
try {
const p=await b.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
const mf=name=>p.locator('#mf [name="'+name+'"]'),button=name=>p.getByRole('button',{name,exact:true}),modal=p.locator('#modalRoot');
for(const entry of ['/','/app/'])for(const seg of ['estetica','beleza','barbearia']){
await p.goto(origin+entry);
const serv={estetica:'Limpeza fictícia',beleza:'Manicure fictícia',barbearia:'Corte fictício'}[seg];
await p.evaluate(({seg,serv})=>{NV.ativa=false;NV.sb=null;NV.clinicaId=null;UI.auth=null;S=defaultState();Object.assign(S.config,{segmento:seg,plano:'completo',clinica:'Ensaio',lancarAgenda:true});S.pacientes.push({id:'fixture-p',nome:'Pessoa fictícia',ativo:true,celular:'47999999999',bairro:'Ensaio',cidade:'Ensaio',endereco:'Ensaio',profissao:'Ensaio'});S.profissionais.push({id:'fixture-pro',nome:'Profissional fictício',ativo:true});go('servicos');servForm();},{seg,serv});
await mf('nome').fill(serv);await mf('preco').fill('100,00');await button('Salvar').click();
const sid=await p.evaluate(()=>S.servicos.find(t=>t.nome.endsWith('fictícia')||t.nome.endsWith('fictício'))?.id);assert.ok(sid);
await p.evaluate(id=>{const s=S.servicos.find(t=>t.id===id);if(temPorProf()){s.porProf={'fixture-pro':{preco:140,duracao:45}};s.descontos=[{dia:6,turno:'manha',tipo:'porcento',valor:10}]};go('agenda');agForm(null,'fixture-p',{data:'2026-11-27',hora:'09:00',profissional:'Profissional fictício'});},sid);
await mf('procedimento').fill(serv);await mf('procedimento').press('Tab');const detail=await modal.innerText();
if(seg!=='estetica'){assert.match(detail,/cobra R\$\s*140,00/);assert.equal(await mf('duracao').inputValue(),'45');}
await button('Salvar').click();
const ag1=await p.evaluate(()=>S.agendamentos[0]&&[S.agendamentos[0].id,S.agendamentos[0].pacienteId,S.agendamentos[0].duracao,lancDoAg(S.agendamentos[0])?.valor]);
assert.equal(ag1[1],'fixture-p');assert.equal(ag1[3],undefined);if(seg!=='estetica')assert.equal(ag1[2],45);
await p.evaluate(id=>agForm(id),ag1[0]);await mf('data').fill('2026-11-28');await button('Salvar').click();
assert.deepEqual(await p.evaluate(()=>[S.agendamentos.length,S.agendamentos[0].data,S.pacientes.length]),[1,'2026-11-28',1]);
await p.evaluate(id=>agForm(id),ag1[0]);
if(seg!=='estetica'){await mf('duracao').selectOption('55');await mf('profissional').fill('Profissional fictício');assert.equal(await mf('duracao').inputValue(),'55');}
await mf('status').selectOption('Atendido');await button('Salvar').click();
if(seg!=='estetica')assert.equal(await p.evaluate(()=>S.agendamentos[0].duracao),55);
const bruto=seg==='estetica'?100:126, liquido=bruto-10;
/* Em beleza o padrão da Clínica Integrada é o modelo espaço: o faturamento é
   do profissional e a casa só vê o que é dela. O lançamento tem profissional,
   então some das entradas da casa. Desde a 1.74.0 (ordem de serviço, item 9) a
   gaveta soma tudo o que passou por ela, e a comanda é dividida por dona. Em estética e barbearia a casa controla tudo. */
const daCasa=seg!=='beleza';
await p.evaluate(id=>agModal(id),ag1[0]);await p.locator('#agValBase[data-bf-moeda]').waitFor();assert.equal(await p.locator('#agValBase').inputValue(),bruto+',00');
await p.locator('#bfpay-aplicar').selectOption('sim');await p.locator('#bfpay-desconto').fill('10,00');await p.locator('.bfpay-form').selectOption('Dinheiro');await p.locator('.bfpay-amount').fill(liquido+',00');await button('Fechar o caixa para este cliente').click();await p.locator('#cfY').click();
assert.deepEqual(await p.evaluate(()=>[S.lancamentos.length,pagoEf(S.lancamentos[0]),esperadoCaixa(todayISO()).Dinheiro,entradasList().length]),[1,liquido,liquido,daCasa?1:0],seg);
await p.evaluate(({sid,seg})=>{S.produtos.push({id:'fixture-prod',nome:'Produto fictício',tipo:'Revenda',preco:40,ativo:true});S.movEstoque.push({id:'fixture-entrada',produtoId:'fixture-prod',qtd:5,data:todayISO(),tipo:'Entrada',lote:'FICTICIO'});S.config.cashback=5;S.agendamentos.push({id:'fixture-alt',pacienteId:'fixture-p',data:'2026-11-28',hora:'11:00',duracao:30,profissional:'Profissional fictício',procedimento:S.servicos.find(s=>s.id===sid).nome,servicoId:sid,status:'Agendado'});go('agenda');agModal('fixture-alt')},{sid,seg});
assert.equal(await p.locator('#bfpay').count(),0);
await button('Abrir comanda').click();await modal.getByRole('heading',{name:/Comanda nº/}).waitFor();
assert.deepEqual(await p.evaluate(()=>[S.comandas[0].agendamentos.length,S.comandas[0].itens[0].valor]),[1,bruto]);
await p.locator('#cmdProd').selectOption('fixture-prod');await button('Lançar produto').click();
const discount=p.locator('#modalRoot input[oninput*="desconto"]');await discount.fill('10,00');
assert((await p.locator('#cmdLiq').innerText()).includes((bruto+30)+',00'));
await p.locator('#cmdForma').selectOption('Dinheiro');await p.locator('#cmdValor').fill('80,00');await button('Lançar pagamento').click();
await p.locator('#cmdForma').selectOption('Cartão de crédito');await p.locator('#cmdValor').fill((bruto-50)+',00');await p.locator('#cmdParc').fill('2');await button('Lançar pagamento').click();await button('Fechar o caixa para este cliente').click();
assert.deepEqual(await p.evaluate(()=>[S.comandas[0].status,stAg(S.agendamentos[1]),saldoProd('fixture-prod'),S.lancamentos.filter(l=>l.comandaId===S.comandas[0].id).length,r2(entradasList().reduce((s,x)=>s+x.valor,0)),esperadoCaixa(todayISO()).Dinheiro,esperadoCaixa(todayISO())['Cartão de crédito']]),
 /* Na Integrada a comanda tem duas donas (serviço da profissional e produto da
    casa) em duas formas de pagamento: quatro lançamentos. A casa só tem o
    produto, com a parte dele no desconto: 40 x 156 / 166 = 37,59, mais o centavo que sobra do
    arredondamento, que vai para o último item. */
 ['Fechada','Atendido',4,daCasa?2:4,daCasa?liquido+bruto+30:37.60,liquido+80,bruto-50],seg);
for(const view of ['servicos','estoque','financeiro','caixa','relatorios']){
 await p.evaluate(view=>go(view),view);assert.equal(await p.evaluate(()=>[document.getElementById('app').innerText.includes('Erro ao montar a tela'),document.documentElement.scrollWidth].join(':')),'false:1440');
}
console.log('PASS',entry,seg,'serviço, agenda/reagendamento, atendimento/caixa, Comanda com cashback e estoque, conciliação/relatórios; preços diretos e na comanda = R$'+bruto,seg==='estetica'?'':'(R$140 profissional, desconto sábado 10%, duração 45, ajuste manual 55 preservado)');
}
assert.deepEqual(errors,[]);
}finally{await b.close()}
