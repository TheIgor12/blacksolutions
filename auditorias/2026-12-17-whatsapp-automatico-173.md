# Auditoria 1.73.0: WhatsApp automático com custo próprio e IA da Tati

Data: 17/12/2026. Pedido do Igor: envio de WhatsApp pela API, contratado à parte na Assinatura, ligado em Configurações e programado (manual ou automático, horas antes, horário) em Confirmação e Alertas; a clínica paga só as mensagens dela, sem ganho da BlackSolutions; IA (Gemini) dentro da Tati para todos os segmentos.

## Decisão de cobrança

A clínica conecta a própria conta WhatsApp Business (cadastro guiado da Meta, "Embedded Signup") e cadastra o próprio cartão na Meta. A Meta cobra a clínica direto, por mensagem. A BlackSolutions não recebe, não repassa e não soma nada. Isso evita revenda de serviço de terceiros (imposto sobre um valor que não é receita nossa) e deixa o custo exato e oficial na fatura da Meta.

Preço de referência: mensagem de utilidade no Brasil cerca de R$ 0,035 (tabela da Meta em reais desde 2026; o sistema mostra como estimativa).

## O que foi feito

Banco (migração `bf_whatsapp_api_173`):
- `bf_whats_config` (modo, horas antes, faixa de horário), `bf_whats_conexao` (token só no servidor, sem leitura pelo app), `bf_whats_envios` (registro de cada envio, único por atendimento e dia).
- Segredo do despachante gerado no cofre do banco; `bf_whats_despachar()` chamado pelo agendador a cada 10 minutos, só faz algo se houver clínica com automático ligado e conectado.

Servidor:
- `bf-whatsapp`: status, salvar, iniciar/conectar (cadastro guiado da Meta), desconectar, teste, enviar e rodar. Cria o modelo de mensagem "blackflow_confirmacao_v1" (utilidade) com botões Confirmar presença e Preciso remarcar.
- `bf-whatsapp-webhook`: assinatura da Meta conferida; atualiza enviado/entregue/lido/falhou; Confirmar presença marca Confirmado na agenda; Preciso remarcar marca para a clínica ligar (não libera o horário sozinho); PARAR bloqueia novos lembretes da ficha.
- `bf-ajuda-ia` (Tati com Gemini): lê as 51 respostas aprovadas da ajuda, segmento da clínica, apaga números longos e e-mails da pergunta, limite de 40 perguntas por clínica por dia. Nenhum dado de paciente vai ao Gemini.

Aplicativo (`bf-whatsapp-173.js`, `whatsapp-retorno.html`):
- Assinante: complemento "WhatsApp automático", sem taxa BlackSolutions, com exemplo de custo.
- Configurações > WhatsApp automático: conectar, número conectado, teste, desconectar.
- Confirmação e Alertas: Manual ou Automático, horas antes, faixa de horário, envios do mês, custo estimado, quem confirmou e lista "Ligar para remarcar".

## Testes

| Caso | Resultado |
|---|---|
| Agendador com segredo errado | 401 Não autorizado |
| Ações sem login | 401 |
| Retorno da Meta sem assinatura válida | 401; verificação GET com token errado 403 |
| IA status | responde; chave do Gemini ainda não cadastrada |
| Telas com servidor simulado: sem liberação da Meta, conectado com envios, salvar programação, retorno da janela da Meta | textos e chamadas corretos (salvar enviou automático, 6 horas, 08:00 a 20:00; retorno chamou conectar) |
| Confirmação, Configurações e Assinante em 1440 e 390 px | sem erro, sem rolagem lateral |

## Correções após a revisão automática do PR

1. Estrutura do banco guardada em `supabase/migrations/20261218001215_bf_whatsapp_api_173.sql` (tabelas, cofre, despachante e agendador), junto com o limite da IA.
2. IA: toda palavra que faz parte do nome de um paciente da clínica vira "[nome]" antes de ir ao Gemini (pergunta e histórico). Teste: "como a Maria José Silva remarca? João faltou" saiu "como a [nome] [nome] [nome] remarca? [nome] faltou".
3. Envio que falhou pode ser reenviado (no automático, depois de 6 horas); envio bem-sucedido continua único.
4. Limite de 40 perguntas por dia contado no banco (`bf_ia_consumir`). Teste com limite 2: liberou, liberou, bloqueou (desfeito depois).
5. Botão da paciente vale só para a mensagem de origem e o dia anunciado; se o horário mudou de dia, a resposta fica como "desatualizada" e a agenda não muda.
6. Totais do mês contados no banco, sem o limite de 300 linhas.

Funções publicadas de novo (bf-whatsapp v2, bf-whatsapp-webhook v2, bf-ajuda-ia v9) e testadas: agendador com segredo errado 401, ações sem login 401, retorno sem assinatura 401, IA sem login 401.

Não testado: envio real pela Meta e o clique da paciente, porque dependem do aplicativo da BlackSolutions aprovado na Meta (ver pendências).

## 1.73.1: WhatsApp separado na tela Assinante

Pedido do Igor: o WhatsApp precisa aparecer ao lado de "Só agenda" e "Plano completo", separado, com cartão próprio, porque voucher e mensalidade não cobrem mensagens.

- O cartão da 1.73.0 procurava `.page`, que a tela Assinante não usa; por isso não aparecia. Agora `bf-whatsapp-173.js` envolve `bfAssPainelHTML` e acrescenta o botão "WhatsApp automático" na mesma linha dos planos (ou "Assinatura do sistema | WhatsApp automático" quando a linha de planos não existe: biomedicina, odontologia, assinatura ativa, voucher).
- Na opção WhatsApp: valor por mensagem, exemplos de gasto (100, 200, 500), passos para contratar, botão "Conectar e cadastrar o cartão do WhatsApp" e resumo próprio (taxa BlackSolutions R$ 0,00, quem cobra: Meta, voucher cobre: não, situação, gasto do mês).
- O cartão do WhatsApp é cadastrado na Meta. Como Provedor de Tecnologia, a BlackSolutions não pode cobrar mensagens de outra empresa pela linha de crédito dela; o cartão da clínica precisa estar na Meta. Assim a BlackSolutions não adianta nenhum custo.
- Testes (simulação local): linha com 3 botões; WhatsApp esconde o cartão do sistema; voltar ao plano mostra o cartão do sistema; biomedicina mostra "Assinatura do sistema | WhatsApp"; conectado mostra número, automático 6 h e gasto R$ 0,42; sem liberação mostra aviso; botão de conectar chama `iniciar`; 1440 e 390 px sem erro e sem rolagem lateral.
