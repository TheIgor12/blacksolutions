/* Orçamento: preço proposto e valor recebido são informações distintas. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../bf-documents.js',import.meta.url),'utf8');

function bancada(extraConfig={},papelExtra=''){
 const source={config:{clinica:'HappyFEET',telefone:'(47) 0000-0000',...extraConfig},
  pacientes:[{id:'pac1',nome:'Geraldo de Teste',cpf:'12345678909',endereco:'Rua de Teste',numero:'10',cidade:'Jaraguá do Sul'}],
  servicos:[
   {id:'s1',nome:'Podoprofilaxia',preco:120,descricao:'Procedimento realizado.',ativo:true},
   {id:'s2',nome:'LASERTERAPIA',preco:0,precoPacote:3320,sessoesPacote:20,descricao:'',ativo:true},
   {id:'s3',nome:'Massagem',preco:0,precoPacote:900,sessoesPacote:6,descricao:'',ativo:true}]};
 const campos=[];
 const form={innerHTML:'',elements:{namedItem:()=>null},querySelectorAll:sel=>sel==='[data-index][data-key]'?campos:[]};
 let popup='',impresso='',toastMsg='',uid=0;
 const windowObj={bfReceituarioPodeRascunhoMedicamentos:()=>true,confirm:()=>true,
  open:()=>({document:{open(){},write(h){impresso+=h},close(){}}})};
 const documentObj={head:{insertAdjacentHTML(){}},getElementById:id=>id==='bf-doc-form'?form:null,
  querySelector:()=>null,querySelectorAll:()=>[]};
 const ctx=vm.createContext({window:windowObj,document:documentObj,S:source,
  openModal:h=>{popup=h},closeModal:()=>{},render:()=>{},save:()=>{},
  toast:m=>{toastMsg=m},uid:()=>String(++uid)});
 vm.runInContext(code,ctx);
 /* No navegador as funções ficam em window e são chamadas pelo nome puro.
    Dentro do vm precisamos repetir isso, senão uma chama a outra e não acha. */
 for(const k of Object.keys(windowObj))if(/^bfDoc/.test(k))ctx[k]=windowObj[k];
 if(papelExtra){ctx.esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  ctx.SEGMENTOS={podologia:{nome:'Podologia Clínica'}};
  vm.runInContext(papelExtra,ctx);
  for(const k of Object.keys(windowObj))if(/^bfDoc/.test(k))ctx[k]=windowObj[k];}
 return {w:windowObj,source,form,get impresso(){return impresso},get toast(){return toastMsg},
  zerarImpresso(){impresso=''},
  recebido(i,valor){campos.splice(0,campos.length,{dataset:{index:String(i),key:'valorRecebido'},value:valor});windowObj.bfDocTotais();campos.length=0}};
}

/* Lê a coluna Valor de cada linha da tabela do papel.
   moneyBR usa espaço fino entre R$ e o número, então normalizamos antes de
   comparar: o teste é sobre o conteúdo, não sobre o caractere de espaço. */
const limpa=t=>String(t).replace(/\u00a0/g,' ');
const colunas=html=>[...html.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><td style="text-align:right">([^<]*)<\/td><\/tr>/g)]
 .map(m=>({servico:limpa(m[1]),descricao:limpa(m[2]),valor:limpa(m[3])}));
const totalDo=html=>limpa((html.match(/<div class="total">Total: ([^<]+)<\/div>/)||[])[1]);

/* 1. Procedimento já pago: valor escrito, e depois Pago. */
{
 const t=bancada();
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s1');
 t.w.bfDocPago(0,true);
 t.recebido(0,'90,00');
 await t.w.bfDocSubmit(false);
 const doc=t.source.orcamentos[0];
 assert.equal(doc.items[0].valor,120,'o valor do item pago não pode mais ser apagado no salvamento');
 assert.equal(doc.items[0].pago,true);
 t.w.bfDocPrint('orc',doc.id,true);
 const [linha]=colunas(t.impresso);
 assert.equal(linha.valor,'R$ 90,00 · Pago','o papel deve trazer o recebido, não o preço de catálogo');
 assert.equal(totalDo(t.impresso),'R$ 0,00','item já pago não entra no que falta pagar');
}

/* 2. Procedimento não pago: só o valor, sem palavra nenhuma. */
{
 const t=bancada();
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s1');
 await t.w.bfDocSubmit(false);
 t.w.bfDocPrint('orc',t.source.orcamentos[0].id,true);
 const [linha]=colunas(t.impresso);
 assert.equal(linha.valor,'R$ 120,00','o que não foi pago não leva marca nenhuma');
 assert.equal(totalDo(t.impresso),'R$ 120,00');
}

/* 3. Pago sem valor digitado: só Pago, nunca "R$ 0,00 · Pago" no papel. */
{
 const t=bancada();
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocNome(0,'Procedimento livre');
 t.w.bfDocPago(0,true);
 await t.w.bfDocSubmit(false);
 t.w.bfDocPrint('orc',t.source.orcamentos[0].id,true);
 assert.equal(t.impresso,'','sem valor recebido o PDF não é emitido');
 assert.match(t.toast,/efetivamente recebido/);
}

