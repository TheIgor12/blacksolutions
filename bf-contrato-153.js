/* ===========================================================================
 * Contrato de licenca e termo de tratamento de dados.
 *
 * Por que a tela e feita deste jeito
 * ----------------------------------
 * Um contrato que a pessoa nao teve como conhecer antes de aceitar nao obriga
 * (Codigo de Defesa do Consumidor, artigo 46). Uma tela desenhada para ser
 * pulada em dois segundos e justamente a que um juiz anula. Por isso aqui o
 * botao de aceitar so liga quando o texto chega ao fim, as clausulas que
 * limitam direito aparecem em destaque (artigo 54, paragrafo 4) e o texto fica
 * disponivel para baixar antes e depois do aceite.
 *
 * A prova do aceite nao e o clique. E o conjunto guardado no servidor: versao,
 * resumo criptografico do texto que foi mostrado, hora do servidor, conta,
 * endereco de rede e navegador. Sem o resumo nao se demonstra depois QUAL
 * texto a pessoa leu.
 *
 * Gerado por src/contrato/gerar_js.py. Nao edite este arquivo a mao: edite o
 * texto no gerador, senao o resumo criptografico deixa de bater com o que foi
 * aceito.
 * ========================================================================= */
(function(){
'use strict';

var CONTRATO = {"versao": "1.0", "data": "07/12/2026", "titulo": "Contrato de Licença de Uso do BlackFlow e Termo de Tratamento de Dados Pessoais", "abertura": "Este contrato é celebrado entre a BLACKSOLUTIONS, doravante PRESTADORA, desenvolvedora e mantenedora do sistema BlackFlow, e a pessoa física ou jurídica identificada no cadastro feito nesta tela, doravante CONTRATANTE, que declara ser a titular ou a legítima representante do estabelecimento cadastrado.", "aviso": "As cláusulas em negrito limitam direitos ou impõem ônus. Elas estão destacadas para leitura prévia, conforme o artigo 54, parágrafo 4º, do Código de Defesa do Consumidor.", "secoes": [{"t": "1. Objeto", "itens": [{"n": "1.1.", "x": "A PRESTADORA concede à CONTRATANTE licença de uso, não exclusiva, intransferível e por prazo determinado, do sistema BlackFlow, programa de computador disponibilizado pela internet, para gestão de agenda, cadastro de clientes ou pacientes, prontuário, registros financeiros e demais funções próprias do segmento escolhido no cadastro."}, {"n": "1.2.", "x": "Este contrato não transfere a propriedade do programa nem de qualquer parte dele. A CONTRATANTE adquire o direito de usar o sistema enquanto a assinatura estiver vigente."}, {"n": "1.3.", "x": "O sistema é entregue no estado em que se encontra na data do aceite, com as funções então existentes. Funções novas podem ser acrescentadas pela PRESTADORA, sem acréscimo de preço, salvo quando oferecidas como módulo à parte, hipótese em que dependerão de contratação própria."}]}, {"t": "2. Cadastro, acesso e uso por terceiros", "itens": [{"n": "2.1.", "x": "O acesso ao sistema se dá por conta individual, vinculada a um endereço de correio eletrônico e a uma senha pessoal."}, {"n": "2.2.", "x": "A CONTRATANTE é responsável por criar, conceder e retirar os acessos da sua equipe, e por definir, nos perfis de acesso do próprio sistema, o que cada pessoa pode ver e fazer."}, {"n": "2.3.", "x": "A CONTRATANTE responde pelos atos praticados no sistema com as contas que ela criou ou autorizou, inclusive por quem ela permitiu acessar, ainda que sem vínculo formal com o estabelecimento."}, {"n": "2.4.", "x": "A senha é pessoal e não deve ser compartilhada. Constatado o uso indevido de uma conta, a CONTRATANTE deve comunicar imediatamente a PRESTADORA e trocar a senha."}]}, {"t": "3. Papéis no tratamento de dados pessoais", "itens": [{"n": "3.1.", "x": "Para os fins da Lei nº 13.709, de 2018, Lei Geral de Proteção de Dados Pessoais, as partes reconhecem que a <b>CONTRATANTE é a CONTROLADORA</b> dos dados pessoais que insere e trata no sistema, cabendo a ela as decisões sobre a finalidade e os meios do tratamento, nos termos do artigo 5º, inciso VI."}, {"n": "3.2.", "x": "A <b>PRESTADORA é a OPERADORA</b>, nos termos do artigo 5º, inciso VII, e trata os dados pessoais exclusivamente para executar este contrato e conforme as instruções da CONTROLADORA, que são expressas pelo uso das funções do próprio sistema."}, {"n": "3.3.", "x": "A PRESTADORA não utiliza os dados pessoais dos clientes ou pacientes da CONTRATANTE para finalidade própria, não os comercializa, não os cede a terceiros e não os emprega para formar base de dados própria, publicidade ou treinamento de modelos."}, {"n": "3.4.", "x": "A CONTRATANTE declara estar ciente de que, ao inserir dados pessoais no sistema, assume as obrigações de controladora previstas na lei, entre elas a existência de base legal para o tratamento, a informação ao titular, a exatidão do dado e a observância das finalidades declaradas."}, {"n": "3.5.", "x": "<b>A repartição de responsabilidades feita neste contrato produz efeitos entre as partes. Ela não afasta, perante o titular dos dados nem perante a autoridade nacional, a responsabilidade solidária prevista no artigo 42, parágrafo 1º, da Lei Geral de Proteção de Dados Pessoais, quando configuradas as hipóteses legais.</b>"}]}, {"t": "4. Dados de saúde e sigilo profissional", "itens": [{"n": "4.1.", "x": "A CONTRATANTE reconhece que os dados referentes à saúde são dados pessoais sensíveis, nos termos do artigo 5º, inciso II, da Lei Geral de Proteção de Dados Pessoais, e que o seu tratamento se submete ao artigo 11 da mesma lei."}, {"n": "4.2.", "x": "Cabe à CONTRATANTE assegurar a base legal adequada para o tratamento desses dados, notadamente a tutela da saúde exercida por profissional de saúde ou por serviço de saúde, ou o consentimento específico e destacado do titular, conforme o caso."}, {"n": "4.3.", "x": "O sigilo profissional a que estão submetidos os profissionais que atendem no estabelecimento não é transferido à PRESTADORA, mas a PRESTADORA obriga-se a manter sigilo sobre todo conteúdo a que tenha acesso em razão deste contrato, inclusive após o seu término."}, {"n": "4.4.", "x": "Fotografias, imagens faciais, imagens corporais e demais registros visuais de clientes ou pacientes somente devem ser inseridos no sistema mediante autorização escrita do titular ou do seu responsável legal, obtida pela CONTRATANTE."}]}, {"t": "5. Obrigações da PRESTADORA", "itens": [{"n": "5.1.", "x": "Manter o sistema disponível pela internet, empregando os meios técnicos ao seu alcance."}, {"n": "5.2.", "x": "Adotar medidas de segurança, técnicas e administrativas, aptas a proteger os dados pessoais de acessos não autorizados e de situações acidentais ou ilícitas de destruição, perda, alteração, comunicação ou difusão, na forma do artigo 46 da Lei Geral de Proteção de Dados Pessoais."}, {"n": "5.3.", "x": "Separar os dados de cada estabelecimento, de modo que um estabelecimento não acesse os dados de outro."}, {"n": "5.4.", "x": "Comunicar à CONTRATANTE, sem demora injustificada, a ocorrência de incidente de segurança que possa acarretar risco ou dano relevante aos titulares, informando o que se sabe sobre a natureza do incidente, os dados envolvidos e as medidas tomadas, para que a CONTRATANTE, na qualidade de controladora, cumpra o artigo 48 da mesma lei."}, {"n": "5.5.", "x": "Prestar à CONTRATANTE as informações e o apoio técnico razoáveis para o atendimento dos pedidos dos titulares e das requisições da autoridade nacional."}, {"n": "5.6.", "x": "Manter à disposição da CONTRATANTE função de exportação dos dados do próprio estabelecimento, em formato de uso corrente."}]}, {"t": "6. Obrigações da CONTRATANTE", "itens": [{"n": "6.1.", "x": "Fornecer dados cadastrais verdadeiros e mantê-los atualizados."}, {"n": "6.2.", "x": "Utilizar o sistema conforme a lei, inclusive as normas do conselho profissional a que estiver sujeita, e não o empregar para finalidade ilícita."}, {"n": "6.3.", "x": "Responder pela exatidão, pela licitude e pela pertinência dos dados que inserir, bem como pela existência de base legal e pelo cumprimento do dever de informação ao titular."}, {"n": "6.4.", "x": "Guardar as credenciais de acesso e conceder acesso apenas a quem dele necessite."}, {"n": "6.5.", "x": "Manter cópia própria dos seus dados, utilizando a função de exportação do sistema, com a periodicidade compatível com a importância da informação."}, {"n": "6.6.", "x": "Não tentar acessar áreas do sistema alheias ao seu estabelecimento, não realizar engenharia reversa, não copiar, não redistribuir nem sublicenciar o programa."}]}, {"t": "7. Terceiros que apoiam a prestação", "itens": [{"n": "7.1.", "x": "A execução deste contrato envolve terceiros que prestam infraestrutura à PRESTADORA, entre eles o serviço de banco de dados e armazenamento em nuvem e o serviço de processamento de pagamentos."}, {"n": "7.2.", "x": "A CONTRATANTE declara ciência e concorda com a utilização desses terceiros, que tratam dados pessoais nos limites necessários à prestação e estão submetidos a dever de segurança e sigilo."}, {"n": "7.3.", "x": "A PRESTADORA permanece responsável perante a CONTRATANTE pelos atos desses terceiros, no que se refere à execução deste contrato."}]}, {"t": "8. Preço, pagamento e reajuste", "itens": [{"n": "8.1.", "x": "O preço da assinatura é o do plano escolhido no cadastro, cobrado mensalmente, e está informado na tela de contratação no momento do aceite."}, {"n": "8.2.", "x": "O pagamento é feito pelos meios oferecidos no sistema. A confirmação do pagamento pela instituição responsável é o que renova a vigência da assinatura."}, {"n": "8.3.", "x": "O preço pode ser reajustado anualmente, pela variação do Índice Nacional de Preços ao Consumidor Amplo, ou, na sua falta, por índice que o substitua. <b>Qualquer alteração de preço fora dessa hipótese será comunicada com pelo menos 30 dias de antecedência, e a CONTRATANTE poderá rescindir sem ônus se não concordar.</b>"}, {"n": "8.4.", "x": "O atraso no pagamento sujeita a CONTRATANTE a juros de mora de um por cento ao mês e multa de dois por cento sobre o valor em atraso, na forma dos artigos 395 e 406 do Código Civil e do artigo 52, parágrafo 1º, do Código de Defesa do Consumidor."}]}, {"t": "9. Falta de pagamento, suspensão e dados", "itens": [{"n": "9.1.", "x": "Vencida e não paga a mensalidade, a PRESTADORA avisará a CONTRATANTE pelos meios de contato cadastrados."}, {"n": "9.2.", "x": "<b>Persistindo a falta de pagamento, o acesso ao sistema poderá ser suspenso após 15 dias contados do vencimento, mediante aviso prévio.</b>"}, {"n": "9.3.", "x": "<b>A suspensão por falta de pagamento não autoriza a eliminação dos dados. Os dados do estabelecimento serão conservados por, no mínimo, 90 dias contados da suspensão, período durante o qual a CONTRATANTE poderá quitar o débito e retomar o acesso, ou solicitar a exportação dos seus dados, que lhe será fornecida ainda que o débito não esteja quitado.</b>"}, {"n": "9.4.", "x": "Esgotado esse prazo sem quitação e sem pedido de exportação, os dados poderão ser eliminados, observado o disposto na cláusula 12."}]}, {"t": "10. Disponibilidade e limites do serviço", "itens": [{"n": "10.1.", "x": "A PRESTADORA empregará os meios ao seu alcance para manter o sistema disponível, mas não garante funcionamento ininterrupto, porque a prestação depende da internet, dos serviços de terceiros referidos na cláusula 7 e do equipamento utilizado pela CONTRATANTE."}, {"n": "10.2.", "x": "Interrupções programadas para manutenção serão avisadas com antecedência razoável, preferencialmente fora do horário comercial."}, {"n": "10.3.", "x": "<b>A PRESTADORA não responde por danos decorrentes de caso fortuito, força maior, falha das redes de telecomunicação, ato de terceiro ou culpa exclusiva da CONTRATANTE, inclusive uso indevido das credenciais por quem a CONTRATANTE autorizou.</b>"}, {"n": "10.4.", "x": "<b>Nenhuma cláusula deste contrato exclui ou atenua a responsabilidade da PRESTADORA por vício ou defeito do serviço, nem a responsabilidade decorrente de dolo ou culpa grave, observado o artigo 51, inciso I, do Código de Defesa do Consumidor quando a relação for de consumo.</b>"}]}, {"t": "11. Direitos dos titulares dos dados", "itens": [{"n": "11.1.", "x": "Os titulares dos dados inseridos pela CONTRATANTE exercem perante ela, na qualidade de controladora, os direitos do artigo 18 da Lei Geral de Proteção de Dados Pessoais, entre eles confirmação, acesso, correção, anonimização, portabilidade e eliminação."}, {"n": "11.2.", "x": "Recebendo pedido de titular, a PRESTADORA o encaminhará à CONTRATANTE e prestará o apoio técnico necessário, sem decidir sobre o mérito do pedido."}]}, {"t": "12. Prazo, rescisão e destino dos dados", "itens": [{"n": "12.1.", "x": "O contrato vigora por prazo indeterminado, enquanto houver assinatura paga."}, {"n": "12.2.", "x": "<b>A CONTRATANTE pode rescindir a qualquer tempo, sem multa, bastando comunicar a PRESTADORA. Não há fidelidade nem prazo mínimo.</b> A rescisão produz efeito ao fim do período já pago, sem devolução proporcional, salvo quando a rescisão decorrer de descumprimento pela PRESTADORA."}, {"n": "12.3.", "x": "A PRESTADORA pode rescindir mediante aviso prévio de 30 dias, ou imediatamente em caso de uso ilícito do sistema pela CONTRATANTE."}, {"n": "12.4.", "x": "<b>Encerrado o contrato, a CONTRATANTE terá 30 dias para exportar os seus dados. Findo esse prazo, a PRESTADORA eliminará os dados pessoais, salvo os que precisar conservar para cumprimento de obrigação legal ou regulatória, ou para exercício regular de direitos, na forma do artigo 16 da Lei Geral de Proteção de Dados Pessoais.</b>"}]}, {"t": "13. Propriedade intelectual", "itens": [{"n": "13.1.", "x": "O programa, o nome BlackFlow, a marca, o desenho das telas e a documentação pertencem à PRESTADORA e são protegidos pela Lei nº 9.610, de 1998, e pela Lei nº 9.609, de 1998."}, {"n": "13.2.", "x": "Os dados inseridos pela CONTRATANTE pertencem a ela e aos respectivos titulares. Este contrato não transfere à PRESTADORA qualquer direito sobre esses dados."}]}, {"t": "14. Alteração deste contrato", "itens": [{"n": "14.1.", "x": "<b>Alterações relevantes deste contrato serão comunicadas à CONTRATANTE com pelo menos 30 dias de antecedência, pelos meios de contato cadastrados e por aviso dentro do sistema, e dependerão de novo aceite.</b>"}, {"n": "14.2.", "x": "A CONTRATANTE que não concordar com a alteração poderá rescindir sem ônus, com direito à exportação dos seus dados."}, {"n": "14.3.", "x": "Cada versão aceita fica registrada com data, hora e identificação de quem aceitou, e permanece disponível para consulta dentro do sistema."}]}, {"t": "15. Comunicações", "itens": [{"n": "15.1.", "x": "As comunicações serão feitas pelo endereço de correio eletrônico cadastrado, por mensagem no número de telefone informado ou por aviso dentro do próprio sistema, valendo qualquer deles como comunicação válida."}, {"n": "15.2.", "x": "É dever da CONTRATANTE manter os seus dados de contato atualizados."}]}, {"t": "16. Aceite eletrônico e prova", "itens": [{"n": "16.1.", "x": "O aceite se dá pelo clique no botão de aceitação desta tela, precedido da apresentação integral do texto."}, {"n": "16.2.", "x": "As partes reconhecem a validade do aceite eletrônico, na forma do artigo 10, parágrafo 2º, da Medida Provisória nº 2.200-2, de 2001, e dos artigos 219 e 225 do Código Civil."}, {"n": "16.3.", "x": "Constituem prova do aceite os registros conservados pela PRESTADORA: data e hora, versão do texto aceito, resumo criptográfico do texto, identificação da conta que aceitou, endereço de rede de origem e identificação do navegador, na forma do artigo 422 do Código de Processo Civil."}, {"n": "16.4.", "x": "<b>As partes reconhecem que este instrumento, aceito eletronicamente e sem a assinatura de duas testemunhas, não constitui título executivo extrajudicial na forma do artigo 784, inciso III, do Código de Processo Civil, o que não impede a cobrança do débito pelas vias próprias, inclusive a ação monitória prevista no artigo 700 do mesmo código.</b>"}]}, {"t": "17. Disposições finais", "itens": [{"n": "17.1.", "x": "A tolerância quanto ao descumprimento de qualquer cláusula não significa renúncia nem altera o contrato."}, {"n": "17.2.", "x": "A nulidade de uma cláusula não contamina as demais."}, {"n": "17.3.", "x": "<b>Fica eleito o foro da comarca de Jaraguá do Sul, Estado de Santa Catarina, para dirimir as questões oriundas deste contrato, ressalvado, quando a relação for de consumo, o direito de a CONTRATANTE demandar no foro do seu próprio domicílio, na forma do artigo 101, inciso I, do Código de Defesa do Consumidor.</b>"}]}]};
window.BF_CONTRATO = CONTRATO;

function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){
 return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

/* O texto puro e o que entra no resumo criptografico. Tem que ser montado
   sempre da mesma forma, senao o resumo muda sem o contrato mudar. */
function textoPuro(){
 var L=[CONTRATO.titulo,'Versao '+CONTRATO.versao+' de '+CONTRATO.data,CONTRATO.abertura];
 CONTRATO.secoes.forEach(function(s){
  L.push(s.t);
  s.itens.forEach(function(i){L.push(i.n+' '+i.x.replace(/<\/?b>/g,''))});
 });
 L.push(CONTRATO.aviso);
 return L.join('\n');
}
window.bfContratoTexto = textoPuro;

async function resumo(){
 var b=new TextEncoder().encode(textoPuro());
 var h=await crypto.subtle.digest('SHA-256',b);
 return [].map.call(new Uint8Array(h),function(x){return x.toString(16).padStart(2,'0')}).join('');
}
window.bfContratoHash = resumo;

function corpoHTML(){
 var h='<p style="margin:0 0 14px;font-size:13px;line-height:1.7">'+esc(CONTRATO.abertura)+'</p>';
 CONTRATO.secoes.forEach(function(s){
  h+='<h4 style="margin:18px 0 6px;font-size:13.5px">'+esc(s.t)+'</h4>';
  s.itens.forEach(function(i){
   h+='<p style="margin:0 0 8px;font-size:12.5px;line-height:1.7"><b style="color:var(--mut)">'+esc(i.n)+'</b> '+i.x+'</p>';
  });
 });
 h+='<p id="bfCtrFim" style="margin:20px 0 0;padding:10px 12px;border-radius:8px;background:var(--line,#eef);font-size:12px;line-height:1.6">'+esc(CONTRATO.aviso)+'</p>';
 return h;
}

/* Baixar o texto antes de aceitar. Nao e enfeite: e o que prova que a pessoa
   teve como conhecer o conteudo previamente. */
function baixar(){
 var t=textoPuro();
 var a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([t],{type:'text/plain;charset=utf-8'}));
 a.download='Contrato_BlackFlow_v'+CONTRATO.versao+'.txt';
 document.body.appendChild(a);a.click();
 setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000);
}
window.bfContratoBaixar = baixar;

