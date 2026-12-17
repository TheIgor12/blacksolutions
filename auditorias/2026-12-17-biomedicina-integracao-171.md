# Auditoria 1.71.0: Biomedicina ligada ao resto do sistema

Data: 17/12/2026. Pedido do Igor: estudar o UniClinika e deixar as funções do BlackFlow ligadas entre si, sem criar outro módulo e sem perder informação.

## Referência estudada

O UniClinika (T4i Solutions) é um sistema para clínicas de diagnóstico por imagem (RIS). As páginas dele descrevem agenda com confirmação por WhatsApp, questionário respondido antes do atendimento, laudo ligado às imagens, faturamento, financeiro e BI de produção e rentabilidade por serviço, com operações auditadas. Aproveitado aqui: cada etapa passa o dado para a seguinte, sem redigitar, e indicadores tirados do que já foi registrado.

## Auditoria do que já existia (antes de mudar)

| Função | Já existia | Situação na 1.70.0 |
|---|---|---|
| Prontuário central (linha do tempo da ficha) | sim, `prontEventos` | não recebia exames, aplicações, receitas, peso nem avaliações da área nova |
| Agenda → financeiro e sessão do pacote | sim, `setAgSt`, `perguntarSessao`, comanda | a área nova não usava esse caminho |
| Termos de consentimento e de imagem | sim, `termoForm` | a aplicação não mostrava se havia termo |
| Alertas da anamnese | sim, `anaFaixa` | não apareciam na área nova |
| Exames anexados (PDF) | sim, `docAdd` tipo Exame | o PDF lido para preencher valores não ficava guardado |
| Avaliação corporal (peso, cintura) | sim, `S.avaliacoes`, aba fora da ficha de biomedicina | a área nova gravava em outra coleção |
| Produtos aplicados (estoque por paciente) | sim, `movEstoque` com `clienteId` | não apareciam no histórico da área nova |
| Fotos do atendimento | sim, `fotoDoAtendimento` | sem atalho na área nova |

## O que mudou (só em `bf-biosaude-170.js`)

- Agenda: o horário tem "Atender na Biomedicina", que abre a paciente com o atendimento ligado e o procedimento já preenchido.
- Aplicação registrada pergunta se conclui o atendimento; a conclusão usa `setAgSt` (mesmo caminho da agenda: sessão do pacote e lançamento). Sem cobrança, oferece abrir a comanda do atendimento.
- A aplicação guarda o atendimento (`agendamentoId`) e o termo de consentimento (`termoId`) ligados; mostra alertas da anamnese, situação dos termos e botões para colher termo, autorização de imagem e foto. Uso de imagem em publicidade aparece separado do consentimento.
- Histórico de aplicações reúne também o que foi lançado em "Produtos aplicados".
- Prontuário: exames (agrupados por dia, com quantos fora da faixa), aplicações, receitas, bioimpedância, biorressonância e peso entram na linha do tempo; o clique abre a aba certa.
- Ficha: aba "Saúde integrada" e aba "Avaliação" na biomedicina.
- Peso, cintura e GLP-1 gravam em `S.avaliacoes`; os registros antigos de `bioMetricas` continuam lidos.
- O PDF do laudo fica anexado em Exames da ficha.
- Visão geral da paciente usa a linha do tempo do prontuário e mostra os pacotes em andamento.
- Painel: produção do mês (atendimentos realizados, aplicações, custo dos produtos usados, recebido) e retornos sem horário marcado.
- Todo registro novo guarda quem registrou; o id da paciente é gravado com o mesmo tipo do cadastro.

## Testes (dados inventados, servidor local)

| Caso | Resultado |
|---|---|
| Botão na agenda | aparece; abre a Biomedicina na paciente com o procedimento preenchido |
| Aplicação com atendimento aberto | ligada ao horário e ao termo; horário passa a Atendido |
| Atendimento sem cobrança | oferece a comanda; a comanda nº 1 abriu |
| Sem termo assinado | aviso "Sem termo de consentimento assinado" e botão para colher |
| Produto lançado pela ficha | aparece no histórico como "lançado em Produtos aplicados" |
| Prontuário | mostra exames, aplicação, peso e termo; clique leva à aba Exames |
| Peso 70 kg | gravado em Avaliação e visível na aba Avaliação da ficha |
| Painel do mês | custo R$ 60,00 (2 × R$ 30,00) e recebido R$ 200,00 |
| Retorno com data e sem horário | listado em Retornos |
| 30 telas, 15 abas da ficha e 8 abas da área, em 1440 e 390 px | nenhum erro, nenhuma rolagem lateral |

O prontuário exige registrar cada abertura na nuvem; no teste sem nuvem a trava bloqueou a tela, como esperado. A linha do tempo foi conferida com a nuvem desligada.
