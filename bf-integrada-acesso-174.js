/* BlackFlow: acesso e agenda da Clínica Integrada.
   Tudo aqui vale SOMENTE para o segmento Clínica Integrada (chave beleza).
   Cada função guarda a versão original e devolve para ela em qualquer outro
   segmento, para uma mudança daqui nunca chegar à podologia, à biomedicina ou
   a qualquer outro ramo.
   O que resolve:
   O serviço da casa só é alterado por quem administra. Quem vê a agenda e a
   troca de nome moram em bf-equipe-174.js, que vale para todos. */
(function(){
'use strict';
if(window.__bfIntegradaAcesso)return;
window.__bfIntegradaAcesso=true;
const aqui=()=>ehSeg('beleza');
/* Troca uma função global sem tocar nos outros segmentos. */
function soIntegrada(nome,criar){
 const antes=window[nome];
 if(typeof antes!=='function'){console.error('BlackFlow: função não encontrada para a Clínica Integrada',nome);return}
 const nova=criar(antes);
 window[nome]=function(){return (aqui()?nova:antes).apply(this,arguments)};
}
window.bfSoIntegrada=soIntegrada;
const mesmo=window.bfMesmoNome;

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
