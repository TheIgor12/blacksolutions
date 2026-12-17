# Auditoria 1.70.0: Biomedicina, saúde integrada, e visual renovado

Data: 17/12/2026. Pedido do Igor: área completa para a biomédica, mapa estético liberado sem número de conselho e acabamento visual mais suave.

## O que entrou

- `bf-biosaude-170.js`: tela `biosaude` (menu "Biomedicina"), só no segmento biomedicina.
  - Visão geral: pacientes, atendimentos de hoje, aplicações de hoje, alertas de estoque (sem saldo ou lote vencendo em 30 dias), exames fora da faixa.
  - Por paciente: ficha com alergias e medicamentos da última anamnese, último peso, linha do tempo e ações rápidas.
  - Exames: biblioteca com 100 exames de adultos em 12 grupos (hemograma, rins, fígado, coagulação, glicose, lípides, vitaminas, ferro e minerais, tireoide, hormônios, inflamação, urina), com faixa por sexo quando couber. A faixa do laudo, quando informada, prevalece. Exames que dependem de ciclo ou idade não têm faixa própria: vale a do laudo. Situação só "abaixo", "dentro" ou "acima".
  - Leitura do laudo em PDF feita no próprio aparelho com o pdf.js já usado pelo sistema; nada é enviado. Os valores encontrados ficam para a profissional conferir antes de salvar. Leucócitos e plaquetas em "mil" são convertidos, junto com a faixa do laudo.
  - Peso e GLP-1: peso, altura, IMC, cintura, pressão, glicemia capilar, produto, dose administrada, lote, próxima avaliação (pode marcar na agenda) e reações.
  - Bioimpedância (8 indicadores, comparativo das últimas 5) e biorressonância (registro livre com aviso de que não equivale a exame).
  - Receitas de suplementos e de manipulados, modelos salvos pela profissional (o sistema não traz dose pronta), impressão com assinatura; modelos de aplicação prontos levam os dados para a aba Aplicações.
  - Aplicações: procedimento, produto do estoque, lote, validade, dose, via, local, lado, profissional, baixa no estoque, figura do corpo com o histórico de locais. Lote vencido é recusado. Excluir a aplicação devolve a baixa ao estoque (movimento "Estorno").
  - Gráficos de evolução (3 meses, 6 meses, 1 ano, tudo) para peso, IMC, cintura, gordura, massa muscular e cada exame, com a faixa de referência em verde.
- Coleções novas em `defaultState`, `COLS` e `BF_COLECOES_CLINICAS`: `bioExames`, `bioMetricas`, `bioAvaliacoes`, `bioReceitas`, `bioModelos`, `bioAplicacoes`. Tela em `TELAS_CLINICAS` e em `podeTela` como "pacientes".
- Mapa estético e prontuário sem número de conselho: o administrador de clínica de biomedicina ou odontologia ganha sozinho o cadastro de profissional (inscrição e UF vazias), que o banco exige para ler e gravar o prontuário. Em `bf-clinical.js`, número e UF passaram a opcionais.
- `bf-premium-170.css`: só aparência. Menu lateral azul-marinho com item ativo roxo, fundo mais claro, títulos em peso 620 a 650, cartões com sombra leve, foco dos campos mais visível.

## Limites (Artigo 7)

Não diagnostica, não indica dose, produto, técnica ou local, não prevê resultado. Avisos na tela: a faixa do laudo prevalece; fora da faixa não é diagnóstico; biorressonância não equivale a exame; o sistema não sugere dose de GLP-1.

## Testes (dados inventados, servidor local 127.0.0.1:8099)

| Caso | Resultado |
|---|---|
| Menu só em biomedicina | aparece em biomedicina, some em odontologia |
| Hemoglobina 11,5 em mulher, sem faixa do laudo | abaixo |
| Hemoglobina 11,5 com faixa do laudo 11 a 15 | dentro (laudo prevalece) |
| Vitamina D 18 | abaixo; estradiol sem faixa própria: "use o laudo" |
| Leitura de laudo de 12 linhas | 11 de 11 exames achados, faixas do laudo lidas |
| Plaquetas "245 mil", faixa "150 a 450" | 245.000, faixa 150.000 a 450.000, dentro |
| Aplicação com lote vencido | recusada |
| Aplicação lote válido, baixa 2, lado esquerdo | gravada com lado; saldo 15 para 13; ao excluir, volta a 15 |
| Gráfico de peso | desenhado |
| 8 abas em 390 pixels | sem rolagem lateral, campos com 44 px e fonte 16 |
| 30 telas do menu em 1440 e em 390 pixels | nenhum erro, nenhuma rolagem lateral |
| Menu lateral | fundo azul-marinho em degradê, item ativo branco sobre roxo |

Teste do repositório: `scripts/test-biosaude-170.mjs` (registrado em `registro-de-testes.json`). Manifesto do registro facial refeito e conferido com `--check`.

## Banco (feito pelo conector, sem mudar estrutura)

- UNNA CLINIC: voucher de 30 dias `UNNA30-20261217`, validade de 23/12/2026 para 22/01/2027; cadastro de profissional biomedicina criado para a administradora.
