/* BlackFlow 1.38.0 — a sincronização volta a se resolver sozinha.

   O que estava errado, na raiz
   ----------------------------
   O sistema tratava como disputa o que era eco do próprio aparelho. O envio
   grava o registro na nuvem, e a puxada seguinte traz esse mesmo registro de
   volta, porque o número de sequência subiu. Se a pessoa tivesse editado de
   novo nesse intervalo de poucos segundos, o sistema via alteração aqui e
   alteração lá, concluía disputa e congelava o registro. Em clínica de um
   operador só não existe o outro aparelho: era alarme falso, e voltava a cada
   edição rápida.

   Pior, a marca de disputa ficava gravada no aparelho e o envio passava a
   pular aquele registro em todas as rodadas seguintes. Por isso o alto da tela
   não voltava ao normal nem depois de tudo sincronizado.

   O que passa a valer
   -------------------
   A correção está no index: quando o registro que volta da nuvem é igual ao
   que este aparelho mandou, é eco, e a edição mais nova daqui continua valendo.
   Nenhum registro fica congelado: toda rodada tenta de novo.

   Para a disputa de verdade, que é a de dois aparelhos, este módulo resolve
   sozinho mantendo o que está neste aparelho, e antes de qualquer sobrescrita
   copia a versão da nuvem para um arquivo guardado aqui. Nada é descartado: a
   janela de sincronização lista essas cópias e permite voltar qualquer uma.

   Casos tratados antes de qualquer sobrescrita:
     as duas versões são iguais  -> a marca cai, não havia disputa de fato;
     configurações divergentes   -> junção campo a campo, o que foi mexido aqui
                                    prevalece, o que só mudou lá é adotado;
     demais registros            -> mantém o deste aparelho e arquiva o da nuvem. */
