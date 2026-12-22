/* BlackFlow 1.22.0 - Orçamentos e Receituário, geração de PDF pelo navegador.
 * Dados são mantidos no registro da clínica. Sem emissão de prescrição eletrônica regulamentada.
 * Modelos visuais são por clínica e gerados a partir de papel timbrado SEM dados.
 */
(function(){
'use strict';
const E=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const moneyBR=v=>(Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const safeList=()=>[...(Array.isArray(S.servicos)?S.servicos.filter(x=>x.ativo!==false).map(x=>({...x,origem:'servico'})):[]),...(Array.isArray(S.produtos)?S.produtos.filter(x=>x.ativo!==false).map(x=>({...x,origem:'produto'})):[])];
const findPatient=id=>(S.pacientes||[]).find(x=>x.id===id);
const address=p=>[p?.endereco,p?.numero,p?.complemento,p?.bairro,p?.cidade,p?.uf,p?.cep].filter(Boolean).join(', ');
const clinic=()=>String(S.config.clinica||'Clínica');
const docs=()=>{if(!Array.isArray(S.orcamentos))S.orcamentos=[];if(!Array.isArray(S.receitasDocs))S.receitasDocs=[];return S};
const draft={kind:'orc',pid:'',items:[{servicoId:'',nome:'',descricao:'',valor:0,quantidade:1,pacote:false}],meds:[{nome:'',tipo:'Industrializado',concentracao:'',forma:'',posologia:'',quantidade:'',orientacoes:''}],nome:'',cpf:'',endereco:'',tratamento:'',validade:'',nota:'',farmacia:''};
const getFields=()=>{const f=document.getElementById('bf-doc-form');if(!f)return;for(const k of ['nome','cpf','endereco','tratamento','validade','nota','farmacia']){const v=f.elements.namedItem(k);if(v)draft[k]=v.value}};
const patientFields=(p)=>{draft.pid=p?.id||'';draft.nome=p?.nome||'';draft.cpf=p?.cpf||'';draft.endereco=address(p);};
const itemID=x=>'bf-oi-'+x;
function selectPatientHTML(){return '<label>Paciente cadastrado<select id="bf-doc-patient" onchange="bfDocsSelectPatient(this.value)"><option value="">Preencher manualmente / selecionar</option>'+
 (S.pacientes||[]).filter(p=>p.status!=='Inativo').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt-BR')).map(p=>'<option value="'+E(p.id)+'"'+(draft.pid===p.id?' selected':'')+'>'+E(p.nome)+'</option>').join('')+'</select></label>'}
function commonFields(){return '<div class="bf-doc-grid">'+selectPatientHTML()+
 '<label>Nome completo<input name="nome" required maxlength="180" value="'+E(draft.nome)+'"></label>'+
 '<label>CPF (quando houver)<input name="cpf" inputmode="numeric" maxlength="18" value="'+E(draft.cpf)+'"></label>'+
 '<label class="full">Endereço<input name="endereco" maxlength="280" value="'+E(draft.endereco)+'"></label></div>'}
/* Pacote e avulso sao coisas diferentes, e o sistema nao escolhe por conta.

   No cadastro de servicos a clinica guarda tres campos: preco, que e o valor
   avulso de uma sessao; precoPacote, que e o valor fechado do pacote; e
   sessoesPacote, que e quantas sessoes o pacote tem.

   Quem tem os dois cadastrados vende dos dois jeitos, e por isso aparecem duas
   linhas na lista de escolha, uma do avulso e uma do pacote. Escolhendo o
   pacote, o orcamento leva o valor fechado, uma vez, com as sessoes escritas
   na descricao. Escolhendo o avulso, leva o valor da sessao e a quantidade que
   a profissional digitar.

   Misturar os dois foi o defeito medido em 24/11/2026: um pacote de dez
   sessoes cadastrado por R$ 600,00 saiu no orcamento por R$ 1.000,00, porque o
   sistema pegou as dez sessoes do pacote e multiplicou pelo preco avulso de
   R$ 100,00. A quantidade de um pacote e um, e o valor e o do pacote. */
function pacoteDoServico(s){
 const n=Math.max(0,Math.floor(Number(s&&s.sessoesPacote)||0));
 const tot=Math.max(0,Number(s&&s.precoPacote)||0);
 return n>1&&tot>0?{sessoes:n,total:tot}:null;
}
const avulsoDoServico=s=>Math.max(0,Number(s&&s.preco)||0);
const laserPlano=s=>/laserterapia/i.test(s?.nome||'')&&[10,20].includes(pacoteDoServico(s)?.sessoes);
/* Compara nome digitado com nome cadastrado sem acento, sem caixa e sem espaco
   sobrando. Serve so para achar o servico, nunca para calcular. */
const chaveNome=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
/* Lista de nomes cadastrados, para o campo de texto sugerir enquanto digita.
   A podologa relatou em 24/11/2026 que digitava o procedimento e o valor nao
   aparecia: ela preenchia o campo de nome, que e livre, sem passar pela lista
   de servicos, e o item ficava com valor zero sem nenhum aviso. */
const nomesDatalist=()=>'<datalist id="bf-doc-servnomes">'+safeList().map(s=>{
  const av=avulsoDoServico(s),pac=pacoteDoServico(s);
  const r=pac&&laserPlano(s)?moneyBR(pac.total)+' o plano':av>0?moneyBR(av):(pac?moneyBR(pac.total)+' o plano':'sem valor cadastrado');
  return '<option value="'+E(s.nome)+'">'+E(r)+'</option>';
 }).join('')+'</datalist>';
const svcOptions=sel=>{
 let h='<option value="">Selecionar serviço cadastrado</option>';
 safeList().forEach(s=>{
  const nome=(s.origem==='produto'?'Produto: ':'Serviço: ')+s.nome;
  const av=avulsoDoServico(s),pac=pacoteDoServico(s);
  if(!laserPlano(s)&&(av>0||!pac)){
   h+='<option value="'+E(s.id)+'"'+(String(sel)===String(s.id)?' selected':'')+'>'+
      E(nome+(pac?' (avulso)':'')+' — '+moneyBR(av)+(pac?' a sessão':''))+'</option>';
  }
  if(pac){
   h+='<option value="'+E(s.id)+'|p"'+(String(sel)===s.id+'|p'?' selected':'')+'>'+
      E('Pacote: '+s.nome+' — '+pac.sessoes+' sessões por '+moneyBR(pac.total))+'</option>';
  }
 });
 return h;
};
/* Quantas sessoes o NOME anuncia. Nao serve para calcular: serve para avisar a
   profissional, porque o nome e texto livre e o sistema nao tem como saber se o
   valor cadastrado e da sessao ou do plano inteiro. */
function sessoesNoNome(nome){
 const m=String(nome||'').match(/(\d{1,3})\s*(?:x\s*)?sess[õo]es?/i);
 const n=m?Number(m[1]):0;
 return n>1&&n<=999?n:0;
}
const bruto=x=>(Math.max(0,Number(x.valor)||0))*(Math.max(1,Number(x.quantidade)||1));
// O total a cobrar exclui itens quitados; o valor recebido é independente do catálogo.
const subtotal=x=>x.pago?0:bruto(x);
const valorPago=x=>x.pago&&Number.isFinite(Number(x.valorRecebido))?Math.max(0,Number(x.valorRecebido)):0;
const celulaValor=x=>x.pago?(valorPago(x)>0?moneyBR(valorPago(x))+' · Pago':'Informe o valor recebido'):moneyBR(subtotal(x));
const validarRecebidos=doc=>{
 if (!(doc?.items||[]).some(x=>x.pago&&valorPago(x)<=0))return true;
 toast('Informe o valor efetivamente recebido em cada item marcado como Pago antes de gerar o PDF.');return false;
};
window.bfDocValidarRecebidos=validarRecebidos;
window.bfDocSubtotal=subtotal;
/* O orcamento de podologia tem papel proprio, em bf-documentos-137.js, e usa
   esta mesma regra. Uma regra so, para os dois papeis nao divergirem. */
window.bfDocCelulaValor=celulaValor;
const totalOrc=()=>draft.items.reduce((a,x)=>a+subtotal(x),0);

/* Aviso quando o nome anuncia sessoes e o item nao e pacote cadastrado. O
   sistema nao adivinha: mostra a duvida e deixa a profissional decidir. */
function avisoSessoes(x){
 if(x.pacote||x.pago)return '';
 const n=sessoesNoNome(x.nome);if(!n)return '';
 const q=Math.max(1,Number(x.quantidade)||1);
 const sv=safeList().find(z=>String(z.id)===String(x.servicoId));
 if(pacoteDoServico(sv))return '<div class="bf-doc-aviso">Este valor é por sessão. Para usar o valor fechado, escolha a opção Pacote na lista Serviço.</div>';
 return '<div class="bf-doc-aviso">O nome fala de <b>'+n+' sessões</b> e este item está lançado como avulso, '+
  'com quantidade '+q+'. Se os '+moneyBR(x.valor)+' são o valor de cada sessão, coloque '+n+' na quantidade. '+
  'Se já são o valor fechado do plano, deixe a quantidade em 1. Para o sistema preencher isso sozinho, '+
  'cadastre o plano em Serviços, no campo de valor do pacote e número de sessões.</div>';
}
function avisoSemValor(x){
 return '<div class="bf-doc-aviso bf-doc-sem-valor" style="display:'+(x.pago||(Number(x.valor)||0)>0?'none':'block')+'">'+
  'Este item está <b>sem valor</b>. Se for intencional, confirme antes de emitir o PDF. Escolha o serviço na lista acima, '+
  'que o valor entra sozinho, ou digite o valor à mão.</div>';
}
function budgetRows(){return draft.items.map((x,i)=>'<div class="bf-doc-row'+(x.pacote?' bf-doc-row-pac':'')+'"><div class="bf-doc-grid">'+
 '<label>Serviço<select data-index="'+i+'" onchange="bfDocChooseService('+i+',this.value)">'+svcOptions(x.servicoId)+'</select></label>'+
 '<label>Nome do serviço / produto<input data-index="'+i+'" data-key="nome" list="bf-doc-servnomes" autocomplete="off" value="'+E(x.nome)+'" oninput="bfDocNome('+i+',this.value)" onchange="bfDocNome('+i+',this.value)" required></label>'+
 '<label class="full">Descrição<textarea data-index="'+i+'" data-key="descricao" rows="2">'+E(x.descricao)+'</textarea></label>'+
 '<label class="full" style="display:flex;align-items:center;gap:8px"><input style="width:auto;min-height:0" type="checkbox" '+(x.pago?'checked':'')+' onchange="bfDocPago('+i+',this.checked)">Pago</label>'+
 '<label class="bf-doc-q-wrap"><span class="bf-doc-q-label">'+(x.pacote?'Quantidade de planos':'Quantidade')+'</span><input data-index="'+i+'" data-key="quantidade" type="number" min="1" max="999" step="1" value="'+E(x.quantidade)+'" '+(x.pacote?'readonly':'')+' oninput="bfDocTotais()"></label>'+
 '<label class="bf-doc-v-wrap"><span class="bf-doc-v-label">'+(x.pacote?'Valor fechado do plano (R$)':'Valor unitário (R$)')+'</span><input data-index="'+i+'" data-key="valor" type="text" inputmode="decimal" data-mask="dinheiro" value="'+E(x.valor===''?'':(Number(x.valor)||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}))+'" '+(x.pacote?'readonly':'')+' oninput="bfDocValor('+i+')"></label>'+
 (x.pago?'<label>Valor recebido no item (R$)<input data-index="'+i+'" data-key="valorRecebido" type="text" inputmode="decimal" data-mask="dinheiro" value="'+E(valorPago(x)>0?valorPago(x).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'')+'" oninput="bfDocTotais()" placeholder="Informe o total efetivamente pago"></label>':'')+
 '</div><div class="bf-doc-selo" '+(x.pacote?'':'hidden')+'>Plano fechado</div><div class="bf-doc-pacote-aviso bf-doc-aviso" '+(x.conferePacote?'':'hidden')+'>Escolha na lista se este item é plano ou avulso. O preço anterior não será reaproveitado.</div>'+avisoSemValor(x)+avisoSessoes(x)+
 '<div class="bf-doc-sub"><span>'+(x.pago?'Já pago neste item':'Total deste item')+'</span><b id="bf-doc-sub-'+i+'">'+celulaValor(x)+'</b></div>'+
 '<button class="btn ghost sm" type="button" onclick="bfDocRemove('+i+')" '+(draft.items.length===1?'disabled':'')+'>Remover item</button></div>').join('')}
function medRows(){return draft.meds.map((x,i)=>'<div class="bf-doc-row"><div class="bf-doc-grid">'+
 '<label>Categoria<select data-med="'+i+'" data-key="tipo"><option'+(x.tipo==='Industrializado'?' selected':'')+'>Industrializado</option><option'+(x.tipo==='Manipulado'?' selected':'')+'>Manipulado</option></select></label>'+
 '<label>Medicamento / fórmula<input data-med="'+i+'" data-key="nome" value="'+E(x.nome)+'" required></label>'+
 '<label>Concentração / composição<input data-med="'+i+'" data-key="concentracao" value="'+E(x.concentracao)+'"></label>'+
 '<label>Forma farmacêutica<input data-med="'+i+'" data-key="forma" value="'+E(x.forma)+'"></label>'+
 '<label>Quantidade<input data-med="'+i+'" data-key="quantidade" value="'+E(x.quantidade)+'"></label>'+
 '<label class="full">Posologia prescrita pelo profissional habilitado<textarea rows="2" data-med="'+i+'" data-key="posologia">'+E(x.posologia)+'</textarea></label>'+
 '<label class="full">Orientações complementares<textarea rows="2" data-med="'+i+'" data-key="orientacoes">'+E(x.orientacoes)+'</textarea></label></div>'+
 '<button class="btn ghost sm" type="button" onclick="bfDocRemove('+i+')" '+(draft.meds.length===1?'disabled':'')+'>Remover item</button></div>').join('')}
function collectionHTML(){return draft.kind==='orc'?
 nomesDatalist()+'<div class="bf-doc-grid"><label>Tratamento / objetivo<input name="tratamento" value="'+E(draft.tratamento)+'"></label><label>Validade da proposta<input type="date" name="validade" value="'+E(draft.validade)+'"></label></div><div id="bf-doc-rows">'+budgetRows()+'</div>'+
 '<button class="btn ghost" type="button" onclick="bfDocAdd()">+ Adicionar outro serviço ou produto</button>'+
 '<div class="bf-doc-total"><span>Total do orçamento</span><b id="bf-doc-total">'+moneyBR(totalOrc())+'</b></div>'+
 '<label class="bf-doc-note">Condições e observações<textarea name="nota" rows="2">'+E(draft.nota)+'</textarea></label>':
 '<p class="bf-doc-warning"><b>Atenção:</b> o documento é apenas rascunho. Medicamentos e posologia devem ser definidos e revisados por profissional legalmente habilitado. Receitas controladas exigem procedimentos específicos.</p>'+
 '<div id="bf-doc-rows">'+medRows()+'</div><button class="btn ghost" type="button" onclick="bfDocAdd()">+ Adicionar medicamento ou fórmula</button>'+
 '<div class="bf-doc-grid"><label>Farmácia de preferência (opcional)<input name="farmacia" value="'+E(draft.farmacia)+'" placeholder="Livre escolha do paciente"></label><label>Data de emissão<input type="date" value="'+new Date().toISOString().slice(0,10)+'" disabled></label></div>'+
 '<label class="bf-doc-note">Orientações gerais<textarea name="nota" rows="2">'+E(draft.nota)+'</textarea></label>';}
function syncRows(){const form=document.getElementById('bf-doc-form');if(!form)return;getFields();
 if(draft.kind==='orc'){form.querySelectorAll('[data-index][data-key]').forEach(e=>{const x=draft.items[Number(e.dataset.index)];if(x)x[e.dataset.key]=['valor','valorRecebido'].includes(e.dataset.key)&&String(e.value).includes(',')?String(e.value).replace(/\./g,'').replace(',','.'):e.value})}
 else {form.querySelectorAll('[data-med][data-key]').forEach(e=>{const x=draft.meds[Number(e.dataset.med)];if(x)x[e.dataset.key]=e.value})}
}
function renderForm(){const f=document.getElementById('bf-doc-form');if(!f)return;f.innerHTML=commonFields()+collectionHTML()+
 '<div class="bf-doc-actions"><button class="btn ghost" type="button" onclick="closeModal()">Cancelar</button>'+
 '<button class="btn ghost" type="button" onclick="bfDocSubmit(false)">Salvar rascunho</button>'+
 '<button class="btn" type="button" onclick="bfDocSubmit(true)">Salvar e gerar PDF</button></div>'}
window.bfDocPago=function(i,flag){
 syncRows();const x=draft.items[i];if(!x)return;
 x.pago=!!flag;
 // O editor conserva quantidade e preço caso a profissional desmarque Pago.
 if(!x.pago)delete x.valorRecebido;
 if(!x.pago&&x.pacote&&Number(x.valor)<=0){
  const ref=safeList().find(z=>String(z.id)===String(x.servicoId||'').replace(/\|p$/,''));
  x.valor=pacoteDoServico(ref)?.total||0;x.quantidade=1;
 }else if(!x.pago&&!x.pacote&&!x.valorManual&&Number(x.valor)<=0&&x.servicoId){
  x.valor=avulsoDoServico(safeList().find(z=>String(z.id)===String(x.servicoId)));
 }
 renderForm()
};
window.bfDocChooseService=function(i,valor){syncRows();let x=draft.items[i];if(!x)return;
 const v=String(valor||''),ehPacote=v.endsWith('|p'),id=ehPacote?v.slice(0,-2):v;
 const s=safeList().find(z=>String(z.id)===id);
 if(v!==String(x.servicoId||'')){delete x.valorRecebido;x.pago=false;}
 x.servicoId=v;x.pacote=ehPacote;x.valorManual=false;x.conferePacote=false;x.nome=s?.nome||x.nome;
 const pac=pacoteDoServico(s);
 if(ehPacote&&pac){
  /* Pacote: uma linha, valor fechado, sessoes na descricao. */
  x.valor=pac.total;x.quantidade=1;
  const base=String(s?.descricao||'').trim();
  const diz=laserPlano(s)?'Plano de '+pac.sessoes+' sessões de laserterapia.':'Plano de '+pac.sessoes+' sessões.';
  x.descricao=base&&!sessoesNoNome(base)?diz+' '+base:diz;
 }else{
  x.valor=avulsoDoServico(s);x.quantidade=1;
  x.descricao=String(s?.descricao||'').trim();
 }
 renderForm()};

/* Recalcula sem redesenhar o formulario, para o campo nao perder o foco
   enquanto a pessoa digita. */
/* A pessoa digitou o nome do procedimento. Se o nome for de servico cadastrado
   e ela ainda nao tiver digitado valor a mao, o valor entra sozinho. Nao
   redesenha o formulario, so atualiza os campos, senao o cursor some do meio
   da palavra enquanto ela digita. */
window.bfDocNome=function(i,txt){
 syncRows();const x=draft.items[i];if(!x)return;
 x.nome=txt;const k=chaveNome(txt),vinculo=String(x.servicoId||'');
 const fonte=safeList().find(z=>String(z.id)===vinculo.replace(/\|p$/,''));
 if(fonte&&chaveNome(fonte.nome)===k)return;
 if(x.pago){delete x.valorRecebido;const campoPago=document.querySelector('[data-index="'+i+'"][data-key="valorRecebido"]');if(campoPago)campoPago.value='';}
 const haviaPacote=!!x.pacote;
 const algumPacote=safeList().filter(z=>chaveNome(z.nome)===k&&pacoteDoServico(z));
 if(haviaPacote||vinculo){
  x.servicoId='';x.pacote=false;x.conferePacote=haviaPacote||!!x.conferePacote;
  if(!x.valorManual)x.valor=0;
  if(haviaPacote)x.descricao='';
 }
 if(algumPacote.length&&algumPacote.every(z=>avulsoDoServico(z)<=0))x.conferePacote=true;
 const matches=safeList().filter(z=>chaveNome(z.nome)===k);
 const s=matches.length===1?matches[0]:null;
 if(s&&laserPlano(s)&&!x.pago){x.conferePacote=true;x.valor=0}
 if(s&&!x.pago&&!x.conferePacote&&!x.valorManual&&avulsoDoServico(s)>0){
  x.valor=avulsoDoServico(s);x.servicoId=String(s.id);
 }
 const sel=document.querySelector('select[data-index="'+i+'"]');
 const campo=(key)=>document.querySelector('[data-index="'+i+'"][data-key="'+key+'"]');
 const cv=campo('valor'),d=campo('descricao'),q=campo('quantidade');
 if(sel)sel.value=x.servicoId||'';
 if(cv&&!x.valorManual)cv.value=Number(x.valor||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 if(d&&haviaPacote)d.value='';
 if(d&&!d.value&&s&&pacoteDoServico(s)&&!x.conferePacote)d.value='Preço unitário por sessão. Para o plano fechado, escolha Pacote na lista Serviço.';
 if(q&&haviaPacote){q.value=1;q.readOnly=false}
 if(cv&&haviaPacote)cv.readOnly=false;
 const dom=cv?.closest?.('.bf-doc-row');
 if(dom&&haviaPacote){
  dom.classList.remove('bf-doc-row-pac');
  dom.querySelector('.bf-doc-q-label').textContent='Quantidade';
  dom.querySelector('.bf-doc-v-label').textContent='Valor unitário (R$)';
  dom.querySelector('.bf-doc-selo').hidden=true;
 }
 if(dom)dom.querySelector('.bf-doc-pacote-aviso').hidden=!x.conferePacote;
 bfDocTotais();
};
/* Valor digitado a mao manda em tudo: o sistema nao sobrescreve depois. */
window.bfDocValor=function(i){
 const x=draft.items[i];if(x)x.valorManual=true;
 bfDocTotais();
};
window.bfDocTotais=function(){
 syncRows();
 draft.items.forEach((x,i)=>{const e=document.getElementById('bf-doc-sub-'+i);if(e)e.textContent=celulaValor(x)});
 const t=document.getElementById('bf-doc-total');if(t)t.textContent=moneyBR(totalOrc());
 const rows=document.querySelectorAll('#bf-doc-rows .bf-doc-row');
 draft.items.forEach((x,i)=>{const r=rows[i];if(!r)return;const av=r.querySelector('.bf-doc-sem-valor');
  if(av)av.style.display=x.pago||(Number(x.valor)||0)>0?'none':'block'});
};
window.bfDocAdd=function(){syncRows();if(draft.kind==='orc')draft.items.push({servicoId:'',nome:'',descricao:'',valor:0,quantidade:1,pacote:false});
 else draft.meds.push({nome:'',tipo:'Industrializado',concentracao:'',forma:'',posologia:'',quantidade:'',orientacoes:''});
 renderForm()};
window.bfDocRemove=function(i){syncRows();const list=draft.kind==='orc'?draft.items:draft.meds;if(list.length<=1)return;list.splice(i,1);renderForm()};
window.bfDocsSelectPatient=function(id){syncRows();patientFields(findPatient(id));renderForm()};
const rxNegado=()=>toast('Sem autorização profissional para preparar este rascunho de receituário.');
async function rxPermitido(){
 try{return typeof window.bfReceituarioPodeRascunhoMedicamentos==='function'&&await window.bfReceituarioPodeRascunhoMedicamentos()===true}
 catch(_){return false;}
}
let formVersion=0,openVersion=0,enviandoRx=false;
window.bfDocOpen=function(kind,pid,id){
 const request=++openVersion;
 if(kind!=='receita')return abrirDocumento(kind,pid,id);
 if(S.config.segmento==='podologia'&&typeof go==='function'){
   go('receituario',pid);return;
 }
 return rxPermitido().then(ok=>{
   if(request!==openVersion)return;
   if(!ok)return rxNegado();
   return abrirDocumento(kind,pid,id);
 });
};
function abrirDocumento(kind,pid,id){
 if(kind==='receita'&&!window.confirm('O receituário gera um rascunho. Confirma que será revisado e assinado por profissional habilitado antes de utilizar?'))return;
 formVersion++;draft.kind=kind==='receita'?'receita':'orc';draft.items=[{servicoId:'',nome:'',descricao:'',valor:0,quantidade:1,pacote:false}];
 draft.meds=[{nome:'',tipo:'Industrializado',concentracao:'',forma:'',posologia:'',quantidade:'',orientacoes:''}];
 draft.tratamento='';draft.validade='';draft.nota='';draft.farmacia=S.config.bfFarmacia||'';
 patientFields(findPatient(pid));draft.editId='';
 const old=(kind==='receita'?docs().receitasDocs:docs().orcamentos).find(x=>x.id===id);
 if(old){Object.assign(draft,JSON.parse(JSON.stringify(old)));draft.editId=old.id}
 openModal('<h3>'+(draft.kind==='orc'?'Orçamento de serviços e produtos':'Receituário — rascunho')+'</h3>'+
 '<p class="sub">Selecione o paciente para preencher automaticamente nome, CPF e endereço; revise antes de imprimir.</p>'+
 '<form id="bf-doc-form" onsubmit="return false"></form>',true);
 renderForm()
}
const patientName=p=>p?.nome||'';
function records(kind){const L=kind==='orc'?docs().orcamentos:docs().receitasDocs;return L.slice().sort((a,b)=>String(b.criado).localeCompare(String(a.criado)))}
window.bfDocsView=function(kind){
 const isRx=kind==='receita',title=isRx?'Receituário':'Orçamentos';
 if(isRx)return '<div class="page"><h1>Receituário</h1><p>Aguarde a verificação da autorização profissional.</p></div>';
 const L=records('orc');
 return '<div class="page" style="max-width:1080px"><div class="phead"><div><h1>'+title+'</h1><p class="sub">Documentos por paciente, com modelo visual da clínica e saída PDF.</p></div>'+
 '<button class="btn" onclick="bfDocOpen(\''+(isRx?'receita':'orc')+'\')">+ '+(isRx?'Nova receita / orientação':'Novo orçamento')+'</button></div>'+
 (isRx?'<div class="note warn">Somente profissional habilitado pode prescrever medicamentos dentro dos limites legais de sua profissão. Este módulo não emite receita controlada e não fornece assinatura digital qualificada.</div>':'')+
 '<div class="card"><h2>Documentos salvos</h2>'+(L.length?'<div class="tw"><table class="tbl"><thead><tr><th>Data</th><th>Paciente</th><th>Tipo</th><th>Ação</th></tr></thead><tbody>'+
 L.map(x=>'<tr><td>'+E(String(x.criado||'').slice(0,10))+'</td><td>'+E(x.nome)+'</td><td>'+E(isRx?'Rascunho de receituário':'Orçamento')+'</td><td>'+
 '<button class="btn ghost sm" onclick="bfDocOpen(\''+(isRx?'receita':'orc')+'\',null,\''+E(x.id)+'\')">Editar</button> '+
 '<button class="btn sm" onclick="bfDocPrint(\''+(isRx?'receita':'orc')+'\',\''+E(x.id)+'\')">PDF</button></td></tr>').join('')+
 '</tbody></table></div>':'<p class="sub">Nenhum documento ainda. Clique em Novo para começar.</p>')+'</div></div>'
};
function docValid(){if(!draft.nome?.trim()){toast('Informe o nome do paciente.');return false}
 if(draft.cpf?.trim()&&!/^[0-9.\-\s]{11,18}$/.test(draft.cpf)){toast('Confira o formato do CPF.');return false}
 if(draft.kind==='orc'){
  const planos=draft.items.filter(x=>!x.pago&&safeList().some(t=>laserPlano(t)&&(
   String(t.id)===String(x.servicoId||'').replace(/\|p$/,'')||chaveNome(t.nome)===chaveNome(x.nome)
  )));
  if(planos.some(x=>!x.pacote)||planos.length>1){
   toast('Escolha um único plano fechado de laserterapia de 10 ou 20 sessões por orçamento.');return false;
  }
 }
 if(draft.kind==='orc'&&draft.items.some(x=>!x.pago&&x.conferePacote)){toast('Escolha plano ou avulso na lista para confirmar o valor.');return false}
 if(draft.kind==='orc'&&draft.items.some(x=>{
  if(!x.pacote||x.pago)return false;
  const ref=safeList().find(z=>String(z.id)===String(x.servicoId||'').replace(/\|p$/,''));
  const pacote=pacoteDoServico(ref);
  return !pacote||Number(x.valor)!==pacote.total;
 })){toast('O valor fechado deve ser o valor cadastrado. Selecione o plano novamente.');return false}
 if(draft.kind==='orc'&&draft.items.some(x=>x.pacote&&Number(x.quantidade)!==1)){toast('Cada linha de pacote deve ter quantidade 1.');return false}
 if(draft.kind==='orc'&&draft.items.some(x=>!String(x.nome).trim()||Number(x.valor)<0||!Number.isFinite(Number(x.valor))||!Number.isInteger(Number(x.quantidade))||Number(x.quantidade)<1)){toast('Preencha todos os serviços, quantidades e valores válidos.');return false}
 if(draft.kind==='receita'&&draft.meds.some(x=>!String(x.nome).trim())){toast('Informe o nome de cada medicamento ou fórmula.');return false}
 return true}
window.bfDocSubmit=function(print){
 if(draft.kind!=='receita')return gravarDocumento(print);
 const form=document.getElementById('bf-doc-form'),version=formVersion;
 if(!form||enviandoRx)return;
 enviandoRx=true;
 return rxPermitido().then(ok=>{
   if(form!==document.getElementById('bf-doc-form')||version!==formVersion||draft.kind!=='receita')return;
   if(!ok)return rxNegado();
   return gravarDocumento(print);
 }).finally(()=>{enviandoRx=false;});
};
window.bfDocConfirmarSemValor=function(doc){
 return !(doc?.items||[]).some(x=>!x.pago&&Number(x.valor)<=0)||
   window.confirm('Há item sem valor neste orçamento. Confirme somente se o valor zero for intencional.');
};
function gravarDocumento(print){syncRows();if(!docValid())return;
 if(print&&draft.kind==='orc'&&(!validarRecebidos(draft)||!window.bfDocConfirmarSemValor(draft)))return;
 docs();const isRx=draft.kind==='receita',L=isRx?S.receitasDocs:S.orcamentos;
 const row={id:draft.editId||uid(),tipo:draft.kind,pid:draft.pid,nome:draft.nome,cpf:draft.cpf,endereco:draft.endereco,tratamento:draft.tratamento,validade:draft.validade,nota:draft.nota,farmacia:draft.farmacia,
 items:JSON.parse(JSON.stringify(draft.items)),meds:JSON.parse(JSON.stringify(draft.meds)),criado: new Date().toISOString().slice(0,10),status:'rascunho'};
 const ix=L.findIndex(x=>x.id===row.id);if(ix>=0)L[ix]=row;else L.push(row);
 save();closeModal();render();toast('Documento salvo como rascunho.');
 if(print){if(isRx)imprimirDocumento(row.tipo,row.id);else window.bfDocPrint(row.tipo,row.id,true)}
}
const imageBg=()=>S.config?.bfModeloFundo||'';
const stylesheet='<style>html,body{margin:0;font-family:Arial,sans-serif;color:#21394f}*{box-sizing:border-box}@page{size:A4;margin:0} .paper{width:210mm;min-height:297mm;padding:29mm 18mm 23mm;background:#fff;position:relative;page-break-after:always}.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;z-index:0}.inner{position:relative;z-index:1}h1{font-size:18pt;color:#236ba7;margin:3mm 0 14mm;text-align:center}h2{font-size:12pt;color:#216ea7}.logo{font-size:23pt;color:#2879bb;font-weight:bold;text-align:center}.sub{color:#52718b;text-align:center;font-size:10pt;margin:3mm 0 9mm}.details{margin:8mm 0;line-height:1.65;font-size:10pt}table{border-collapse:collapse;width:100%;table-layout:fixed}th{background:#397ab9;color:white;font-size:10pt;padding:9px}td{padding:10px;border:1px solid #d8e2e9;vertical-align:top;word-wrap:break-word;font-size:9pt}tr:nth-child(even){background:#f3f7fc}.total{text-align:right;font-size:14pt;font-weight:bold;margin-top:8mm;color:#244b8c}.notes{font-size:9pt;margin-top:9mm;line-height:1.5}.signature{border-top:1px solid #445872;margin:34mm auto 0;padding-top:2mm;width:80%;text-align:center;font-size:9pt}.banner{border:1px solid #c78f49;background:#fff5de;padding:9px;margin:10mm 0}.bottom{position:absolute;bottom:13mm;left:18mm;right:18mm;text-align:center;color:#387bb7;font-size:9pt;border-top:1px solid #397ab9;padding-top:7px;z-index:2}@media screen{body{background:#e7e7ef;padding:15px}.paper{box-shadow:0 3px 20px #0002;margin:0 auto}}@media print{body{background:white;padding:0}.paper{margin:0;box-shadow:none} .bg{print-color-adjust:exact;-webkit-print-color-adjust:exact}th{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style>';
function rowOutput(d,rx){const r=rx?d.meds:d.items;return r.map(x=>rx?'<tr><td>'+E(x.tipo)+'</td><td>'+E(x.nome)+'<br>'+E([x.concentracao,x.forma].filter(Boolean).join(' · '))+'</td><td>'+E(x.quantidade)+'</td></tr>':
 '<tr><td>'+E(x.nome)+'</td><td>'+E(x.descricao)+'</td><td style="text-align:right">'+E(celulaValor(x))+'</td></tr>').join('')}
window.bfDocPrint=function(kind,id,confirmado){
 if(kind!=='receita'){
  const d=docs().orcamentos.find(x=>x.id===id);
  if(d&&validarRecebidos(d)&&(confirmado===true||window.bfDocConfirmarSemValor(d)))return imprimirDocumento(kind,id);
  return;
 }
 return rxPermitido().then(ok=>ok?imprimirDocumento(kind,id):rxNegado());
};
function imprimirDocumento(kind,id,janela){
 const d=(kind==='receita'?docs().receitasDocs:docs().orcamentos).find(x=>x.id===id);if(!d){janela?.close();return;}
 if(d.pid&&window.bfAuditarDocumentoPaciente&&!janela){
  const w=window.open('','_blank');if(!w){toast('Permita pop-ups para imprimir ou salvar em PDF.');return;}
  return window.bfAuditarDocumentoPaciente(d.pid).then(ok=>ok?imprimirDocumento(kind,id,w):w.close(),()=>w.close());
 }
 const rx=kind==='receita',bg=imageBg(),logo= S.config.logo||'';
 const head=bg?'<img class="bg" src="'+bg+'" alt="">':('<div class="logo">'+E(clinic())+'</div><div class="sub">'+E(S.config.telefone||S.config.celular||'')+'</div>');
 const body='<div class="paper">'+head+'<div class="inner"><h1>'+(rx?'RECEITUÁRIO — RASCUNHO':'ORÇAMENTO DE ATENDIMENTO')+'</h1>'+
 '<div class="details"><b>Paciente:</b> '+E(d.nome)+'<br><b>CPF:</b> '+E(d.cpf||'Não informado')+
 '<br><b>Endereço:</b> '+E(d.endereco||'Não informado')+
 (rx?'':'<br><b>Tratamento / objetivo:</b> '+E(d.tratamento||'—'))+
 '<br><b>Data:</b> '+E(d.criado)+'</div>'+
 '<table><thead><tr>'+(rx?'<th>Categoria</th><th>Medicamento / fórmula</th><th>Quantidade</th>':'<th>Serviço / produto</th><th>Descrição</th><th>Valor</th>')+'</tr></thead><tbody>'+rowOutput(d,rx)+'</tbody></table>'+
 (rx?'<div class="notes">'+d.meds.map(m=>'<p><b>'+E(m.nome)+':</b> '+E(m.posologia||'Posologia não informada')+' '+E(m.orientacoes||'')+'</p>').join('')+'</div>'+
 '<div class="notes"><b>Farmácia de preferência (opcional):</b> '+E(d.farmacia||'Não indicada')+'<br><small>O paciente tem liberdade de escolha da farmácia.</small></div>'+
 '<div class="banner">RASCUNHO — SEM VALIDADE COMO PRESCRIÇÃO ATÉ REVISÃO E ASSINATURA DE PROFISSIONAL HABILITADO. NÃO É RECEITA CONTROLADA.</div>':
 '<div class="total">Total: '+moneyBR(d.items.reduce((t,x)=>t+subtotal(x),0))+'</div>'+
 '<div class="notes">Validade da proposta: '+E(d.validade||'A combinar')+'</div>')+
 '<div class="notes">'+E(d.nota||'')+'</div>'+
 (rx?'<div class="signature">Nome, conselho profissional, número do registro e assinatura do profissional habilitado</div>':'')+
 '</div><div class="bottom">'+E(clinic())+'</div></div>';
 const w=janela||window.open('','_blank');if(!w){toast('Permita pop-ups para imprimir ou salvar em PDF.');return}
 w.document.open();w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>'+E(rx?'Receituário - Rascunho':'Orçamento')+'</title>'+stylesheet+'</head><body>'+body+'<script>window.onload=function(){setTimeout(function(){window.print()},500)}<\/script></body></html>');w.document.close()
};
window.bfDocsConfig=function(){return '<div class="card"><h2>Modelo de orçamento e receituário</h2>'+
 '<p class="sub">Envie seu <b>papel timbrado em branco</b> (PNG, JPG ou PDF, primeira página). O sistema converte e guarda uma imagem de fundo para os documentos da clínica. Não envie PDF com nome de paciente, tratamento ou valores. O modelo fica salvo nas configurações da clínica.</p>'+
 '<div class="bf-doc-config-actions"><label class="btn ghost" style="cursor:pointer">Enviar papel timbrado<input type="file" accept="application/pdf,image/png,image/jpeg" style="display:none" onchange="bfDocUpload(this)"></label>'+
 '<button class="btn ghost" onclick="S.config.bfModeloFundo=null;save();render()">Remover modelo</button></div>'+
 (imageBg()?'<img alt="Prévia do papel timbrado" src="'+imageBg()+'" style="margin:12px 0;max-width:260px;max-height:370px;border:1px solid #ddd">':'<p class="sub">Sem modelo carregado: será utilizada a identidade do logotipo e das cores da clínica.</p>')+
 '<div class="bf-doc-grid"><label>Farmácia de preferência para documentos (opcional)<input id="bf-farmacia-cfg" value="'+E(S.config.bfFarmacia||'')+'" placeholder="Ex.: Farmácia indicada pelo profissional" onchange="S.config.bfFarmacia=this.value;save()"></label></div>'+
 '<p class="sub">Modelo de demonstração baseado na estrutura enviada: <a href="/download/Modelo_Orcamento_HappyFEET_em_branco.html" target="_blank" rel="noopener">baixar modelo em branco HappyFEET</a>.</p></div>'};
window.bfDocUpload=async function(input){const file=input.files?.[0];if(!file)return;input.value='';
 if(file.size>3*1024*1024){toast('Arquivo muito grande. Limite: 3 MB.');return}
 try{
 let im;
 if(file.type==='application/pdf'){
  if(!window.pdfjsLib){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=resolve;s.onerror=reject;document.head.appendChild(s)})}
  const doc=await window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
  const page=await doc.getPage(1),viewport=page.getViewport({scale:1.5});
  const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;im=canvas;
 }else{const url=URL.createObjectURL(file);const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url});im=image;URL.revokeObjectURL(url)}
 const c=document.createElement('canvas'),scale=Math.min(1,1180/im.width,1680/im.height);
 c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);
 const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);
 const base=c.toDataURL('image/jpeg',.72);
 if(base.length>900000){toast('Modelo ainda muito grande. Envie arquivo mais leve.');return}
 S.config.bfModeloFundo=base;save();render();toast('Papel timbrado carregado para orçamento e receituário. Confira se está em branco.')
 }catch(e){console.warn(e);toast('Não foi possível ler o modelo. Use PDF simples, PNG ou JPG em branco.')}
};
const css='<style>.bf-doc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.bf-doc-grid label,.bf-doc-note{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut);min-width:0}.bf-doc-grid .full{grid-column:1/-1}.bf-doc-grid input,.bf-doc-grid select,.bf-doc-grid textarea,.bf-doc-note textarea{width:100%;background:#fff;border:1px solid var(--line);border-radius:7px;color:var(--ink);padding:9px;font:inherit}.bf-doc-row{border:1px solid var(--line);border-radius:12px;margin:12px 0;padding:12px}.bf-doc-row-pac{border-color:#5a4cfb;box-shadow:inset 3px 0 0 #5a4cfb}.bf-doc-selo{display:inline-block;margin-top:10px;padding:3px 9px;border-radius:999px;background:#5a4cfb;color:#fff;font-size:11px;font-weight:700;letter-spacing:.3px}.bf-doc-aviso{margin-top:10px;padding:10px 12px;border:1px solid #c68b35;background:#fff5dd;border-radius:10px;font-size:12px;line-height:1.5}.bf-doc-row .btn{margin-top:8px}.bf-doc-actions,.bf-doc-config-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:16px}.bf-doc-note{margin-top:12px}.bf-doc-warning{padding:12px;border:1px solid #c68b35;background:#fff5dd;border-radius:10px;font-size:12px}.bf-doc-sub{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:10px;padding-top:9px;border-top:1px dashed var(--line);font-size:12px;color:var(--mut)}.bf-doc-sub b{font-size:15px;color:var(--ink);font-variant-numeric:tabular-nums}.bf-doc-total{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--acc-soft,#eef0ff);font-size:13px;font-weight:600;color:var(--mut)}.bf-doc-total b{font-size:20px;color:var(--acc,#5a4cfb);font-variant-numeric:tabular-nums}@media(max-width:650px){.bf-doc-grid{grid-template-columns:1fr}.bf-doc-grid .full{grid-column:auto}/* Botao de rotulo longo em meia largura quebrava em duas linhas e ficava mais alto que o vizinho. No celular cada um ocupa a linha inteira. */.bf-doc-actions .btn,.bf-doc-row .btn,.bf-doc-actions+.btn{flex:1 1 100%;width:100%;white-space:normal;justify-content:center;min-height:44px}.bf-doc-grid input,.bf-doc-grid select,.bf-doc-grid textarea,.bf-doc-note textarea{font-size:16px;min-height:46px;padding:11px 12px;border-radius:10px}.bf-doc-grid textarea,.bf-doc-note textarea{min-height:92px}.bf-doc-grid label,.bf-doc-note{font-size:12.5px;font-weight:600}.bf-doc-row{padding:12px 11px;border-radius:14px}.bf-doc-total b{font-size:22px}}</style>';
document.head.insertAdjacentHTML('beforeend',css);
})();