/* BlackFlow 1.29.0 — barbearia pronta para usar.

   O barbeiro não quer configurar nada. Ele quer abrir o sistema, ver a
   agenda e mandar o link para o cliente marcar sozinho. Até agora ele
   precisava cadastrar serviço por serviço, abrir Configurações, montar o
   horário de atendimento e só então publicar o link.

   Este módulo faz isso sozinho, uma única vez, assim que a conta de
   barbearia entra pela primeira vez sem nenhum serviço cadastrado:

     1. cria a tabela de serviços da barbearia, com preço e duração;
     2. publica o agendamento online, com o horário de funcionamento
        comum do ramo, de segunda a sábado;
     3. mostra o link pronto, com botão de copiar e de mandar no WhatsApp.

   Nada aqui é obrigatório: tudo o que foi criado pode ser mudado depois,
   serviço por serviço, preço por preço. E nada disto toca em conta que já
   tem serviço cadastrado, para não mexer no trabalho de ninguém. */
(function () {
  'use strict';
  if (window.__bfBarbearia) return;
  window.__bfBarbearia = true;

  var SERVICOS = [
    { nome: 'Corte masculino', preco: 45, duracao: 40 },
    { nome: 'Barba', preco: 35, duracao: 30 },
    { nome: 'Corte e barba', preco: 70, duracao: 60 },
    { nome: 'Pezinho', preco: 15, duracao: 15 },
    { nome: 'Sobrancelha', preco: 15, duracao: 15 },
    { nome: 'Corte infantil', preco: 40, duracao: 40 },
    { nome: 'Corte na máquina', preco: 35, duracao: 25 },
    { nome: 'Platinado', preco: 150, duracao: 120 },
    { nome: 'Luzes', preco: 120, duracao: 90 },
    { nome: 'Hidratação capilar', preco: 50, duracao: 30 },
    { nome: 'Relaxamento', preco: 60, duracao: 45 },
    { nome: 'Barboterapia', preco: 55, duracao: 45 }
  ];

  /* Catálogo opcional de salão: somente nomes e categorias; preço, duração
     e comissão são definidos pela empresa. Não muda serviços existentes,
     não ativa agendamento público e não se aplica a outros segmentos. */
  const CATALOGO_SALAO = [
  {
    "nome": "Corte feminino",
    "categoria": "Cortes"
  },
  {
    "nome": "Corte masculino",
    "categoria": "Cortes"
  },
  {
    "nome": "Corte infantil",
    "categoria": "Cortes"
  },
  {
    "nome": "Corte de franja",
    "categoria": "Cortes"
  },
  {
    "nome": "Corte em camadas",
    "categoria": "Cortes"
  },
  {
    "nome": "Corte bordado",
    "categoria": "Cortes"
  },
  {
    "nome": "Coloração global",
    "categoria": "Coloração"
  },
  {
    "nome": "Tintura",
    "categoria": "Coloração"
  },
  {
    "nome": "Tonalização",
    "categoria": "Coloração"
  },
  {
    "nome": "Retoque de raiz",
    "categoria": "Coloração"
  },
  {
    "nome": "Banho de brilho",
    "categoria": "Coloração"
  },
  {
    "nome": "Descoloração",
    "categoria": "Coloração"
  },
  {
    "nome": "Correção de cor",
    "categoria": "Coloração"
  },
  {
    "nome": "Repigmentação",
    "categoria": "Coloração"
  },
  {
    "nome": "Matização",
    "categoria": "Coloração"
  },
  {
    "nome": "Coloração fantasia",
    "categoria": "Coloração"
  },
  {
    "nome": "Reflexos",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Luzes",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Mechas",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Balayage",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Ombré hair",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Morena iluminada",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Babylights",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Mechas na touca",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Mechas no papel",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Contorno iluminado",
    "categoria": "Mechas e reflexos"
  },
  {
    "nome": "Escova progressiva",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Alisamento",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Relaxamento",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Selagem capilar",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Botox capilar",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Realinhamento capilar",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Permanente",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Definição de cachos",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Transição capilar",
    "categoria": "Alisamento e textura"
  },
  {
    "nome": "Hidratação capilar",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Nutrição capilar",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Reconstrução capilar",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Cauterização",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Cronograma capilar",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Umectação",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Acidificação capilar",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Reposição de massa",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Tratamento estético do couro cabeludo",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Detox capilar",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Lavagem e tratamento",
    "categoria": "Tratamentos capilares"
  },
  {
    "nome": "Lavagem e escova",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Escova modeladora",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Escova lisa",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Chapinha",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Babyliss",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Difusor",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Penteado",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Tranças",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Coque",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Penteado para noiva",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Aplicação de mega hair",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Manutenção de mega hair",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Remoção de mega hair",
    "categoria": "Finalização e penteados"
  },
  {
    "nome": "Manicure",
    "categoria": "Manicure"
  },
  {
    "nome": "Esmaltação das mãos",
    "categoria": "Manicure"
  },
  {
    "nome": "Cuticulagem das mãos",
    "categoria": "Manicure"
  },
  {
    "nome": "Blindagem de unhas",
    "categoria": "Manicure"
  },
  {
    "nome": "Esmaltação em gel",
    "categoria": "Manicure"
  },
  {
    "nome": "Alongamento em gel",
    "categoria": "Manicure"
  },
  {
    "nome": "Alongamento em fibra de vidro",
    "categoria": "Manicure"
  },
  {
    "nome": "Alongamento acrílico",
    "categoria": "Manicure"
  },
  {
    "nome": "Manutenção de alongamento",
    "categoria": "Manicure"
  },
  {
    "nome": "Remoção de alongamento",
    "categoria": "Manicure"
  },
  {
    "nome": "Nail art",
    "categoria": "Manicure"
  },
  {
    "nome": "Spa das mãos",
    "categoria": "Manicure"
  },
  {
    "nome": "Pedicure",
    "categoria": "Pedicure"
  },
  {
    "nome": "Esmaltação dos pés",
    "categoria": "Pedicure"
  },
  {
    "nome": "Cuticulagem dos pés",
    "categoria": "Pedicure"
  },
  {
    "nome": "Spa dos pés",
    "categoria": "Pedicure"
  },
  {
    "nome": "Esfoliação estética dos pés",
    "categoria": "Pedicure"
  },
  {
    "nome": "Esmaltação em gel dos pés",
    "categoria": "Pedicure"
  },
  {
    "nome": "Extensão de cílios fio a fio",
    "categoria": "Lash designer"
  },
  {
    "nome": "Volume brasileiro",
    "categoria": "Lash designer"
  },
  {
    "nome": "Volume russo",
    "categoria": "Lash designer"
  },
  {
    "nome": "Volume egípcio",
    "categoria": "Lash designer"
  },
  {
    "nome": "Volume híbrido",
    "categoria": "Lash designer"
  },
  {
    "nome": "Megavolume",
    "categoria": "Lash designer"
  },
  {
    "nome": "Manutenção de extensão de cílios",
    "categoria": "Lash designer"
  },
  {
    "nome": "Remoção de extensão de cílios",
    "categoria": "Lash designer"
  },
  {
    "nome": "Lash lifting",
    "categoria": "Lash designer"
  },
  {
    "nome": "Tintura de cílios",
    "categoria": "Lash designer"
  },
  {
    "nome": "Design de sobrancelhas",
    "categoria": "Sobrancelhas"
  },
  {
    "nome": "Design com henna",
    "categoria": "Sobrancelhas"
  },
  {
    "nome": "Tintura de sobrancelhas",
    "categoria": "Sobrancelhas"
  },
  {
    "nome": "Brow lamination",
    "categoria": "Sobrancelhas"
  },
  {
    "nome": "Maquiagem social",
    "categoria": "Estética e maquiagem"
  },
  {
    "nome": "Maquiagem para noiva",
    "categoria": "Estética e maquiagem"
  },
  {
    "nome": "Depilação facial",
    "categoria": "Estética e maquiagem"
  },
  {
    "nome": "Depilação corporal",
    "categoria": "Estética e maquiagem"
  }
];
  function podeImportarSalao() {
    return !UI.auth && S.config.segmento==='beleza' && podeTela('servicos') &&
      (!NV.ativa || (!!NV.clinicaId && !NV.offline && NV.papel==='admin'));
  }
  window.bfSalaoImportarCatalogo = function () {
    if (!podeImportarSalao()) return;
    const existentes = new Set(S.servicos.map(s=>norm(s.nome)));
    const novos = CATALOGO_SALAO.filter(s=>!existentes.has(norm(s.nome)));
    if(!novos.length){toast('Todos os serviços já estão cadastrados.');return;}
    for(const s of novos) S.servicos.push({id:uid(),nome:s.nome,categoria:s.categoria,preco:'',duracao:30,comissao:'',ativo:true});
    save();render();toast(novos.length+' serviços adicionados. Ajuste os preços e a duração antes de atender.');
  };
  const baseVServicos=vServicos;
  vServicos=function(){
    const html=baseVServicos.apply(this,arguments);
    if(!podeImportarSalao())return html;
    return html.replace('<div class="page">','<div class="page"><div class="note" style="margin-bottom:12px"><b>Catálogo de salão de beleza</b><p class="sub">Adicione os serviços de cabelo, cílios, unhas, sobrancelhas e estética que faltam. Seus preços existentes não mudam. Ajuste os valores e a duração dos novos serviços antes de utilizar.</p><button type="button" class="btn ghost" onclick="bfSalaoImportarCatalogo()">Adicionar serviços do salão</button></div>');
  };

  var PRODUTOS = [
    { nome: 'Pomada modeladora', quantidade: 0, minimo: 3, preco: 45 },
    { nome: 'Minoxidil', quantidade: 0, minimo: 2, preco: 70 },
    { nome: 'Shampoo antiqueda', quantidade: 0, minimo: 2, preco: 55 },
    { nome: 'Óleo para barba', quantidade: 0, minimo: 3, preco: 40 },
    { nome: 'Cerveja long neck', quantidade: 0, minimo: 12, preco: 10 },
    { nome: 'Energético lata', quantidade: 0, minimo: 12, preco: 12 },
    { nome: 'Refrigerante lata', quantidade: 0, minimo: 12, preco: 7 },
    { nome: 'Água mineral', quantidade: 0, minimo: 12, preco: 4 }
  ];

  /* Horário comum do ramo: segunda a sexta das nove às vinte, sábado das
     oito às dezoito. Domingo fechado. */
  var HORARIOS = {
    1: [['09:00', '12:00'], ['13:30', '20:00']],
    2: [['09:00', '12:00'], ['13:30', '20:00']],
    3: [['09:00', '12:00'], ['13:30', '20:00']],
    4: [['09:00', '12:00'], ['13:30', '20:00']],
    5: [['09:00', '12:00'], ['13:30', '20:00']],
    6: [['08:00', '18:00']]
  };

  function id() { return Math.random().toString(36).slice(2, 10); }
  function ehBarbearia() {
    try { return S && S.config && S.config.segmento === 'barbearia'; } catch (e) { return false; }
  }

  function criarServicos() {
    SERVICOS.forEach(function (x) {
      S.servicos.push({ id: id(), nome: x.nome, preco: x.preco, duracao: x.duracao, ativo: true });
    });
    if (Array.isArray(S.produtos)) {
      PRODUTOS.forEach(function (x) {
        S.produtos.push({ id: id(), nome: x.nome, quantidade: x.quantidade, minimo: x.minimo, preco: x.preco, ativo: true });
      });
    }
  }

  function agendaServidor() {
    return NV && NV.clinicaId && !NV.offline && NV.agendaPublica &&
      NV.agendaPublica.clinica_id === NV.clinicaId ? NV.agendaPublica : null;
  }

  function prepararLink() {
    var c = S.config.agOnline || {};
    var online = agendaServidor();
    S.config.agOnline = {
      ativo: online ? online.ativo !== false : c.ativo !== false,
      slug: (online && online.slug) || c.slug || (typeof slugify === 'function' ? slugify(S.config.clinica || 'minha-barbearia') : 'minha-barbearia'),
      titulo: c.titulo || online?.config?.titulo || S.config.clinica || '',
      whatsapp: c.whatsapp || S.config.telefone || '',
      endereco: c.endereco || online?.config?.endereco || S.config.endereco || '',
      horarios: c.horarios || HORARIOS,
      intervalo: c.intervalo || 15,
      antecedenciaHoras: c.antecedenciaHoras == null ? 1 : c.antecedenciaHoras,
      diasMax: c.diasMax || 30,
      mostrarPreco: c.mostrarPreco == null ? true : !!c.mostrarPreco,
      escolherProfissional: c.escolherProfissional !== false,
      servicos: S.servicos.filter(function (x) { return x.ativo !== false; }).map(function (x) { return x.id; }),
      profissionais: S.profissionais.filter(function (x) { return x.ativo !== false; }).map(function (x) { return x.id; }),
      bloqueios: c.bloqueios || [],
      publicado: c.publicado || ''
    };
  }

  /* Publica no servidor a mesma estrutura que a tela de Configurações
     publica, para o link abrir igual, sem a pessoa passar por lá. */
  async function publicar() {
    try {
      if (!NV || !NV.ativa || !NV.sb || !NV.clinicaId || NV.offline) return false;
      var cfg = S.config.agOnline;
      if (!cfg.ativo) return false;
      var clinicaId = NV.clinicaId;
      var sb = NV.sb;
      var online = agendaServidor();
      var vigente = function () { return NV.clinicaId === clinicaId && NV.sb === sb && S.config.agOnline === cfg; };
      var serv = S.servicos.filter(function (x) { return x.ativo !== false; });
      var profs = S.profissionais.filter(function (x) { return x.ativo !== false; });
      var pub = {
        titulo: cfg.titulo || S.config.clinica,
        whatsapp: typeof onlyDigits === 'function' ? onlyDigits(cfg.whatsapp) : String(cfg.whatsapp || ''),
        endereco: cfg.endereco,
        horarios: cfg.horarios,
        intervalo: cfg.intervalo,
        antecedenciaHoras: cfg.antecedenciaHoras,
        diasMax: cfg.diasMax,
        mostrarPreco: cfg.mostrarPreco,
        escolherProfissional: cfg.escolherProfissional,
        bloqueios: cfg.bloqueios || [],
        segmento: S.config.segmento || '',
        varios: typeof temPorProf === 'function' ? temPorProf() : true,
        servicos: serv.map(function (x) {
          return { nome: x.nome, duracao: +x.duracao || 30, preco: cfg.mostrarPreco ? (+x.preco || 0) : 0 };
        }),
        profissionais: profs.map(function (x) { return x.nome; }),
        ajustes: {}, combos: [], descontos: {}
      };
      var registro = { clinica_id: clinicaId, slug: cfg.slug, ativo: true, config: pub,
        atualizado_em: new Date().toISOString() };
      var r = await sb.from('agenda_online').upsert(registro, { onConflict: 'clinica_id' });
      if (!vigente()) return false;
      if (r.error) {
        /* Endereço já usado por outra barbearia: tenta com um sufixo, para
           a pessoa não ficar sem link no primeiro dia. */
        if (!online && /duplicate|unique/i.test(r.error.message || '')) {
          registro = { ...registro, slug: cfg.slug.slice(0, 36).replace(/-+$/, '') + '-' + Math.random().toString(36).slice(2, 5) };
          var r2 = await sb.from('agenda_online').upsert(registro, { onConflict: 'clinica_id' });
          if (r2.error || !vigente()) return false;
        } else return false;
      }
      cfg.slug = registro.slug;
      cfg.publicado = registro.atualizado_em;
      NV.agendaPublica = registro;
      S.config.agOnline = cfg;
      save();
      return true;
    } catch (e) { return false; }
  }

  function linkAtual() {
    var base = (typeof URL_AGENDAR === 'string' && URL_AGENDAR) || 'https://blackflow.app.br/a/';
    var slug = (S.config.agOnline && S.config.agOnline.slug) || '';
    /* Forma longa, que o servidor responde direto. A curta depende de
       desvio e o WhatsApp nem sempre monta a prévia dela. */
    return base.replace(/\/a\/?$/, '/a/') + '?c=' + encodeURIComponent(slug);
  }

  function janelaDoLink(novo, confirmado) {
    var cfg = (S.config && S.config.agOnline) || {};
    var publicado = !!(cfg.ativo && (confirmado == null ? cfg.publicado : confirmado));
    var link = publicado ? linkAtual() : '';
    var texto = 'Agende seu horário na ' + (S.config.clinica || 'barbearia') + ': ' + link;
    openModal(
      '<h3>A sua barbearia já está pronta</h3>' +
      (novo
        ? '<p class="sub">Deixei cadastrados ' + SERVICOS.length + ' serviços, os produtos que a barbearia costuma vender e o horário de funcionamento de segunda a sábado, tudo pronto para usar hoje mesmo.</p>' +
          '<div class="card" style="margin:12px 0;border-left:4px solid var(--acc,#5a4cfb)">' +
          '<b>Os preços são apenas um ponto de partida</b>' +
          '<p class="sub" style="margin:6px 0 10px">Cada barbearia cobra o seu valor. Troque um por um, ou deixe todos em branco e preencha conforme for atendendo. Dá para ter preço diferente por barbeiro, em Serviços e preços.</p>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="btn sm" onclick="bfBarbPrecos()">Ajustar os preços agora</button>' +
          '<button type="button" class="btn ghost sm" onclick="bfBarbZerar()">Deixar todos em branco</button>' +
          '</div></div>'
        : (publicado ? '<p class="sub">O seu link de agendamento está publicado.</p>' : '')) +
      (publicado ? '<div class="card" style="margin:14px 0;background:var(--acc-soft)">' +
      '<b>Link para o cliente marcar sozinho</b>' +
      '<p class="sub" style="margin:6px 0 10px;word-break:break-all">' + esc(link) + '</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn sm" onclick="bfBarbCopiar()">Copiar link</button>' +
      '<a class="btn green sm" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(texto) + '">Mandar no WhatsApp</a>' +
      '<a class="btn ghost sm" target="_blank" rel="noopener" href="' + esc(link) + '">Abrir e conferir</a>' +
      '</div></div>' +
      '<p class="sub">Esse link fica guardado na Agenda, no botão Link de agendamento, e você pode mudar o endereço dele em Configurações, na aba Agenda e mensagens.</p>'
      : '<div class="note warn" role="status">A publicação do agendamento online ainda não foi confirmada. Quando estiver conectado, abra Configurações &gt; Agenda e mensagens, revise os horários e publique antes de compartilhar.</div>') +
      '<div class="mact"><button class="btn" onclick="closeModal()">Entendi</button></div>',
      true
    );
  }
  /* Os preços entram como sugestão. Cada barbearia cobra o seu valor, então
     a janela inicial oferece os dois caminhos: ajustar um por um ou apagar
     todos e preencher conforme for atendendo. */
  window.bfBarbPrecos = function () { closeModal(); if (typeof go === 'function') go('servicos'); };
  window.bfBarbZerar = function () {
    (S.servicos || []).forEach(function (x) { x.preco = ''; });
    (S.produtos || []).forEach(function (x) { x.preco = ''; });
    save();
    if (typeof render === 'function') render();
    closeModal();
    toast('Preços em branco. Preencha em Serviços e preços quando quiser.');
  };

  window.bfBarbAbrirLink = function () { janelaDoLink(false); };
  window.bfBarbCopiar = function () {
    var l = linkAtual();
    try {
      navigator.clipboard.writeText(l).then(function () { toast('Link copiado.'); },
        function () { toast('Copie da tela: ' + l); });
    } catch (e) { toast('Copie da tela: ' + l); }
  };

  /* Preparar uma vez só, na primeira entrada da barbearia sem serviço. */
  async function preparar() {
    if (!ehBarbearia()) return;
    if (S.config.barbeariaPronta) return;
    var semServico = !S.servicos || !S.servicos.filter(function (x) { return x.ativo !== false; }).length;
    if (!semServico) { S.config.barbeariaPronta = 'existente'; save(); return; }

    criarServicos();
    prepararLink();
    S.config.barbeariaPronta = new Date().toISOString().slice(0, 10);
    save();
    try { if (typeof render === 'function') render(); } catch (e) { }
    var estado = S;
    var confirmado = await publicar();
    if (S === estado && !UI.auth) janelaDoLink(true, confirmado);
  }

  function tentar() {
    try {
      if (typeof S === 'undefined' || !S || !S.config) return;
      if (typeof UI !== 'undefined' && UI && UI.auth) return;   // ainda na tela de entrada
      if (!ehBarbearia()) return;
      if (document.getElementById('modalRoot') && document.getElementById('modalRoot').innerHTML) return;
      preparar();
    } catch (e) { }
  }

  var t = setInterval(function () {
    try {
      if (typeof S !== 'undefined' && S && S.config && S.config.barbeariaPronta) { clearInterval(t); return; }
    } catch (e) { }
    tentar();
  }, 1500);
  setTimeout(function () { clearInterval(t); }, 120000);
})();
