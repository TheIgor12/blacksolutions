# OS 001: andamento

22/12/2026

## Decisões do Igor
- Banco: opção A. Um banco só, cada perfil vê apenas o que é dele.
- Um perfil por documento, CNPJ ou CPF.
- Cada fase só é publicada depois da autorização dele.

## Feito
- Fase 0: medidas da 1.74.0 nos seis segmentos, em 390 e 1440 pixels. O aplicativo único carregava 46 módulos para todos.
- Fases 2 e 4 a 8, montagem: um aplicativo por segmento em `segmentos/`, copiado da 1.74.0 sem mudar o comportamento. A Área do assinante e o BlackPay ficam em `segmentos/compartilhado/`.
- Cada aplicativo tem versão, cache e lista de novidades próprios.
- Conta de outro segmento é levada ao aplicativo dela.
- A busca do alto deixou de oferecer telas que não existem no menu do segmento.

## Medido em 22/12/2026, com dados fictícios
- 316 telas comparadas com a 1.74.0: nenhuma diferença de texto, nenhum erro e nenhuma sobra lateral.
- Nenhum aplicativo pediu módulo de outro segmento.
- Atualizar a Barbearia não mudou o cache da Podologia nem o da Estética.

## 1.74.1: entrada única
- A pessoa entra no BlackFlow e segue para o aplicativo do segmento dela se o segmento ou o perfil estiver em `segmentos/liberacao.json`. O perfil é guardado como marca embaralhada, sem nome nem documento.
- Tirar da lista traz a pessoa de volta para a entrada atual no próximo acesso.
- O acesso mestre troca o segmento dentro do aplicativo separado.
- Liberado: somente o perfil BlackFlow Mestre, que não tem dados.
- Testado com nuvem falsa: 13 situações, entre elas volta, lista fora do ar, sem internet e registro ainda não enviado.
- Vazamento entre perfis conferido no banco, só leitura: nenhum perfil comum leu linha de outro.

## 1.74.2: cadastro novo e exclusão
- Achado no primeiro teste com login real, na Podologia: a ficha de quem acabou de ser cadastrado mostrava aviso de erro, e o que era apagado logo depois de criar voltava. As duas falhas já existiam na entrada de todos.
- Corrigido na entrada e nos seis aplicativos. O teste `test-paciente-novo.mjs` falha na 1.74.1 e passa na 1.74.2.
- Podologia conferida com login real: telas, cadastro, agenda, foto, leitura em aparelho novo, link do WhatsApp e modelo 3D.

## 1.74.3: atalhos da ficha e nota fiscal
- Os outros cinco segmentos foram conferidos com login real no perfil Mestre, em 1440 e 390 pixels.
- Achado e corrigido: a ficha mostrava atalhos para abas que o segmento não tem (Barbearia, Clínica Integrada e Estética), e a nota fiscal falava de podologia em todos.
- O teste `test-atalhos-segmentos.mjs` falha na 1.74.2 e passa na 1.74.3.

## 1.74.4: OS 020
- Item 4: reabrir uma comanda paga e fechar de novo repetia o dinheiro em cinco segmentos. A regra da Clínica Integrada virou módulo comum, `bf-comanda-174.js`.
- Itens 7, 8 e 9: a troca de nome vai para agenda, comanda, acesso, quem marcou o horário e agenda pela internet.
- Itens 10 e 12: sem perfil ou sem nome ligado, a agenda fica fechada e o sistema avisa antes de marcar.
- Item 11: combo na agenda e na comanda, na Clínica Integrada e na Barbearia.
- Conferido no banco em 23/12/2026, só leitura: nenhuma comanda ativa e ninguém sem perfil, então nada precisou de reparo.
- O teste `test-equipe-comanda-1744.mjs` falha na 1.74.3 e passa na 1.74.4.

