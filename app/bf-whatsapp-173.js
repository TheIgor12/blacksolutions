/* BlackFlow 1.73.0: WhatsApp automático (API oficial da Meta), com custo próprio da clínica.
   O que faz:
   - Assinante: mostra o complemento "WhatsApp automático", sem taxa da
     BlackSolutions. A clínica paga as mensagens direto à Meta, no cartão dela.
   - Configurações > WhatsApp automático: conectar a conta WhatsApp Business
     da clínica (cadastro guiado da Meta), ver o número, enviar um teste e desligar.
   - Confirmação e Alertas: escolher Manual ou Automático, quantas horas antes
     e em que faixa de horário enviar; ver os envios do mês, o custo estimado,
     quem confirmou e quem pediu para remarcar.
   O que não faz: não guarda token no aparelho, não envia nada sozinho daqui
   (quem envia é o servidor, bf-whatsapp) e não muda o envio manual que já existia. */
(function(){'use strict';
 if(window.__bfWhats173)return;window.__bfWhats173=true;
 const W={st:null,carregando:false,quando:0,erro:''};
 const esc2=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const reais=v=>'R$ '+Number(v||0).toFixed(2).replace('.',',');
 const nuvem=()=>typeof NV!=='undefined'&&NV.ativa&&NV.sb&&NV.clinicaId;
 const admin=()=>typeof NV!=='undefined'&&NV.papel==='admin';
 async function chamar(acao,extra){
  const r=await NV.sb.functions.invoke('bf-whatsapp',{body:{acao,clinica_id:NV.clinicaId,...(extra||{})}});
  let d=r.data;if(r.error){try{d=await r.error.context.json()}catch(_){}}
  if(!d||d.erro)throw new Error((d&&d.erro)||'Não foi possível falar com o servidor.');
  return d;
 }
 async function carregar(forcar){
  if(!nuvem()||W.carregando)return;
  if(!forcar&&W.st&&Date.now()-W.quando<60000)return;
  W.carregando=true;
  try{W.st=await chamar('status');W.erro=''}catch(e){W.erro=e.message}
  W.carregando=false;W.quando=Date.now();
  if(['confirmacao','config','assinante'].includes(UI.view))render();
 }

 /* ---------- Cartões ---------- */
 function cartaoPreco(){
  const c=W.st?.custoUnitario||0.035;
  return `<div class="note" style="margin:10px 0"><b>Como é a cobrança:</b> a BlackSolutions <b>não cobra nada</b> sobre as mensagens. Você conecta o WhatsApp Business da sua clínica e cadastra o <b>seu cartão na Meta</b> (dona do WhatsApp). A Meta cobra só o que você enviar: hoje cerca de <b>${reais(c)} por lembrete</b>. Exemplo: 200 lembretes no mês ≈ ${reais(200*c)}.</div>`;
 }
 function cardConexao(){
  if(!nuvem())return `<div class="card"><h2>WhatsApp automático</h2><p class="sub">Disponível quando a clínica usa a conta na nuvem do BlackFlow.</p></div>`;
  if(!W.st)return `<div class="card"><h2>WhatsApp automático</h2><p class="sub">${W.erro?esc2(W.erro):'Carregando...'}</p></div>`;
  const cx=W.st.conexao||{},ok=cx.status==='conectado';
  const modelo={APPROVED:'aprovado pela Meta',PENDING:'em aprovação na Meta (minutos)',REJECTED:'recusado pela Meta, fale com o suporte'}[cx.modelo_status]||'em aprovação';
  return `<div class="card"><h2>WhatsApp automático</h2>
   <p class="sub">Lembretes de confirmação enviados pelo número oficial da clínica, com botões <b>Confirmar presença</b> e <b>Preciso remarcar</b>. A resposta da ${esc2(SEG().pessoa.toLowerCase())} muda a agenda sozinha.</p>
   ${cartaoPreco()}
   ${ok?`<div class="note ok" style="margin:10px 0">Conectado: <b>${esc2(cx.numero||'')}</b> ${cx.nome?'· '+esc2(cx.nome):''} · modelo da mensagem ${esc2(modelo)}.</div>
     <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input id="bfwa-teste" class="inp" placeholder="Seu celular com DDD" style="max-width:220px">
     <button class="btn ghost sm" onclick="BFWA.teste()" ${admin()?'':'disabled'}>Enviar teste</button>
     <button class="btn sm" onclick="go('confirmacao')">Programar envios</button>
     <button class="btn ghost sm" onclick="BFWA.desconectar()" ${admin()?'':'disabled'}>Desconectar</button></div>`
   :W.st.metaPronta?`<ol class="sub" style="margin:8px 0 12px 18px;line-height:1.6"><li>Toque em <b>Conectar meu WhatsApp Business</b>.</li><li>Na janela da Meta, entre com o Facebook da clínica, escolha ou crie a conta e o número.</li><li>Cadastre o cartão da clínica na Meta quando ela pedir.</li><li>Volte aqui: o número aparece como conectado.</li></ol>
     <button class="btn" onclick="BFWA.conectar()" ${admin()?'':'disabled'}>Conectar meu WhatsApp Business</button>${admin()?'':'<p class="sub">Só o administrador pode conectar.</p>'}`
   :`<div class="note warn" style="margin:10px 0">A BlackSolutions está concluindo a liberação oficial na Meta. Assim que terminar, o botão de conexão aparece aqui. Enquanto isso, a confirmação manual pelo WhatsApp continua funcionando.</div>`}
  </div>`;
 }
 function cardProgramacao(){
  if(!nuvem()||!W.st)return '';
  const c=W.st.config||{},cx=W.st.conexao||{},ok=cx.status==='conectado',auto=c.ativo&&c.modo==='automatico';
  const m=W.st.mes||{};
  const nomeAg=id=>{const a=(S.agendamentos||[]).find(x=>String(x.id)===String(id));const p=a&&pac(a.pacienteId);return p?p.nome:'Atendimento'};
  const quando=id=>{const a=(S.agendamentos||[]).find(x=>String(x.id)===String(id));return a?(typeof br==='function'?br(a.data):a.data)+' '+(a.hora||''):''};
  const rot={enviando:'Enviando',enviado:'Enviado',entregue:'Entregue',lido:'Lido',falhou:'Falhou'};
  const resp={confirmou:'<span class="badge b-ok">Confirmou</span>',remarcar:'<span class="badge b-warn">Quer remarcar</span>'};
  const remarcar=(W.st.envios||[]).filter(e=>e.resposta==='remarcar').slice(0,10);
  return `<div class="card"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><h2 style="margin:0">Envio de confirmações</h2>
   <span class="badge ${auto?'b-ok':'b-info'}">${auto?'Automático ligado':'Manual'}</span></div>
   <div class="fgrid" style="margin-top:12px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
    <label>Como enviar<select id="bfwa-modo"><option value="manual" ${!auto?'selected':''}>Manual (eu envio)</option><option value="automatico" ${auto?'selected':''} ${ok?'':'disabled'}>Automático (o sistema envia)</option></select></label>
    <label>Quantas horas antes<input id="bfwa-horas" type="number" min="1" max="72" value="${esc2(c.horas_antes||24)}"></label>
    <label>Enviar a partir de<input id="bfwa-ini" type="time" value="${esc2(String(c.janela_inicio||'08:00').slice(0,5))}"></label>
    <label>Enviar até<input id="bfwa-fim" type="time" value="${esc2(String(c.janela_fim||'20:00').slice(0,5))}"></label>
   </div>
   <p class="sub" style="margin:8px 0">${ok?'No automático, cada atendimento recebe um único lembrete, só dentro da faixa de horário. Quem já confirmou, desmarcou ou pediu para não receber fica de fora.':'Para usar o automático, conecte o WhatsApp Business em Configurações > WhatsApp automático.'}</p>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="BFWA.salvar()" ${admin()?'':'disabled'}>Salvar programação</button>${ok?'':'<button class="btn ghost" onclick="UI.cfgTab=\'whatsapp\';go(\'config\')">Conectar WhatsApp</button>'}</div>
   ${ok||(W.st.envios||[]).length?`<div class="kpis" style="margin-top:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">
    <div class="kpi"><small>Enviados no mês</small><b>${m.enviados||0}</b></div><div class="kpi"><small>Custo estimado (Meta)</small><b>${reais(m.custo)}</b></div>
    <div class="kpi"><small>Confirmaram</small><b>${m.confirmados||0}</b></div><div class="kpi"><small>Pediram para remarcar</small><b>${m.remarcar||0}</b></div></div>
    ${remarcar.length?`<div class="note warn" style="margin-top:12px"><b>Ligar para remarcar:</b> ${remarcar.map(e=>esc2(nomeAg(e.agendamento_id))+' ('+esc2(quando(e.agendamento_id))+')').join(', ')}</div>`:''}
    <div class="tw" style="margin-top:12px"><table class="tbl"><thead><tr><th>Quando</th><th>${esc2(SEG().pessoa)}</th><th>Atendimento</th><th>Mensagem</th><th>Resposta</th></tr></thead><tbody>
    ${(W.st.envios||[]).slice(0,30).map(e=>`<tr><td>${esc2(new Date(e.criado_em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))}</td><td>${esc2(nomeAg(e.agendamento_id))}</td><td>${esc2(quando(e.agendamento_id))}</td><td>${esc2(rot[e.status]||e.status)}${e.status==='falhou'&&e.erro?' <small class="sub">'+esc2(e.erro)+'</small>':''}</td><td>${resp[e.resposta]||'-'}</td></tr>`).join('')||'<tr><td colspan="5" class="sub">Nenhum envio ainda.</td></tr>'}
    </tbody></table></div><p class="sub" style="margin-top:6px">Custo estimado em ${reais(W.st.custoUnitario)} por mensagem. O valor oficial é o da fatura da Meta no seu cartão.</p>`:''}
  </div>`;
 }
 function cardAssinatura(){
  return `<div class="card" id="bfwa-assin" style="margin-top:16px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><h2 style="margin:0">Complemento: WhatsApp automático</h2><span class="badge b-ok">Sem taxa BlackSolutions</span></div>
   <p class="sub" style="margin-top:8px">Lembretes de confirmação enviados sozinhos pelo número oficial da sua clínica, no horário que você programar. A ${esc2(SEG().pessoa.toLowerCase())} responde com um toque e a agenda se atualiza.</p>
   ${cartaoPreco()}
   <ul class="sub" style="margin:0 0 12px 18px;line-height:1.6"><li>Você paga só o que enviar, sem pacote mínimo e sem mensalidade extra.</li><li>O cartão fica com a Meta; a BlackSolutions não vê nem cobra.</li><li>Pode desligar quando quiser em Configurações.</li></ul>
   <button class="btn" onclick="UI.cfgTab='whatsapp';go('config')">Contratar e conectar</button></div>`;
 }

 /* ---------- Ações ---------- */
 window.BFWA={
  async conectar(){
   try{const d=await chamar('iniciar');
    const w=window.open(d.url,'bfwa','width=620,height=760');
    if(!w){location.href=d.url;return}
    toast('Conclua o cadastro na janela da Meta.');
   }catch(e){alert(e.message)}
  },
  async concluir(code,state){
   try{const d=await chamar('conectar',{code,state});toast('WhatsApp conectado: '+(d.numero||''));await carregar(true)}
   catch(e){alert(e.message)}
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
   try{await chamar('salvar',{config:{ativo:modo==='automatico',modo,horas_antes:+v('bfwa-horas')||24,janela_inicio:v('bfwa-ini')||'08:00',janela_fim:v('bfwa-fim')||'20:00'}});
    toast(modo==='automatico'?'Automático ligado.':'Envio manual mantido.');await carregar(true)}catch(e){alert(e.message)}
  },
  estado:()=>W
 };

 /* Retorno da janela da Meta (whatsapp-retorno.html). */
 window.addEventListener('message',ev=>{
  if(ev.origin!==location.origin)return;const d=ev.data||{};
  if(d.tipo==='bfwa-retorno'&&d.code&&d.state)BFWA.concluir(d.code,d.state);
 });
 function pendenteDoRedirect(){
  try{const p=JSON.parse(sessionStorage.getItem('bfwa-retorno')||'null');
   if(p&&nuvem()){sessionStorage.removeItem('bfwa-retorno');BFWA.concluir(p.code,p.state)}}catch(_){}
 }

 /* ---------- Encaixe nas telas ---------- */
 if(typeof CFG_ABAS!=='undefined'&&!CFG_ABAS.some(a=>a[0]==='whatsapp'))CFG_ABAS.splice(3,0,['whatsapp','WhatsApp automático']);
 const vc0=vConfig;vConfig=function(){const h=vc0.apply(this,arguments);
  if(UI.cfgTab!=='whatsapp')return h;carregar();const i=h.lastIndexOf('</div>');return h.slice(0,i)+cardConexao()+h.slice(i)};
 const vf0=vConfirmacao;vConfirmacao=function(){const h=vf0.apply(this,arguments);
  if((UI.confTab||'conf')!=='conf')return h;carregar();const i=h.indexOf('<div class="card">');return i<0?h:h.slice(0,i)+cardProgramacao()+h.slice(i)};
 const r0=render;render=function(){const x=r0.apply(this,arguments);
  try{pendenteDoRedirect();
   if(UI.view==='assinante'){const pg=document.querySelector('.page');if(pg&&!document.getElementById('bfwa-assin')){carregar();pg.insertAdjacentHTML('beforeend',cardAssinatura())}}
  }catch(e){console.warn('whatsapp',e)}
  return x};
})();
