/* BlackFlow: acesso e agenda da Clínica Integrada.
   Tudo aqui vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   Cada função guarda a versão original e devolve para ela em qualquer outro
   segmento, para uma mudança daqui nunca chegar à podologia, à biomedicina ou
   a qualquer outro ramo.
   O que resolve:
   1. Quem entra sem perfil não vê a agenda de ninguém.
   2. Quem tem perfil de agenda própria, mas ainda não foi ligada a um nome,
      também não vê os horários sem profissional.
   3. A pessoa é ligada pelo código da profissional, e não só pelo nome, para
      a troca de nome não desligar o acesso.
   4. O serviço da casa só é alterado por quem administra. */
(function(){
'use strict';
if(window.__bfIntegradaAcesso)return;
window.__bfIntegradaAcesso=true;
const aqui=()=>ehSeg('beleza');
const NINGUEM='\u0000';
/* Troca uma função global sem tocar nos outros segmentos. */
function soIntegrada(nome,criar){
 const antes=window[nome];
 if(typeof antes!=='function'){console.error('BlackFlow: função não encontrada para a Clínica Integrada',nome);return}
 const nova=criar(antes);
 window[nome]=function(){return (aqui()?nova:antes).apply(this,arguments)};
}
window.bfSoIntegrada=soIntegrada;
const mesmo=(a,b)=>!!norm(a)&&norm(a)===norm(b);
window.bfMesmoNome=mesmo;

/* ---- Perfil e agenda ---- */
soIntegrada('perfilAtual',antes=>function(){
 const pf=antes();
 if(!pf||pf.id!=='sem-perfil')return pf;
 return {id:'sem-perfil',nome:'Sem perfil de acesso',telas:['agenda'],extras:{soMinhaAgenda:true}};
});
/* O acesso pode guardar o código da profissional. O código manda; o nome é o
   que vale para os acessos gravados antes desta versão. */
soIntegrada('acessoDe',antes=>function(email){
 const a=antes(email);if(!a)return a;
 const bruto=acessos()[email];
 const cod=bruto&&typeof bruto==='object'?str(bruto.profissionalId||''):'';
 const p=cod&&(S.profissionais||[]).find(x=>String(x.id)===cod);
 return p?{perfil:a.perfil,profissional:str(p.nome),profissionalId:cod}:a;
});
soIntegrada('acessoGravar',antes=>function(email,perfilId,profissional){
 antes(email,perfilId,profissional);
 const v=acessos()[email],p=v&&typeof v==='object'&&profPorNome(v.profissional);
 if(p)v.profissionalId=String(p.id);
});
soIntegrada('agVisivel',antes=>function(a){
 return agLimite()===NINGUEM?false:antes(a);
});
soIntegrada('agAvisoLimite',antes=>function(){
 const pf=perfilAtual();
 if(pf&&pf.id==='sem-perfil')return '<div class="note warn" style="margin:0 0 10px"><b>O seu acesso ainda não foi liberado.</b> O seu e-mail entrou na clínica, mas ainda não tem um perfil. Peça a quem administra para abrir Configurações, Equipe e acesso, e escolher o seu perfil. Até lá, nenhum horário aparece aqui.</div>';
 return antes();
});
soIntegrada('perfilExcluir',()=>function(id){
 confirmModal('Excluir este perfil? Quem estiver com ele fica sem perfil e deixa de ver a agenda até receber outro.',()=>{
  S.config.perfis=perfis().filter(x=>x.id!==id);
  const A=acessos();
  Object.keys(A).forEach(k=>{const v=A[k];if((v&&typeof v==='object'?str(v.perfil):v)===id)delete A[k]});
 },'Excluir perfil');
});

/* ---- Troca de nome da profissional ----
   O nome está gravado em muitos registros. Antes só quatro listas eram
   atualizadas, e a profissional perdia o acesso, os serviços e os itens de
   comanda. Agora vai para todas. */
window.bfProfRenomear=function(p,antigo){
 if(!aqui()||!p||!str(antigo)||antigo===p.nome)return 0;
 let n=0;const troca=(o,k)=>{if(o&&mesmo(o[k],antigo)){o[k]=p.nome;n++}};
 COLS.forEach(c=>{if(c==='profissionais'||!Array.isArray(S[c]))return;
  S[c].forEach(x=>{if(!x||typeof x!=='object')return;
   troca(x,'profissional');troca(x,'bfAutor');
   if(c==='produtos')troca(x,'dono');
   if(c==='comandas'){(x.itens||[]).forEach(i=>troca(i,'profissional'));(x.pagamentos||[]).forEach(i=>troca(i,'dono'));troca(x,'abertaPorProf')}
  })});
 (S.pacientes||[]).forEach(x=>(x.bfLiberado||[]).forEach(l=>{troca(l,'de');troca(l,'para')}));
 const A=acessos();
 Object.keys(A).forEach(e=>{const v=A[e];if(v&&typeof v==='object'&&(String(v.profissionalId||'')===String(p.id)||mesmo(v.profissional,antigo))){v.profissional=p.nome;v.profissionalId=String(p.id);n++}});
 return n;
};

/* ---- Serviços ---- */
const ehDona=sv=>{const eu=profissionalAtual();return !!(sv&&eu&&mesmo(sv.profissional,eu))};
window.bfPodeServico=sv=>!aqui()||!perfilAtual()||ehDona(sv);
function avisarServico(sv){
 const eu=profissionalAtual(),pode2=!!eu&&!casaControlaTudo();
 openModal(`<h3>${esc(sv.nome)}</h3><p>${str(sv.profissional)?'Este serviço é de outra profissional.':'Este serviço é da casa.'} Só quem administra a clínica pode mudar.</p>
 ${pode2?'<p>Você pode criar uma cópia só sua, com o seu preço e o seu tempo. O serviço da casa continua como está.</p>':''}
 <div class="mact"><button class="btn ghost" onclick="closeModal()">Fechar</button>${pode2?`<button class="btn" onclick="bfServCopiar('${esc(sv.id)}')">Copiar para mim</button>`:''}</div>`);
}
window.bfServCopiar=function(id){
 const sv=S.servicos.find(x=>x.id===id),eu=profissionalAtual();
 if(!aqui()||!sv||!eu||casaControlaTudo())return;
 const ja=S.servicos.find(x=>mesmo(x.nome,sv.nome)&&mesmo(x.profissional,eu));
 if(ja){servForm(ja.id);toast('Você já tem este serviço. Mude o seu preço aqui.');return}
 const p=profPorNome(eu),aj=servAjuste(sv,eu),novo=JSON.parse(JSON.stringify(sv));
 novo.id=uid();novo.profissional=p?p.nome:eu;novo.preco=aj.preco;novo.duracao=aj.duracao;
 delete novo.porProf;delete novo.descontos;delete novo.origem;delete novo.regraLaser;
 S.servicos.push(novo);save();servForm(novo.id);
};
soIntegrada('servForm',antes=>function(id){
 const sv=id?S.servicos.find(x=>x.id===id):null;
 if(sv&&!bfPodeServico(sv))return avisarServico(sv);
 return antes(id);
});
soIntegrada('delRec',antes=>function(col,id){
 if(col==='servicos'&&!bfPodeServico(S.servicos.find(x=>x.id===id))){toast('Só quem administra a clínica pode excluir este serviço.');return}
 return antes(col,id);
});
})();