## 1.74.5: OS 020, item 5
- Clínica Integrada: a separação do prontuário por profissional passou da tela para o banco, em `sql/bf_integrada_clinico_1745.sql`. O comando para voltar atrás está no começo do arquivo.
- Exceções: o que a colega liberou, os alertas de alergia e o registro antigo sem autora.
- Ninguém libera para si o registro da colega, nem pela interface nem pela nuvem. O arquivo da foto segue a mesma regra.
- Nos outros segmentos nada muda. Conferido em 23/12/2026: nenhuma clínica real usa este segmento.

## 1.74.6: alerta de alergia sem nome ligado
- Clínica Integrada: a profissional sem nome da equipe ligado ao acesso não via o alerta de alergia da colega nem o aviso de que ele faltava. O aplicativo agora pede o resumo também nesse caso. O banco não mudou.
- O teste `test-integrada-alerta-sem-nome-1746.mjs` falha na 1.74.5 e passa na 1.74.6.

## 1.74.7: pacote vendido por uma colega
- Clínica Integrada: desde a 1.74.5 o pacote da colega não chegava ao aparelho, e a sessão era cobrada de novo. O módulo novo `bf-integrada-pacotes-174.js` pergunta à nuvem quais pacotes existem e conta a sessão lá, uma única vez por atendimento.
- A nuvem entrega serviço, quem vendeu e sessões. O valor pago e o prontuário continuam com a colega. Banco em `sql/bf_integrada_pacotes_1747.sql`, com o comando para voltar atrás no começo.
- Na comanda, a sessão de pacote entrava com o preço cheio, mesmo para quem vendeu. Agora entra com valor zero, só na Clínica Integrada.
- Os testes `test-integrada-pacotes-1747.mjs` e `test-integrada-pacotes-banco-1747.mjs` cobrem as duas falhas.

## 1.74.8: comanda e sessão de pacote
- Estética, Odontologia e Biomedicina: a sessão que já saiu do pacote entrava na comanda com o preço cheio. Agora entra com valor zero, e o sistema pergunta antes quando a sessão ainda não foi contada.
- Clínica Integrada: a mesma regra passou a morar em `comandaDoAgendamento`. Contar a sessão pela comanda marca o atendimento como atendido; antes, se a cliente faltasse depois disso, a sessão não voltava ao pacote.
- Podologia e Barbearia não mudam: nelas o atendimento não oferece abrir a comanda.
- O teste `test-comanda-pacote-1748.mjs` cobre os quatro segmentos.

## 1.74.9: WhatsApp automático e comissão da sessão de pacote
- WhatsApp: o PARAR não achava a ficha quando a Meta mandava o número sem o nono dígito (DDD fora de 11 a 28). Agora vale para o número inteiro, em todas as fichas da clínica, e se a gravação falhar a Meta manda de novo.
- WhatsApp: o lembrete só sai com o aceite da pessoa, registrado na ficha ou marcado no agendamento pela internet, e conferido no servidor. O modelo novo é `blackflow_confirmacao_v2`, com o telefone da clínica.
- WhatsApp: cadastro pela página `whatsapp-conectar.html`, escolha do número quando há mais de um, aviso de cartão recusado e limite de pessoas em 24 horas.
- Clínica Integrada: a comissão da sessão de pacote é de quem atende, por decisão do Igor em 25/12/2026. O valor pago do pacote é dividido pelas sessões, e vale a porcentagem que já existia no cadastro da profissional ou no serviço. Modelo independente e outros segmentos não mudam. Sessão feita antes desta versão não é recalculada.
- Banco em `supabase/migrations/20261225160000_bf_whatsapp_1749.sql`, com o caminho de volta no começo do arquivo. A comissão não usa o banco.
- Ordem: banco, funções `bf-whatsapp` e `bf-whatsapp-webhook`, depois o aplicativo.
- Testes: `test-whatsapp-1749.mjs`, `test-whatsapp-banco-1749.mjs`, `test-whatsapp-tela-1749.mjs` e `test-comissao-pacote-1749.mjs`.
- Falta: envio real pela Meta, que depende do pedido do Igor, e a coexistência com o WhatsApp do celular.

