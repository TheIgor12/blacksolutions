/* BlackFlow 1.11.0 - módulos clínicos e fiscal. Operações respeitam RLS do Supabase. */
(function(){
"use strict";
if(typeof SEGMENTOS==='undefined')return;
SEGMENTOS.odontologia={nome:'Odontologia',pessoa:'Paciente',pessoas:'Pacientes',desc:'Prontuários, odontogramas, exames, convênios e rastreabilidade de materiais.'};
SEGMENTOS.biomedicina={nome:'Biomedicina',pessoa:'Paciente',pessoas:'Pacientes',desc:'Biomedicina Estética: procedimentos, prontuários, imagens e controle de produtos.'};
const views=['bfclinico','bfcatalogo','bfconvenios','bflotes','bffiscal'];
const clinical=()=>['odontologia','biomedicina'].includes(S.config.segmento);
const admin=()=>NV.papel==='admin'||!!NV.mestre;
const cn=()=>NV.clinicaId;
const h=s=>esc(String(s??''));
const get=id=>document.getElementById(id)?.value?.trim()||'';
const choose=(id,vals)=>'<select id="'+id+'" class="inp" style="min-width:180px;max-width:100%">'+vals.map(v=>'<option value="'+h(v[0])+'">'+h(v[1])+'</option>').join('')+'</select>';
const field=(id,label,value='',type='text')=>'<label style="display:inline-block;min-width:170px;flex:1"><small>'+h(label)+'</small><input class="inp" id="'+id+'" value="'+h(value)+'" type="'+type+'" style="width:100%"></label>';
const flex=x=>'<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:8px 0">'+x+'</div>';
const button=(title,js)=>'<button class="btn sm" onclick="'+js+'">'+h(title)+'</button>';
const note=s=>'<div class="note" style="margin:12px 0">'+s+'</div>';
const box=(title,content)=>'<div class="card" style="margin:12px 0"><h3>'+h(title)+'</h3>'+content+'</div>';
const body=s=>{const el=document.getElementById('bfcontent');if(el)el.innerHTML=s;};
const err=e=>toast('Não foi possível concluir: '+String(e?.message||e).slice(0,160));
const patientLabel=x=>S.pacientes.find(p=>String(p.id)===String(x))?.nome||String(x);
async function sel(t,cols='*',where={},order=''){
 let q=NV.sb.from(t).select(cols);Object.entries(where).forEach(([k,v])=>q=q.eq(k,v));
 if(order)q=q.order(order,{ascending:false});
 const r=await q;if(r.error)throw r.error;return r.data||[];
}
async function add(t,item){const r=await NV.sb.from(t).insert(item).select();if(r.error)throw r.error;return r.data||[];}
async function update(t,item,where){let q=NV.sb.from(t).update(item);Object.entries(where).forEach(([k,v])=>q=q.eq(k,v));const r=await q.select();if(r.error)throw r.error;return r.data||[];}
const patientOptions=()=>S.pacientes.map(p=>[p.id,p.nome||'Paciente']);
const rows=(headers,data)=>'<div style="overflow:auto"><table class="tbl"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+data.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const who=()=>NV.sessao?.user?.id;
window.bfCatalogImport=async function(){
 try{
  const l=await sel('bf_catalogo_servicos','codigo,categoria,nome',{segmento:S.config.segmento});
  const names=new Set(S.servicos.map(s=>s.nome?.toLowerCase()));
  let count=0;
  l.forEach(x=>{if(names.has(x.nome.toLowerCase()))return;
   S.servicos.push({id:uid(),nome:x.nome,categoria:x.categoria,codigoCatalogo:x.codigo,preco:0,duracao:30,ativo:true,comissao:''});
   names.add(x.nome.toLowerCase());count++;
  });
  if(count)save();
  toast(count+' procedimentos adicionados à tabela da clínica. Configure seus preços.');
  render();
 }catch(e){err(e)}
};
async function catalog(){
 if(!clinical())return body(note('Disponível para Odontologia e Biomedicina.'));
 const l=await sel('bf_catalogo_servicos','codigo,categoria,nome,observacao',{segmento:S.config.segmento});
 const groups=[...new Set(l.map(x=>x.categoria))];
 body(note('Catálogo inicial: cada serviço exige habilitação profissional e conformidade com as normas dos conselhos. Preços e tempos devem ser definidos pela clínica.')+
 box('Serviços do segmento — '+l.length,button('Incluir todos na tabela de preços','bfCatalogImport()')+
 groups.map(cat=>'<details style="border-top:1px solid #ddd;padding:8px"><summary><b>'+h(cat)+'</b> ('+l.filter(x=>x.categoria===cat).length+')</summary>'+l.filter(x=>x.categoria===cat).map(x=>'<p>'+h(x.nome)+'</p>').join('')+'</details>').join('')));
}
async function clinicalHome(){
 if(!clinical())return body(note('Disponível somente para os segmentos clínicos.'));
 const professionals=await sel('bf_profissionais','id,nome,user_id,conselho,inscricao,uf,ativo',{clinica_id:cn(),segmento:S.config.segmento});
 const active=professionals.some(p=>p.user_id===who()&&p.ativo);
 let display='';
 if(!active){
  display+=note('<b>Acesso clínico restrito.</b> Cadastre o profissional vinculado à conta antes de visualizar prontuários. O cadastro informado deve ser validado documentalmente pelo responsável da clínica.');
  if(admin())display+=box('Cadastro de profissional',flex(field('bfnome','Nome completo')+field('bfregistro','Número '+(S.config.segmento==='odontologia'?'CRO':'CRBM')+' (opcional)')+field('bfuf','UF do conselho (opcional)'))+
    field('bfhab','Habilitações registradas, separadas por vírgula')+button('Cadastrar','bfSaveProfessional()'));
  return body(display);
 }
 const l=await sel('bf_prontuarios','id,paciente_ref,segmento,atualizado_em',{clinica_id:cn(),segmento:S.config.segmento},'atualizado_em');
 display+=note('Registros clínicos são sigilosos, têm controle de acesso e histórico de alterações. Os documentos são rascunhos sujeitos à revisão do profissional.');
 display+=box('Prontuários — '+l.length,flex(choose('bfpatient',patientOptions())+button('Abrir / criar','bfOpenPatient()'))+
 rows(['Paciente','Atualizado','Ação'],l.map(p=>[h(patientLabel(p.paciente_ref)),h(new Date(p.atualizado_em).toLocaleDateString('pt-BR')),button('Abrir',"bfShowPatient('"+p.id+"')")])));
 body(display);
}
window.bfSaveProfessional=async function(){
 if(!admin())return toast('Apenas administradores.');
 try{
  const nome=get('bfnome'),inscricao=get('bfregistro'),uf=get('bfuf').toUpperCase();
  /* 17/12/2026, decisao do Igor: numero do conselho e UF sao opcionais. */
 if(nome.length<4||(uf&&!/^[A-Z]{2}$/.test(uf)))return toast('Confira o nome e, se informar, a UF com duas letras.');
  await add('bf_profissionais',{clinica_id:cn(),user_id:who(),segmento:S.config.segmento,nome,inscricao,uf,
    conselho:S.config.segmento==='odontologia'?'CRO':'CRBM',habilitacoes:get('bfhab').split(',').map(x=>x.trim()).filter(Boolean)});
  toast('Profissional cadastrado. Documentos de habilitação devem ser conferidos.');render();
 }catch(e){err(e)}
};
window.bfOpenPatient=async function(){
 try{
  const id=get('bfpatient');if(!id)return toast('Escolha o paciente.');
  let l=await sel('bf_prontuarios','id',{clinica_id:cn(),segmento:S.config.segmento,paciente_ref:id});
  if(!l.length)l=await add('bf_prontuarios',{clinica_id:cn(),segmento:S.config.segmento,paciente_ref:id,anamnese:{}});
  await window.bfShowPatient(l[0].id);
 }catch(e){err(e)}
};
/* Anotação clínica rápida: um registro canônico, sem copiar para a ficha local. */
const segmentosNota=new Set(['biomedicina','odontologia']);
const podeEvolucaoEspecializada=()=>clinical()&&!soAgenda()&&pode('clinico')&&
 (S.config.segmento==='biomedicina'?podeTela('bfclinico'):podeTela('prontuarios'));
window.bfPodeAbrirEvolucaoEspecializada=()=>podeEvolucaoEspecializada()&&NV.ativa&&!NV.offline&&!!NV.sb&&!!cn()&&!!who()&&!UI.auth;
window.bfAbrirEvolucaoEspecializada=async function(pid){
 if(!window.bfPodeAbrirEvolucaoEspecializada()||UI.view!=='paciente'||String(UI.param)!==String(pid)||UI.pacTab!=='evolucao')return;
 const paciente=pac(pid);if(!paciente)return;
 const ctx=contextoNota(pid,paciente.nome,()=>window.bfPodeAbrirEvolucaoEspecializada()&&UI.view==='paciente'&&String(UI.param)===String(pid)&&UI.pacTab==='evolucao');
 if(!ctx)return;
 try{
  const l=await sel('bf_prontuarios','id',{clinica_id:ctx.clinic,segmento:ctx.seg,paciente_ref:ctx.pid});
  if(!ctx.atual())return;
  if(l.length!==1||!uuidFicha(l[0].id))return toast('Prontuário especializado não encontrado ou sem acesso. Nenhum prontuário foi criado.');
  UI.bfEvoOrigem={id:l[0].id,pid:ctx.pid,clinica:ctx.clinic,usuario:who(),foco:true};
  go('bfclinico',l[0].id);
 }catch(e){if(ctx.atual())err(e)}
};
const uuidFicha=id=>/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(String(id||''));
const paineisNota=new WeakMap();
let dialogoNota=null, notaAgendada=false;
const notaNode=(tag,classe,texto)=>{
 const el=document.createElement(tag);if(classe)el.className=classe;
 if(texto!==undefined)el.textContent=texto;return el;
};
function contextoNota(pid,nome,vigente=()=>true){
 const seg=S.config.segmento,client=NV.sb,clinic=NV.clinicaId;
 const uid=NV.sessao?.user?.id;
 if(!pid||!segmentosNota.has(seg)||!client||!clinic||!uid||UI.auth||!NV.ativa||NV.offline||!pode('clinico')||soAgenda())return null;
 return {pid:String(pid),nome:String(nome||'Paciente'),seg,client,clinic,
  atual:()=>vigente()&&!UI.auth&&NV.ativa&&!NV.offline&&NV.sb===client&&NV.clinicaId===clinic&&
   NV.sessao?.user?.id===uid&&S.config.segmento===seg&&pode('clinico')&&!soAgenda()};
}
async function chamarNota(ctx,acao,texto,req,cursor){
 if(!ctx.atual())throw Error('contexto');
 const args={c:ctx.clinic,p:ctx.pid,s:ctx.seg,acao};
 if(acao==='salvar')Object.assign(args,{texto,requisicao:req});
 if(acao==='ler'&&cursor)Object.assign(args,{antes_de:cursor.data,antes_id:cursor.id});
 const r=await ctx.client.rpc('bf_anotacoes_clinicas',args);
 if(!ctx.atual()||r.error)throw Error('Não confirmado');
 return r.data;
}
const dataNota=n=>{
 const d=new Date(n);return Number.isFinite(+d)?d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'Horário indisponível';
};
function botaoNota(texto,classe=''){
 const b=notaNode('button','bf-nc-btn '+classe,texto);b.type='button';return b;
}
async function lerNotas(container,ctx,adicionar=false){
 const p=paineisNota.get(container);if(!p||!ctx.atual()||!container.isConnected)return;
 const cursor=adicionar?p.cursor:null;if(adicionar&&!cursor)return;
 const vez=++p.vez;p.status.textContent='Carregando anotações…';p.tentar.hidden=true;p.mais.hidden=true;
 try{
  const dados=await chamarNota(ctx,'ler',null,null,cursor);
  if(!ctx.atual()||!container.isConnected||vez!==p.vez)return;
  if(!Array.isArray(dados?.notas))throw Error('Notas não confirmadas');
  if(!adicionar)p.lista.replaceChildren();
  const pagina=dados.notas.slice(0,50);
  pagina.forEach(n=>{
   const item=notaNode('li','bf-nc-item');
   item.append(notaNode('strong','',n.autor||'Profissional clínico'),notaNode('time','',dataNota(n.data)),notaNode('p','',n.texto||''));
   p.lista.append(item);
  });
  p.cursor=dados.notas.length>50?pagina[49]:null;p.mais.hidden=!p.cursor;
  p.status.textContent=p.lista.children.length?'':'Nenhuma anotação clínica ainda.';
 }catch(_){
  if(ctx.atual()&&container.isConnected&&vez===p.vez){if(!adicionar)p.lista.replaceChildren();p.status.textContent='Não consegui carregar as anotações.';p.tentar.hidden=false;p.tentar.onclick=()=>lerNotas(container,ctx,adicionar);}
 }
}
function montarNotas(container,ctx){
 if(!container||!ctx||!ctx.atual()||paineisNota.has(container))return;
 container.classList.add('bf-nc-painel');container.setAttribute('aria-label','Anotações clínicas');
 const titulo=notaNode('h3','','Anotações clínicas');
 const status=notaNode('p','bf-nc-info');status.setAttribute('role','status');
 const tentar=botaoNota('Tentar novamente');tentar.hidden=true;
 const lista=notaNode('ol','bf-nc-lista');
 const mais=botaoNota('Carregar anotações anteriores');mais.hidden=true;mais.onclick=()=>lerNotas(container,ctx,true);
 paineisNota.set(container,{ctx,status,lista,tentar,mais,vez:0,cursor:null});container.append(titulo,status,tentar,lista,mais);
 tentar.onclick=()=>lerNotas(container,ctx);lerNotas(container,ctx);
}
function abrirNota(ctx,origem){
 if(!ctx?.atual()||dialogoNota||typeof HTMLDialogElement==='undefined')return;
 const dialog=notaNode('dialog','bf-nc-dialog');
 if(typeof dialog.showModal!=='function'){toast('Abra num navegador atualizado para registrar a anotação.');return;}
 dialog.setAttribute('aria-labelledby','bf-nc-titulo');
 dialog.setAttribute('aria-describedby','bf-nc-paciente');
 const header=notaNode('header','bf-nc-header');
 const titulo=notaNode('h2','','Anotação clínica');titulo.id='bf-nc-titulo';
 const sair=botaoNota('×','bf-nc-x');sair.setAttribute('aria-label','Fechar anotação');
 header.append(titulo,sair);
 const form=notaNode('form','bf-nc-form');
 const meio=notaNode('div','bf-nc-meio');
 const info=notaNode('p','bf-nc-paciente','Paciente: '+ctx.nome);info.id='bf-nc-paciente';
 const guia=notaNode('p','bf-nc-info','Nota avulsa, sem vincular a agendamento ou procedimento.');
 const label=notaNode('label','','Escreva ou dite sua anotação');label.htmlFor='bf-nc-texto';
 const campo=notaNode('textarea','bf-nc-texto');campo.id='bf-nc-texto';campo.rows=6;campo.maxLength=4000;campo.required=true;campo.lang='pt-BR';
 campo.setAttribute('data-bf-ditado','');campo.setAttribute('data-bf-ditado-limite','4000');campo.setAttribute('aria-describedby','bf-nc-contador');
 const contador=notaNode('p','bf-nc-info','0 / 4.000 caracteres');contador.id='bf-nc-contador';
 const status=notaNode('p','bf-nc-estado');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 meio.append(info,guia,label,campo,contador,status);
 const rodape=notaNode('footer','bf-nc-rodape');
 const cancelar=botaoNota('Cancelar'), salvar=botaoNota('Salvar anotação','bf-nc-primario');salvar.type='submit';
 rodape.append(cancelar,salvar);form.append(meio,rodape);dialog.append(header,form);
 let req=null,pendente=null,salvando=false,descartar=false;
 const vv=window.visualViewport;
 const redimensionar=()=>{
  if(!vv||!dialog.open)return;
  if(innerHeight-vv.height>120&&vv.scale===1){
   dialog.style.maxHeight=Math.max(164,vv.height-16)+'px';
   dialog.style.margin='0 auto';
   dialog.style.top=(vv.offsetTop+8)+'px';
   dialog.style.bottom='auto';
  }else for(const k of ['max-height','margin','top','bottom'])dialog.style.removeProperty(k);
 };
 const atualizar=()=>{contador.textContent=campo.value.length.toLocaleString('pt-BR')+' / 4.000 caracteres';if(!pendente){descartar=false;cancelar.textContent='Cancelar';}};
 campo.addEventListener('input',atualizar);
 const fechar=()=>{
  if(salvando)return;
  if(campo.value.trim()&&!descartar){descartar=true;cancelar.textContent='Descartar e fechar';
   status.textContent=pendente?'O envio não foi confirmado. Confira o histórico ao fechar.':'A anotação não foi salva. Se quiser perder o texto, clique em Descartar e fechar.';
   cancelar.focus();return;}
  dialog.close();
 };
 sair.onclick=fechar;cancelar.onclick=fechar;
 dialog.addEventListener('cancel',e=>{e.preventDefault();fechar()});
 dialog.addEventListener('close',()=>{vv?.removeEventListener('resize',redimensionar);vv?.removeEventListener('scroll',redimensionar);campo.value='';dialog.remove();if(dialogoNota?.dialog===dialog)dialogoNota=null;if(origem?.isConnected)origem.focus();});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(salvando||!ctx.atual())return;
  const texto=pendente||campo.value.trim();
  if(!texto||texto.length>4000){campo.focus();return;}
  if(!req){if(typeof crypto.randomUUID!=='function'){status.textContent='Abra o BlackFlow com conexão segura.';return;}req=crypto.randomUUID();}
  pendente=texto;salvando=true;campo.readOnly=true;salvar.disabled=true;cancelar.disabled=true;sair.disabled=true;
  status.textContent='Salvando no prontuário…';
  try{
   const r=await chamarNota(ctx,'salvar',texto,req);
   if(r?.id!==req)throw Error('não confirmado');
   if(!ctx.atual())return;
   document.querySelectorAll('[data-bf-nc-historico]').forEach(n=>{
    const p=paineisNota.get(n);if(p?.ctx.clinic===ctx.clinic&&p?.ctx.seg===ctx.seg&&p?.ctx.pid===ctx.pid)lerNotas(n,p.ctx);
   });
   const aviso=notaNode('div','bf-nc-done','Anotação salva no prontuário.');aviso.setAttribute('role','status');
   document.body.append(aviso);setTimeout(()=>aviso.remove(),3200);
   dialog.close();
  }catch(_){
   if(ctx.atual())status.textContent='Não confirmei a gravação. Tente novamente sem alterar o texto ou feche e confira o histórico.';
  }finally{salvando=false;salvar.disabled=false;cancelar.disabled=false;sair.disabled=false;if(dialog.open&&ctx.atual()&&pendente)salvar.textContent='Tentar novamente';}
 });
 document.body.append(dialog);dialogoNota={dialog,ctx};
 try{dialog.showModal();vv?.addEventListener('resize',redimensionar);vv?.addEventListener('scroll',redimensionar);campo.focus();redimensionar();}catch(_){dialog.remove();dialogoNota=null;toast('Não foi possível abrir a anotação.');}
}
function atalhoNota(parent,ctx){
 if(!parent||!ctx||parent.querySelector('[data-bf-nc-atalho]'))return;
 const atalho=botaoNota('+ Anotação clínica','bf-nc-primario');atalho.dataset.bfNcAtalho='';
 atalho.onclick=()=>abrirNota(ctx,atalho);parent.append(atalho);
}
function ancorarNotaFicha(){
 notaAgendada=false;
 if(dialogoNota&&!dialogoNota.ctx.atual())dialogoNota.dialog.close();
 if(UI.view!=='paciente')return;
 const paciente=pac(UI.param),cab=document.querySelector('#app .phd');
 if(!paciente||!cab)return;
 const pid=String(paciente.id),ctx=contextoNota(pid,paciente.nome,()=>UI.view==='paciente'&&String(UI.param)===pid);
 if(!ctx||!ctx.atual())return;
 let at=cab.querySelector('.bf-nc-atalho-zona');
 if(at?.dataset.paciente!==pid){at?.remove();at=notaNode('div','bf-nc-atalho-zona');at.dataset.paciente=pid;cab.append(at);}
 atalhoNota(at,ctx);
 if(UI.pacTab!=='prontuario')return;
 const tabs=cab.nextElementSibling,pagina=tabs?.classList.contains('tabs')?tabs.nextElementSibling:null;
 if(!pagina?.classList.contains('page')||pagina.querySelector('[data-bf-nc-historico]'))return;
 const painel=notaNode('section');painel.dataset.bfNcHistorico='';pagina.prepend(painel);montarNotas(painel,ctx);
}
new MutationObserver(()=>{if(!notaAgendada){notaAgendada=true;queueMicrotask(ancorarNotaFicha);}})
 .observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
