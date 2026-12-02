# BlackFlow Connect — Evidências da Fase 0
Base testada: BlackFlow 1.52.5, revisão ab46eb328568b69da5194ddc7d6b9e915c971d2e.
Escopo: preservar o link existente, tornar a agenda compartilhada segura contra duplicidade e preparar a troca de tela sem publicar dados clínicos.

- Backup externo OS 007: notebook verificou 2.920 arquivos, 6.805 linhas, inventário e três restaurações por hash.
- O portal e a recepção reservam na agenda privada existente. O guardião usa a mesma trava transacional por clínica já adotada pelo agendamento público. Ela cobre o dia e profissional pretendidos e serializa um escopo deliberadamente mais amplo que a dupla profissional/dia.
- Em caso de vaga ocupada, a recepção protege somente o agendamento e permite os demais envios. Alterar o horário habilita nova tentativa. Clínicas sem link ativo preservam a regra anterior.
- A chave de idempotência é separada por clínica, não cria uma segunda agenda e não armazena nome ou telefone em texto no registro de replay.
- Inventário de funções resgatado e registrado sem dados. Não reaplicar o resgate em produção: comparar primeiro com as funções ativas. Não alterar RLS de prontuário, políticas de registros ou clinica_liberada.
- 100 rodadas no PostgreSQL 17.12 descartável, 40 público/público, 30 público/recepção e 30 múltiplos/recepção. Um vencedor por rodada e sem reserva parcial. Replay simultâneo também aprovado.
- SQL sequencial, três caminhos da recepção e auditoria geral da release passaram. Conferir os logs em tests/.
- A licença comercial, entrada do Connect e divulgação ainda não estão homologadas. Não usar pacientes reais em fixtures; nenhuma fase futura ou deploy inferidos desta prova local.

## Entrada em produção (ainda não realizada)
1. Confirmar o SHA atual, política do link existente, configuração de horários, regras de privacidade e plano de rollback. Preparar a release numerada com versão igual nos dois pontos de entrada.
2. Homologar o procedimento em projeto isolado sem registros clínicos. As chamadas devem manter a agenda, a autoria e os privilégios do sistema existente.
3. Publicar a interface tolerante à recusa antes de ativar a nova regra de banco. Verificar carregamento real e indicador de cache. Implantar banco inicialmente com controle de ativação e conferir sinais agregados.
4. Para desativar a regra, preservar todas as reservas e eventos. Após interromper a entrada pelo Connect, revogar acesso ao endpoint novo e remover/desativar somente o novo trigger, sem apagar histórico. Fazer conferência pós-rollback.
5. Validar publicação e piloto conforme as fases restantes da OS, incluindo testes reais de dispositivo e métricas medidas durante 30 dias. Não substituir pelo teste de navegador emulado.

## Infraestrutura da Fase 1, 2 de dezembro de 2026
- Criado o repositório dedicado TheIgor12/blackflow-connect. Commit 66a8febd581744f57512bf99a68e0ba31ade0e00 contém apenas a página neutra e sua configuração.
- GitHub Pages configurado com GitHub Actions. Validação e publicação manual concluíram com sucesso. https://theigor12.github.io/blackflow-connect/ respondeu HTTP 200 e exibiu a página de preparação.
- O subdomínio connect.blackflow.app.br ainda não existe no DNS. A zona principal é atendida pelo Registro.br. Verificar a posse do subdomínio no GitHub antes de acrescentar somente os registros exigidos. O domínio principal, a agenda e o Supabase de produção não foram alterados.

## Página estruturada e ativa no GitHub Pages
Revisão d3ae6d5db59df4f3a3049a34e48d732ac0de592d. Home, busca por cidade, especialidade ou texto, três perfis fictícios, estado vazio, limpeza dos filtros, informações para profissionais e página 404. Testados três tamanhos no Chromium (1366, 390 e 320 px), teclado e filtros. Site e arquivos JS/CSS verificados por HTTPS; JS e CSS conferidos byte a byte. Nenhuma coleta de dados, integração clínica ou reserva real. DNS e cadastro do domínio reservados ao Igor; BlackFlow principal não alterado.

## Identidade e ligações publicadas em 2 de dezembro de 2026
- Identidade medida no CSS público: BlackSolutions azul-noite #0A0820 e dourado #F2C264; BlackFlow violeta #5A4CFB e azul-noite #0A0820. Connect com essa paleta e ícone oficial, commit 8b4271b92b0a7c5be3808d2fbf4979afe4dd12e0.
- Connect valida o link/código e abre somente https://blackflow.app.br/a/?c=slug. Não lê clínica sem participação nem replica agenda. Testados destinos válidos e inválidos, perfis de exemplo, estados vazios e 404 em três tamanhos de Chromium.
- BlackFlow 1.52.6, commit a01797f02897d7963f2d4f8432136c0a5af6caf8. Administrador de clínica online publicada e ativa tem “Abrir no Connect” no cartão existente. Página institucional e agenda pública incluem link de retorno. Testes 390/1440 px, auditar-release e manifesto concluídos. Comparação byte a byte em produção para raiz, app, a e sobre. Não alterados Supabase, agenda legada, registro ou DNS.
- Domínio definitivo designado: connectblackflow.app.br, ainda sem DNS no momento da verificação. URL do GitHub Pages preservada. Vitrine de clínicas reais, atribuição, notificações próprias e piloto 30 dias não foram ativados por essa revisão.
