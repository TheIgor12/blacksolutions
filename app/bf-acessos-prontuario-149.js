/* BlackFlow | Trilha de prontuário. Registra ações no servidor, sem copiar
   conteúdo clínico. A consulta pertence à clínica. Não amplia acesso, não
   diagnostica, não indica dose, técnica ou local e não prevê resultado. */
(function(){
 'use strict';
 if(window.__bfAcessosProntuario||typeof NV==='undefined'||typeof UI==='undefined')return;
 window.__bfAcessosProntuario=true;
 const TELA='acessosprontuario',who=()=>NV.sessao?.user?.id;
 const contexto=()=>({c:NV.clinicaId,u:who(),sb:NV.sb});
 const ativo=({c,u,sb})=>!!(c&&u&&sb&&!UI.auth&&NV.ativa&&!NV.offline&&c===NV.clinicaId&&u===who()&&sb===NV.sb);
 const q=id=>document.getElementById(id),safe=x=>esc(String(x??''));
 const alerta=()=>toast('Não foi possível confirmar o registro de acesso. Tente novamente com a sincronização ativa.');
 const orig=()=>window.pywebview?'aplicativo':'navegador';
 const admin=()=>ativo(contexto())&&NV.papel==='admin'&&!soAgenda();
 const nomes={
  ficha_aberta:'Abertura de ficha',evolucao_lida:'Leitura de evolução',odontograma_lido:'Abertura de odontograma',mapa_lido:'Abertura do mapa estético',
  anexo_aberto:'Visualização de anexo',documento_exportado:'Impressão ou exportação de documento',ficha_gravada:'Gravação de ficha',
  anamnese_gravada:'Gravação de anamnese',evolucao_gravada:'Gravação de evolução',odontograma_gravado:'Gravação de odontograma',mapa_gravado:'Gravação do mapa estético',
  anexo_gravado:'Gravação de anexo',facial_lido:'Visualização do registro facial',facial_gravado:'Gravação do registro facial',facial_excluido:'Exclusão do registro facial',
  documento_gravado:'Gravação de documento',procedimento_gravado:'Gravação de procedimento',clinico_excluido:'Exclusão de registro'
 };
 const canais={navegador:'Navegador',aplicativo:'Aplicativo',robo:'Robô'};
 /* Quem acabou de ser cadastrado ainda nao esta na nuvem, e o servidor so
    registra a abertura de quem ja chegou. Envia agora e espera, no maximo 8 s. */
 async function esperarEnvio(id,a){
  const k='pacientes:'+id,fim=Date.now()+8000;
  if(!NV.hashes||typeof enviar!=='function')return;
  while(ativo(a)&&!NV.hashes[k]&&!NV.conflitos?.[k]&&Date.now()<fim){
   try{await enviar()}catch{}
   if(!NV.hashes[k])await new Promise(r=>setTimeout(r,NV.ocupado?200:1500));
  }
 }
 async function registrar({paciente=null,ficha=null,acao}){
  const a=contexto();if(!ativo(a)||(!paciente&&!ficha))return false;
  if(paciente)await esperarEnvio(String(paciente),a);
  if(!ativo(a))return false;
  try{
   const args={c:a.c,p:paciente===null?null:String(paciente),f:ficha,ac:acao,fonte:orig()};
   let req=a.sb.rpc('bf_auditar_leitura_prontuario',args);
   if(typeof req?.abortSignal==='function'&&typeof AbortSignal.timeout==='function')req=req.abortSignal(AbortSignal.timeout(4200));
   const {data,error}=await req;
   return !error&&data===true&&ativo(a);
  }catch{return false;}
 }
 window.bfAuditarLeituraPaciente=(paciente,acao)=>registrar({paciente,acao});
 window.bfAuditarDocumentoPaciente=async pid=>{
  if(!pid)return true; // documento manual sem vínculo em ficha não inventa paciente
  const ok=await registrar({paciente:pid,acao:'documento_exportado'});if(!ok)alerta();return ok;
 };
 window.bfAuditarAberturaProntuario=(ficha,tela)=>registrar({ficha,acao:({bfclinico:'ficha_aberta',odontomapa:'odontograma_lido',estetmapa:'mapa_lido'})[tela]});
 window.bfAuditarLeituraFicha=(ficha,acao)=>registrar({ficha,acao});
 if(typeof window.bfShowPatient==='function'){
  const antes=window.bfShowPatient;
  let visita=0;
  window.bfShowPatient=async function(id){
   const a=contexto(),v=++visita,tela=UI.view;
   const vigente=()=>ativo(a)&&v===visita&&UI.view===tela;
   if(!await registrar({ficha:id,acao:'ficha_aberta'})){if(vigente())alerta();return;}
   if(!vigente())return;
   if(!await registrar({ficha:id,acao:'evolucao_lida'})){if(vigente())alerta();return;}
   if(vigente())return antes.call(this,id);
  };
 }

 // A ficha geral usa um identificador legado e não exige uma ficha UUID.
 // Cada visita é independente. Renderizações da mesma aba não repetem o evento.
 let estadoFicha=null;
 if(typeof vPaciente==='function'){
  const antes=vPaciente;
  vPaciente=function(){
   if(!NV.ativa||UI.auth||soAgenda()||!pac(UI.param))return antes.apply(this,arguments);
   const a=contexto(),id=String(UI.param??''),aba=String(UI.pacTab||'geral');
   if(!estadoFicha||estadoFicha.id!==id||estadoFicha.c!==a.c||estadoFicha.u!==a.u||estadoFicha.sb!==a.sb){
    estadoFicha={...a,id,ok:new Set(),pendente:new Map(),falha:new Set()};
   }
   const st=estadoFicha;
   const chaves=['ficha_aberta'];
   if(pode('clinico')&&['evolucao','prontuario'].includes(aba))chaves.push('evolucao_lida');
   if(pode('clinico')&&['fotos','exames','documentos'].includes(aba))chaves.push('anexo_aberto');
   const falta=chaves.find(x=>!st.ok.has(x));
   if(!falta)return antes.apply(this,arguments);
   if(!st.pendente.has(falta)&&!st.falha.has(falta)){
    const trabalho=registrar({paciente:id,acao:falta}).then(ok=>{
     if(estadoFicha!==st||UI.view!=='paciente'||String(UI.param)!==id)return;
     st.pendente.delete(falta);
     (ok?st.ok:st.falha).add(falta);
     render();
    });
    st.pendente.set(falta,trabalho);
   }
   return '<div class="page"><div class="card" role="status">'+
    (st.falha.has(falta)?'Não foi possível registrar a abertura desta tela. Confira a conexão do BlackFlow. <button class="btn" onclick="bfRepetirAberturaAuditoria()">Tentar novamente</button>':
     'Registrando a abertura da ficha…')+'</div></div>';
  };
  window.bfRepetirAberturaAuditoria=()=>{estadoFicha?.falha.clear();render();};
 }
 function limpar(e){return /[=+\-@\t\r\n]/.test(String(e??'').trimStart()[0]||'')?"'"+String(e??''):String(e??'');}
 function csv(l){
  const qt=s=>'"'+limpar(s).replaceAll('"','""')+'"';
  return '\uFEFF'+[['Data e hora ISO', 'Paciente', 'Identificador do paciente', 'Usuário','Identificador do usuário','Ação','Origem'],
   ...l.map(x=>[x.aberto_em,x.paciente_nome,x.paciente_ref,x.usuario_nome,x.usuario_id,nomes[x.acao]||x.acao,canais[x.origem]||x.origem])]
    .map(x=>x.map(qt).join(';')).join('\r\n');
 }
 function escaparHora(t){const d=new Date(t);return Number.isFinite(d.valueOf())?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'long',timeZone:'America/Sao_Paulo'}).format(d):'';}
 let revisao=0,busca=null;
 const limpabusca=()=>{revisao++;busca=null;};
 function desenharConsulta(){
  limpabusca();
  const data=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(t);
  const hoje=new Date(),de=new Date(hoje.getTime()-29*86400000);
  const pessoas=(S.pacientes||[]).map(p=>'<option value="'+safe(p.id)+'">'+safe(p.nome)+'</option>').join('');
  q('app').innerHTML=shell('<div class="page"><div class="card"><h2>Acessos a prontuários</h2><p>Veja quem abriu ou gravou uma ficha desta clínica. A consulta não mostra o conteúdo dos atendimentos.</p>'+
   '<div class="fgrid"><label>De<input id="bf-aud-de" class="inp" type="date" value="'+data(de)+'"></label>'+
   '<label>Até<input id="bf-aud-ate" class="inp" type="date" value="'+data(hoje)+'"></label>'+
   '<label>Paciente<select class="inp" id="bf-aud-p"><option value="">Todos</option>'+pessoas+'</select></label>'+
   '<label>Usuário<select class="inp" id="bf-aud-u"><option value="">Todos</option></select></label></div>'+
   '<button type="button" class="btn" id="bf-aud-ver">Consultar</button> '+
   '<button type="button" class="btn ghost" id="bf-aud-csv" disabled>Exportar CSV</button> '+
   '<button type="button" class="btn ghost" id="bf-aud-mais" hidden disabled>Ver mais</button>'+
   '<p id="bf-aud-msg" role="status"></p><div id="bf-aud-lista" style="overflow-x:auto"></div></div></div>');
  q('bf-aud-ver').onclick=()=>consultar(false);q('bf-aud-mais').onclick=()=>consultar(true);q('bf-aud-csv').onclick=exportar;
  for(const id of ['de','ate','p','u'])q('bf-aud-'+id).onchange=()=>{limpabusca();q('bf-aud-csv').disabled=true;q('bf-aud-mais').hidden=true;q('bf-aud-lista').replaceChildren();q('bf-aud-msg').textContent='Toque em Consultar para aplicar os filtros.';};
  const a=contexto(),u=q('bf-aud-u');
  void (async()=>{
   try{
    const {data,error}=await a.sb.from('membros').select('user_id,nome,email').eq('clinica_id',a.c).limit(500);
    if(error||!ativo(a)||!admin()||!u.isConnected)return;
    for(const m of data||[])u.add(new Option(m.nome||m.email||m.user_id,m.user_id));
   }catch{}
  })();
  void consultar(false);
  if(typeof fonteAplicar==='function')fonteAplicar();
 }
 async function consultar(mais){
  if(!admin()||UI.view!==TELA||!q('bf-aud-ver')||(mais&&!busca?.anterior))return;
  const a=contexto(),n=++revisao,ver=q('bf-aud-ver'),msg=q('bf-aud-msg'),list=q('bf-aud-lista'), proximo=q('bf-aud-mais');
  const args=mais?{...busca.args,anterior:busca.anterior}:{c:a.c,de:q('bf-aud-de').value||null,ate:q('bf-aud-ate').value||null,
   p:q('bf-aud-p').value||null,u:q('bf-aud-u').value||null,anterior:null};
  if(args.de&&args.ate&&args.de>args.ate){msg.textContent='A data inicial deve vir antes da final.';return;}
  const anterior=mais?busca.linhas:[];
  ver.disabled=proximo.disabled=q('bf-aud-csv').disabled=true;
  msg.textContent='Consultando…';
  const vigente=()=>revisao===n&&ativo(a)&&admin()&&UI.view===TELA&&ver.isConnected;
  try{
   const {data,error}=await a.sb.rpc('bf_consultar_trilha_prontuario',args);
   if(!vigente())return;
   if(error||!Array.isArray(data))throw Error();
   const linhas=anterior.concat(data);busca={args,linhas,anterior:data.length===500?data.at(-1)?.id:null};
   msg.textContent=linhas.length+' registro(s) carregado(s). A exportação inclui somente os registros carregados.';
   list.innerHTML=linhas.length?'<table><thead><tr><th>Data e hora</th><th>Paciente</th><th>Usuário</th><th>Ação</th><th>Origem</th></tr></thead><tbody>'+
    linhas.map(x=>'<tr>'+[escaparHora(x.aberto_em),x.paciente_nome,x.usuario_nome,nomes[x.acao]||x.acao,canais[x.origem]||x.origem]
    .map(v=>'<td>'+safe(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Nenhum registro neste filtro.</p>';
   q('bf-aud-csv').disabled=!linhas.length;proximo.hidden=!busca.anterior;
  }catch{if(vigente()){busca=null;list.replaceChildren();proximo.hidden=true;msg.textContent='Não foi possível consultar a trilha.';}}
  finally{if(ver.isConnected){ver.disabled=false;proximo.disabled=false;}}
 }
 function exportar(){
  if(!admin()||UI.view!==TELA||!busca?.linhas.length)return;
  download('acessos-prontuarios.csv',new Blob([csv(busca.linhas)],{type:'text/csv;charset=utf-8;'}));
 }
 if(typeof menuItens==='function'&&typeof render==='function'){
  const menuAntes=menuItens,renderAntes=render;
  menuItens=function(){const menu=menuAntes();return admin()?menuOrdem(menu.concat([[TELA,'Acessos a prontuários','file']])):menu;};
  render=function(){
   if(UI.view!=='paciente')estadoFicha=null;
   if(UI.view!==TELA){if(busca)limpabusca();return renderAntes();}
   if(!admin()){UI.view='agenda';return renderAntes();}
   return desenharConsulta();
  };
 }
})();