## OS 022: segurança para trabalhar (25/12/2026), sem versão nova do aplicativo
- Botão de voltar: `etiquetar.yml` marca cada versão publicada e `voltar.yml` monta uma versão nova com o conteúdo de uma versão boa, testa e deixa num ramo. Não publica sozinho. O passo a passo está em `docs/VOLTAR-VERSAO.md`.
- Ensaio por acesso: `test-ensaio-por-acesso.mjs` entra como proprietária, profissional e recepção nos seis segmentos. Aprova a 1.74.9 e reprova a 1.74.5 pelo alerta de alergia e pelo pacote da colega.
- `segmentos` roda em todo pedido, para poder ser teste obrigatório.
- WhatsApp: com o limite de pessoas do dia cheio, quem já recebeu mensagem nas últimas 24 horas continua recebendo. A função `bf-whatsapp` ainda precisa ser publicada.

## 1.75.3: próxima avaliação da Biomedicina (preparada, não publicada)
- Ao salvar o acompanhamento, a próxima avaliação entrava sempre às 9h, mesmo com o dia fechado ou o horário ocupado.
- Agora entra no primeiro horário livre, com preferência pelas 9h. Dia fechado ou cheio: o registro é salvo, nada é marcado e a tela avisa.
- Só mudam a Biomedicina e o aplicativo da raiz. Os outros segmentos continuam na 1.75.2. Sem mudança no banco.

## 1.75.2: ícone dourado
- Ícones do aplicativo, da aba e o logo dos impressos de quem não tem logo própria, todos tirados da imagem da marca. Não muda função nenhuma nem o banco.

## 1.75.1: a marca dourada do Igor
- O símbolo desenhado na 1.75.0 foi trocado pelo da imagem dele, no topo, no menu e na entrada. Fica embutido em `bf-identidade-172.css`.
- Banco: na Clínica Integrada, quem tem o perfil da própria agenda fecha só a própria também pela nuvem. `supabase/migrations/20261226210000_bf_dia_fechado_integrada.sql`, com o caminho de volta no começo. Prova em `test-integrada-banco-174.mjs`.

## 1.75.0: visual premium, cobrança na mesma tela e dia fechado
- Cobrança: marcar Atendido, cancelar uma confirmação, a fila das 10h, a sincronização e o clique fora derrubavam a janela. Agora a pessoa permanece no atendimento, com o que digitou. Módulo `bf-cobranca-175.js`.
- Agenda: o + no nome do dia fecha a agenda daquele dia, que fica vermelho e não aceita horário novo. Quem vê só a própria agenda fecha só a própria. Módulo `bf-dia-fechado-175.js`, lista `agendaFechada`.
- Agendamento pela internet: `agenda_ocupados` passa a contar o dia fechado. Banco em `supabase/migrations/20261226190000_bf_dia_fechado_1750.sql`, com o caminho de volta no começo.
- Visual: cores e medidas definidas pelo Igor em 26/12/2026, em `bf-identidade-172.css`. A Barbearia mantém preto e dourado, com cantos retos.
- Ordem: banco, depois o aplicativo.
- Testes: `test-cobranca-permanece-1750.mjs`, `test-dia-fechado-1750.mjs` e `test-dia-fechado-banco-1750.mjs`.

## Liberação por segmento
- 23/12/2026: Barbearia liberada, com o sim do Igor. O perfil BlackFlow Mestre continua liberado. Os outros segmentos seguiram na entrada atual.
- 23/12/2026: Estética liberada, com o sim do Igor.
- 23/12/2026: Clínica Integrada (chave `beleza`) liberada, com o sim do Igor.
- 23/12/2026: Odontologia liberada, com o sim do Igor.
- 23/12/2026: Biomedicina liberada, com o sim do Igor.
- 23/12/2026: Podologia liberada, com o sim do Igor.
- Para voltar atrás, tirar o segmento de `segmentos/liberacao.json`.

## Falta
- Conferir a câmera de um celular e uma impressão em papel.
