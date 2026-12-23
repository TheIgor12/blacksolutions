/* BlackFlow Fiscal 1.18.0: configuração, rascunhos, validação e conciliação.
   Emissão NFS-e Nacional requer certificado, XML assinado, mTLS, homologação e integração ativa. */
(function(){
"use strict";
if(typeof render!=='function'||typeof NV==='undefined')return;
const html=s=>esc(String(s??''));
const val=id=>document.getElementById(id)?.value?.trim()||'';
const opt=(id,values,selected)=>'<select id="'+id+'" class="inp" style="min-width:0;max-width:100%;width:100%">'+
 values.map(([v,n])=>'<option value="'+html(v)+'"'+(String(selected??'')===String(v)?' selected':'')+'>'+html(n)+'</option>').join('')+'</select>';
const field=(id,label,value="",type="text")=>'<label class="bf-fiscal-field" style="display:block;min-width:0;flex:1 1 185px"><small>'+html(label)+'</small><input class="inp" style="width:100%" id="'+id+'" value="'+html(value)+'" type="'+type+'"></label>';
const txt=(id,label,value="")=>'<label style="display:block"><small>'+html(label)+'</small><textarea class="inp" id="'+id+'" style="width:100%;min-height:65px">'+html(value)+'</textarea></label>';
const row=s=>'<div class="bf-fiscal-row" style="display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin-bottom:10px">'+s+'</div>';
const card=(title,body)=>'<div class="card bf-fiscal-card" style="margin-bottom:16px"><h2 style="margin:0 0 13px;font-size:17px">'+html(title)+'</h2>'+body+'</div>';
const bt=(label,fn,kind="btn sm")=>'<button class="'+kind+'" onclick="'+fn+'">'+html(label)+'</button>';
const table=(headers,rows)=>'<div class="bf-fiscal-tablewrap" style="max-width:100%;overflow-x:auto"><table class="tbl"><thead><tr>'+headers.map(x=>'<th>'+html(x)+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(x=>'<tr>'+x.map(y=>'<td>'+y+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const notify=e=>toast('Operação não concluída: '+String(e?.message||e).slice(0,150));
function bfFiscalDocumentoValido(documento){
 const v=String(documento||'').replace(/\D/g,'');
 if(v.length===11){
  if(/^(\d)\1{10}$/.test(v))return false;
  const dv=n=>{let sum=0;for(let i=0;i<n;i++)sum+=Number(v[i])*(n+1-i);const r=(sum*10)%11;return r===10?0:r};
  return dv(9)===Number(v[9])&&dv(10)===Number(v[10]);
 }
 if(v.length===14){
  if(/^(\d)\1{13}$/.test(v))return false;
  const dv=n=>{let sum=0,w=n-7;for(let i=0;i<n;i++){sum+=Number(v[i])*w--;if(w<2)w=9}const r=sum%11;return r<2?0:11-r};
  return dv(12)===Number(v[12])&&dv(13)===Number(v[13]);
 }
 return false;
}
const UFS_FISCAIS=[['','Selecione a UF'],['RO','RO'],['AC','AC'],['AM','AM'],['RR','RR'],['PA','PA'],['AP','AP'],['TO','TO'],['MA','MA'],['PI','PI'],['CE','CE'],['RN','RN'],['PB','PB'],['PE','PE'],['AL','AL'],['SE','SE'],['BA','BA'],['MG','MG'],['ES','ES'],['RJ','RJ'],['SP','SP'],['PR','PR'],['SC','SC'],['RS','RS'],['MS','MS'],['MT','MT'],['GO','GO'],['DF','DF']];
const clinic=()=>NV.clinicaId;
const CODIGOS_SERVICOS=[
 ['','Selecione o serviço para a simulação/rascunho'],
 ['040102','040102 — Biomedicina'],
 ['040303','040303 — Clínicas e ambulatórios'],
 ['040901','040901 — Terapias de tratamento físico/orgânico'],
 ['041201','041201 — Odontologia'],
 ['060101','060101 — Pedicuros e congêneres'],
 ['060201','060201 — Estética e tratamento de pele']
];
const admin=()=>NV.papel==='admin'||!!NV.mestre;
const num=v=>Number(v||0);
async function query(t,cols,where,order){
 let q=NV.sb.from(t).select(cols);
 Object.entries(where||{}).forEach(([k,v])=>q=q.eq(k,v));
 if(order)q=q.order(order,{ascending:false});
 const r=await q;if(r.error)throw r.error;return r.data||[];
}
async function insert(t,payload){const r=await NV.sb.from(t).insert(payload).select();if(r.error)throw r.error;return r.data||[];}
async function ensureAuthorized(){
 if(!NV.sb||!NV.sessao||!clinic()||!admin())throw Error('Acesse a conta administradora da clínica.');
}
let notes=[],cfg={};
async function fiscalView(){
 const el=document.getElementById('bf-fiscal-content');if(!el)return;
 try{
  await ensureAuthorized();
  const results=await Promise.all([
   query('bf_fiscal_config','*',{clinica_id:clinic()}),
   query('bf_fiscal_notas','*',{clinica_id:clinic()},'criado_em'),
   query('bf_fiscal_pagamentos','nota_id,referencia_externa,origem,valor,confirmado,meio',{clinica_id:clinic()}),
   query('bf_fiscal_documentos_externos','id,paciente_ref,paciente_nome,chave_acesso,numero_nfse,pdf_storage_path,criado_em',{clinica_id:clinic()},'criado_em')
  ]);
  cfg=results[0][0]||{};notes=results[1];const payments=results[2];const externals=results[3];
  const totals={draft:notes.filter(n=>n.status==='rascunho').length,
    authorized:notes.filter(n=>n.status==='autorizada').length,
    rejected:notes.filter(n=>n.status==='rejeitada').length};
  const badge='<div class="note" id="bf-nfse-situacao" style="margin:0 0 15px">Conferindo a situação da emissão...</div>';
  const summary='<div class="grid g3 bf-fiscal-stats">'+[['Rascunhos',totals.draft],['Notas autorizadas importadas',totals.authorized],['Rejeições registradas',totals.rejected]].map(([name,n])=>'<div class="card"><small>'+name+'</small><h2 style="font-size:25px;margin:4px 0">'+n+'</h2></div>').join('')+'</div>';
  const configured=cfg.situacao_integracao||'nao_configurada';
  const diagnostico=card('Homologação e sincronização fiscal — diagnóstico',
    '<p class="sub">Conferência dos pré-requisitos. Nenhuma nota será transmitida por este diagnóstico.</p>'+
    '<p><b>Integração:</b> '+html(cfg.situacao_integracao||'nao_configurada')+
      (cfg.habilitado?' — cadastro técnico habilitado':' — emissão por API bloqueada')+'</p>'+
    '<p><b>Emitente:</b> '+(cfg.cnpj?'CNPJ associado':'CNPJ pendente')+
      ' · <b>IBGE:</b> '+(cfg.municipio_ibge?'informado':'pendente')+
      ' · <b>Código serviço:</b> '+(cfg.ctrib_nacional||cfg.codigo_servico?'informado':'pendente')+'</p>'+
    '<p class="sub">Cada empresa tem suas próprias credenciais e rota fiscal. SEFIN Nacional: DPS/XML assinado e autenticação conforme API. Emissores municipais: conectores e credenciais específicos quando necessários. Armazenamento do XML autorizado e provas de retorno permanecem necessários.</p>'+
    '<p class="sub">Nunca envie certificado ou senha pelo navegador do BlackFlow ou para um repositório.</p>'+
    bt('Verificar integração no servidor','bfxDiagnostico()','btn ghost sm')+' '+bt('Executar autoteste fiscal (sem emissão)','bfxAutoteste()','btn ghost sm')+' '+bt('Testar cobertura nacional — 27 UFs','bfxCoberturaNacional()','btn ghost sm')+
    '<div id="bfxdiag-status" class="sub" role="status" style="margin-top:10px"></div>'+ '<div id="bfx-autoteste-status" role="status" style="margin-top:10px"></div>'+ '<div id="bfx-cobertura-nacional" role="status" style="margin-top:10px"></div>');
  const settings=card('Configuração fiscal do estabelecimento',
    '<p class="sub">O CNPJ é recuperado automaticamente do cadastro do negócio. Os demais campos são definidos uma vez, com auxílio do contador. Lucro Presumido e Lucro Real não podem ser presumidos apenas pelo CNPJ. Alterar campos não habilita emissão.</p>'+
    row(field('bfxCnpj','CNPJ vinculado ao cadastro da clínica',cfg.cnpj||'').replace('id="bfxCnpj"','id="bfxCnpj" onblur="bfxBuscarCnpj()"')+
        field('bfxCpf','CPF do prestador (se aplicável)',cfg.cpf_prestador||'')+
        field('bfxIM','Inscrição municipal',cfg.inscricao_municipal||''))+
    '<div id="bfxCnpjStatus" class="sub" role="status">'+(cfg.cnpj?'CNPJ recuperado da clínica e vinculado ao cadastro fiscal.':'Informe o CNPJ e clique em Consultar; para concluir, salve os dados fiscais.')+'</div>'+
    row(bt('Consultar CNPJ','bfxBuscarCnpj()','btn ghost sm')+' '+bt('Cadastro fiscal nas Configurações','bfcadAbrir()','btn ghost sm'))+
    row('<label style="flex:1"><small>Buscar município do emitente no IBGE</small><br>'+opt('bfxUFEmitente',UFS_FISCAIS,'')+'</label>'+
        bt('Listar municípios da UF','bfxListarMunicipios()','btn ghost sm'))+
    '<div id="bfx-municipios-emissor" class="sub" role="status" style="margin-bottom:12px"></div>'+
    row(field('bfxIBGE','Município IBGE (7 dígitos)',cfg.municipio_ibge||'')+
        field('bfxCNAE','CNAE',cfg.cnae||'')+field('bfxRegime','Regime tributário',cfg.regime||''))+
    row(field('bfxTrib','Código tributação nacional',cfg.ctrib_nacional||cfg.codigo_servico||'')+
        field('bfxTribMun','Código de tributação municipal',cfg.ctrib_municipal||'')+
        field('bfxNbs','Código NBS',cfg.codigo_nbs||''))+
    row('<label style="flex:1"><small>Optante pelo Simples Nacional?</small><br>'+opt('bfxSN', [['','Não informado'],['sim','Sim'],['nao','Não']],cfg.simples_nacional==null?'':cfg.simples_nacional?'sim':'nao')+'</label>'+
       '<label style="flex:1"><small>Série DPS para API (1 a 49999)</small><br>'+opt('bfxSerie',[[1,'00001']],cfg.serie_dps||1)+'</label>'+
       '<label style="flex:1"><small>Ambiente configurado</small><br>'+opt('bfxAmbiente',[['homologacao','Produção restrita (testes)'],['producao','Produção (depende de habilitação)']],cfg.ambiente||'homologacao')+'</label>')+
    '<p class="sub">Integração automática: <b>'+html(configured)+'</b>. A configuração técnica depende de certificado ou procuração eletrônica e serviço de assinatura homologado.</p>'+
    bt('Salvar dados fiscais','bfxSaveSettings()'));
  const recent=S.lancamentos.slice(-150).reverse().filter(l=>l&&Number(l.valor)>0);
  const finOptions=[['','Nenhum lançamento vinculado']].concat(recent.map(l=>[String(l.id),
    (l.descricao||'Lançamento')+' — '+Number(l.valor).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+
    ' — '+(l.forma||'forma não informada')]));
  const draft=card('Preparar uma nova NFS-e',
    '<p class="sub">O valor e os dados do serviço devem corresponder à operação efetiva. Vincular um lançamento não comprova que o pagamento foi liquidado.</p>'+
    row('<label style="flex:1"><small>Lançamento financeiro do BlackFlow</small><br>'+opt('bfxLanc',finOptions,'')+'</label>'+
        bt('Preencher com lançamento','bfxUsePayment()','btn ghost sm'))+
    row('<label style="flex:1"><small>Origem do serviço</small><br>'+opt('bfxOrigem',[['atendimento','Atendimento'],['servico','Serviço avulso'],['pacote','Pacote de sessões'],['outro','Outro']],'atendimento')+'</label>'+
        field('bfxDesc','Descrição fiscal do serviço')+
        field('bfxValor','Valor (R$)','','number'))+
    row('<label style="min-width:180px;flex:1"><small>Cliente já cadastrado</small><br>'+opt('bfxPaciente',[['','Selecionar cliente']].concat((S.pacientes||[]).filter(p=>p.nome).map(p=>[String(p.id),p.nome])),'')+'</label>'+bt('Usar dados do cliente','bfxPickPatient()','btn ghost sm'))+
    row(field('bfxTomador','Nome do tomador')+field('bfxDoc','CPF/CNPJ do tomador')+
        field('bfxEmail','E-mail para envio da nota'))+
    row(field('bfxComp','Competência','','date')+
        field('bfxLocal','Município IBGE prestação',cfg.municipio_ibge||'')+
        '<label style="flex:1"><small>Pagamento</small><br>'+opt('bfxForma',[['','Não informado'],['Pix','Pix'],['Cartão de crédito','Cartão de crédito'],['Cartão de débito','Cartão de débito'],['Dinheiro','Dinheiro'],['Transferência','Transferência'],['Outro','Outro']],'')+'</label>')+
    row('<label style="flex:1"><small>Consultar códigos de tributação por serviço (catálogo oficial)</small><br>'+opt('bfxCodigoSugestao',segK()==='podologia'?CODIGOS_SERVICOS.map(([k,t])=>[k,k==='060101'?t+' (não presumir podologia clínica)':t]):CODIGOS_SERVICOS,'')+'</label>'+bt('Aplicar código ao rascunho','bfxAplicarCodigo()','btn ghost sm'))+
    '<p class="sub">A escolha depende do serviço prestado, não só do CNAE. '+(segK()==='podologia'?'Para podologia clínica não presuma equivalência com pedicure. ':'')+'Confira <a href="https://www.gov.br/nfse/pt-br/mei-e-demais-empresas/codigos-de-tributacao-nacional-nbs" target="_blank" rel="noopener">códigos nacionais oficiais</a> e a atividade efetiva antes da emissão.</p>'+
    row(field('bfxCodTrib','Código tributação nacional',cfg.ctrib_nacional||cfg.codigo_servico||'')+
        field('bfxCodMun','Código tributação municipal',cfg.ctrib_municipal||'')+
        field('bfxCodeNbs','NBS',cfg.codigo_nbs||''))+
    '<details style="margin:8px 0"><summary>Endereço do tomador (quando exigido)</summary>'+row(field('bfxCEP','CEP')+field('bfxRua','Logradouro')+field('bfxNumero','Número'))+row(field('bfxBairro','Bairro')+field('bfxMun','Município IBGE')+field('bfxUF','UF'))+'</details>'+ 
    txt('bfxExtra','Informações adicionais fiscais, sem informações clínicas sensíveis')+
    '<p class="sub">A nota só será transmitida após certificação da integração. O registro abaixo é um rascunho.</p>'+
    bt('Salvar rascunho','bfxCreateDraft()'));
  const history=card('Notas e rascunhos',
    row(bt('Exportar relação CSV','bfxExportCsv()','btn ghost sm')+
      '<a class="btn ghost sm" href="https://www.nfse.gov.br/EmissorNacional" target="_blank" rel="noopener">Emissor Nacional</a>')+
    table(['Criado','Descrição','Valor','Pagamento vinculado','Status','Operações'],
      notes.map(n=>{
        const ps=payments.filter(p=>p.nota_id===n.id);
        const pay=ps.length?ps.map(p=>html(p.origem)+': '+html(p.referencia_externa).slice(0,18)).join('<br>'):
            html(n.meio_pagamento||'—');
        return [html(new Date(n.criado_em).toLocaleDateString('pt-BR')),
          html(n.descricao_servico),Number(n.valor).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),
          pay,html(n.status)+(n.numero_nfse?'<br><small>nº '+html(n.numero_nfse)+(n.codigo_verificacao?' · '+html(n.codigo_verificacao):'')+'</small>':'')
           +(n.motivo_rejeicao?'<br><small style="color:var(--bad)">'+html(String(n.motivo_rejeicao).slice(0,160))+'</small>':''),
          bt('Validar',"bfxValidate('"+n.id+"')",'btn ghost sm')+
          (['rascunho','rejeitada'].includes(n.status)?bt('Emitir NFS-e',"bfNfseEmitir('"+n.id+"')",'btn sm'):'')+
          (n.status==='processando'?bt('Conferir emissão',"bfNfseConferir('"+n.id+"')",'btn sm'):'')+
          (n.status==='rascunho'?bt('Vincular pagamento',"bfxLinkPayment('"+n.id+"')",'btn ghost sm'):'')+
          (n.status==='autorizada'&&n.pdf_url?'<a class="btn ghost sm" href="'+html(n.pdf_url)+'" target="_blank" rel="noopener">Abrir PDF</a>':'')+
          (n.status==='autorizada'&&n.xml_url?'<a class="btn ghost sm" href="'+html(n.xml_url)+'" target="_blank" rel="noopener">XML</a>':'')+
          (n.status==='autorizada'?bt('Cancelar nota',"bfNfseCancelar('"+n.id+"')",'btn ghost sm'):'')+
          (n.status==='autorizada'&&n.chave_acesso?bt('Enviar NFS-e por WhatsApp',"bfNfseWhatsApp('"+n.id+"')",'btn ghost sm'):'')];
      })));
  const imported=card('Compartilhar nota emitida no portal oficial',
    '<p class="sub">Se você emitiu a NFS-e no Portal Nacional ou no município, anexe o DANFSe original e encaminhe pelo WhatsApp. O BlackFlow não atesta a autenticidade dos documentos importados.</p>'+
    row('<label style="flex:2"><small>Paciente</small>'+ 
      '<select id="bfx-ext-patient" class="inp" style="width:100%">'+
      (S.pacientes||[]).map(p=>'<option value="'+html(p.id)+'">'+html(p.nome)+'</option>').join('')+'</select></label>'+
      field('bfx-ext-number','Número da NFS-e')+field('bfx-ext-key','Chave de acesso (se disponível)'))+
    row('<label><small>Origem</small>'+opt('bfx-ext-origin',[['portal_oficial','Emissor Nacional'],['portal_municipal','Emissor municipal']],'portal_oficial')+'</label>'+
      '<label style="flex:2"><small>DANFSe em PDF</small><input class="inp" type="file" id="bfx-ext-file" accept=".pdf,application/pdf" style="width:100%"></label>')+
    '<p><label><input type="checkbox" id="bfx-ext-confirm"> Confirmo que obtive este documento do emissor fiscal e que devo conferir seus dados e autenticidade.</label></p>'+
    bt('Salvar documento fiscal importado','bfxImportarDanfse()')+
    '<h4>Documentos importados</h4>'+
    table(['Paciente','Número','Data','Validação','Ação'],externals.map(d=>[
      html(d.paciente_nome||'—'),html(d.numero_nfse||'—'),
      html(new Date(d.criado_em).toLocaleDateString('pt-BR')),'Não verificada',
      bt('Enviar PDF por WhatsApp',"bfxWhatsAppDanfse('"+d.id+"')",'btn ghost sm')
    ])));
  el.innerHTML=badge+summary+diagnostico+settings+draft+imported+history;
  if(cfg.cnpj){const locked=document.getElementById('bfxCnpj');if(locked){locked.readOnly=true;locked.title='CNPJ copiado do cadastro do negócio. Para corrigir o cadastro, contate o suporte autorizado.';locked.style.background='var(--bg2,#f3f4f6)';}}

 }catch(e){el.innerHTML='<div class="note">Não foi possível carregar o módulo fiscal: '+html(e.message||e)+'</div>'}
}
window.bfxPickPatient=function(){
 const p=(S.pacientes||[]).find(x=>String(x.id)===val('bfxPaciente'));if(!p)return toast('Selecione um cliente.');
 const pairs={bfxTomador:p.nome||'',bfxDoc:p.cpf||p.cnpj||'',bfxEmail:p.email||'',bfxCEP:p.cep||'',bfxRua:p.endereco||p.logradouro||'',bfxNumero:p.numero||'',bfxBairro:p.bairro||'',bfxMun:p.municipio_ibge||'',bfxUF:p.uf||''};
 Object.entries(pairs).forEach(([id,v])=>{const el=document.getElementById(id);if(el&&v)el.value=v});toast('Dados já cadastrados preenchidos. Confira antes de emitir.');
};
const prevRender=render;
render=function(){
 if(UI.view!=='bffiscal'){document.body.classList.remove('bf-fiscal-active');return prevRender();}
 if(NV.ativa&&UI.auth){document.body.classList.remove('bf-fiscal-active');return prevRender();}
 if(!admin()){document.body.classList.remove('bf-fiscal-active');UI.view='agenda';return prevRender();}
 // Keep UI.drawer as set by toggleDrawer(): otherwise hamburger never opens on fiscal page.
 document.body.classList.add('bf-fiscal-active');
 document.documentElement.scrollLeft=0;document.body.scrollLeft=0;
 document.getElementById('app').innerHTML=shell('<div id="bf-fiscal-page" class="page" style="max-width:1240px"><div class="phead"><div><h1>Nota Fiscal de Serviços — NFS-e</h1><p class="sub">Configurações, rascunhos, conferência e conciliação fiscal por estabelecimento</p></div></div><div id="bf-fiscal-content"><div class="card">Carregando informações fiscais...</div></div></div>');
 fiscalView();
};
window.bfxBuscarCnpj=async function(){
 try{
  await ensureAuthorized();
  const cnpj=val('bfxCnpj').replace(/\D/g,'');
  const slot=document.getElementById('bfxCnpjStatus');
  if(!cnpj){if(slot)slot.textContent='Informe o CNPJ do estabelecimento.';return;}
  if(!cnpjValido(cnpj)){if(slot)slot.textContent='CNPJ inválido. Confira os dígitos verificadores.';return;}
  if(slot)slot.textContent='Consultando cadastro público...';
  const {data,error}=await NV.sb.rpc('bf_cadastro_fiscal_consultar',{p_clinica:clinic(),p_cnpj:cnpj});
  if(error)throw error;
  if((document.getElementById('bfxCnpj')?.value||'').replace(/\D/g,'')!==cnpj)return;
  const x=data?.consulta||{};
  if(data?.verificado){
    const fields={bfxIBGE:x.ibge||'',bfxCNAE:x.cnae||''};
    Object.entries(fields).forEach(([id,value])=>{
      const el=document.getElementById(id);
      if(el&&value&&/^\d{7}$/.test(String(value))&&!el.value)el.value=value;
    });
    if(slot)slot.textContent='Cadastro localizado: '+(x.razao||'Razão social não informada')+' · '+(x.situacao||'Situação não informada')+'. Clique em Salvar dados fiscais para vincular o CNPJ.';
  }else if(slot)slot.textContent=data?.aviso||'Não foi possível conferir o cadastro agora. O CNPJ poderá ser salvo mediante validação e revisão.';
 }catch(e){notify(e)}
};
window.bfxDiagnostico=async function(){
 const place=document.getElementById('bfxdiag-status');
 try{
  await ensureAuthorized();
  if(place)place.textContent='Conferindo cadastro fiscal e integração no servidor...';
  const {data,error}=await NV.sb.functions.invoke('bf-modulos-fiscal/configuracao?clinica_id='+encodeURIComponent(clinic()),{method:'GET'});
  if(error)throw error;
  if(!data||!Array.isArray(data.itens))throw Error('Diagnóstico incompleto.');
  const item=x=>'<li><b>'+html(x.campo)+':</b> '+html(x.estado.replaceAll('_',' '))+' — '+html(x.detalhe)+'</li>';
  const rt=data.roteiro||{};
  if(place)place.innerHTML='<div class="note"><b>Emissão automática NÃO homologada. Não transmitir documentos de teste.</b>'+
   '<p>Ambiente cadastrado: '+html(data.ambiente||'indefinido')+'. '+html(data.criterio||'')+'</p>'+
   '<details open><summary>Conferência dos parâmetros do estabelecimento</summary><ul>'+
   data.itens.map(item).join('')+'</ul></details>'+
   (rt.cidade?'<p>Município cadastrado: <b>'+html(rt.cidade)+'</b>.</p>':'')+
   '<p>'+html(rt.orientacao||'')+'</p>'+
   '<p><a target="_blank" rel="noopener noreferrer" href="https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_S.aspx">Conferir CNPJ na Receita Federal</a> · '+
   '<a target="_blank" rel="noopener noreferrer" href="https://www8.receita.fazenda.gov.br/SimplesNacional/">Consultar opção pelo Simples Nacional</a> · '+
   '<a target="_blank" rel="noopener noreferrer" href="https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual">Regras NFS-e oficiais</a>'+
   (rt.portal_municipal?' · <a target="_blank" rel="noopener noreferrer" href="https://nfe.etransparencia.com.br/sp.taboaodaserra/nfe/principal.aspx">Portal municipal de Taboão da Serra</a>':'')+
   '</p></div>';
 }catch(e){if(place)place.textContent='Consulta indisponível: '+String(e?.message||e).slice(0,140);}
};
window.bfxListarMunicipios=async function(){
 const lugar=document.getElementById('bfx-municipios-emissor');
 try{
  await ensureAuthorized();
  const uf=val('bfxUFEmitente');
  if(!UFS_FISCAIS.some(x=>x[0]===uf&&uf))throw Error('Selecione uma UF.');
  if(lugar)lugar.textContent='Consultando lista oficial de municípios ('+uf+')...';
  const {data,error}=await NV.sb.functions.invoke('bf-fiscal-nacional',{body:{clinica_id:clinic(),acao:'municipios',uf}});
  if(error)throw error;
  if(!Array.isArray(data?.municipios)||data.uf!==uf)throw Error(data?.erro||'Resposta inválida do IBGE.');
  const options=data.municipios.map(x=>[String(x.codigo),String(x.nome)+' — '+String(x.codigo)]);
  if(lugar)lugar.innerHTML='<p>Catálogo IBGE: '+options.length+' municípios de '+html(uf)+'. Selecione a cidade e aplique ao cadastro:</p>'+
    row('<label style="flex:1"><small>Município</small><br>'+opt('bfxMunicipioEmitente',options,cfg.municipio_ibge||'')+'</label>'+
        bt('Aplicar ao cadastro','bfxAplicarMunicipio()','btn ghost sm'))+
    '<small>A alteração será gravada somente quando você salvar a configuração fiscal. Cada clínica possui cadastro independente.</small>';
 }catch(e){if(lugar)lugar.textContent='Consulta de municípios indisponível: '+String(e?.message||e).slice(0,150);}
};
window.bfxAplicarMunicipio=function(){
 const ibge=val('bfxMunicipioEmitente');
 if(!/^\d{7}$/.test(ibge))return toast('Escolha um município da lista IBGE.');
 const emissor=document.getElementById('bfxIBGE');
 if(emissor)emissor.value=ibge;
 const prestacao=document.getElementById('bfxLocal');
 if(prestacao)prestacao.value=ibge;
 toast('Município aplicado ao formulário. Salve o cadastro fiscal para persistir.');
};
window.bfxCoberturaNacional=async function(){
 const place=document.getElementById('bfx-cobertura-nacional');
 try{
  await ensureAuthorized();
  if(place)place.textContent='Verificando o roteamento fiscal independente por clínica e estado...';
  const {data,error}=await NV.sb.functions.invoke('bf-fiscal-nacional',{body:{clinica_id:clinic()}});
  if(error)throw error;
  if(!data||!data.rota_da_clinica||!data.cobertura_simulada)throw Error('Retorno nacional inválido.');
  const rota=data.rota_da_clinica,cob=data.cobertura_simulada;
  const estados=Array.isArray(cob.regioes)?cob.regioes:[];
  if(place)place.innerHTML='<div class="note"><b>Roteamento nacional por empresa (sem emissão)</b>'+
    '<p><b>Este cliente:</b> UF '+html(rota.uf||'não identificada')+
    ' · IBGE '+html(rota.municipio_ibge||'pendente')+
    ' · Regime cadastrado '+html(rota.regime_declarado||'não informado')+
    ' · Rota '+html(rota.classificacao||'não encontrada')+'.</p>'+
    '<p><b>Ensaios sintéticos:</b> '+Number(cob.aprovados)+'/'+Number(cob.cenarios_de_roteamento)+
    ' casos aprovados, abrangendo '+Number(cob.ufs_exercitadas)+' UFs. Nenhuma nota enviada ou autorizada.</p>'+
    '<p class="sub">Simples/MEI: emissor nacional. Outros regimes: consultar convênio e integrador municipal/nacional para o estabelecimento. Um cliente não bloqueia outro.</p>'+
    '<details><summary>Ver os 27 estados da simulação</summary>'+table(['UF','Rota Simples Nacional','Rota outros regimes'],estados.map(x=>[
      html(x.uf),
      html(x.simples?.canal||'—'),
      html(x.lucro?.canal||'—')
    ]))+'</details>'+
    (rota.itens_verificar?.length?'<p><b>Pendências deste cliente, não dos demais:</b></p><ul>'+rota.itens_verificar.map(x=>'<li>'+html(x)+'</li>').join('')+'</ul>':'')+
    '<p><small>Simulação de roteamento, não comprovação de cobertura operacional dos emissores municipais nem de homologação governamental.</small></p>'+
    '<p><a href="https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual" rel="noopener" target="_blank">Manuais nacionais oficiais</a></p></div>';
 }catch(e){if(place)place.textContent='Não foi possível verificar cobertura nacional: '+String(e?.message||e).slice(0,150);}
};
window.bfxAutoteste=async function(){
 const place=document.getElementById('bfx-autoteste-status');
 try{
  await ensureAuthorized();
  if(place)place.textContent='Executando conferência sintética (sem gerar ou transmitir nota)...';
  const {data,error}=await NV.sb.functions.invoke('bf-fiscal-autoteste',{body:{clinica_id:clinic()}});
  if(error)throw error;
  if(!data||!Array.isArray(data.testes))throw Error('Resposta inesperada do autoteste.');
  const cases=data.testes.map(t=>'<li>'+(t.ok?'✓ ':'✗ ')+html(t.caso)+'</li>').join('');
  const issues=(data.bloqueios||[]).map(t=>'<li>'+html(t)+'</li>').join('');
  const warns=(data.avisos||[]).map(t=>'<li>'+html(t)+'</li>').join('');
  if(place)place.innerHTML='<div class="note"><b>Resultado: NÃO HOMOLOGADO — nenhum documento fiscal transmitido.</b>'+
    '<p><b>Simulação:</b> '+html(data.tomador_de_teste)+'; '+html(data.documento_teste)+
    '; valor R$ '+Number(data.valor_teste||0).toFixed(2).replace('.',',')+'.</p>'+
    '<p>Testes técnicos locais: '+Number(data.testes_aprovados||0)+'/'+Number(data.total_testes||0)+' aprovados.</p>'+
    '<p><b>Emitente:</b> CNPJ final '+html(data.cnpj_terminacao||'')+
    ' · IBGE '+html(data.municipio_ibge||'')+' · ambiente cadastrado '+html(data.ambiente_configurado||'')+'.</p>'+
    '<p>Simulação local: sem XML DPS assinado, sem validação XSD oficial, sem transmissão nem autorização. IBS/CBS seguem o regime e leiaute aplicáveis.</p>'+
    '<details><summary>Casos validados</summary><ul>'+cases+'</ul></details>'+
    '<details><summary>10 cenários simulados de resposta da SEFIN (sem contato com o governo)</summary><ul>'+
    (data.transporte_simulado||[]).map(t=>'<li>HTTP '+Number(t.codigo_http)+': '+html(t.acao)+'</li>').join('')+
    '</ul></details>'+
    '<p><b>Pendências de emissão:</b></p><ul>'+issues+'</ul>'+
    (warns?'<p><b>Conferências fiscais:</b></p><ul>'+warns+'</ul>':'')+
    '<small>Nenhum CPF fictício, pagamento, rascunho ou nota foi gravado. Esta simulação não equivale à homologação no Governo.</small></div>';
 }catch(e){if(place)place.textContent='Autoteste não concluído: '+String(e?.message||e).slice(0,150);}
};
window.bfxAplicarCodigo=function(){
 const code=val('bfxCodigoSugestao');
 if(!CODIGOS_SERVICOS.some(([k])=>k===code&&k))return toast('Escolha um serviço da tabela antes de aplicar.');
 const draft=document.getElementById('bfxCodTrib');
 if(draft)draft.value=code;
 toast('Código colocado no rascunho. Confira o procedimento prestado antes de usar.');
};
window.bfxSaveSettings=async function(){
 try{
  await ensureAuthorized();
  const cnpj=val('bfxCnpj').replace(/\D/g,'');
  if(!cnpj)throw Error('Informe o CNPJ ou cadastre-o em Configurações → Cadastro fiscal (CNPJ).');
  const dados={
    cpf_prestador:val('bfxCpf'),inscricao_municipal:val('bfxIM'),
    municipio_ibge:val('bfxIBGE'),cnae:val('bfxCNAE'),
    regime:val('bfxRegime'),ctrib_nacional:val('bfxTrib'),
    ctrib_municipal:val('bfxTribMun'),codigo_nbs:val('bfxNbs'),
    serie_dps:val('bfxSerie'),ambiente:val('bfxAmbiente'),
    simples_nacional:val('bfxSN')===''?'':val('bfxSN')==='sim'?'true':'false'
  };
  const saved=await window.bfcadCadastrarDaNfse(cnpj,dados);
  if(!saved)return;
  toast('Cadastro fiscal vinculado e salvo na clínica. A emissão automática da NFS-e ainda depende de credenciamento.');
  render();
 }catch(e){notify(e)}
};
window.bfxUsePayment=function(){
 const ref=val('bfxLanc');const l=S.lancamentos.find(x=>String(x.id)===ref);
 if(!l)return toast('Selecione o lançamento.');
 const linked={bfxDesc:l.descricao||'Serviço prestado',bfxValor:l.valor||'',bfxForma:l.forma||'',bfxComp:l.pagamento||l.vencimento||''};
 Object.entries(linked).forEach(([id,value])=>{const el=document.getElementById(id);if(el)el.value=value;});
 const p=S.pacientes.find(p=>String(p.id)===String(l.pacienteId));
 if(p){const selector=document.getElementById('bfxPaciente');if(selector)selector.value=String(p.id);
   if(typeof window.bfxPickPatient==='function')window.bfxPickPatient();
   const n=document.getElementById('bfxTomador'),d=document.getElementById('bfxDoc'),e=document.getElementById('bfxEmail');
   if(n)n.value=p.nome||'';if(d)d.value=p.cpf||p.cnpj||'';if(e)e.value=p.email||'';}
 toast('Preenchido com o lançamento. Confirme os valores e a competência.');
};
window.bfxCreateDraft=async function(){
 try{
  await ensureAuthorized();
  const description=val('bfxDesc'),amount=Number(val('bfxValor'));
  if(!description||!Number.isFinite(amount)||amount<=0)throw Error('Informe descrição e valor.');
  const doc=val('bfxDoc').replace(/\D/g,'');
  if(doc&&!bfFiscalDocumentoValido(doc))throw Error('CPF/CNPJ do tomador está inválido. Confira os dígitos verificadores.');
  if(val('bfxCodTrib')&&!/^\d{6}$/.test(val('bfxCodTrib')))throw Error('O código tributário nacional deve possuir seis dígitos.');
  const r=await NV.sb.from('bf_fiscal_notas').insert({
    clinica_id:clinic(),origem:val('bfxOrigem'),origem_ref:val('bfxLanc')||null,
    paciente_ref:S.lancamentos.find(l=>String(l.id)===val('bfxLanc'))?.pacienteId||val('bfxPaciente')||null,
    descricao_servico:description,valor:amount,meio_pagamento:val('bfxForma')||null,
    tomador_nome:val('bfxTomador')||null,tomador_documento:doc||null,tomador_email:val('bfxEmail')||null,
    competencia:val('bfxComp')||null,data_prestacao:val('bfxComp')||null,
    municipio_prestacao_ibge:val('bfxLocal')||null,
    tomador_cep:val('bfxCEP')||null,tomador_logradouro:val('bfxRua')||null,
    tomador_numero:val('bfxNumero')||null,tomador_bairro:val('bfxBairro')||null,
    tomador_municipio_ibge:val('bfxMun')||null,tomador_uf:val('bfxUF')||null,
    codigo_tributacao_nacional:val('bfxCodTrib')||null,
    codigo_tributacao_municipal:val('bfxCodMun')||null,codigo_nbs:val('bfxCodeNbs')||null,
    informacoes_adicionais:val('bfxExtra')||null,status:'rascunho'
  }).select('id');
  if(r.error)throw r.error;
  toast('Rascunho fiscal criado. Nenhuma nota emitida.');render();
 }catch(e){notify(e)}
};
window.bfxValidate=async function(id){
 try{
  await ensureAuthorized();
  const {data,error}=await NV.sb.functions.invoke('bf-modulos-fiscal/validar',{body:{clinica_id:clinic(),nota_id:id}});
  if(error)throw error;
  if(!data)throw Error('Validação não retornou dados.');
  const errs=(data.erros||[]).map(s=>'<li>'+html(s)+'</li>').join(''),
        warnings=(data.avisos||[]).map(s=>'<li>'+html(s)+'</li>').join('');
  openModal('<h3>Conferência do rascunho</h3>'+
   '<p><b>Preparação:</b> '+(data.valido_para_preparacao?'Campos básicos preenchidos':'Faltam informações')+'</p>'+
   (errs?'<h4>Correções</h4><ul>'+errs+'</ul>':'')+
   (warnings?'<h4>Avisos</h4><ul>'+warnings+'</ul>':'')+
   '<div class="note"><b>NFS-e não emitida.</b> A validação local não substitui assinatura, homologação ou autorização da SEFIN Nacional.</div>'+
   '<div class="mact">'+bt('Fechar','closeModal()')+'</div>');
 }catch(e){notify(e)}
};
window.bfxLinkPayment=async function(id){
 try{
  await ensureAuthorized();
  const l=S.lancamentos.slice(-100).reverse().filter(l=>Number(l.valor)>0);
  openModal('<h3>Vincular lançamento ao rascunho</h3>'+
   '<p class="sub">A ligação não confirma recebimento bancário; confira no financeiro.</p>'+
   opt('bfLinkRef',l.map(x=>[x.id,(x.descricao||'Lançamento')+' — R$ '+num(x.valor).toFixed(2).replace('.',',')]),'')+
   '<div class="mact">'+bt('Cancelar','closeModal()','btn ghost sm')+
   bt('Vincular',"bfxConfirmLink('"+id+"')")+'</div>');
 }catch(e){notify(e)}
};
window.bfxConfirmLink=async function(id){
 try{
  const rid=val('bfLinkRef');const l=S.lancamentos.find(x=>String(x.id)===rid);
  if(!l)throw Error('Lançamento não localizado.');
  const r=await NV.sb.from('bf_fiscal_pagamentos').insert({
   clinica_id:clinic(),nota_id:id,origem:'financeiro',referencia_externa:String(l.id),
   valor:Number(l.valor),meio:l.forma||null,confirmado:false
  });
  if(r.error)throw r.error;
  closeModal();toast('Pagamento vinculado, aguardando conferência.');render();
 }catch(e){notify(e)}
};
window.bfxExportCsv=function(){
 const sep=';';const clean=x=>'"'+String(x??'').replace(/"/g,'""').replace(/\r?\n/g,' ')+'"';
 const lines=[['Data','Descrição','Valor','Status','Número NFS-e','Chave'].map(clean).join(sep)];
 notes.forEach(n=>lines.push([n.criado_em,n.descricao_servico,n.valor,n.status,n.numero_nfse,n.chave_acesso].map(clean).join(sep)));
 download('blackflow_nfse_'+todayISO()+'.csv',new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));
};
window.bfxImportarDanfse=async function(){
 try{
  await ensureAuthorized();
  const file=document.getElementById('bfx-ext-file')?.files?.[0],patientRef=val('bfx-ext-patient');
  if(!document.getElementById('bfx-ext-confirm')?.checked)throw Error('Confirme a procedência do PDF.');
  if(!file||file.size<100||file.size>15728640||!file.name.toLowerCase().endsWith('.pdf'))throw Error('Envie um PDF válido até 15 MB.');
  if(new TextDecoder().decode(await file.slice(0,5).arrayBuffer())!=='%PDF-')throw Error('O arquivo não possui cabeçalho PDF.');
  const key=val('bfx-ext-key').replace(/\s/g,'');
  if(key&&(!/^[A-Za-z0-9]{40,60}$/.test(key)))throw Error('Confira a chave de acesso informada.');
  const p=S.pacientes.find(x=>String(x.id)===String(patientRef));
  if(!p)throw Error('Selecione um cliente cadastrado.');
  const path=clinic()+'/'+NV.sessao.user.id+'/externo/'+crypto.randomUUID()+'.pdf';
  const storage=await NV.sb.storage.from('bf-nfse-documentos').upload(path,file,{upsert:false,contentType:'application/pdf'});
  if(storage.error)throw storage.error;
  const db=await NV.sb.from('bf_fiscal_documentos_externos').insert({
   clinica_id:clinic(),criado_por:NV.sessao.user.id,paciente_ref:String(p.id),paciente_nome:p.nome,
   chave_acesso:key||null,numero_nfse:val('bfx-ext-number')||null,
   origem:val('bfx-ext-origin')||'portal_oficial',pdf_storage_path:path,situacao_validacao:'nao_verificada'
  });
  if(db.error)throw db.error;
  toast('PDF da nota anexado. A autenticidade não foi validada pelo BlackFlow.');render();
 }catch(e){notify(e)}
};
window.bfxWhatsAppDanfse=async function(docId){
 try{
  await ensureAuthorized();
  const r=await NV.sb.from('bf_fiscal_documentos_externos')
    .select('id,paciente_ref,paciente_nome,chave_acesso,numero_nfse,pdf_storage_path,situacao_validacao')
    .eq('id',docId).eq('clinica_id',clinic()).single();
  if(r.error)throw r.error;const d=r.data;
  const p=S.pacientes.find(x=>String(x.id)===String(d.paciente_ref));
  if(!p?.celular)throw Error('Cadastre o WhatsApp do tomador na ficha.');
  const fileResp=await NV.sb.storage.from('bf-nfse-documentos').download(d.pdf_storage_path);
  if(fileResp.error)throw fileResp.error;
  const pdf=new File([fileResp.data],'danfse_'+String(d.numero_nfse||'documento').replace(/[^A-Za-z0-9_-]/g,'')+'.pdf',{type:'application/pdf'});
  const link=d.chave_acesso?' https://www.nfse.gov.br/consultapublica/?chave='+encodeURIComponent(d.chave_acesso)+'&tpc=1':'';
  const message='Olá, '+(d.paciente_nome||p.nome)+'. Segue o documento fiscal da clínica, obtido no portal de emissão. Confira a autenticidade no Portal Nacional da NFS-e.'+link;
  if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[pdf]}))){
    await navigator.share({files:[pdf],text:message,title:'NFS-e / DANFSe'});return;
  }
  download(pdf.name,fileResp.data);
  window.open(waLink(p.celular,message+' Anexe o PDF baixado nesta conversa.'),'_blank','noopener,noreferrer');
  toast('Arquivo baixado. Anexe-o manualmente ao WhatsApp.');
 }catch(e){if(e?.name!=='AbortError')notify(e)}
};

})();