document.head.insertAdjacentHTML('beforeend',`<style>
.bf-nc-dialog{box-sizing:border-box;width:min(600px,calc(100vw - 24px));max-height:min(88vh,760px);max-height:min(88dvh,760px);margin:auto;padding:0;border:1px solid #d8d3e4;border-radius:18px;background:#ffffff;color:#211a2a;overflow:auto;box-shadow:0 24px 76px #1c0f3490}
.bf-nc-dialog::backdrop{background:#171023b8}
.bf-nc-header,.bf-nc-rodape{box-sizing:border-box;display:flex;gap:10px;align-items:center;justify-content:space-between;padding:14px 20px;background:#fbf9ff;border-bottom:1px solid #e2dced}
.bf-nc-header h2{font-size:20px;line-height:1.2;margin:0;min-width:0;color:#211a2a}
.bf-nc-form{width:100%;margin:0}.bf-nc-meio{padding:16px 20px}.bf-nc-meio label{display:block;font-weight:650;margin:14px 0 6px}
.bf-nc-paciente{font-weight:700;margin:0 0 5px;overflow-wrap:anywhere;color:#241433}
.bf-nc-info,.bf-nc-estado{font-size:14px;line-height:1.45;color:#4d435b;margin:6px 0;overflow-wrap:anywhere}
.bf-nc-estado:not(:empty){padding:8px 10px;background:#f3effb;border-radius:7px}
.bf-nc-texto{box-sizing:border-box;display:block;width:100%;min-height:100px;resize:vertical;padding:10px 12px;border:1px solid #665d79;border-radius:10px;background:#fff;color:#211a2a;font:inherit;font-size:16px;line-height:1.45}
.bf-nc-btn{box-sizing:border-box;min-width:44px;min-height:44px;padding:8px 14px;border:1px solid #665d79;border-radius:10px;background:#fff;color:#352348;font:inherit;font-size:14px;font-weight:680;line-height:1.25;cursor:pointer;white-space:normal;text-align:center}
.bf-nc-primario{background:#542795;border-color:#542795;color:#fff}.bf-nc-primario:hover{background:#432076}
.bf-nc-btn:focus-visible,.bf-nc-texto:focus-visible{outline:3px solid #7c3ab7;outline-offset:2px}
.bf-nc-x{font-size:23px;padding:0;flex:0 0 44px}.bf-nc-btn:disabled{opacity:.60;cursor:default}
.bf-nc-rodape{position:sticky;bottom:0;border-bottom:0;border-top:1px solid #e2dced;justify-content:flex-end;flex-wrap:wrap;padding-bottom:max(14px,env(safe-area-inset-bottom))}
.bf-nc-dialog .bfdf-mic{min-width:44px;min-height:44px;color:#352348}
.bf-nc-painel{padding:14px 16px;border:1px solid #e2dced;border-radius:12px;margin:12px 0;background:var(--card,#fff);max-width:100%;box-sizing:border-box}
.bf-nc-painel h3{margin:0 0 8px}.bf-nc-painel button[hidden]{display:none}.bf-nc-lista{list-style:none;margin:0;padding:0}.bf-nc-item{padding:10px 0;border-top:1px solid #e2dced;overflow-wrap:anywhere}
.bf-nc-item time{margin-inline-start:8px;font-size:13px;color:var(--mut,#4d435b)}.bf-nc-item p{white-space:pre-wrap;margin:6px 0 0;overflow-wrap:anywhere}
.bf-nc-atalho-zona{flex:0 0 auto}.bf-nc-done{position:fixed;inset:auto 12px 14px auto;z-index:9000;padding:12px 14px;border-radius:10px;background:#542795;color:#fff;max-width:calc(100vw - 24px)}
@media(max-width:520px){.bf-nc-header,.bf-nc-meio,.bf-nc-rodape{padding-left:13px;padding-right:13px}.bf-nc-rodape button{flex:1 1 110px}.bf-nc-atalho-zona{flex:1 1 100%}}
@media print{.bf-nc-dialog,.bf-nc-atalho-zona,.bf-nc-btn,.bf-nc-done{display:none!important}}
</style>`);
let bfFichaVisita=0;
window.bfShowPatient=async function(id){
 const visita=++bfFichaVisita, clinicaInicial=cn(), usuarioInicial=who(), telaInicial=UI.view;
 const vigente=()=>visita===bfFichaVisita&&clinicaInicial===cn()&&usuarioInicial===who()&&telaInicial===UI.view&&!UI.auth;
 try{
  const p=(await sel('bf_prontuarios','id,paciente_ref,segmento,anamnese',{id,clinica_id:cn(),segmento:S.config.segmento}))[0];
  if(!vigente())return;
  if(!p)return toast('Prontuário não encontrado.');
  const [ev,procedures,files,teeth,applications]=await Promise.all([
   sel('bf_evolucoes','conteudo,intercorrencia,criado_em',{prontuario_id:id},'criado_em'),
   sel('bf_procedimentos_realizados','codigo_servico,descricao,realizado_em',{prontuario_id:id},'realizado_em'),
   sel('bf_anexos_clinicos','tipo,nome_arquivo,storage_path,criado_em',{prontuario_id:id},'criado_em'),
   p.segmento==='odontologia'?sel('bf_odontogramas','dentes,observacao,criado_em',{prontuario_id:id},'criado_em'):Promise.resolve([]),
   p.segmento==='biomedicina'?NV.sb.from('bf_estetmapa_registros').select('sessao_data,tipo_registro,produto,observacoes').eq('clinica_id',clinicaInicial).eq('prontuario_id',id).order('sessao_data',{ascending:false}).order('criado_em',{ascending:false}).limit(50):Promise.resolve(null)
  ]);
  const an=p.anamnese||{};
  const catalog=await sel('bf_catalogo_servicos','codigo,nome,categoria',{segmento:p.segmento});
  if(!vigente())return;
  let output=box(patientLabel(p.paciente_ref),button('Voltar à lista',"go('bfclinico')")+
   note('Anotações salvas são rastreáveis. Evite inserir informações clínicas em documentos fiscais.'));
  const contextoAnotacao=contextoNota(p.paciente_ref,patientLabel(p.paciente_ref),vigente);
  if(contextoAnotacao)output+='<div id="bf-nota-atalho"></div><section data-bf-nc-historico id="bf-nota-historico"></section>';
  if(p.segmento==='biomedicina'&&window.BFFotoClinica149)output+='<div id="bf-foto-clinica-montar"></div>';
  output+=box('Anamnese',flex(field('bfalergias','Alergias',an.alergias)+field('bfmeds','Medicamentos em uso',an.medicamentos))+
   '<textarea id="bfanobs" data-bf-ditado spellcheck="false" lang="pt-BR" class="inp" style="width:100%;min-height:75px" placeholder="Histórico clínico">'+h(an.historico||'')+'</textarea>'+
   button('Salvar anamnese',"bfSaveAnamnesis('"+id+"')"));
  const origem=UI.bfEvoOrigem;
  const voltarComum=origem&&origem.id===id&&origem.pid===String(p.paciente_ref)&&origem.clinica===clinicaInicial&&origem.usuario===usuarioInicial;
  output+='<section id="bf-evolucao-especializada" tabindex="-1" aria-label="Evolução clínica">'+box('Evolução clínica',
   (voltarComum?'<button class="btn ghost sm" id="bf-retornar-evo-comum">Voltar à evolução da ficha comum</button>':'')+
   '<textarea id="bfevol" data-bf-ditado spellcheck="false" lang="pt-BR" class="inp" style="width:100%;min-height:80px"></textarea>'+
   '<label><input id="bfintercorrencia" type="checkbox"> Intercorrência</label> '+
   button('Registrar evolução',"bfSaveEvolution('"+id+"')")+
   rows(['Data','Conteúdo'],ev.map(x=>[h(new Date(x.criado_em).toLocaleString('pt-BR')),h(x.conteudo)])))+'</section>';
  output+=box('Procedimentos',flex(choose('bfproc',catalog.map(x=>[x.codigo,x.nome]))+field('bfprocdesc','Descrição clínica'))+
   button('Registrar procedimento',"bfSaveProcedure('"+id+"')")+
   rows(['Data','Serviço','Observação'],procedures.map(x=>[h(new Date(x.realizado_em).toLocaleDateString('pt-BR')),
    h(catalog.find(c=>c.codigo===x.codigo_servico)?.nome||x.codigo_servico),h(x.descricao)])));
  if(applications)output+=box('Aplicações registradas no mapa',applications.error?
   note('Não foi possível carregar as aplicações. Confira o mapa estético.'):(applications.data||[]).length?
   rows(['Data','Tipo','Produto','Observação'],applications.data.map(x=>[h(x.sessao_data?.split('-').reverse().join('/')),
    h(x.tipo_registro==='intramuscular_realizada'?'Intramuscular':'Mapa estético'),h(x.produto),h(x.observacoes)])):
   '<p>Nenhuma aplicação registrada no mapa.</p>');
  if(p.segmento==='odontologia'){
   const teethNumbers=[18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28,48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38];
   output+=box('Odontograma — numeração FDI',flex(choose('bfdente',teethNumbers.map(n=>[n,String(n)]))+
    choose('bfcondicao',[['sem_alteracoes','Sem alteração'],['carie','Cárie'],['restauracao','Restauração'],['ausente','Ausente'],['endodontia','Endodontia'],['implante','Implante'],['protese','Prótese'],['planejado','Tratamento planejado']])+
    field('bfdenteobs','Observação'))+button('Registrar marcação',"bfSaveTooth('"+id+"')")+
    rows(['Data','Marcações'],teeth.map(x=>[h(new Date(x.criado_em).toLocaleDateString('pt-BR')),h(JSON.stringify(x.dentes))])));
  }
  output+=box('Imagens e exames — arquivos privados',flex(choose('bftipoarquivo',[['fotografia','Fotografia'],['radiografia','Radiografia'],['dicom','DICOM'],['exame','Exame'],['outro','Outro']])+
   '<input id="bfarquivo" type="file" class="inp" accept="image/*,application/pdf,.dcm,.dicom">')+
   button('Anexar arquivo',"bfUploadFile('"+id+"')")+
   rows(['Tipo','Arquivo','Ação'],files.map(x=>[h(x.tipo),h(x.nome_arquivo),
    button('Abrir',"bfOpenFile('"+x.storage_path+"')")])));
  output+=box('Documentos em rascunho — não assinados',flex(choose('bfdoctype',[['termo','Termo'],['receituario','Receituário (rascunho)'],['atestado','Atestado (rascunho)'],['encaminhamento','Encaminhamento'],['relatorio','Relatório'],['orcamento','Orçamento']])+
   field('bfdoctitle','Título'))+'<textarea id="bfdoctext" class="inp" style="width:100%;min-height:80px"></textarea>'+
   note('Prescrições e documentos profissionais exigem revisão, competência legal e assinatura apropriada.')+
   button('Guardar rascunho',"bfSaveDocument('"+id+"')"));
  body(output);
  if(voltarComum){
   const retorno=document.getElementById('bf-retornar-evo-comum');
   if(retorno)retorno.onclick=()=>{
    if(!vigente()||!podeEvolucaoEspecializada()||!pac(origem.pid))return;
    UI.bfEvoOrigem=null;
    go('paciente',origem.pid);UI.pacTab='evolucao';render();
   };
   if(origem.foco){
    origem.foco=false;
    const secao=document.getElementById('bf-evolucao-especializada');
    secao?.focus({preventScroll:true});secao?.scrollIntoView({block:'start'});
   }
  }
  atalhoNota(document.getElementById('bf-nota-atalho'),contextoAnotacao);
  montarNotas(document.getElementById('bf-nota-historico'),contextoAnotacao);
  const mount=document.getElementById('bf-foto-clinica-montar'),actor=who(),clinic=cn(),client=NV.sb;
  if(mount&&client&&actor)window.BFFotoClinica149?.open(mount,
   ()=>vigente()&&mount.isConnected&&UI.view==='bfclinico'&&!UI.auth&&NV.ativa&&!NV.offline&&
    S.config.segmento==='biomedicina'&&pode('clinico')&&podeTela('bfclinico')&&who()===actor&&cn()===clinic&&NV.sb===client?
     {clinica:clinic,ficha:p.id,paciente:String(p.paciente_ref),usuario:actor,sb:client}:null);
 }catch(e){err(e)}
};
/* Toda marcacao clinica tem de chegar na evolucao do paciente.
   Antes disto, anamnese, procedimento e odontograma iam cada um para a sua
   tabela, e a profissional abria a aba Evolucao e nao via nada do que tinha
   acabado de fazer. So aparecia o que ela digitasse de novo, na mao.
   O registro automatico vai para os dois lugares: a evolucao do prontuario
   especializado e a aba Evolucao da ficha comum, que e a que ela abre. */
