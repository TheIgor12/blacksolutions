/* BlackFlow 1.73.0: WhatsApp automático (API oficial da Meta), com custo próprio da clínica.
   O que faz:
   - Assinante: terceira opção "WhatsApp automático", ao lado de Só agenda e
     Plano completo, separada da assinatura do sistema (voucher e teste não
     cobrem mensagens). A clínica cadastra um cartão só para o WhatsApp, na
     Meta, e paga as mensagens direto à Meta, sem taxa da BlackSolutions.
   - Configurações > WhatsApp automático: conectar a conta WhatsApp Business
     da clínica (cadastro guiado da Meta), ver o número, enviar um teste e desligar.
   - Confirmação e Alertas: escolher Manual ou Automático, quantas horas antes
     e em que faixa de horário enviar; ver os envios do mês, o custo estimado,
     quem confirmou e quem pediu para remarcar.
   - 1.74.9: aceite do paciente na ficha (e vindo do agendamento pela
     internet), aviso de quem pediu para parar, telefone da clínica no
     lembrete, escolha do número quando a conta tem mais de um, aviso de
     cartão recusado, limite de envio da Meta e um preço só em todas as telas.
   O que não faz: não registra aceite sozinho, não guarda token no aparelho, não envia nada sozinho daqui
   (quem envia é o servidor, bf-whatsapp) e não muda o envio manual que já existia. */
