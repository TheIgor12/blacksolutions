# Ensaio de corredor — BlackFlow, OS 010

Usa a interface do BlackFlow 1.52.7 do próprio checkout e uma API simulada, local e descartável. O servidor não usa Supabase, Asaas, serviços de e-mail, WhatsApp ou o Painel Mestre. Não existe carga de clínicas, fotos, prontuários, catálogos clínicos ou contatos reais. Dados do ensaio ficam na memória do processo, com cache separado no navegador. O servidor não é um ambiente público, nem serve para homologar cobrança, e-mail, mensageria ou regras reais do Supabase.

## Para o coordenador

1. Tenha Node.js 20+ e abra um terminal na raiz desta branch.
2. Execute `node scripts/ensaio-os010.mjs . 8780`. O início é `http://127.0.0.1:8780/`. Mantenha o terminal aberto no computador do teste. Fechá-lo apaga a rodada.
3. Para usar um telefone físico, os dois aparelhos devem estar na mesma **rede privada**. Execute `node scripts/ensaio-os010.mjs . 8780 --telefone-lan`. No computador, continue usando `http://127.0.0.1:8780/`; no celular, use `http://IP-PRIVADO-DO-COMPUTADOR:8780/a/demo-<ramo>`. Modo LAN permite aos demais aparelhos apenas o formulário e as operações da agenda de ensaio. Não abra a porta para a internet. Se a rede/firewall impedir o acesso, não altere suas regras de segurança para forçar o teste.
4. Anote as tarefas e o tempo sem dar dicas sobre a interface. Use no máximo uma conta de cada segmento por rodada.
5. Entre participantes, feche as abas de ensaio do computador e do telefone. Abra o endereço **Coordenador** mostrado no terminal e pressione **Reiniciar rodada inteira**. O botão exige a chave aleatória mostrada no terminal e só funciona no próprio computador. Volte ao início com um perfil privado novo. O reinício invalida sessões e apaga todas as contas, agendamentos, publicações, pagamentos simulados e fichas **de ensaio**. Nenhum sistema externo é tocado.

## Folha do participante

Não use dados reais, sua senha normal, sua conta do WhatsApp, nem importe planilhas. O CPF e os números abaixo são exclusivos desta bancada.

| Segmento | E-mail fictício |
| --- | --- |
| Podologia | podologia@os010.test |
| Estética | estetica@os010.test |
| Salão de beleza | beleza@os010.test |
| Barbearia | barbearia@os010.test |
| Odontologia | odontologia@os010.test |
| Biomedicina | biomedicina@os010.test |

1. Crie a conta de teste com um nome começando por DEMO, telefone **00000000000**, o e-mail do ramo e uma senha que não use em outro lugar. Na criação do negócio, comece o nome com DEMO, marque **Não possuo CNPJ**, informe **12345678909** e escolha o segmento correspondente. Para tarefas financeiras, use **Completo**, quando a opção estiver disponível.
2. Cadastre um profissional e três serviços fictícios, por exemplo **DEMO Sessão 1**, **DEMO Sessão 2**, **DEMO Sessão 3**, com valores de R$30, R$60 e R$90.
3. Agende o primeiro serviço para **DEMO Cliente Balcão**, com telefone **00000000000**.
4. Marque o atendimento como realizado, registre R$30 em **Dinheiro** (somente no caixa fictício) e feche o caixa do dia. Alguns segmentos mostram o Caixa em lugares diferentes; a busca do aplicativo pode localizá-lo quando o plano o permite.
5. Na ficha do cliente fictício, lance uma segunda cobrança de R$60 com vencimento no passado. Encontre a pendência pela tela **Inadimplência** e dê baixa de R$20. Restam R$40.
6. Publique a agenda de teste em Configurações, use um endereço começando por **demo-** e mantenha pelo menos um serviço, profissional e faixa de horário selecionados. Use **Compartilhar no WhatsApp** para abrir a caixa **WhatsApp simulado**. A caixa permite abrir/copiar o endereço; não envia mensagens reais. Se usar a rede privada, use o endereço LAN fornecido pelo coordenador com o mesmo caminho da agenda.
7. No telefone, abra o link, escolha um serviço e horário distinto do balcão, e confirme como **DEMO Cliente Online**, com telefone fictício **00000000001**. O telefone diferente evita que o sistema associe os dois clientes de exemplo pelo mesmo contato.

## Teste de integração

Na raiz do repositório, rode `node scripts/test-ensaio-os010.mjs .`. O teste verifica seis cadastros novos e zerados, isolamento de contas, bloqueio do acesso mestre, nenhuma dependência externa, dois dispositivos HTTP usando a mesma agenda, conflito de horário, ausência de nomes de clientes na resposta pública, compartilhamento simulado e invalidação de registros e sessões no reinício.

O teste de corredor com cinco pessoas, o telefone físico e a entrega de mensagens reais não são substituídos por um teste automatizado.