const MARCA_AUTO='[registro automatico]';
const corte=(s,n)=>{const t=String(s??'').trim();return t.length>n?t.slice(0,n-1)+'…':t};
async function registrarNaEvolucao(prontuarioId,pacienteRef,texto){
 const conteudo=MARCA_AUTO+' '+String(texto||'').trim();
 if(conteudo.length<=MARCA_AUTO.length+1)return;
 try{
  await add('bf_evolucoes',{clinica_id:cn(),prontuario_id:prontuarioId,conteudo,intercorrencia:false});
 }catch(e){
  // O ato clinico ja esta gravado. Nao some com o erro: a profissional precisa
  // saber que a evolucao nao recebeu, para registrar na mao se quiser.
  toast('Registrado, mas a evolução não recebeu: '+String(e?.message||e).slice(0,90));
  return false;
 }
 try{
  if(typeof S!=='undefined'&&Array.isArray(S.evolucoes)&&typeof uid==='function'&&typeof todayISO==='function'){
   S.evolucoes.push({id:uid(),pacienteId:String(pacienteRef??''),data:todayISO(),profissional:'',texto:conteudo});
   if(typeof save==='function')save();
  }
 }catch(e){/* a ficha comum e conveniencia; a do prontuario ja esta gravada */}
 return true;
}
async function fichaDe(id){
 try{return (await sel('bf_prontuarios','id,paciente_ref',{id,clinica_id:cn()}))[0]||null}
 catch(e){return null}
}
window.bfSaveAnamnesis=async id=>{try{
 const alergias=get('bfalergias'),medicamentos=get('bfmeds'),historico=get('bfanobs');
 await update('bf_prontuarios',{anamnese:{alergias,medicamentos,historico}},{id,clinica_id:cn()});
 const f=await fichaDe(id);
 await registrarNaEvolucao(id,f?.paciente_ref,'Anamnese atualizada. Alergias: '+
  (corte(alergias,200)||'não informado')+'. Medicamentos: '+(corte(medicamentos,200)||'não informado')+
  '. Histórico: '+(corte(historico,400)||'não informado')+'.');
 toast('Anamnese salva e lançada na evolução.');await bfShowPatient(id);
 }catch(e){err(e)}};