(function(){'use strict';
 if(window.__bfWhats173)return;window.__bfWhats173=true;
 const W={st:null,carregando:false,quando:0,erro:''};
 const esc2=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const reais=v=>'R$ '+Number(v||0).toFixed(2).replace('.',',');
 /* Preço de uma mensagem tem três casas. Com duas, R$ 0,035 virava R$ 0,04. */
 const umaMsg=v=>'R$ '+Number(v||0).toFixed(3).replace('.',',');
 const custoUn=()=>W.st?.custoUnitario||0.035;
 const nuvem=()=>typeof NV!=='undefined'&&NV.ativa&&NV.sb&&NV.clinicaId;
 const admin=()=>typeof NV!=='undefined'&&NV.papel==='admin';
 async function chamar(acao,extra){
  const r=await NV.sb.functions.invoke('bf-whatsapp',{body:{acao,clinica_id:NV.clinicaId,...(extra||{})}});
  let d=r.data;if(r.error){try{d=await r.error.context.json()}catch(_){}}
  if(!d||d.erro)throw new Error((d&&d.erro)||'Não foi possível falar com o servidor.');
  return d;
 }
 /* Uma consulta por minuto, também quando ela falha. Sem isso, a falha
    redesenhava a tela, que consultava de novo, sem parar. */
 async function carregar(forcar){
  if(!nuvem()||W.carregando)return;
  const cl=NV.clinicaId;if(W.cl!==cl){W.cl=cl;W.st=null;W.quando=0;W.erro=''}
  if(!forcar&&W.quando&&Date.now()-W.quando<60000)return;
  W.carregando=true;const antes=JSON.stringify([W.st,W.erro]);
  let st=W.st,erro='';try{st=await chamar('status')}catch(e){erro=e.message}
  W.carregando=false;W.quando=Date.now();if(cl!==NV.clinicaId)return;
  W.st=st;W.erro=erro;if(antes===JSON.stringify([st,erro]))return;
  if(['confirmacao','config','assinante'].includes(UI.view)||UI.view==='paciente'&&!erro&&(typeof podeRedesenhar!=='function'||podeRedesenhar()))render();
 }

 /* ---------- Cartões ---------- */
 function cartaoPreco(){
  const c=custoUn();
  return `<div class="note" style="margin:10px 0"><b>Como é a cobrança:</b> a BlackSolutions <b>não cobra nada</b> sobre as mensagens. Você conecta o WhatsApp Business da sua clínica e cadastra o <b>seu cartão na Meta</b> (dona do WhatsApp). A Meta cobra só o que você enviar: hoje cerca de <b>${umaMsg(c)} por lembrete</b>. Exemplo: 200 lembretes no mês ≈ ${reais(200*c)}. Quem escreve de volta recebe uma resposta com o telefone da clínica; a Meta não cobra as primeiras 1.000 respostas do mês em cada número.</div>`;
 }
 const CARTAO='https://business.facebook.com/wa/manage/home/';
 function avisoCartao(){
  if(W.st?.conexao?.aviso!=='cartao')return '';
  return `<div class="note warn" style="margin:10px 0"><b>A Meta recusou um lembrete por falta de pagamento.</b> Confira o cartão da clínica no WhatsApp Manager, em Visão geral. Este aviso some quando um lembrete voltar a ser entregue. <a href="${CARTAO}" target="_blank" rel="noopener">Abrir o WhatsApp Manager</a></div>`;
 }
 function cardConexao(){
  if(!nuvem())return `<div class="card"><h2>WhatsApp automático</h2><p class="sub">Disponível quando a clínica usa a conta na nuvem do BlackFlow.</p></div>`;
  if(!W.st)return `<div class="card"><h2>WhatsApp automático</h2><p class="sub">${W.erro?esc2(W.erro):'Carregando...'}</p></div>`;
  const cx=W.st.conexao||{},ok=cx.status==='conectado';
  const modelo={APPROVED:'aprovado pela Meta',PENDING:'em aprovação na Meta (minutos)',REJECTED:'recusado pela Meta, fale com o suporte'}[cx.modelo_status]||'em aprovação';
  return `<div class="card"><h2>WhatsApp automático</h2>
   <p class="sub">Lembretes de confirmação enviados pelo número oficial da clínica, com botões <b>Confirmar presença</b> e <b>Preciso remarcar</b>. A resposta da ${esc2(SEG().pessoa.toLowerCase())} muda a agenda sozinha.</p>
   ${cartaoPreco()}
   ${ok?`${avisoCartao()}<div class="note ok" style="margin:10px 0">Conectado: <b>${esc2(cx.numero||'')}</b> ${cx.nome?'· '+esc2(cx.nome):''} · modelo da mensagem ${esc2(modelo)}.</div>
     <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input id="bfwa-teste" class="inp" type="tel" placeholder="Seu celular com DDD" aria-label="Celular que recebe o teste" style="max-width:220px">
     <button class="btn ghost sm" onclick="BFWA.teste()" ${admin()?'':'disabled'}>Enviar teste</button>
     <button class="btn sm" onclick="go('confirmacao')">Programar envios</button>
     <button class="btn ghost sm" onclick="BFWA.desconectar()" ${admin()?'':'disabled'}>Desconectar</button></div>
     <p class="sub" style="margin-top:8px">O cartão que paga as mensagens fica no WhatsApp Manager, em <b>Visão geral</b>, <b>Adicionar forma de pagamento</b>. <a href="${CARTAO}" target="_blank" rel="noopener">Abrir o WhatsApp Manager</a></p>`
   :W.st.metaPronta?`<ol class="sub" style="margin:8px 0 12px 18px;line-height:1.6"><li>Toque em <b>Conectar meu WhatsApp Business</b>.</li><li>Na janela da Meta, entre com o Facebook da clínica, escolha ou crie a conta e o número. <b>Use um número que não esteja no WhatsApp do celular</b>, porque ele pode parar de funcionar no aparelho.</li><li>Volte aqui: o número aparece como conectado.</li><li>No WhatsApp Manager, em <b>Visão geral</b>, toque em <b>Adicionar forma de pagamento</b> e cadastre o cartão da clínica.</li></ol>
     <button class="btn" onclick="BFWA.conectar()" ${admin()?'':'disabled'}>Conectar meu WhatsApp Business</button>${admin()?'':'<p class="sub">Só o administrador pode conectar.</p>'}`
   :`<div class="note warn" style="margin:10px 0">A BlackSolutions está concluindo a liberação oficial na Meta. Assim que terminar, o botão de conexão aparece aqui. Enquanto isso, a confirmação manual pelo WhatsApp continua funcionando.</div>`}
  </div>`;
 }
 /* ---------- Aceite do paciente ---------- */
 const ORIGENS=[['recepcao','Na recepção'],['telefone','Por telefone'],['papel','Em papel assinado'],['internet','No agendamento pela internet']];
 const parado=id=>(W.st?.parados||[]).find(x=>String(x.paciente_id)===String(id));
 /* Situação de uma ficha. O servidor confere de novo antes de cada envio. */
 function situacaoAceite(p){
  const a=p?.waAceite,q=parado(p?.id),em=Date.parse(a?.em||''),vale=!!a?.sim&&Number.isFinite(em);
  if(p?.waBloqueado||(q&&!(vale&&em>Date.parse(q.parou_em))))return {k:'parou',em:p?.waBloqueadoEm||q?.parou_em||''};
  return vale?{k:'aceitou',em:a.em,a}:{k:'sem',a};
 }
 const diaDe=x=>{const d=new Date(x);return isNaN(d)?'':d.toLocaleDateString('pt-BR')};
 function cardAceite(p){
  const s=situacaoAceite(p),nome=S.config.clinica||'clínica';
  const cab=(c,t)=>`<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><h2 style="margin:0">Lembretes pelo WhatsApp</h2><span class="badge ${c}">${t}</span></div>`;
  const form=`<p class="sub" style="margin:10px 0">“Aceito receber da ${esc2(nome)}, pelo WhatsApp, lembretes e avisos sobre os meus horários. Posso cancelar quando quiser, respondendo PARAR ou avisando a clínica.”</p>
   <label class="sub" for="bfwa-origem">Como a pessoa aceitou</label><select id="bfwa-origem" class="inp" style="width:100%;margin:4px 0 10px">${ORIGENS.slice(0,3).map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}</select>
   <button class="btn ghost" style="width:100%;justify-content:center" onclick="BFWA.aceite('${esc2(p.id)}',true)">Registrar aceite</button>
   <p class="sub" style="margin-top:8px">Marque somente se a pessoa concordou. Para menor de idade, quem aceita é o responsável, com o celular dele. Sem o aceite, o lembrete automático não é enviado.</p>`;
  if(s.k==='aceitou')return `<div class="card" id="bfwa-aceite">${cab('b-ok','Aceitou')}<p class="sub" style="margin:10px 0">Aceite de ${esc2(diaDe(s.em))}, ${esc2((ORIGENS.find(o=>o[0]===s.a.origem)||['','origem não informada'])[1].toLowerCase())}${s.a.por?', registrado por '+esc2(s.a.por):''}.</p><button class="btn ghost" style="width:100%;justify-content:center" onclick="BFWA.aceite('${esc2(p.id)}',false)">Retirar aceite</button></div>`;
  if(s.k==='parou')return `<div class="card" id="bfwa-aceite">${cab('b-warn','Pediu para parar')}<p class="sub" style="margin:10px 0">Pediu para não receber${s.em?' em '+esc2(diaDe(s.em)):''}. Nenhum lembrete automático sai para este número. Se a pessoa mudou de ideia, registre um aceite novo.</p>${form}</div>`;
  return `<div class="card" id="bfwa-aceite">${cab('b-mut','Sem aceite')}${form}</div>`;
 }
 /* Próximos horários que o automático não vai avisar, para resolver antes. */
 function proximos(horas){
  const ini=Date.now(),fim=ini+(horas||24)*3600e3+24*3600e3;
  return (S.agendamentos||[]).filter(a=>{const t=new Date(a.data+'T'+(a.hora||'00:00')).getTime();return t>ini&&t<=fim&&(typeof stAg==='function'?stAg(a):a.status)==='Agendado'&&!a.confEnviada});
 }
 function avisosEnvio(c,cx){
  const L=proximos(c.horas_antes),fichas=[...new Map(L.map(a=>[String(a.pacienteId),pac(a.pacienteId)])).values()].filter(Boolean);
  const sem=fichas.filter(p=>situacaoAceite(p).k==='sem'),lim=cx.limite||250,porDia={};
  L.forEach(a=>{(porDia[a.data]=porDia[a.data]||new Set()).add(String(a.pacienteId))});
  const cheio=Object.entries(porDia).find(([,x])=>x.size>lim);
  return `${sem.length?`<div class="note warn" style="margin-top:12px"><b>${sem.length} ${sem.length===1?'pessoa não vai':'pessoas não vão'} receber o lembrete:</b> falta registrar o aceite na ficha. ${sem.slice(0,8).map(p=>`<button class="lnk" onclick="go('paciente','${esc2(p.id)}')">${esc2(p.nome)}</button>`).join(', ')}${sem.length>8?' e mais '+(sem.length-8):''}</div>`:''}
   ${cheio?`<div class="note warn" style="margin-top:12px"><b>Dia ${esc2(typeof br==='function'?br(cheio[0]):cheio[0])} passa do limite da Meta.</b> São ${cheio[1].size} pessoas, e o número da clínica pode avisar ${lim} em 24 horas. O restante sai depois, se ainda der tempo.</div>`:''}`;
 }
 function cardProgramacao(){
  if(!nuvem()||!W.st)return '';
  const c=W.st.config||{},cx=W.st.conexao||{},ok=cx.status==='conectado',auto=c.ativo&&c.modo==='automatico';
  const m=W.st.mes||{};
  const nomeAg=id=>{const a=(S.agendamentos||[]).find(x=>String(x.id)===String(id));const p=a&&pac(a.pacienteId);return p?p.nome:'Atendimento'};
  const quando=id=>{const a=(S.agendamentos||[]).find(x=>String(x.id)===String(id));return a?(typeof br==='function'?br(a.data):a.data)+' '+(a.hora||''):''};
  const rot={enviando:'Enviando',enviado:'Enviado',entregue:'Entregue',lido:'Lido',falhou:'Falhou'};
  const resp={confirmou:'<span class="badge b-ok">Confirmou</span>',remarcar:'<span class="badge b-warn">Quer remarcar</span>',escreveu:'<span class="badge b-info">Respondeu por escrito</span>'};
  const remarcar=(W.st.envios||[]).filter(e=>e.resposta==='remarcar').slice(0,10);
  return `<div class="card"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><h2 style="margin:0">Envio de confirmações</h2>
   <span class="badge ${auto?'b-ok':'b-info'}">${auto?'Automático ligado':'Manual'}</span></div>
   <div class="fgrid" style="margin-top:12px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
    <label>Como enviar<select id="bfwa-modo"><option value="manual" ${!auto?'selected':''}>Manual (eu envio)</option><option value="automatico" ${auto?'selected':''} ${ok?'':'disabled'}>Automático (o sistema envia)</option></select></label>
    <label>Quantas horas antes<input id="bfwa-horas" type="number" min="1" max="72" value="${esc2(c.horas_antes||24)}"></label>
    <label>Enviar a partir de<input id="bfwa-ini" type="time" value="${esc2(String(c.janela_inicio||'08:00').slice(0,5))}"></label>
    <label>Enviar até<input id="bfwa-fim" type="time" value="${esc2(String(c.janela_fim||'20:00').slice(0,5))}"></label>
    <label>Telefone da clínica no lembrete<input id="bfwa-fone" type="tel" inputmode="tel" placeholder="(47) 3000-0000" value="${esc2(c.telefone_contato||S.config.telefone||'')}"></label>
   </div>
   <p class="sub" style="margin:8px 0">${ok?'No automático, cada atendimento recebe um único lembrete, só dentro da faixa de horário. Só recebe quem tem o aceite registrado na ficha. Quem já confirmou, desmarcou ou pediu para parar fica de fora. O telefone vai no lembrete e na resposta a quem escreve, porque ninguém lê as mensagens desse número.':'Para usar o automático, conecte o WhatsApp Business em Configurações > WhatsApp automático.'}</p>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="BFWA.salvar()" ${admin()?'':'disabled'}>Salvar programação</button>${ok?'':'<button class="btn ghost" onclick="UI.cfgTab=\'whatsapp\';go(\'config\')">Conectar WhatsApp</button>'}</div>
   ${ok?avisoCartao()+(auto?avisosEnvio(c,cx):'')+`<p class="sub" style="margin-top:10px">Limite da Meta para este número: ${cx.limite>=1000000?'sem limite de pessoas':(cx.limite||250).toLocaleString('pt-BR')+' pessoas em 24 horas'}. Já avisadas nas últimas 24 horas: ${W.st.pessoas24h||0}.${(cx.limite||250)<=250?' Ele sobe para 2.000 quando a clínica verifica a empresa na Meta ou tem bom histórico de envio.':''}</p>`:''}
   ${ok||(W.st.envios||[]).length?`<div class="kpis" style="margin-top:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">
    <div class="kpi"><small>Enviados no mês</small><b>${m.enviados||0}</b></div><div class="kpi"><small>Custo estimado (Meta)</small><b>${reais(m.custo)}</b></div>
    <div class="kpi"><small>Confirmaram</small><b>${m.confirmados||0}</b></div><div class="kpi"><small>Pediram para remarcar</small><b>${m.remarcar||0}</b></div></div>
    ${remarcar.length?`<div class="note warn" style="margin-top:12px"><b>Ligar para remarcar:</b> ${remarcar.map(e=>esc2(nomeAg(e.agendamento_id))+' ('+esc2(quando(e.agendamento_id))+')').join(', ')}</div>`:''}
    <div class="tw" style="margin-top:12px"><table class="tbl"><thead><tr><th>Quando</th><th>${esc2(SEG().pessoa)}</th><th>Atendimento</th><th>Mensagem</th><th>Resposta</th></tr></thead><tbody>
    ${(W.st.envios||[]).slice(0,30).map(e=>`<tr><td>${esc2(new Date(e.criado_em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))}</td><td>${esc2(nomeAg(e.agendamento_id))}</td><td>${esc2(quando(e.agendamento_id))}</td><td>${esc2(rot[e.status]||e.status)}${e.status==='falhou'&&e.erro?' <small class="sub">'+esc2(e.erro)+'</small>':''}</td><td>${resp[e.resposta]||'-'}</td></tr>`).join('')||'<tr><td colspan="5" class="sub">Nenhum envio ainda.</td></tr>'}
    </tbody></table></div><p class="sub" style="margin-top:6px">Custo estimado em ${umaMsg(custoUn())} por lembrete. O valor oficial é o da fatura da Meta no seu cartão.</p>`:''}
  </div>`;
 }
 /* ---------- Assinante: opção "WhatsApp automático", separada do plano ----------
    A cobrança das mensagens é da Meta, no cartão que a clínica cadastra só
    para o WhatsApp. Ela não entra na mensalidade, no teste grátis nem no voucher. */
 const linha=(a,b)=>`<div class="bfa-linha"><span>${a}</span><b>${b}</b></div>`;
 function planoWhats(){
  const c=custoUn();
  return `<div class="bfa-plano bfwa-plano"><div class="bfa-coroa">✆</div>
   <div class="bfa-plano-tx"><b>WhatsApp automático</b><p>Serviço separado da assinatura do sistema. A clínica paga só as mensagens que enviar, direto à Meta.</p>
   <span class="bfa-pill">⚡ Sem taxa da BlackSolutions, sem mensalidade e sem pacote mínimo</span></div>
   <div class="bfa-plano-vlr"><i>cerca de R$ </i><b>${umaMsg(c).slice(3)}</b><small>/mensagem</small></div></div>`;
 }
 function esquerdaWhats(){
  const c=custoUn(),cx=W.st?.conexao||{},ok=cx.status==='conectado',pronta=!!W.st?.metaPronta;
  const passo=(n,t,d)=>`<li><b>${n}. ${t}</b><span>${d}</span></li>`;
  const acao=!W.st?`<div class="bfa-aviso">${W.erro?esc2(W.erro):'Carregando a situação do WhatsApp...'}</div>`
   :ok?`<button type="button" class="bfa-bt" onclick="window.open('${CARTAO}','_blank','noopener')">Ver ou trocar o cartão do WhatsApp</button><button type="button" class="bfa-bt sec" onclick="go('confirmacao')">Programar os envios</button>`
   :pronta?`<button type="button" class="bfa-bt" onclick="BFWA.conectar()" ${admin()?'':'disabled'}>Conectar o WhatsApp da clínica</button>`
   :`<div class="bfa-aviso">A BlackSolutions está concluindo a liberação oficial na Meta. Assim que terminar, o botão para conectar aparece aqui.</div>`;
  const ex=[100,200,500].map(n=>linha(n+' mensagens no mês',reais(n*c))).join('');
  return `<div class="bfa-painel"><h4>Como contratar</h4>
   <p class="bfa-sub">O WhatsApp automático é cobrado à parte. A mensalidade do sistema, o teste grátis e o voucher <b>não cobrem</b> as mensagens. O cartão do WhatsApp é separado do cartão da assinatura e fica só com a Meta (dona do WhatsApp): a BlackSolutions não vê, não cobra e não fica com nenhum valor.</p>
   <ol class="bfwa-passos">${passo(1,'Conectar o WhatsApp Business da clínica','Abre a janela oficial da Meta. Entre com o Facebook da clínica e escolha o número.')}${passo(2,'Cadastrar o cartão só para o WhatsApp','Depois de conectar, no WhatsApp Manager: Visão geral, Adicionar forma de pagamento.')}${passo(3,'Ligar o envio automático','Em Confirmação e Alertas, escolha quantas horas antes e em que horário enviar. Só recebe quem aceitou.')}</ol>
   <div class="bfa-botoes" style="margin-top:14px">${acao}</div>${admin()?'':'<p class="bfa-sub" style="margin-top:8px">Só o administrador da clínica pode contratar.</p>'}</div>
   <div class="bfa-painel"><h4>Quanto custa na prática</h4>${ex}
   <p class="bfa-sub" style="margin-top:10px">Valor de referência da Meta para mensagens de lembrete no Brasil. O valor oficial é o da fatura da Meta no cartão do WhatsApp.</p></div>`;
 }
 function resumoWhats(){
  const c=custoUn(),cx=W.st?.conexao||{},ok=cx.status==='conectado',cfg=W.st?.config||{},m=W.st?.mes||{};
  const auto=ok&&cfg.ativo&&cfg.modo==='automatico';
  return `<aside class="bfa-resumo"><div class="bfa-bloco-tit" style="margin-bottom:6px"><span class="ic">✆</span><div><b>Resumo do WhatsApp</b></div></div>
   ${linha('Serviço','WhatsApp automático')}${linha('Taxa da BlackSolutions','R$ 0,00')}${linha('Cada lembrete','cerca de '+umaMsg(c))}
   ${linha('Quem cobra','Meta, no cartão do WhatsApp')}${linha('Voucher cobre?','Não')}
   ${linha('Situação',ok?'Conectado'+(cx.numero?' · '+esc2(cx.numero):''):'Não conectado')}${linha('Envio',auto?'Automático, '+esc2(cfg.horas_antes)+' h antes':'Manual')}
   ${ok?linha('Enviados no mês',String(m.enviados||0))+`<div class="bfa-linha total"><span>Gasto estimado no mês</span><b>${reais(m.custo)}</b></div>`:''}
   <ul class="bfa-checks"><li><i>✓</i>Paga só o que enviar, sem pacote mínimo</li><li><i>✓</i>Desliga quando quiser, em Configurações</li><li><i>✓</i>A mensagem leva só nome, dia e hora, sem dado de saúde</li><li><i>✓</i>Quem responder PARAR não recebe mais lembretes</li></ul>
   <div class="bfa-seguro"><span class="ic">🔒</span><div><b>Cobrança transparente</b><p>O cartão do WhatsApp é cadastrado na própria Meta. Ele não se mistura com o cartão da assinatura do sistema.</p></div></div></aside>`;
 }
 function encaixarAssinante(){
  if(typeof window.bfAssPainelHTML!=='function'||window.bfAssPainelHTML.__bfwa)return;
  const p0=window.bfAssPainelHTML;
  const f=function(opts){
   const h=p0.apply(this,arguments);
   try{
    if((opts&&opts.modal)||UI.auth||!nuvem())return h;
    carregar();
    const on=W.aba==='whatsapp';
    const bt=`<button type="button" class="bfa-bt ${on?'':'sec'}" onclick="BFWA.aba('whatsapp')">WhatsApp automático</button>`;
    const k=h.indexOf('bfCobrancaAbrir(&quot;completo&quot;)');
    let abas='',semAbas=h;
    if(k>=0){
     const ini=h.lastIndexOf('<div class="bfa-botoes">',k),fim=h.indexOf('</div>',k);
     abas=h.slice(ini,fim);semAbas=h.slice(0,ini)+h.slice(fim+6);
     if(on)abas=abas.split('class="bfa-bt "').join('class="bfa-bt sec"');
     abas+=bt+'</div>';
    }else abas=`<div class="bfa-botoes"><button type="button" class="bfa-bt ${on?'sec':''}" onclick="BFWA.aba('')">Assinatura do sistema</button>${bt}</div>`;
    if(!on){const g='<div class="bfa-grid"><div>',i=semAbas.indexOf(g);return i<0?h:semAbas.slice(0,i+g.length)+abas+semAbas.slice(i+g.length)}
    const a=semAbas.indexOf('<div class="bfa-plano">'),b=semAbas.indexOf('<div class="bfa-rodape">');
    if(a<0||b<0)return h;
    return semAbas.slice(0,a)+planoWhats()+'<div class="bfa-grid"><div>'+abas+esquerdaWhats()+'</div>'+resumoWhats()+'</div>'+semAbas.slice(b);
   }catch(e){console.warn('whatsapp assinante',e);return h}
  };
  f.__bfwa=true;window.bfAssPainelHTML=f;
  if(typeof window.bfCobrancaAbrir==='function'&&!window.bfCobrancaAbrir.__bfwa){
   const c0=window.bfCobrancaAbrir;window.bfCobrancaAbrir=function(){W.aba='';return c0.apply(this,arguments)};window.bfCobrancaAbrir.__bfwa=true;
  }
 }
 if(!document.getElementById('bfwa-css')){const st=document.createElement('style');st.id='bfwa-css';
  st.textContent='.bfwa-passos{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:10px}.bfwa-passos li{display:flex;flex-direction:column;gap:2px;padding:10px 12px;border:1px solid rgba(127,127,127,.25);border-radius:12px}.bfwa-passos li span{opacity:.8;font-size:.92em}.bfa-botoes .bfa-aviso{margin:0;flex:1 1 100%}';
  document.head.appendChild(st)}

 /* ---------- Ações ---------- */
 async function conectou(d){toast('WhatsApp conectado: '+(d.numero||''));await carregar(true)}
 function escolherNumero(L){
  openModal(`<h3>Qual número vai enviar os lembretes?</h3><p>A conta da clínica tem mais de um número na Meta. Escolha o que os pacientes vão ver.</p>
   <div class="grid" style="gap:8px">${L.map(n=>`<button type="button" class="btn ghost" style="width:100%;justify-content:center" onclick="BFWA.escolher('${esc2(n.id)}')">${esc2(n.numero)}${n.nome?' · '+esc2(n.nome):''}</button>`).join('')}</div>
   <div class="mact"><button class="btn ghost" onclick="closeModal()">Cancelar</button></div>`);
 }
 window.BFWA={
  async conectar(){
   try{const d=await chamar('iniciar');
    /* A página própria carrega o componente da Meta, que devolve a conta e o número escolhidos. */
    const u=location.origin+'/whatsapp-conectar.html#'+new URLSearchParams({a:d.app_id||'',c:d.config_id||'',e:d.estado||'',u:d.url||''});
    const w=window.open(u,'bfwa','width=620,height=760');
    if(!w){location.href=u;return}
    toast('Conclua o cadastro na janela da Meta.');
   }catch(e){alert(e.message)}
  },
  async concluir(r){
   try{const d=await chamar('conectar',{code:r.code,state:r.state,componente:r.componente===true,waba_id:r.waba_id||'',phone_number_id:r.phone_number_id||''});
    if(d.escolher)return escolherNumero(d.escolher);
    conectou(d)}
   catch(e){alert(e.message);carregar(true)}
  },
  async escolher(id){
   closeModal();
   try{conectou(await chamar('escolher',{phone_number_id:id}))}catch(e){alert(e.message);carregar(true)}
  },
  aceite(pid,sim){
   const p=pac(pid);if(!p)return;
   const origem=document.getElementById('bfwa-origem')?.value||'recepcao',por=typeof nomeUsuario==='function'?nomeUsuario()||'':'';
   p.waAceite={sim:!!sim,em:new Date().toISOString(),origem:sim?origem:'retirado',por};
   if(sim){delete p.waBloqueado;delete p.waBloqueadoEm}
   save();toast(sim?'Aceite registrado.':'Aceite retirado. Os lembretes automáticos param.');render();
  },
  async teste(){
   const t=document.getElementById('bfwa-teste')?.value||'';
   try{await chamar('teste',{telefone:t});toast('Mensagem de teste enviada.')}catch(e){alert(e.message)}
  },
  async desconectar(){
   if(!confirm('Desconectar o WhatsApp automático? Os lembretes automáticos param. O número continua seu na Meta.'))return;
   try{await chamar('desconectar');toast('WhatsApp desconectado.');await carregar(true)}catch(e){alert(e.message)}
  },
  async salvar(){
   const v=id=>document.getElementById(id)?.value;
   const modo=v('bfwa-modo')==='automatico'?'automatico':'manual';
   try{await chamar('salvar',{config:{ativo:modo==='automatico',modo,horas_antes:+v('bfwa-horas')||24,janela_inicio:v('bfwa-ini')||'08:00',janela_fim:v('bfwa-fim')||'20:00',telefone_contato:v('bfwa-fone')||''}});
    toast(modo==='automatico'?'Automático ligado.':'Envio manual mantido.');await carregar(true)}catch(e){alert(e.message)}
  },
  aba(a){W.aba=a||'';render()},
  estado:()=>W
 };

 /* Retorno da janela da Meta (whatsapp-conectar.html ou, de reserva, whatsapp-retorno.html). */
 window.addEventListener('message',ev=>{
  if(ev.origin!==location.origin)return;const d=ev.data||{};
  if(d.tipo==='bfwa-retorno'&&d.code&&d.state)BFWA.concluir(d);
 });
 function pendenteDoRedirect(){
  try{const p=JSON.parse(sessionStorage.getItem('bfwa-retorno')||'null');
   if(p&&nuvem()){sessionStorage.removeItem('bfwa-retorno');BFWA.concluir(p)}}catch(_){}
 }

 /* ---------- Encaixe nas telas ---------- */
 if(typeof CFG_ABAS!=='undefined'&&!CFG_ABAS.some(a=>a[0]==='whatsapp'))CFG_ABAS.splice(3,0,['whatsapp','WhatsApp automático']);
 const vc0=vConfig;vConfig=function(){const h=vc0.apply(this,arguments);
  if(UI.cfgTab!=='whatsapp')return h;carregar();const i=h.lastIndexOf('</div>');return h.slice(0,i)+cardConexao()+h.slice(i)};
 const vf0=vConfirmacao;vConfirmacao=function(){const h=vf0.apply(this,arguments);
  if((UI.confTab||'conf')!=='conf')return h;carregar();const i=h.indexOf('<div class="card">');return i<0?h:h.slice(0,i)+cardProgramacao()+h.slice(i)};
 const pg0=pGeral;pGeral=function(p){const h=pg0.apply(this,arguments);
  if(!nuvem())return h;carregar();const i=h.lastIndexOf('</div>');return h.slice(0,i)+cardAceite(p)+h.slice(i)};
 /* O aceite marcado pela pessoa no agendamento pela internet passa para a ficha,
    se o número for o mesmo. Quem pediu para parar só volta pela recepção. */
 const chaveFone=x=>{const d=String(x||'').replace(/\D/g,'').replace(/^0+/,'').replace(/^55(?=\d{10,11}$)/,'');return d.length===10||d.length===11?d.slice(0,2)+d.slice(-8):''};
 const po0=processarOnline;processarOnline=function(){
  const L=(S.agendamentos||[]).filter(a=>a.origem==='online'&&!a.pacienteId&&a.nomeOnline&&a.waAceiteOnline===true);
  const n=po0.apply(this,arguments);let mudou=false;
  L.forEach(a=>{const p=pac(a.pacienteId),k=chaveFone(a.telefoneOnline);
   if(!p||p.waBloqueado||p.waAceite?.sim||!k||![p.celular,p.telefone].some(t=>chaveFone(t)===k))return;
   p.waAceite={sim:true,em:new Date().toISOString(),origem:'internet',por:a.nomeOnline};mudou=true});
  if(mudou)save();return n};
 encaixarAssinante();
 const r0=render;render=function(){encaixarAssinante();const x=r0.apply(this,arguments);
  try{pendenteDoRedirect()}catch(e){console.warn('whatsapp',e)}
  return x};
})();