/* Ja aceito? Pergunta ao servidor, nao ao aparelho. */
async function aceito(){
 try{
  if(!window.NV||!NV.sb||!NV.clinicaId)return null;
  var r=await NV.sb.from('bs_contrato_aceite').select('versao,aceito_em,email')
        .eq('clinica_id',NV.clinicaId).eq('versao',CONTRATO.versao)
        .order('aceito_em',{ascending:false}).limit(1).maybeSingle();
  if(r.error)return null;
  return r.data||false;
 }catch(e){return null}
}
window.bfContratoAceito = aceito;

var abrindo=false;

function abrir(somenteLeitura){
 if(abrindo)return; abrindo=true;
 var pronto=!!somenteLeitura;
 var html=
  '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">'+
  '<div><h3 style="margin:0">'+esc(CONTRATO.titulo)+'</h3>'+
  '<p class="sub" style="margin:4px 0 0">Versao '+esc(CONTRATO.versao)+', de '+esc(CONTRATO.data)+'</p></div>'+
  '<button class="btn ghost sm" onclick="bfContratoBaixar()">Baixar o texto</button></div>'+
  (somenteLeitura?'':'<div class="note" style="margin:12px 0 0">Leia ate o fim. O botao de aceitar liga quando o texto terminar.</div>')+
  '<div id="bfCtrBox" style="max-height:52vh;overflow:auto;border:1px solid var(--line,#e6e6ef);border-radius:12px;padding:16px 18px;margin:12px 0 0">'+
   corpoHTML()+
  '</div>'+
  '<div class="mact" style="align-items:center;gap:10px;flex-wrap:wrap">'+
   (somenteLeitura
     ? '<button class="btn" onclick="closeModal()">Fechar</button>'
     : '<span id="bfCtrAviso" class="sub" style="margin-right:auto">Role o texto ate o fim para liberar o aceite.</span>'+
       '<button class="btn" id="bfCtrOk" disabled onclick="bfContratoAceitar(this)">Li e aceito o contrato</button>')+
  '</div>';

 openModal(html,'900px');

 if(!somenteLeitura){
  var cx=document.getElementById('bfCtrBox');
  var bt=document.getElementById('bfCtrOk');
  var av=document.getElementById('bfCtrAviso');
  var liberar=function(){
   if(pronto)return; pronto=true;
   if(bt)bt.disabled=false;
   if(av)av.textContent='Texto lido ate o fim.';
  };
  if(cx){
   /* Se o texto couber inteiro na tela, nao ha o que rolar: ja esta lido. */
   if(cx.scrollHeight<=cx.clientHeight+4)liberar();
   cx.addEventListener('scroll',function(){
    if(cx.scrollTop+cx.clientHeight>=cx.scrollHeight-24)liberar();
   });
  }
 }
 abrindo=false;
}
window.bfContratoAbrir = abrir;