window.bfSaveEvolution=async id=>{try{
 const conteudo=get('bfevol');if(!conteudo)return toast('Descreva a evolução.');
 const intercorrencia=document.getElementById('bfintercorrencia').checked;
 await add('bf_evolucoes',{clinica_id:cn(),prontuario_id:id,conteudo,intercorrencia});
 // A evolucao escrita aqui tambem aparece na aba Evolucao da ficha comum, que
 // e onde a profissional procura. Duas listas que nao conversavam viravam duas
 // historias do mesmo paciente.
 try{
  const f=await fichaDe(id);
  if(typeof S!=='undefined'&&Array.isArray(S.evolucoes)&&typeof uid==='function'&&typeof todayISO==='function'){
   S.evolucoes.push({id:uid(),pacienteId:String(f?.paciente_ref??''),data:todayISO(),profissional:'',
    texto:(intercorrencia?'[intercorrência] ':'')+conteudo});
   if(typeof save==='function')save();
  }
 }catch(e){/* a do prontuario ja esta gravada */}
 toast('Evolução registrada.');await bfShowPatient(id);
 }catch(e){err(e)}};
window.bfSaveProcedure=async id=>{try{
 const codigo_servico=get('bfproc');if(!codigo_servico)return toast('Escolha o procedimento.');
 const descricao=get('bfprocdesc');
 await add('bf_procedimentos_realizados',{clinica_id:cn(),prontuario_id:id,codigo_servico,descricao,profissional_id:who()});
 const f=await fichaDe(id);
 const nome=S.servicos?.find(s=>String(s.codigoCatalogo||s.id)===String(codigo_servico))?.nome||codigo_servico;
 await registrarNaEvolucao(id,f?.paciente_ref,'Procedimento realizado: '+corte(nome,160)+
  (descricao?'. '+corte(descricao,400):'')+'.');
 toast('Procedimento registrado e lançado na evolução.');await bfShowPatient(id);
 }catch(e){err(e)}};
