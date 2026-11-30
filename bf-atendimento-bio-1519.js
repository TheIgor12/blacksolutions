/* Trilha de atendimento da Biomedicina: foto, evolução, aplicação e anamnese.
   Reutiliza o prontuário privado, o visor e o mapa existentes. A trilha não
   prescreve, não recomenda aplicação, não diagnostica nem prevê resultados. */
(function(){
 'use strict';
 if(window.__bfAtendimentoBio1519)return;
 window.__bfAtendimentoBio1519=true;
 const conta=()=>!UI.auth&&!soAgenda()&&S.config.segmento==='biomedicina'&&pode('clinico')&&
   podeTela('estetmapa')&&podeTela('bfclinico')&&NV.ativa&&!NV.offline&&NV.sb&&NV.clinicaId&&NV.sessao?.user?.id?
   {sb:NV.sb,clinic:NV.clinicaId,user:NV.sessao.user.id}:null;
 const igual=(a,b)=>!!(a&&b&&a.sb===b.sb&&a.clinic===b.clinic&&a.user===b.user);
 const e=x=>esc(String(x??''));
 const btn=(id,label,disabled=false)=>'<button type="button" class="btn'+(id==='sair'?' ghost':'')+'" id="bf-tr-'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
 const campo=(id,label,val='')=>'<label>'+label+'<input id="bf-tr-'+id+'" value="'+e(val)+'" autocomplete="off"></label>';
 const area=(id,label,val='')=>'<label>'+label+'<textarea id="bf-tr-'+id+'" data-bf-ditado spellcheck="false" lang="pt-BR">'+e(val)+'</textarea></label>';
 function criar({contexto,pintar,selecionar,desvincular,aplicacaoPendente}){
  const a=conta();
  let etapa='escolha',paciente='',ficha='',ocupado=false,erro='',anterior={},rascunho={},conflitos={};
  const atual=()=>contexto()&&igual(a,conta());
  const status=()=>atual()?etapa:'';
  const q=(k)=>document.getElementById('bf-tr-'+k);
  const where=(t)=>a.sb.from(t);
  const campos={alergias:'Alergias',medicamentos:'Medicamentos em uso',historico:'Histórico clínico'};
  const texto=x=>String(x??'').trim();
  const consulta=()=>where('bf_prontuarios').select('id,anamnese,atualizado_em').eq('clinica_id',a.clinic).eq('id',ficha).eq('paciente_ref',paciente).eq('segmento','biomedicina').single();
  const copiarFicha=r=>({id:r.id,atualizado_em:r.atualizado_em,anamnese:{...(r.anamnese||{})}});
  async function reconciliar(){
   const r=await consulta();
   if(!atual())return;
   if(r.error||r.data?.id!==ficha||!r.data.atualizado_em)throw r.error||Error();
   const novo=copiarFicha(r.data), uniao={...novo.anamnese}, divergencias={};
   for(const k of Object.keys(campos)){
    const original=texto(anterior.anamnese?.[k]), local=texto(rascunho[k]), remoto=texto(novo.anamnese[k]);
    if(local===original)continue;
    uniao[k]=local;
    if(remoto!==original&&remoto!==local)divergencias[k]={local,remoto};
   }
   anterior=novo;rascunho=uniao;conflitos=divergencias;
   erro=Object.keys(conflitos).length?'O mesmo campo foi alterado em outro aparelho. Escolha qual texto usar antes de concluir.':
    'As mudanças de outro aparelho foram reunidas com as suas. Revise os campos e conclua novamente.';
  }
  function htmlConflitos(){
   return Object.entries(conflitos).map(([k,c])=>'<fieldset style="min-width:0;overflow-wrap:anywhere"><legend>'+campos[k]+' precisa de revisão</legend>'+
    '<p><b>Neste aparelho:</b> '+e(c.local||'Em branco')+'</p><p><b>No outro aparelho:</b> '+e(c.remoto||'Em branco')+'</p>'+
    '<label>Qual texto usar?<select aria-label="Qual texto usar em '+campos[k]+'?" id="bf-tr-revisar-'+k+'"><option value="">Escolher uma versão</option>'+
    '<option value="local">Usar o texto deste aparelho</option><option value="remoto">Usar o texto do outro aparelho</option></select></label></fieldset>').join('');
  }
  async function iniciar(){
   if(!atual()||etapa!=='escolha'||ocupado)return;
   const pid=q('paciente')?.value;
   if(!S.pacientes.some(p=>String(p.id)===pid))return;
   paciente=pid;ocupado=true;erro='';pintar();
   try{
    const filtro={clinica_id:a.clinic,segmento:'biomedicina',paciente_ref:pid};
    const buscar=()=>where('bf_prontuarios').select('id,paciente_ref').eq('clinica_id',a.clinic).eq('segmento','biomedicina').eq('paciente_ref',pid).maybeSingle();
    let r=await buscar();
    if(!atual())return;
    if(r.error)throw r.error;
    if(!r.data){
     r=await where('bf_prontuarios').insert({...filtro,anamnese:{}}).select('id,paciente_ref').single();
     if(!atual())return;
     if(r.error?.code==='23505')r=await buscar();
    }
    if(!atual())return;
    if(r.error||!r.data?.id||String(r.data.paciente_ref)!==pid)throw r.error||Error();
    ficha=String(r.data.id);etapa='foto';selecionar(r.data);
   }catch(_){if(atual())erro='Não foi possível vincular o paciente. Confira a conexão e tente novamente.';}
   finally{if(atual()){ocupado=false;pintar();}}
  }
  function fotoSalva(id,ref){
   if(!atual()||etapa!=='foto'||!id||ref!==ficha)return;
   etapa='visual';pintar();
  }
  function avancarFoto(){
   if(!atual()||etapa!=='visual')return;
   etapa='evolucao';pintar();q('evolucao')?.focus();
  }
  async function salvarEvolucao(){
   if(!atual()||etapa!=='evolucao'||ocupado)return;
   const conteudo=q('evolucao')?.value.trim()||'',intercorrencia=!!q('intercorrencia')?.checked;
   if(!conteudo){q('evolucao')?.reportValidity();return;}
   rascunho={id:rascunho.id,conteudo,intercorrencia};
   ocupado=true;erro='';pintar();
   try{
    const id=rascunho.id||(rascunho.id=crypto.randomUUID());
    let r=await where('bf_evolucoes').insert({id,clinica_id:a.clinic,prontuario_id:ficha,conteudo,intercorrencia}).select('id').single();
    if(!atual())return;
    if(r.error?.code==='23505')r=await where('bf_evolucoes').select('id,conteudo,intercorrencia').eq('clinica_id',a.clinic).eq('prontuario_id',ficha).eq('id',id).maybeSingle();
    if(!atual())return;
    if(r.error||r.data?.id!==id||('conteudo' in r.data&&(r.data.conteudo!==conteudo||r.data.intercorrencia!==intercorrencia)))throw r.error||Error();
    rascunho={};etapa='aplicacao';
   }catch(_){if(atual())erro='Não foi possível confirmar a evolução. Tente novamente sem sair do atendimento.';}
   finally{if(atual()){ocupado=false;pintar();}}
  }
  function aplicacaoSalva(ref){
   if(atual()&&ref===ficha&&etapa==='aplicacao')etapa='aplicacao-salva';
  }
  async function abrirAnamnese(){
   if(!atual()||etapa!=='aplicacao-salva'||ocupado||aplicacaoPendente())return;
   ocupado=true;erro='';pintar();
   try{
    const r=await consulta();
    if(!atual())return;
    if(r.error||r.data?.id!==ficha)throw r.error||Error();
    anterior=copiarFicha(r.data);rascunho={...anterior.anamnese};etapa='anamnese';
   }catch(_){if(atual())erro='Não foi possível carregar a anamnese. Tente novamente.';}
   finally{if(atual()){ocupado=false;pintar();}}
  }
  async function concluir(){
   if(!atual()||etapa!=='anamnese'||ocupado||Object.keys(conflitos).length)return;
   const anamnese={...rascunho,alergias:q('alergias').value.trim(),medicamentos:q('medicamentos').value.trim(),historico:q('historico').value.trim()};
   if(![anamnese.alergias,anamnese.medicamentos,anamnese.historico].some(Boolean)){
    erro='Preencha pelo menos um campo da anamnese antes de concluir.';pintar();return;
   }
   rascunho=anamnese;ocupado=true;erro='';pintar();
   try{
    let req=where('bf_prontuarios').update({anamnese}).eq('clinica_id',a.clinic).eq('id',ficha).eq('paciente_ref',paciente).eq('segmento','biomedicina');
    if(!anterior.atualizado_em)throw Error('Falta a versão atual da anamnese');
    req=req.eq('atualizado_em',anterior.atualizado_em);
    const r=await req.select('id').maybeSingle();
    if(!atual())return;
    if(r.error)throw r.error;
    if(r.data?.id!==ficha){await reconciliar();return;}
    go('bfclinico',ficha);
   }catch(_){if(atual())erro='Não foi possível confirmar a anamnese. O prontuário ainda não foi aberto.';}
   finally{if(atual()){ocupado=false;pintar();}}
  }
  function html(){
   if(!atual())return '';
   const passos=['Foto','Evolução','Aplicação','Anamnese'];
   const n={escolha:0,foto:0,visual:0,evolucao:1,aplicacao:2,'aplicacao-salva':2,anamnese:3}[etapa];
   let conteudo='';
   if(etapa==='escolha'){
    const nomes=az(S.pacientes).map(p=>'<option value="'+e(p.id)+'"'+(String(p.id)===paciente?' selected':'')+'>'+e(p.nome)+(p.codigo?' ('+e(p.codigo)+')':'')+'</option>');
    conteudo='<label>Paciente<select id="bf-tr-paciente"'+(ocupado?' disabled':'')+'><option value="">Selecione o paciente</option>'+nomes.join('')+'</select></label>'+btn('iniciar',ocupado?'Vinculando…':'Ir para a foto',ocupado||!paciente);
   }else if(etapa==='foto')conteudo='<p>Capture ou selecione a foto, confirme o paciente e salve. O Modo Foto abrirá com a imagem.</p>';
   else if(etapa==='visual')conteudo='<p role="status">Foto salva. Você pode ampliar, girar ou marcar a imagem antes de continuar.</p>'+btn('avancar-foto','Continuar para evolução');
   else if(etapa==='evolucao')conteudo=area('evolucao','Descrição do atendimento',rascunho.conteudo)+
    '<label class="bf-em-confirma"><input id="bf-tr-intercorrencia" type="checkbox"'+(rascunho.intercorrencia?' checked':'')+'> Houve intercorrência</label>'+btn('evoluir',ocupado?'Salvando…':'Salvar evolução',ocupado);
   else if(etapa==='aplicacao')conteudo='<p>Registre abaixo a aplicação já realizada. O sistema não indica produto, dose, técnica ou local de aplicação.</p>';
   else if(etapa==='aplicacao-salva')conteudo='<p role="status">Aplicação registrada. Você pode incluir outra antes de continuar.</p>'+btn('ir-anamnese',ocupado?'Carregando…':'Ir para anamnese',ocupado||aplicacaoPendente());
   else conteudo=campo('alergias','Alergias',rascunho.alergias)+campo('medicamentos','Medicamentos em uso',rascunho.medicamentos)+area('historico','Histórico clínico',rascunho.historico)+htmlConflitos()+btn('concluir',ocupado?'Salvando…':'Concluir e abrir prontuário',ocupado||Object.keys(conflitos).length>0);
   const nome=etapa==='escolha'?'':S.pacientes.find(p=>String(p.id)===paciente)?.nome||'Paciente selecionado';
   return '<section class="card bf-em-bloco" id="bf-tr-painel"><h2>Atendimento guiado</h2>'+
    (nome?'<p>Paciente: <strong>'+e(nome)+'</strong></p>':'')+
    '<ol aria-label="Etapas do atendimento" class="bf-tr-passos">'+passos.map((x,i)=>'<li'+(i===n?' aria-current="step"':'')+'>'+x+'</li>').join('')+'</ol>'+
    conteudo+(erro?'<p role="alert" class="note">'+e(erro)+'</p>':'')+
    btn('sair',etapa==='escolha'?'Voltar ao mapa':'Sair do atendimento guiado',ocupado||aplicacaoPendente())+'</section>';
  }
  function montar(){
   if(!atual())return;
   const click=(k,f)=>q(k)?.addEventListener('click',f);
   const escolha=q('paciente');
   escolha?.addEventListener('change',()=>{paciente=escolha.value;q('iniciar').disabled=!paciente;});
   const evo=q('evolucao'),inc=q('intercorrencia');
   if(evo){evo.required=true;evo.addEventListener('input',()=>{if(atual())rascunho.conteudo=evo.value;});}
   inc?.addEventListener('change',()=>{if(atual())rascunho.intercorrencia=inc.checked;});
   for(const k of ['alergias','medicamentos','historico']){
    const c=q(k);c?.addEventListener('input',()=>{if(atual())rascunho={...rascunho,[k]:c.value};});
   }
   for(const [k,c] of Object.entries(conflitos)){
    const campoAtual=q(k);if(campoAtual)campoAtual.disabled=true;
    q('revisar-'+k)?.addEventListener('change',ev=>{
     if(!atual()||ocupado||!['local','remoto'].includes(ev.currentTarget.value))return;
     rascunho[k]=c[ev.currentTarget.value];delete conflitos[k];
     if(!Object.keys(conflitos).length)erro='Revisão concluída. Confira os campos antes de salvar.';
     pintar();q(k)?.focus();
    });
   }
   click('iniciar',iniciar);click('avancar-foto',avancarFoto);click('evoluir',salvarEvolucao);
   click('ir-anamnese',abrirAnamnese);click('concluir',concluir);
   click('sair',()=>{if(!atual()||ocupado||aplicacaoPendente())return;
    if(etapa!=='escolha'&&!window.confirm('Sair do atendimento guiado? Os registros já salvos permanecem na ficha.'))return;
    desvincular();
   });
  }
  return {status,html,montar,fotoSalva,aplicacaoSalva};
 }
 window.BFAtendimentoBio1519=Object.freeze({disponivel:()=>!!conta(),criar});
 document.head.insertAdjacentHTML('beforeend','<style>.bf-tr-passos{margin:0;padding-left:24px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 25px}.bf-tr-passos [aria-current=step]{font-weight:750;color:var(--acc)}@media(min-width:760px){.bf-tr-passos{grid-template-columns:repeat(4,minmax(0,1fr))}}</style>');
})();