async function aceitar(bt){
 if(bt)bt.disabled=true;
 try{
  var h=await resumo();
  var nome=(window.S&&S.config&&S.config.clinica)||'';
  var doc=(window.S&&S.config&&(S.config.cnpj||S.config.cpf))||'';
  var r=await NV.sb.rpc('bf_contrato_aceitar',{
   p_clinica:NV.clinicaId,p_versao:CONTRATO.versao,p_hash:h,
   p_nome:nome||null,p_documento:doc||null});
  if(r.error)throw r.error;
  closeModal();
  faixa(false);
  if(window.UI)UI.contratoAceite=undefined;
  if(window.toast)toast('Contrato aceito e registrado.');
  if(window.render)render();
 }catch(e){
  if(bt)bt.disabled=false;
  if(window.toast)toast((window.traduz?traduz(e):(e&&e.message))||'Nao foi possivel registrar o aceite.');
 }
}
window.bfContratoAceitar = aceitar;

/* Depois que a clinica abre, confere uma vez. Nao insiste em cima de outra
   janela aberta: espera a tela ficar livre, como o aviso de novidades faz. */
/* Faixa que fica enquanto o contrato nao foi aceito.
   A pessoa pode fechar a janela do contrato para ler com calma, ou para
   mostrar a alguem antes de aceitar. Prender a tela sem saida seria pior, e
   um aceite arrancado assim vale menos, nao mais. Mas a faixa nao sai: o
   lembrete fica a vista ate o aceite acontecer. */