window.bfSaveTooth=async id=>{try{
 const d=get('bfdente'),estado=get('bfcondicao'),observacao=get('bfdenteobs');
 if(!d)return toast('Informe o dente.');
 await add('bf_odontogramas',{clinica_id:cn(),prontuario_id:id,dentes:{[d]:{estado,observacao}},observacao});
 const f=await fichaDe(id);
 await registrarNaEvolucao(id,f?.paciente_ref,'Odontograma: dente '+corte(d,8)+' marcado como '+
  corte(estado,80)+(observacao?'. '+corte(observacao,300):'')+'.');
 toast('Marcação registrada e lançada na evolução.');await bfShowPatient(id);
 }catch(e){err(e)}};
window.bfUploadFile=async id=>{try{
 const f=document.getElementById('bfarquivo')?.files[0];if(!f)return toast('Selecione um arquivo.');
 if(f.size>20971520)return toast('Limite de 20 MB.');
 const ext=(f.name.split('.').pop()||'bin').replace(/[^a-z0-9]/gi,'').slice(0,8);
 const path=cn()+'/'+id+'/'+crypto.randomUUID()+'.'+ext;
 const result=await NV.sb.storage.from('bf-prontuarios').upload(path,f,{upsert:false});
 if(result.error)throw result.error;
 try{await add('bf_anexos_clinicos',{clinica_id:cn(),prontuario_id:id,tipo:get('bftipoarquivo'),nome_arquivo:f.name,storage_path:path,mime_type:f.type||'application/octet-stream'})}
 catch(e){await NV.sb.storage.from('bf-prontuarios').remove([path]);throw e}
 toast('Arquivo privado anexado.');await bfShowPatient(id);
 }catch(e){err(e)}};