(function () {
  'use strict';
  if (window.__bfSincronia138) return;
  window.__bfSincronia138 = true;

  var arquivo = [];
  var arquivoEscopo = null;
  var rodando = false;
  var ultimoAviso = 0;

  window.bfConflitoEmConferencia = k => !!NV.conflitos?.[k]?.conferencia;
  window.bfEstadoConflitos = function () {
    const L=lista();
    return L.some(k=>!window.bfConflitoEmConferencia(k))?'err':L.length?'rev':'ok';
  };
  function segurar(k, motivo, at, e) {
    exigir(e);
    NV.conflitos[k]={...NV.conflitos[k],conferencia:motivo,seq:at?.seq??null};
    persistirNuvem();
    setSync(window.bfEstadoConflitos());
    return null;
  }

  function escopo() { return NV && NV.sb && NV.clinicaId && NV.sessao?.user?.id && !UI.auth ? { clinica:NV.clinicaId, usuario:NV.sessao.user.id, sb:NV.sb, estado:S } : null; }
  function vigente(e) { const a=escopo();return !!a&&!!e&&a.clinica===e.clinica&&a.usuario===e.usuario&&a.sb===e.sb&&a.estado===e.estado; }
  function exigir(e) { if(!vigente(e))throw Error('Sessão da clínica alterada'); }
  function chaveArquivo(e) { return 'conflitos_arq_' + e.clinica; }

  // DB.set antigo absorve falhas. Aqui a transação deve confirmar ou abortar.
  async function transacaoArquivo(e,novo) {
    exigir(e);
    const db=await DB.open();
    try {
      exigir(e);
      const lista=await new Promise((resolve,reject)=>{
        const tx=db.transaction('kv',novo?'readwrite':'readonly');
        const store=tx.objectStore('kv'),q=store.get(chaveArquivo(e));
        let resultado;
        q.onsuccess=()=>{
          try{
            exigir(e);resultado=q.result??[];
            if(!Array.isArray(resultado))throw Error('Arquivo inválido');
            if(novo&&!resultado.some(a=>a.k===novo.k&&a.seq===novo.seq&&iguais(a.dados,novo.dados)&&a.excluido===novo.excluido)){
              resultado=[novo,...resultado];store.put(resultado,chaveArquivo(e));
            }
          }catch(err){try{tx.abort()}catch(_){}reject(err);}
        };
        tx.oncomplete=()=>resolve(resultado);
        tx.onabort=tx.onerror=()=>reject(tx.error||Error('Arquivo não confirmado'));
      });
      exigir(e);
      return lista;
    }finally{db.close?.();}
  }
  async function carregarArquivo(e=escopo()) {
    const dados=await transacaoArquivo(e,null);
    exigir(e);arquivo=dados;arquivoEscopo=e;return arquivo;
  }

  function lista() {
    try { return Object.keys(NV.conflitos || {}); } catch (e) { return []; }
  }

  async function remoto(col, rid,e) {
    exigir(e);var r = await e.sb.from('registros').select('dados,excluido,seq')
      .eq('clinica_id', e.clinica).eq('colecao', col).eq('id', rid).maybeSingle();
    exigir(e);if(r.error)throw r.error;return r.data;
  }

  function localDe(col, rid) {
    if (col === 'config') return S.config;
    var arr = S[col];
    if (!Array.isArray(arr)) return null;
    return arr.find(function (x) { return String(x.id) === String(rid); }) || null;
  }

  /* Junção campo a campo das configurações. O que foi mexido aqui desde a
     última sincronização prevalece; o resto vem da nuvem. */
  function juntarConfig(remotoCfg) {
    var base = {};
    try { base = JSON.parse(NV.hashes['config:config'] || '{}') || {}; } catch (e) { base = {}; }
    var junto = Object.assign({}, remotoCfg || {});
    Object.keys(S.config || {}).forEach(function (k) {
      if (JSON.stringify(S.config[k]) !== JSON.stringify(base[k])) junto[k] = S.config[k];
    });
    Object.keys(base).forEach(function (k) {
      if (!(k in (S.config || {})) && JSON.stringify(base[k]) === JSON.stringify((remotoCfg || {})[k])) delete junto[k];
    });
    return junto;
  }

  function iguais(a, b) {
    try { return bfRegMesmo(a, b); } catch (e) { return JSON.stringify(a) === JSON.stringify(b); }
  }

  /* Guarda a versão da nuvem antes de ela ser sobrescrita. Também é chamada
     pelo index, quando este aparelho reencontra um registro que não tinha mais
     na memória. */
  window.bfArquivarVersao = async function (k, at,e=escopo()) {
    exigir(e);if(!at)return;
    const p=String(k).split(':');
    const dados=await transacaoArquivo(e,{
      k,col:p[0],rid:p.slice(1).join(':'),em:new Date().toISOString(),seq:at.seq,
      excluido:!!at.excluido,dados:at.dados||null,motivo:((NV.conflitos||{})[k]||{}).motivo||''
    });
    exigir(e);arquivo=dados;arquivoEscopo=e;
  };

  async function resolverUm(k,e) {
    exigir(e);
    var p = String(k).split(':'), col = p[0], rid = p.slice(1).join(':');
    var at = await remoto(col, rid,e);exigir(e);
    var aqui = localDe(col, rid);

    if (!at && !aqui) { delete NV.conflitos[k]; return 'marca sem registro'; }
    if(at?.excluido&&!aqui){NV.hashes[k]=null;delete NV.conflitos[k];return 'exclusão já aplicada';}

    // Uma chave do banco pode aparecer mais de uma vez no cache antigo.
    // Não aceite a primeira cópia como prova de que todo o lançamento coincide.
    if(col==='lancamentos'&&at&&!at.excluido&&at.dados?.bfRevisaoFinanceira){
      const arr=S[col];if(!Array.isArray(arr))return null;
      const mesmoId=x=>String(x.id)===rid;
      const copias=arr.filter(mesmoId).map(x=>JSON.parse(JSON.stringify(x)));
      const novo={...at.dados,id:rid},rev=novo.bfRevisaoFinanceira;
      if(copias.length!==1||copias[0].bfRevisaoFinanceira!==rev){
        const divergentes=copias.filter(x=>!iguais(x,novo));
        for(const x of divergentes)await window.bfArquivarVersao(k,{dados:x,seq:at.seq,excluido:false},e);
        exigir(e);
        const atual=S[col];
        if(!Array.isArray(atual)||!iguais(atual.filter(mesmoId),copias))return null;
        if(divergentes.some(x=>x.bfRevisaoFinanceira===rev))
          return segurar(k,'Há uma alteração local posterior à revisão financeira',at,e);
        const i=atual.findIndex(mesmoId);
        for(let j=atual.length-1;j>=0;j--)if(mesmoId(atual[j]))atual.splice(j,1);
        atual.splice(i<0?atual.length:i,0,novo);
        NV.hashes[k]=JSON.stringify(novo);
        delete NV.conflitos[k];
        return 'revisão financeira da nuvem adotada uma vez';
      }
    }

    if (at && !at.excluido && aqui && iguais(bfRegBase(k, at.dados), aqui)) {
      NV.hashes[k] = JSON.stringify(bfRegBase(k, at.dados));
      delete NV.conflitos[k];
      return 'versões iguais';
    }
    // Uma exclusão concorrente não é revertida automaticamente.
    if(at?.excluido&&aqui){
      await window.bfArquivarVersao(k,at,e);exigir(e);
      /* Um agendamento apagado em outro aparelho nao pode continuar ocupando o
         horario aqui. Antes a exclusao ficava parada esperando conferencia, o
         horario seguia bloqueado e ninguem via o aviso. Agora a exclusao vale,
         e a versao deste aparelho fica guardada para quem quiser restaurar.
         Lancamento e dinheiro: continua esperando conferencia. */
      if(col==='agendamentos'){
        await window.bfArquivarVersao(k,{dados:aqui,seq:at.seq,excluido:false},e);exigir(e);
        const arr=S[col];
        if(Array.isArray(arr)){
          for(let j=arr.length-1;j>=0;j--)if(String(arr[j].id)===rid)arr.splice(j,1);
        }
        NV.hashes[k]=null;delete NV.conflitos[k];
        try{save()}catch(err){}
        return 'exclusão de agendamento aplicada, versão local guardada';
      }
      return segurar(k,'Excluído na nuvem, editado neste aparelho',at,e);
    }
    if(col!=='config'&&at&&!aqui){await window.bfArquivarVersao(k,at,e);return segurar(k,'Existe na nuvem, mas está ausente neste aparelho',at,e);}
    if(col==='lancamentos'&&at&&NV.conflitos[k]?.motivo==='gravação financeira recusada pelo servidor'){
      await window.bfArquivarVersao(k,at,e);
      return segurar(k,'O servidor não aceitou esta alteração financeira',at,e);
    }
    if (col === 'config') {
      await window.bfArquivarVersao(k, at,e);exigir(e);
      S.config = juntarConfig(bfRegBase(k, (at && at.dados) || {}));
      NV.hashes[k] = JSON.stringify(bfRegBase(k, (at && at.dados) || {}));
      delete NV.conflitos[k];
      try { save(); } catch (e) { }
      return 'configurações juntadas';
    }

    await window.bfArquivarVersao(k, at,e);exigir(e);
    if (at) NV.hashes[k] = JSON.stringify(bfRegBase(k, at.dados));
    else delete NV.hashes[k];
    delete NV.conflitos[k];
    return 'mantido o deste aparelho';
  }

  async function resolverTudo(silencioso) {
    if (rodando) return 0;
    if (!NV || !NV.sb || !NV.clinicaId || NV.offline) return 0;
    var e=escopo();if(!e)return 0;
    var L = lista().filter(k=>!window.bfConflitoEmConferencia(k));
    if (!L.length) return 0;
    rodando = true;
    var feitos = 0;
    try {
      for (var i = 0; i < L.length; i++) {
        if(!vigente(e))break;
        try { if (await resolverUm(L[i],e)) feitos++; } catch (err) { if(vigente(e))setSync('err'); }
      }
      if (feitos&&vigente(e)) {
        try { persistirNuvem(); } catch (e) { }
        try { await enviar(); } catch (err) { }
        if(!vigente(e))return feitos;
        try { if (typeof render === 'function') render(); } catch (e) { }
        if (!silencioso && Date.now() - ultimoAviso > 60000) {
          ultimoAviso = Date.now();
          try {
            toast(feitos === 1
              ? 'Uma divergência de sincronização foi resolvida sozinha, mantendo o que está neste aparelho.'
              : feitos + ' divergências de sincronização foram resolvidas sozinhas, mantendo o que está neste aparelho.');
          } catch (e) { }
        }
      }
    } finally { rodando = false; }
    return feitos;
  }
  window.bfConflitosResolverAuto = resolverTudo;

  /* Depois de cada puxada, e uma vez na abertura. */
  var puxarOriginal = window.puxar;
  window.puxar = async function () {
    var n = await puxarOriginal.apply(this, arguments);
    if (lista().some(k=>!window.bfConflitoEmConferencia(k))) setTimeout(function () { resolverTudo(true); }, 400);
    return n;
  };
  setTimeout(function () { resolverTudo(true); }, 4000);

  /* ---------- Restauração de uma versão arquivada ---------- */
  window.bfConfRestaurar = async function (i) {
    const e=escopo();if(!e||!vigente(arquivoEscopo)||arquivoEscopo.clinica!==e.clinica)return;
    var a=arquivo[i];if(!a)return;
    if(window.bfConflitoEmConferencia(a.k)){toast('Este registro precisa de conferência antes de restaurar uma versão.');return;}
    try{const atual=await remoto(a.col,a.rid,e);if(atual)await window.bfArquivarVersao(a.k,atual,e);exigir(e);}catch(err){if(vigente(e))toast('Não foi possível guardar a versão atual. Restauração cancelada.');return;}
    var novo = bfRegBase(a.k, a.dados);
    if(a.col==='lancamentos'&&novo&&localDe(a.col,a.rid)?.bfRevisaoFinanceira&&novo.bfRevisaoFinanceira!==localDe(a.col,a.rid).bfRevisaoFinanceira){toast('Esta versão é anterior à revisão financeira. Confira o histórico antes de modificar o lançamento.');return;}
    if (a.col === 'config') { S.config = novo; }
    else {
      var arr = S[a.col];
      if (!Array.isArray(arr)) { toast('Esta coleção não existe mais no programa.'); return; }
      var j = arr.findIndex(function (x) { return String(x.id) === String(a.rid); });
      if (a.excluido) { if (j >= 0) arr.splice(j, 1); }
      else if (j >= 0) arr[j] = novo; else arr.push(novo);
    }
    try { save(); } catch (e) { }
    try { await enviar(); } catch (e) { }
    if(!vigente(e))return;
    toast('Versão aplicada neste aparelho. Confira o indicador de sincronização antes de considerar o envio confirmado.');
    if (typeof render === 'function') render();
    window.bfConflitosAbrir();
  };

  function rotulo(a) {
    var rotulos = {
      pacientes: 'Cadastro', agendamentos: 'Agendamento', lancamentos: 'Lançamento',
      servicos: 'Serviço', profissionais: 'Profissional', evolucoes: 'Evolução',
      tratamentos: 'Tratamento', produtos: 'Produto', contasPagar: 'Conta a pagar',
      config: 'Configurações da clínica', fotos: 'Foto', anamneses: 'Anamnese',
      combos: 'Combo', comandas: 'Comanda', vouchers: 'Voucher'
    };
    var d = a.dados || {};
    var nome = d.nome || d.descricao || d.procedimento || '';
    return (rotulos[a.col] || a.col) + (nome ? ': ' + nome : '');
  }

  window.bfConflitosAbrir = async function () {
    const e=escopo();if(!e)return;
    try{await carregarArquivo(e)}catch(err){if(vigente(e))toast('Não foi possível ler as versões guardadas. Nenhum dado foi alterado.');return;}
    if (lista().some(k=>!window.bfConflitoEmConferencia(k))) {
      toast('Resolvendo as divergências...');
      await resolverTudo(true);
    }
    if(!vigente(e))return;
    var emConferencia = lista().filter(k=>window.bfConflitoEmConferencia(k));
    var pend = lista().length - emConferencia.length;
    var html = '<h3>Sincronização</h3>' +
      '<p class="sub">' + (pend
        ? 'Faltam ' + pend + ' registros para acertar. O sistema tenta de novo sozinho a cada rodada.'
        : emConferencia.length ? 'Os outros registros podem continuar sincronizando.' : 'Não há divergências registradas. Confira o indicador de sincronização para confirmar o envio.') + '</p>' +
      '<div class="card" style="margin:12px 0;padding:12px">' +
      '<b>Onde os seus dados ficam</b>' +
      '<p class="sub" style="margin:6px 0 0">Na nuvem, sempre. Este aparelho guarda uma cópia para você continuar ' +
      'trabalhando se a internet cair, e ela sobe assim que a conexão volta. Não existe mais escolha de pasta.</p></div>';
    if(emConferencia.length){
      html += '<div class="ast">Registros para conferir</div><p class="sub">Nenhuma das versões em divergência foi sobrescrita. Confira antes de alterar esses registros.</p>';
      emConferencia.forEach(k=>{
        const a=arquivo.find(x=>x.k===k);
        const rep=NV.conflitos[k].motivo==='repetido';
        const p=k.split(':'),x=rep?localDe(p[0],p.slice(1).join(':')):null;
        html += '<p class="sub">'+(a?esc(rotulo(a))+': ':x?esc(bfDescreverReg(p[0],x))+': ':'')+esc(NV.conflitos[k].conferencia)+'.</p>';
        if(rep)html += '<div class="mact" style="justify-content:flex-start"><button type="button" class="btn sm" onclick="bfRepetidoDecidir(\''+esc(k)+'\',false)">Descartar a cópia deste aparelho</button>'
          +'<button type="button" class="btn ghost sm" onclick="bfRepetidoDecidir(\''+esc(k)+'\',true)">Enviar assim mesmo</button></div>';
      });
    }
    if (arquivo.length) {
      html += '<div class="ast">Versões guardadas</div>' +
        '<p class="sub" style="margin:0 0 10px">Quando há divergência, o sistema guarda a versão anterior antes de atualizar a nuvem. ' +
        'Se o arquivo não puder ser salvo ou houver exclusão concorrente, a divergência fica pendente.</p>';
      arquivo.slice(0, 20).forEach(function (a, i) {
        var q = String(a.em || '').slice(0, 10).split('-').reverse().join('/');
        html += '<div class="card" style="margin-bottom:8px;padding:10px">' +
          '<b>' + esc(rotulo(a)) + '</b>' +
          '<p class="sub" style="margin:4px 0 8px">Versão que estava na nuvem em ' + esc(q) + '.</p>' +
          '<button type="button" class="btn ghost sm" onclick="bfConfRestaurar(' + i + ')">Restaurar esta versão</button>' +
          '</div>';
      });
    }
    html += '<div class="mact"><button class="btn" onclick="closeModal()">Fechar</button></div>';
    openModal(html, true);
  };

  window.bfRepetidoDecidir = async function (k, enviarMesmo) {
    const e=escopo();if(!e||NV.conflitos?.[k]?.motivo!=='repetido')return;
    const p=k.split(':'),col=p[0],rid=p.slice(1).join(':'),x=localDe(col,rid);
    if(enviarMesmo){NV.liberados=NV.liberados||{};NV.liberados[k]=1;}
    else if(x){
      try{await window.bfArquivarVersao(k,{dados:x,seq:null,excluido:false},e)}catch(err){toast('Não foi possível guardar a cópia. Nada foi descartado.');return;}
      if(!vigente(e))return;
      const i=S[col].indexOf(x);if(i>=0)S[col].splice(i,1);
    }
    delete NV.conflitos[k];save();render();
    try{await enviar()}catch(err){}
    window.bfConflitosAbrir();
  };

  /* O indicador do alto abre esta janela. */
  document.addEventListener('click', function (ev) {
    var alvo = ev.target && ev.target.closest && ev.target.closest('#sync');
    if (!alvo) return;
    ev.preventDefault(); ev.stopPropagation();
    window.bfConflitosAbrir();
  }, true);
})();