/* 4. O plano de laserterapia é plano, não pacote, e diz as sessões. */
{
 const t=bancada();
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s2|p');
 await t.w.bfDocSubmit(false);
 const doc=t.source.orcamentos[0];
 assert.equal(doc.items[0].descricao,'Plano de 20 sessões de laserterapia.');
 assert.ok(!/[Pp]acote/.test(doc.items[0].descricao),'a palavra pacote não pode voltar à descrição');
 t.w.bfDocPrint('orc',doc.id,true);
 const [linha]=colunas(t.impresso);
 assert.equal(linha.descricao,'Plano de 20 sessões de laserterapia.');
 assert.equal(linha.valor,'R$ 3.320,00');
 assert.equal(totalDo(t.impresso),'R$ 3.320,00');
}

/* 5. Plano que não é de laserterapia continua dizendo plano, sem citar laser. */
{
 const t=bancada();
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s3|p');
 await t.w.bfDocSubmit(false);
 assert.equal(t.source.orcamentos[0].items[0].descricao,'Plano de 6 sessões.');
}

/* 6. O caso real da clínica: procedimento pago e o plano em aberto no mesmo
      orçamento. O Total tem que ser só o plano. */
{
 const t=bancada();
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s1');t.w.bfDocPago(0,true);t.recebido(0,'90,00');
 t.w.bfDocAdd();t.w.bfDocChooseService(1,'s2|p');
 await t.w.bfDocSubmit(false);
 const doc=t.source.orcamentos[0];
 t.w.bfDocPrint('orc',doc.id,true);
 const linhas=colunas(t.impresso);
 assert.equal(linhas.length,2);
 assert.equal(linhas[0].valor,'R$ 90,00 · Pago');
 assert.equal(linhas[1].valor,'R$ 3.320,00');
 assert.equal(linhas[1].descricao,'Plano de 20 sessões de laserterapia.');
 assert.equal(totalDo(t.impresso),'R$ 3.320,00','o Total é o que falta pagar');
}

/* 7. A tela não pode mais esconder o valor de quem está pago: é lá que a
      profissional digita quanto o paciente pagou. */
{
 const t=bancada();
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s1');
 t.w.bfDocPago(0,true);
 assert.ok(/Valor recebido no item \(R\$\)/.test(t.form.innerHTML),'o campo de valor tem que aparecer e dizer que é o valor já pago');
 assert.ok(!/bf-doc-v-wrap" style="display:none"/.test(t.form.innerHTML),'o campo de valor não pode ficar escondido quando pago');
 assert.ok(!/bf-doc-q-wrap" style="display:none"/.test(t.form.innerHTML),'a quantidade não pode ficar escondida quando pago');
 assert.ok(/Já pago neste item/.test(t.form.innerHTML));
}

/* 8. O papel que a clínica usa de verdade é o de podologia, gerado por
      bf-documentos-137.js, que substitui bfDocPrint. Ele tem que obedecer a
      mesma regra, senão os dois papéis divergem com o tempo. */
{
 const papel=fs.readFileSync(new URL('../bf-documentos-137.js',import.meta.url),'utf8');
 const t=bancada({segmento:'podologia'},papel);
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s1');t.w.bfDocPago(0,true);t.recebido(0,'90,00');
 t.w.bfDocAdd();t.w.bfDocChooseService(1,'s2|p');
 await t.w.bfDocSubmit(false);
 t.w.bfDocPrint('orc',t.source.orcamentos[0].id,true);
 assert.match(t.impresso,/ORÇAMENTO DE ATENDIMENTO PODOLÓGICO/,'é este o papel da clínica');
 const vals=[...t.impresso.matchAll(/<td class="val">([^<]*)/g)].map(m=>limpa(m[1]));
 assert.deepEqual(vals,['R$ 90,00 · Pago','R$ 3.320,00'],'o papel de podologia tem que mostrar o valor antes do Pago');
 assert.match(t.impresso,/Plano de 20 sessões de laserterapia\./);
 assert.match(limpa(t.impresso),/Total: R\$ 3\.320,00/);
 assert.ok(!/>Pago</.test(t.impresso),'não pode sobrar a palavra Pago sozinha quando há valor');
}

// Um rascunho legado com preço de catálogo não comprova recebimento, em nenhum papel.
for(const papel of ['',fs.readFileSync(new URL('../bf-documentos-137.js',import.meta.url),'utf8')]){
 const t=bancada(papel?{segmento:'podologia'}:{},papel);
 t.w.bfDocOpen('orc','pac1');
 t.w.bfDocChooseService(0,'s1');t.w.bfDocPago(0,true);
 assert.match(t.form.innerHTML,/data-key="valorRecebido"[^>]*value=""/);
 await t.w.bfDocSubmit(true);
 assert.equal(t.impresso,'');
 await t.w.bfDocSubmit(false);
 const doc=t.source.orcamentos[0];
 assert.equal(doc.items[0].valor,120);
 t.w.bfDocPrint('orc',doc.id,true);
 assert.equal(t.impresso,'');
 t.w.bfDocOpen('orc',null,doc.id);
 t.w.bfDocPago(0,false);
 await t.w.bfDocSubmit(false);
 t.w.bfDocPrint('orc',doc.id,true);
 assert.match(limpa(t.impresso),/Total: R\$ 120\.00|Total: R\$ 120,00/);
}
console.log('Orçamento: valor antes do Pago, nada no que não foi pago, plano de sessões e Total só do que falta.');