window.bfOpenFile=async path=>{try{
 const [clinica,ficha]=String(path||'').split('/');
 if(clinica!==cn()||!ficha||(window.bfAuditarLeituraFicha&&!await window.bfAuditarLeituraFicha(ficha,'anexo_aberto')))return toast('Não foi possível confirmar o acesso ao anexo.');
 const r=await NV.sb.storage.from('bf-prontuarios').createSignedUrl(path,60);if(r.error)throw r.error;
 window.open(r.data.signedUrl,'_blank','noopener');
 }catch(e){err(e)}};
window.bfSaveDocument=async id=>{try{
 const tipo=get('bfdoctype'),titulo=get('bfdoctitle'),texto=get('bfdoctext');if(!titulo||!texto)return toast('Informe título e conteúdo.');
 if(tipo==='receituario'){
  const form=document.getElementById('bfdoctext');
  if(!await window.bfReceituarioPodeRascunhoMedicamentos?.())return toast('Sem autorização profissional para preparar este rascunho de receituário.');
  if(form!==document.getElementById('bfdoctext')||tipo!==get('bfdoctype')||titulo!==get('bfdoctitle')||texto!==get('bfdoctext'))return;
 }
 await add('bf_documentos_clinicos',{clinica_id:cn(),prontuario_id:id,tipo,titulo,conteudo:{texto},status:'rascunho'});
 toast('Rascunho salvo (não assinado).');await bfShowPatient(id);
 }catch(e){err(e)}};
