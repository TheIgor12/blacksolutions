/* BlackFlow 1.38.2 — o motor da cobrança.

   Este arquivo conversa com a função de servidor e executa as ações: gerar o
   Pix, enviar o cartão, conferir o pagamento e cancelar. O desenho da tela
   fica no módulo do assinante, para existir um desenho só, usado tanto na
   tela do menu quanto na janela que aparece quando o teste termina.

   O que este arquivo nunca faz
   ----------------------------
   Não guarda número de cartão, não grava nada deste aparelho e limpa os
   campos assim que a resposta chega. O que sobra na tela é a bandeira e os
   quatro últimos dígitos, devolvidos pelo prestador.

   Artigo 49 do Código de Defesa do Consumidor: sete dias de arrependimento,
   avisados antes da confirmação, com cancelamento por esta mesma tela. */
(function () {
  'use strict';
  if (window.__bfCobranca138) return;
  window.__bfCobranca138 = true;

  var T = { timer: null, tentativas: 0, plano: '' };

  function A() { return (typeof window.bfAssEstado === 'function') ? window.bfAssEstado() : {}; }
  async function atualizarAcesso(){
    var c=escopo(), sessao=NV.sessao;
    if(typeof entrar==='function'&&sessao){await entrar(sessao);if(c===escopo()&&assinanteAcesso())abrirAssinatura();}
  }

  function segmento() {
    return NV.segmento || (!UI.auth && S.config.segmento) || '';
  }
  function escopo(){return NV.clinicaId+'|'+(NV.sessao?.user?.id||'');}
  // Um link sugere o plano no Assinante, sem trocar o plano gravado nem iniciar débito.
  window.bfCobrancaPlanoDoLink=function(plano){
    return plano==='agenda'&&['beleza','barbearia','podologia','estetica'].includes(NV.segmento)&&
      (!NV.plano||NV.plano==='teste'||NV.plano==='agenda')?'agenda':undefined;
  };
  window.bfCobrancaUpgradeAgenda=function(){
    return NV.plano==='agenda'&&T.contexto===escopo()&&T.plano==='completo';
  };
  function planoAtual() {
    var seg=segmento();
    if (seg==='biomedicina'||seg==='odontologia') return seg;
    if (T.contexto===escopo() && T.plano==='agenda') return 'agenda';
    if (NV.plano==='agenda') return 'agenda';
    return seg==='barbearia'||seg==='podologia'?seg:'completo';
  }
  window.bfCobrancaPlanoAtual=planoAtual;
  window.bfCobrancaSelecionarPlano=function(p){
    T.contexto=escopo();T.plano=p==='agenda'||p==='completo'?p:'';
  };
  window.bfCobrancaFormas=function(e){
    if(window.bfCobrancaUpgradeAgenda()||!e||e.configurado!==true||!segmento()||!e.planos?.[planoAtual()])return [];
    var clinico=['biomedicina','odontologia'].includes(segmento());
    if(clinico && (e.checkoutHabilitado!==true||!Array.isArray(e.formas)))return [];
    if(!clinico && e.checkoutHabilitado===false)return [];
    return Array.isArray(e.formas)?['cartao','pix'].filter(f=>e.formas.includes(f)):['cartao','pix'];
  };
  function naAba(){return UI.view==='assinante'&&typeof assinanteAcesso==='function'&&assinanteAcesso();}
  window.bfCobChamar = async function (corpo) {
    if (!naAba()) throw new Error('Abra a aba Assinante como administrador da clínica.');
    if (['pix','cartao'].includes(corpo.acao)&&!window.bfCobrancaFormas(A().estado).includes(corpo.acao))
      throw new Error('Esta forma de pagamento não está disponível nesta conta.');
    var antes=escopo();
    var r = await NV.sb.functions.invoke('bf-assinatura', {
      body: Object.assign({ clinica: NV.clinicaId, plano: planoAtual() }, corpo)
    });
    if (antes!==escopo()||!naAba())throw new Error('A conta mudou durante a solicitação.');
    if (r.error) {
      var det = '';
      try { det = (await r.error.context.json()).erro || ''; } catch (e) { }
      throw new Error(det || r.error.message || 'Não foi possível falar com a cobrança agora.');
    }
    if (r.data && r.data.erro) throw new Error(r.data.erro);
    return r.data;
  };

  window.bfCobrancaAbrir=function(plano){return abrirAssinatura(plano);};

  /* ---------------- Pix ---------------- */
  window.bfCobPixVigiar = function () {
    T.tentativas = 0;
    clearInterval(T.timer);
    T.timer = setInterval(function () { window.bfCobrancaConferir(false); }, 7000);
  };
  window.bfCobrancaParar = function () { clearInterval(T.timer); T.timer = null; };

  window.bfCobrancaCopiar = function () {
    var t = document.getElementById('bfPixCodigo');
    if (!t) return;
    try {
      navigator.clipboard.writeText(t.value).then(
        function () { toast('Código copiado.'); },
        function () { t.select(); toast('Selecionado. Use copiar do seu aparelho.'); });
    } catch (e) { try { t.select(); } catch (_) { } }
  };

  window.bfCobrancaConferir = async function (manual) {
    if(!naAba()){window.bfCobrancaParar();return;}
    T.tentativas++;
    if (T.tentativas > 90) { window.bfCobrancaParar(); return; }
    var sit = document.getElementById('bfPixSit');
    try {
      var r = await window.bfCobChamar({ acao: 'conferir' });
      if (r.pago) {
        window.bfCobrancaParar();
        toast('Pagamento confirmado. Assinatura ativa.');
        closeModal();
        await atualizarAcesso();
        return;
      }
      if (sit) sit.textContent = manual ? 'Ainda não caiu. O banco pode levar alguns segundos.' : 'Aguardando o pagamento...';
    } catch (e) {
      if (sit && manual) sit.textContent = String(e && e.message || e);
    }
  };

  /* ---------------- Cartão ---------------- */
  function pegar(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
  function limpar() {
    ['bfCcNum', 'bfCcNome', 'bfCcVal', 'bfCcCvv'].forEach(function (id) {
      var e = document.getElementById(id); if (e) e.value = '';
    });
  }

  window.bfCobrancaCartaoEnviar = async function () {
    if(!naAba()||!window.bfCobrancaFormas(A().estado).includes('cartao'))return;
    var val = pegar('bfCcVal').replace(/\D/g, '');
    var falta = function (t) {
      if (typeof window.bfAssMensagem === 'function') window.bfAssMensagem(t);
      if (typeof window.bfAssRedesenhar === 'function') window.bfAssRedesenhar();
      toast(t);
    };
    if (pegar('bfCcNum').replace(/\D/g, '').length < 13) { falta('Confira o número do cartão.'); return; }
    if (!pegar('bfCcNome')) { falta('Informe o nome impresso no cartão.'); return; }
    if (val.length < 4) { falta('Informe a validade no formato mês e ano.'); return; }
    if (pegar('bfCcCvv').replace(/\D/g, '').length < 3) { falta('Confira o código de segurança.'); return; }
    if (pegar('bfCcDoc').replace(/\D/g, '').length < 11) { falta('Informe o CPF ou CNPJ do titular.'); return; }
    if (pegar('bfCcCep').replace(/\D/g, '').length < 8) { falta('Informe o CEP do titular.'); return; }
    if (!pegar('bfCcNumEnd')) { falta('Informe o número do endereço do titular.'); return; }

    var bt = document.getElementById('bfAssBt');
    if (bt) { bt.disabled = true; bt.textContent = 'Enviando...'; }

    var corpo = {
      acao: 'cartao',
      documento: pegar('bfCcDoc').replace(/\D/g, ''),
      cep: pegar('bfCcCep').replace(/\D/g, ''),
      numero: pegar('bfCcNumEnd'),
      celular: pegar('bfCcTel').replace(/\D/g, ''),
      cartao: {
        numero: pegar('bfCcNum').replace(/\D/g, ''),
        titular: pegar('bfCcNome'),
        mes: val.slice(0, 2),
        ano: val.slice(2),
        ccv: pegar('bfCcCvv').replace(/\D/g, '')
      }
    };

    limpar();
    var r;
    try { r = await window.bfCobChamar(corpo); }
    catch (e) {
      limpar();
      if(!naAba())return;
      if (bt) { bt.disabled = false; bt.textContent = '♛ Confirmar assinatura →'; }
      falta('Não foi possível confirmar com o cartão. Confira a situação na aba Assinante ou fale com o suporte; não envie dados de cartão.');
      return;
    } finally { corpo.cartao=null; }
    limpar();
    if (typeof window.bfAssMensagem === 'function') window.bfAssMensagem('');

    var texto = r.reaproveitada
      ? (r.aviso || 'Já existe uma assinatura ativa neste CPF ou CNPJ. Nenhuma cobrança nova foi criada.')
      : 'Cartão ' + (r.cartao || '') + '. ' +
        (r.pago ? 'O pagamento foi aprovado e o acesso está liberado.'
          : 'A cobrança foi criada e o prestador está processando. O acesso é liberado assim que o cartão aprovar.') +
        (r.proxima ? ' Próxima cobrança em ' + br(String(r.proxima).slice(0, 10)) + '.' : '');

    openModal('<div class="bfa bfa-modal" style="padding:26px">' +
      '<div class="bfa-hero" style="margin-bottom:14px"><div class="bfa-coroa">✓</div>' +
      '<div><h2>' + (r.reaproveitada ? 'Você já é <span>assinante</span>' : 'Assinatura <span>confirmada</span>') + '</h2>' +
      '<p class="bfa-sub">' + esc(texto) + '</p></div></div>' +
      '<div class="bfa-aviso">Você tem <b>sete dias</b> para desistir, contados da contratação, com devolução integral ' +
      'do que foi pago, conforme o artigo 49 do Código de Defesa do Consumidor. O cancelamento é feito pela tela ' +
      'Assinante, sem precisar falar com ninguém.</div>' +
      '<button type="button" class="bfa-bt" onclick="bfCobrancaFim()">Continuar</button></div>', true);
  };

  window.bfCobrancaFim = async function () {
    closeModal();
    if (typeof window.bfAssinanteRecarregar === 'function') window.bfAssinanteRecarregar();
    await atualizarAcesso();
  };

  /* ---------------- Cancelamento ---------------- */
  window.bfCobrancaCancelar = function () {
    if(!naAba())return;
    openModal('<div class="bfa bfa-modal" style="padding:26px">' +
      '<div class="bfa-hero" style="margin-bottom:14px"><div class="bfa-coroa">!</div>' +
      '<div><h2>Cancelar a <span>assinatura</span></h2>' +
      '<p class="bfa-sub">O acesso continua até o fim do período já pago e os seus dados ficam guardados.</p></div></div>' +
      '<div class="bfa-aviso">Este botão cancela a recorrência, mas não solicita estorno. ' +
      'Se houver valor a devolver, solicite a devolução pelo suporte. Isso não altera o direito de arrependimento.</div>' +
      '<div class="bfa-botoes" style="margin:0"><button type="button" class="bfa-bt sec" onclick="bfCobrancaCancelarConfirmar()">Sim, cancelar</button>' +
      '<button type="button" class="bfa-bt" style="width:auto" onclick="closeModal()">Continuar assinante</button></div></div>', true);
  };
  window.bfCobrancaCancelarConfirmar = async function () {
    try {
      var r = await window.bfCobChamar({ acao: 'cancelar' });
      if (!r || r.cancelada !== true) {
        toast('Não foi possível confirmar o cancelamento. Confira o status antes de tentar de novo.');
        return;
      }
      // A recorrência e o pagamento são estados independentes. Não exibir
      // uma promessa de devolução enviada por uma versão anterior da função.
      toast('Assinatura cancelada. Nenhum estorno foi solicitado por esta ação.');
      closeModal();
      if (typeof window.bfAssinanteRecarregar === 'function') window.bfAssinanteRecarregar();
    } catch (e) { toast(String(e && e.message || e)); }
  };

})();
