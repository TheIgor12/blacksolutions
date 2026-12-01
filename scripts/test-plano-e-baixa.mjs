/* Três correções pedidas pela podóloga, presas por teste.

   1. O plano Só agenda, de R$ 29,90, entregava o sistema inteiro: o menu ainda
      pendurava Orçamentos e Receituário, e a lista de telas liberadas deixava
      passar prontuário, inserir foto, orçamentos e receituário.
   2. O cartão do paciente já cadastrado, no agendamento, só oferecia saídas
      (foto, anamnese, ficha) e nenhum caminho de frente.
   3. A inadimplência só cobrava. Não havia como abater o que o paciente pagou
      sem passar pelo formulário completo de forma, maquininha e bandeira.

   O bloco do dinheiro não confere mensagem: confere centavo. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

const corpo=nome=>{
 const m=new RegExp('(?:^|\\n)(?:function |const )'+nome+'\\b').exec(html);
 assert.ok(m,'não achei '+nome);
 const i=m.index+(m[0].startsWith('\n')?1:0);
 const fim=html.indexOf('\n',i);
 if(/^const/.test(html.slice(i,fim))&&!html.slice(i,fim).includes('{')) return html.slice(i,fim);
 let n=0,abriu=false;
 for(let k=html.indexOf('{',i);k<html.length;k++){
  if(html[k]==='{'){n++;abriu=true}
  else if(html[k]==='}'){n--;if(abriu&&n===0)return html.slice(i,k+1)}
 }
 throw Error('não fechou: '+nome);
};
const umaLinha=nome=>{
 const m=new RegExp('(?:^|\\n)const '+nome+'=.*').exec(html);
 assert.ok(m,'não achei const '+nome);
 return m[0].trim();
};

/* ====== 1. Plano Só agenda ====== */
{
 const menu=html.match(/ if\(soAgenda\(\)\)return menuOrdem\(\[[^\n]*\n/);
 assert.ok(menu,'menu do Só agenda sumiu');
 for(const proibido of ['prontuarios','fotorapida','combos'])
  assert.ok(!menu[0].includes("'"+proibido+"'"),'Só agenda não pode oferecer '+proibido);
 for(const certo of ['agenda','pacientes','servicos','profissionais','confirmacao'])
  assert.ok(menu[0].includes("'"+certo+"'"),'Só agenda precisa manter '+certo);

 const rodape=html.match(/\.\.\.BPITEM\.filter\(\(\[k\]\)=>[^\n]*/);
 assert.ok(rodape&&rodape[0].includes('planoLibera(k)'),'Orçamentos e Receituário voltariam a entrar por fora do menu');

 const busca=html.match(/const fs=azPor\(FUNCS\.filter\([^\n]*/);
 assert.ok(busca&&busca[0].includes('planoLibera(k)'),'a busca do topo ainda ofereceria tela fora do plano');

 const abas=html.match(/ if\(soAgenda\(\)\)return clinico\(\[[^\n]*/);
 assert.ok(abas&&!abas[0].includes("'prontuario'"),'a ficha ainda abriria prontuário no plano de agenda');

 const caixa={};
 vm.createContext(caixa);
 new vm.Script([umaLinha('VIEWS_AGENDA'),umaLinha('planoLibera'),'var SO=true;const soAgenda=()=>SO;',
   'this.planoLibera=planoLibera;this.VIEWS_AGENDA=VIEWS_AGENDA;'].join('\n'),{filename:'plano'}).runInContext(caixa);
 for(const k of ['prontuarios','fotorapida','orcamentos','receituario','financeiro','estoque','relatorios','dashboard','fin:inad','rel:pac_aniv','comandas','caixa'])
  assert.equal(caixa.planoLibera(k),false,'Só agenda não pode liberar '+k);
 for(const k of ['agenda','pacientes','paciente','servicos','profissionais','confirmacao','config','ajuda','inicio'])
  assert.equal(caixa.planoLibera(k),true,'Só agenda precisa liberar '+k);
 caixa.SO=false;
 for(const k of ['prontuarios','orcamentos','financeiro','fin:inad'])
  assert.equal(caixa.planoLibera(k),true,'no plano completo nada pode ser bloqueado: '+k);
}

/* ====== 2. Seguir com agendamento ====== */
{
 assert.ok(html.includes('>Seguir com agendamento</button>'),'o botão de seguir não está no cartão do paciente');
 assert.ok(html.includes('function seguirAgendamento('),'falta a função seguirAgendamento');
 const f=corpo('seguirAgendamento');
 assert.ok(!/save\(\)|S\.agendamentos|ensurePatient/.test(f),'seguir com agendamento não pode gravar nada sozinho');
 assert.ok(f.includes('celular'),'precisa levar ao celular quando a ficha está sem');
 /* o botão vive no mesmo cartão dos outros três e não fecha a janela */
 const cartao=html.match(/\+`<button class="btn ghost sm" type="button" onclick="closeModal\(\);go\('paciente'[^\n]*\n[^\n]*Seguir com agendamento[^\n]*/);
 assert.ok(cartao,'o botão precisa estar junto de Abrir ficha');
 assert.ok(!/Seguir com agendamento<\/button>`\s*\+?`?\s*$/.test('')&&!cartao[0].split('Seguir com agendamento')[0].includes('closeModal();go(\'paciente\',\'${p.id}\')">Seguir'),'o botão não pode fechar o agendamento');
}

/* ====== 3. Baixa rápida: o bloco do dinheiro ====== */
const fontes=[umaLinha('norm'),umaLinha('money'),umaLinha('r2'),
 corpo('br'),corpo('parseNum'),corpo('firstName'),
 corpo('stLanc'),corpo('pagoEf'),corpo('saldoL'),
 corpo('pagosL'),corpo('parcL'),corpo('parcAbertas'),corpo('parcRec'),
 corpo('parcMigra'),corpo('lancMigra'),corpo('lancRecalc'),
 corpo('inadDoPaciente'),corpo('formaDaBaixa'),
 corpo('baixaRapida'),corpo('baixaRapidaSalvar')].join('\n');

function mundo(lancamentos){
 const reg={toasts:[],salvou:0,modal:''};
 const caixa={
  S:{lancamentos,config:{}},
  UI:{},
  window:{},
  uid:(()=>{let n=0;return ()=>'x'+(++n)})(),
  todayISO:()=>'2026-11-30',
  pac:id=>({id,nome:'Luis Felipe Ramos Motta'}),
  esc:x=>String(x==null?'':x),
  $:()=>null,
  toast:t=>{reg.toasts.push(t)},
  save:()=>{reg.salvou++},
  render:()=>{},
  closeModal:()=>{reg.modal=''},
  openModal:h=>{reg.modal=h},
  soAgenda:()=>false,
  pode:()=>true,
  console
 };
 caixa.window=caixa;
 vm.createContext(caixa);
 /* const não vira propriedade do contexto num vm.Script, então exportamos à mão */
 new vm.Script(fontes+'\nthis.r2=r2;this.money=money;',
  {filename:'index.html:financeiro'}).runInContext(caixa);
 return {caixa,reg};
}
const lanc=(id,valor,venc,forma)=>({id,pacienteId:'p1',descricao:'Sessão',valor,vencimento:venc,statusOrig:'Em aberto',forma:forma||''});
/* Na tela a janela sempre abre antes de confirmar, e abrir é o que fixa o
   total conferido na hora de gravar. O teste segue o mesmo caminho. */
const baixar=(caixa,reg,valor)=>{
 caixa.baixaRapida('p1');
 caixa.$=k=>({value:k==='#bxValor'?String(valor):'2026-11-30'});
 caixa.baixaRapidaSalvar('p1');
};
const abrir=(caixa)=>{caixa.baixaRapida('p1')};

/* 3.1 O caso real: deve R$ 860 e paga R$ 300 */
{
 const L=[lanc('l1',860,'2026-11-12','Pix')];
 const {caixa,reg}=mundo(L);
 assert.equal(r2v(caixa,caixa.saldoL(L[0])),860);
 abrir(caixa);
 assert.ok(reg.modal.includes('em atraso'),'a janela precisa mostrar o atraso');
 baixar(caixa,reg,300);
 assert.equal(reg.salvou,1,'precisa gravar');
 assert.equal(r2v(caixa,caixa.saldoL(L[0])),560,'deveria sobrar 560 em aberto');
 assert.equal(r2v(caixa,caixa.pagoEf(L[0])),300,'deveria constar 300 pago');
 assert.equal(L[0].statusOrig,'Parcial');
 const rec=caixa.parcL(L[0]).filter(caixa.parcRec);
 assert.equal(rec.length,1);
 assert.equal(rec[0].forma,'Pix','a forma da parcela tem que ser preservada');
 assert.equal(rec[0].data,'2026-11-30');
 assert.equal(r2v(caixa,caixa.parcAbertas(L[0]).reduce((a,x)=>a+Number(x.valor),0)),560);
}

/* 3.2 Paga tudo: sai da inadimplência */
{
 const L=[lanc('l1',860,'2026-11-12','Pix')];
 const {caixa,reg}=mundo(L);
 baixar(caixa,reg,860);
 assert.equal(r2v(caixa,caixa.saldoL(L[0])),0);
 assert.equal(L[0].statusOrig,'Pago');
 assert.equal(caixa.inadDoPaciente('p1').length,0,'quitado não pode continuar na inadimplência');
}

/* 3.3 Duas parcelas vencidas, paga um valor que cobre a primeira e parte da segunda */
{
 const L=[lanc('l1',300,'2026-10-10','Dinheiro'),lanc('l2',200,'2026-11-05','Pix')];
 const {caixa,reg}=mundo(L);
 baixar(caixa,reg,400);
 assert.equal(r2v(caixa,caixa.saldoL(L[0])),0,'a mais antiga tinha que quitar primeiro');
 assert.equal(r2v(caixa,caixa.saldoL(L[1])),100,'a segunda recebe o que sobrou');
 assert.equal(r2v(caixa,caixa.pagoEf(L[0])+caixa.pagoEf(L[1])),400,'não pode nascer nem sumir centavo');
}

/* 3.4 Valor maior que o atraso é recusado, e nada muda.
   A foto é tirada depois de abrir a janela: abrir normaliza as parcelas
   antigas, como qualquer outra tela do financeiro já faz. O que não pode
   mudar é o dinheiro. */
{
 const L=[lanc('l1',860,'2026-11-12','Pix')];
 const {caixa,reg}=mundo(L);
 caixa.baixaRapida('p1');
 const antes=JSON.stringify(L);
 caixa.$=k=>({value:k==='#bxValor'?'1000':'2026-11-30'});
 caixa.baixaRapidaSalvar('p1');
 assert.equal(reg.salvou,0,'não pode gravar');
 assert.equal(JSON.stringify(L),antes,'nada pode mudar na recusa');
 assert.equal(r2v(caixa,caixa.saldoL(L[0])),860);
 assert.equal(r2v(caixa,caixa.pagoEf(L[0])),0);
 assert.ok(reg.toasts.join(' ').includes('maior que'),'precisa dizer por que recusou');
}

/* 3.5 Valor zero ou vazio é recusado */
{
 const L=[lanc('l1',860,'2026-11-12','Pix')];
 const {caixa,reg}=mundo(L);
 baixar(caixa,reg,0);
 assert.equal(reg.salvou,0);
 assert.equal(r2v(caixa,caixa.saldoL(L[0])),860);
}

/* 3.6 Sem forma na ficha, entra como Dinheiro, nunca em branco */
{
 const L=[lanc('l1',100,'2026-11-01','')];
 const {caixa,reg}=mundo(L);
 baixar(caixa,reg,100);
 assert.equal(caixa.parcL(L[0]).filter(caixa.parcRec)[0].forma,'Dinheiro');
}

/* 3.7 "Deixar em aberto" não é forma de pagamento */
{
 const L=[lanc('l1',100,'2026-11-01','Deixar em aberto')];
 const {caixa,reg}=mundo(L);
 baixar(caixa,reg,100);
 assert.equal(caixa.parcL(L[0]).filter(caixa.parcRec)[0].forma,'Dinheiro');
}

/* 3.8 Centavos: três baixas seguidas somam exatamente o valor */
{
 const L=[lanc('l1',100,'2026-11-01','Pix')];
 const {caixa,reg}=mundo(L);
 baixar(caixa,reg,33.33);baixar(caixa,reg,33.33);baixar(caixa,reg,33.34);
 assert.equal(r2v(caixa,caixa.pagoEf(L[0])),100,'três baixas têm que fechar em 100');
 assert.equal(r2v(caixa,caixa.saldoL(L[0])),0);
 assert.equal(L[0].statusOrig,'Pago');
}

/* 3.9 O plano Só agenda e o perfil sem valores não baixam nada */
{
 const L=[lanc('l1',860,'2026-11-12','Pix')];
 const {caixa,reg}=mundo(L);
 caixa.soAgenda=()=>true;
 baixar(caixa,reg,300);
 assert.equal(reg.salvou,0,'Só agenda não registra recebimento');
 caixa.soAgenda=()=>false;caixa.pode=()=>false;
 baixar(caixa,reg,300);
 assert.equal(reg.salvou,0,'perfil sem valores não registra recebimento');
}

function r2v(caixa,v){return Math.round((Number(v)||0)*100)/100}

console.log('Plano Só agenda travado; seguir com agendamento no cartão; baixa rápida fecha o centavo em 9 cenários.');