async function partners(){
 const l=await sel('bf_convenios','nome,tipo,registro_ans,ativo',{clinica_id:cn()});
 body(note('Cadastros administrativos. Autorizações, elegibilidade e faturamento TISS dependem de integração específica.')+
  box('Novo convênio ou parceria',flex(field('bfpartnername','Nome')+field('bfpartnerans','Registro ANS (quando aplicável)')+
  choose('bfpartnertype',[['convenio','Convênio'],['parceria','Parceria'],['particular','Particular']]))+
  button('Cadastrar','bfSavePartner()'))+
  box('Convênios cadastrados',rows(['Nome','Tipo','ANS'],l.map(x=>[h(x.nome),h(x.tipo),h(x.registro_ans||'—')]))));
}
window.bfSavePartner=async()=>{try{
 const nome=get('bfpartnername');if(!nome)return toast('Informe o nome.');
 await add('bf_convenios',{clinica_id:cn(),nome,registro_ans:get('bfpartnerans')||null,tipo:get('bfpartnertype')});
 toast('Convênio cadastrado.');render();
 }catch(e){err(e)}};
async function lots(){
 const l=await sel('bf_lotes','produto,numero_lote,validade,saldo,unidade',{clinica_id:cn()});
 body(box('Novo lote',flex(field('bflotproduct','Produto')+field('bflotnumber','Número do lote')+field('bflotfab','Fabricante'))+
  flex(field('bflotvalid','Validade','','date')+field('bflotcount','Quantidade','0','number')+field('bflotunit','Unidade','un'))+
  button('Cadastrar','bfSaveLot()'))+
  box('Lotes cadastrados',rows(['Produto','Lote','Validade','Saldo'],l.map(x=>[h(x.produto),h(x.numero_lote),h(x.validade||'—'),h(x.saldo)+' '+h(x.unidade)]))));
}
window.bfSaveLot=async()=>{try{
 const produto=get('bflotproduct'),numero_lote=get('bflotnumber'),saldo=Number(get('bflotcount'));
 if(!produto||!numero_lote||!Number.isFinite(saldo)||saldo<0)return toast('Confira os dados.');
 await add('bf_lotes',{clinica_id:cn(),produto,numero_lote,saldo,validade:get('bflotvalid')||null,unidade:get('bflotunit')||'un',fabricante:get('bflotfab')});
 toast('Lote cadastrado.');render();
 }catch(e){err(e)}};
