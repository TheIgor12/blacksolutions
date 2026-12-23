/* BlackFlow: quem vê a agenda e troca de nome de profissional.
   Vale para os seis segmentos.
   O que resolve:
   1. Quem entra sem perfil de acesso não vê a agenda de ninguém.
   2. Quem tem perfil de agenda própria, mas ainda não foi ligada a um nome, não
      vê os horários sem profissional e não marca horário que depois se perde.
   3. A pessoa é ligada pelo código da profissional, e não só pelo nome, para a
      troca de nome não desligar o acesso.
   4. A troca de nome vai para todas as listas e para a agenda pela internet.
   O que não faz: não muda dinheiro, não apaga registro e não decide quem é
   administradora. Usa perfilAtual, acessoDe, acessoGravar, agVisivel,
   agAvisoLimite, perfilExcluir e sincronizar, que nascem no index.html. */
(function(){
'use strict';
if(window.__bfEquipe)return;
window.__bfEquipe=true;
const NINGUEM='\u0000';
const mesmo=(a,b)=>!!norm(a)&&norm(a)===norm(b);
window.bfMesmoNome=mesmo;
function trocar(nome,criar){
 const antes=window[nome];
 if(typeof antes!=='function'){console.error('BlackFlow: função não encontrada para a equipe',nome);return}
 window[nome]=criar(antes);
}

/* ---- Perfil e agenda ---- */
trocar('perfilAtual',antes=>function(){
 const pf=antes();
 if(!pf||pf.id!=='sem-perfil')return pf;
 return {id:'sem-perfil',nome:'Sem perfil de acesso',telas:['agenda'],extras:{soMinhaAgenda:true}};
});
/* O acesso pode guardar o código da profissional. O código manda; o nome é o
   que vale para os acessos gravados antes. */
trocar('acessoDe',antes=>function(email){
 const a=antes(email);if(!a)return a;
 const bruto=acessos()[email];
 const cod=bruto&&typeof bruto==='object'?str(bruto.profissionalId||''):'';
 const p=cod&&(S.profissionais||[]).find(x=>String(x.id)===cod);
 return p?{perfil:a.perfil,profissional:str(p.nome),profissionalId:cod}:a;
});
trocar('acessoGravar',antes=>function(email,perfilId,profissional){
 antes(email,perfilId,profissional);
 const v=acessos()[email],p=v&&typeof v==='object'&&profPorNome(v.profissional);
 if(p)v.profissionalId=String(p.id);
});
trocar('agVisivel',antes=>function(a){return agLimite()===NINGUEM?false:antes(a)});
const SEM_PERFIL='<b>O seu acesso ainda não foi liberado.</b> O seu e-mail entrou na clínica, mas ainda não tem um perfil. Peça a quem administra para abrir Configurações, Equipe e acesso, e escolher o seu perfil. Até lá, nenhum horário aparece aqui.';
const semPerfil=()=>{const pf=perfilAtual();return !!pf&&pf.id==='sem-perfil'};
trocar('agAvisoLimite',antes=>function(){
 return semPerfil()?'<div class="note warn" style="margin:0 0 10px">'+SEM_PERFIL+'</div>':antes();
});
trocar('perfilExcluir',()=>function(id){
 confirmModal('Excluir este perfil? Quem estiver com ele fica sem perfil e deixa de ver a agenda até receber outro.',()=>{
  S.config.perfis=perfis().filter(x=>x.id!==id);
  const A=acessos();
  Object.keys(A).forEach(k=>{const v=A[k];if((v&&typeof v==='object'?str(v.perfil):v)===id)delete A[k]});
 },'Excluir perfil');
});

/* ---- Horário que não teria dono ----
   Sem nome ligado, o horário some da tela de quem marcou e a nuvem não o
   aceita. Melhor avisar antes de a pessoa preencher tudo. */
function barrado(){
 if(!semPerfil()&&agLimite()!==NINGUEM)return false;
 openModal(`<h3>Ainda não dá para marcar horário</h3><p>${semPerfil()?SEM_PERFIL:'O seu e-mail ainda não está ligado a um nome da equipe, e o horário marcado agora se perderia. Peça a quem administra para abrir Configurações, Equipe e acesso, e escolher o seu nome.'}</p><div class="mact"><button class="btn" onclick="closeModal()">Entendi</button></div>`);
 return true;
}
/* agForm chama esta trava antes de abrir um agendamento novo. */
window.bfHorarioBarrado=barrado;
['atendForm','atendSalvar','protAplicar'].forEach(n=>trocar(n,antes=>function(){return barrado()?undefined:antes.apply(this,arguments)}));

/* ---- Troca de nome da profissional ----
   O nome está gravado em muitos registros. Vai para todas as listas, inclusive
   quem marcou o horário (bfPor) e quem está ligada a ele. O registro facial
   fica de fora: ele tem tabela e trilha próprias. */
window.bfProfRenomear=function(p,antigo){
 if(!p||!str(antigo)||antigo===p.nome)return 0;
 let n=0;const troca=(o,k)=>{if(o&&mesmo(o[k],antigo)&&o[k]!==p.nome){o[k]=p.nome;n++}};
 COLS.forEach(c=>{if(c==='profissionais'||c==='registrosFaciais'||!Array.isArray(S[c]))return;
  S[c].forEach(x=>{if(!x||typeof x!=='object')return;
   troca(x,'profissional');troca(x,'bfAutor');troca(x,'bfPor');
   if(c==='produtos')troca(x,'dono');
   if(c==='comandas'){(x.itens||[]).forEach(i=>troca(i,'profissional'));(x.pagamentos||[]).forEach(i=>troca(i,'dono'));troca(x,'abertaPorProf')}
  })});
 (S.pacientes||[]).forEach(x=>(x.bfLiberado||[]).forEach(l=>{troca(l,'de');troca(l,'para')}));
 const A=acessos();
 Object.keys(A).forEach(e=>{const v=A[e];if(v&&typeof v==='object'&&(String(v.profissionalId||'')===String(p.id)||mesmo(v.profissional,antigo))){v.profissional=p.nome;v.profissionalId=String(p.id);n++}});
 (S.config.bfAgendaNomes||(S.config.bfAgendaNomes=[])).push({de:str(antigo),para:p.nome});
 bfAgendaNomes();
 return n;
};

/* ---- Agenda pela internet ----
   A página pública compara os horários ocupados pelo nome. Com o nome antigo
   lá, o cliente veria livre um horário já marcado. A troca espera a internet
   e só sai da fila depois que o servidor confirma. */
function configComNome(cfg,de,para){
 const novo=JSON.parse(JSON.stringify(cfg||{})),t=n=>mesmo(n,de)?para:n;
 if(Array.isArray(novo.profissionais))novo.profissionais=novo.profissionais.map(t);
 if(novo.ajustes&&typeof novo.ajustes==='object')novo.ajustes=Object.fromEntries(Object.entries(novo.ajustes).map(([k,v])=>[t(k),v]));
 if(novo.quem&&typeof novo.quem==='object')Object.keys(novo.quem).forEach(k=>{if(Array.isArray(novo.quem[k]))novo.quem[k]=novo.quem[k].map(t)});
 return novo;
}
let ocupado=false;
window.bfAgendaNomes=async function(){
 const fila=S.config.bfAgendaNomes;
 if(ocupado||!Array.isArray(fila)||!fila.length||!NV.ativa||NV.offline||!NV.sb||!NV.clinicaId||NV.papel!=='admin'||navigator.onLine===false)return false;
 const cid=NV.clinicaId,est=S,n=fila.length;ocupado=true;
 try{
  const {data,error}=await NV.sb.from('agenda_online').select('clinica_id,slug,ativo,atualizado_em,config').eq('clinica_id',cid).maybeSingle();
  if(error||cid!==NV.clinicaId||est!==S)return false;
  if(data&&data.config){
   const config=fila.slice(0,n).reduce((c,x)=>configComNome(c,x.de,x.para),data.config);
   if(JSON.stringify(config)!==JSON.stringify(data.config)){
    const quando=new Date().toISOString();
    /* Só grava se ninguém publicou nesse meio tempo. */
    const r=await NV.sb.from('agenda_online').update({config,atualizado_em:quando}).eq('clinica_id',cid).eq('atualizado_em',data.atualizado_em).select('clinica_id');
    if(r.error||!(r.data||[]).length||cid!==NV.clinicaId||est!==S)return false;
    NV.agendaPublica={...data,config,atualizado_em:quando};
   }
  }
  S.config.bfAgendaNomes=fila.slice(n);if(!S.config.bfAgendaNomes.length)delete S.config.bfAgendaNomes;
  save();return true;
 }catch(e){console.warn('agenda pela internet: nome novo na fila',e);return false}
 finally{ocupado=false}
};
trocar('sincronizar',antes=>async function(){
 const r=await antes.apply(this,arguments);
 if(S.config.bfAgendaNomes)await bfAgendaNomes();
 return r;
});
})();