function faixa(mostrar){
 var f=document.getElementById('bfCtrFaixa');
 if(!mostrar){if(f)f.remove();return}
 if(f)return;
 f=document.createElement('div');
 f.id='bfCtrFaixa';
 f.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:9000;background:#b45309;color:#fff;'+
  'padding:10px 16px;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;'+
  'font-size:13px;box-shadow:0 -2px 10px rgba(0,0,0,.18)';
 f.innerHTML='<span>O contrato de uso e de proteção de dados ainda não foi aceito neste estabelecimento.</span>'+
  '<button class="btn sm" style="background:#fff;color:#b45309;border:0" onclick="bfContratoAbrir(false)">Ler e aceitar</button>';
 document.body.appendChild(f);
}
window.bfContratoFaixa = faixa;

var jaConferiu=false;
async function conferir(){
 if(jaConferiu)return;
 if(!window.NV||!NV.ativa||!NV.clinicaId||!NV.sb)return;
 jaConferiu=true;
 var r=await aceito();
 if(r===null||r)return;                 /* erro de leitura, ou ja aceito */
 faixa(true);
 var t=0;
 var id=setInterval(function(){
  if(++t>240){clearInterval(id);return}
  if(window.UI&&(UI.auth||UI.view==='registrofacial'))return;
  if(document.body.classList.contains('bf-modal-open'))return;
  if(document.getElementById('modalRoot')&&document.getElementById('modalRoot').innerHTML)return;
  clearInterval(id);abrir(false);
 },2500);
}
window.bfContratoConferir = conferir;
window.bfContratoReconferir = function(){jaConferiu=false;conferir()};
})();