async function fiscal(){
 if(!admin())return body(note('Acesso reservado à administração.'));
 const c=(await sel('bf_fiscal_config','*',{clinica_id:cn()}))[0]||{};
 const notes=await sel('bf_fiscal_notas','descricao_servico,valor,status,criado_em,numero_nfse',{clinica_id:cn()},'criado_em');
 body(note('<b>Em preparação.</b> Esta versão registra dados fiscais e rascunhos. <b>Não transmite nem autoriza NFS-e</b>. Pagamentos via Pix/cartão são independentes da emissão fiscal. A nota definitiva depende de integração nacional homologada e credenciais do emitente.')+
  box('Configuração do prestador',flex(field('bffcnpj','CNPJ (14 dígitos)',c.cnpj)+field('bffim','Inscrição municipal',c.inscricao_municipal)+field('bffibge','Código IBGE municipal',c.municipio_ibge))+
   flex(field('bffregime','Regime tributário',c.regime)+field('bffcnae','CNAE',c.cnae)+field('bffserv','Código de serviço',c.codigo_servico))+
   button('Salvar cadastro fiscal','bfSaveFiscal()'))+
  box('Novo rascunho',flex(choose('bfforigem',[['atendimento','Atendimento'],['servico','Serviço'],['pacote','Pacote'],['outro','Outro']])+
    field('bffdesc','Descrição (sem diagnóstico)')+field('bffvalor','Valor (R$)','','number'))+
   flex(field('bfftomador','Nome do tomador')+field('bffdoc','CPF/CNPJ')+
    choose('bffmeio',[['Pix','Pix'],['Cartão de crédito','Cartão de crédito'],['Cartão de débito','Cartão de débito'],['Dinheiro','Dinheiro'],['Outro','Outro']]))+
   button('Salvar rascunho','bfSaveDraft()'))+
  box('Histórico de rascunhos',rows(['Data','Descrição','Valor','Status'],notes.map(x=>[h(new Date(x.criado_em).toLocaleDateString('pt-BR')),h(x.descricao_servico),money(x.valor),h(x.status)]))));
}
window.bfSaveFiscal=async()=>{try{
 const cnpj=get('bffcnpj').replace(/\D/g,''),municipio_ibge=get('bffibge');
 if(cnpj&&cnpj.length!==14)return toast('CNPJ exige 14 dígitos.');
 if(municipio_ibge&&!/^\d{7}$/.test(municipio_ibge))return toast('Município precisa de código IBGE de 7 dígitos.');
 const r=await NV.sb.from('bf_fiscal_config').upsert({clinica_id:cn(),cnpj:cnpj||null,municipio_ibge:municipio_ibge||null,
  inscricao_municipal:get('bffim')||null,regime:get('bffregime')||null,cnae:get('bffcnae')||null,codigo_servico:get('bffserv')||null},{onConflict:'clinica_id'});
 if(r.error)throw r.error;toast('Dados fiscais salvos. Emissão não habilitada.');render();
 }catch(e){err(e)}};
window.bfSaveDraft=async()=>{try{
 const descricao_servico=get('bffdesc'),valor=Number(get('bffvalor'));
 if(!descricao_servico||!Number.isFinite(valor)||valor<=0)return toast('Informe serviço e valor.');
 await add('bf_fiscal_notas',{clinica_id:cn(),origem:get('bfforigem'),descricao_servico,valor,
  tomador_nome:get('bfftomador')||null,tomador_documento:get('bffdoc')||null,meio_pagamento:get('bffmeio'),status:'rascunho'});
 toast('Rascunho salvo. Nenhuma NFS-e emitida.');render();
 }catch(e){err(e)}};
const oldMenu=menuItens;
menuItens=function(){
 const l=oldMenu();
 if(!Array.isArray(l)||UI.auth)return l;
 const out=l.filter(x=>x[0]!=='blackpay');
 if(clinical()&&!soAgenda())out.push(['bfclinico','Prontuário clínico','file'],['bfcatalogo','Catálogo clínico','report'],
  ['bfconvenios','Convênios','file'],['bflotes','Lotes e materiais','badge']);
 if(admin()&&!soAgenda())out.push(['bffiscal','NFS-e / Fiscal','file']);
 return menuOrdem(out);
};
const oldRender=render;
render=function(){
 if(!views.includes(UI.view))return oldRender();
 if(NV.ativa&&UI.auth)return oldRender();
 if(UI.view==='bfclinico'&&!podeEvolucaoEspecializada()){UI.view='agenda';return oldRender()}
 if((!clinical()&&UI.view!=='bffiscal')||(UI.view==='bffiscal'&&!admin())||soAgenda()){UI.view='agenda';return oldRender()}
 const title={bfclinico:'Prontuário clínico',bfcatalogo:'Catálogo de procedimentos',bfconvenios:'Convênios',bflotes:'Lotes e materiais',bffiscal:'NFS-e / Fiscal'}[UI.view];
 document.getElementById('app').innerHTML=shell('<div class="page" style="max-width:1160px"><div class="phead"><div><h1>'+title+'</h1></div></div><div id="bfcontent">'+note('Carregando dados...')+'</div></div>');
 if(!NV.ativa||!NV.sb||!NV.sessao||!cn())return body(note('Entre em uma conta sincronizada para utilizar este módulo.'));
 const route={bfclinico:UI.param&&podeEvolucaoEspecializada()&&uuidFicha(UI.param)?()=>window.bfShowPatient(UI.param):clinicalHome,bfcatalogo:catalog,bfconvenios:partners,bflotes:lots,bffiscal:fiscal}[UI.view];
 route().catch(e=>body(note('Erro: '+h(e.message||e))));
};
const originalSegmento=escolherSegmento;
escolherSegmento=function(k){
 const anterior=S.config.segmento;originalSegmento(k);
 if(['odontologia','biomedicina'].includes(k)&&S.config.segmento===k&&anterior!==k){
  setTimeout(()=>{if(S.config.segmento===k&&NV.ativa&&NV.sessao)window.bfCatalogImport()},2200);
 }
};
window.addEventListener('load',()=>{if(!UI.auth)render()});
})();
