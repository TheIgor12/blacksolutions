# Ponte candidata de vigência financeira (OS010)

A função existente `clinica_liberada` exige `ativa`; para plano pago,
valida `valido_ate >= current_date` ou ausência de data. A tela de login
também consulta essa data. O candidato não muda a função, RLS nem a flag
de acesso e nunca grava NULL (para plano pago seria vigência sem limite).

A vigência contratual é preservada em trilha própria. Só a vigência
operacional pode receber uma data provisória e finita, aprovada
explicitamente. Apenas clínica ainda ativa, não cancelada, com plano pago
e cobrança canônica recente pode entrar na janela. A data efetiva fica
vinculada à mesma clínica, plano e cobrança por comparação atômica.
Nunca reativa acesso já vencido; aprovação exige implantação antes da
virada de data contratual. Quando a fila confirma que houve aviso e
transcorreu o prazo, restaura apenas a data original, sem suspender a
conta. Pagamento renovado, cancelamento e suspensão invalidam a proteção
sob a mesma trava.

## Testar

`node scripts/test-vigencia-financeira-qa-os010.mjs`

SQLite em memória, sem conta real nem envio. O cenário conecta a fila e
recibo do #48 à projeção de vigência em uma tabela sintética. Sem recibo,
o vencimento contratual não corta durante a janela temporária aprovada.
Com recibo e prazo, remove a proteção. Rejeita desativada, trial, já vencida,
cobrança errada e data acima do limite. Não sobrescreve uma renovação.

## Requisitos antes de integrar ao BlackFlow real

- Persistir prazo contratual e projeção em trilha privada; o Painel Mestre,
  o Assinante e relatórios devem exibir o prazo contratual, não a revisão.
- Implementar transação sob trava de linha e invalidação junto das
  transições canônicas de renovação, cancelamento e suspensão. Exigir
  escritor único ou trigger restrito para esses eventos, sem tocar
  `clinica_liberada` ou RLS. Somente serviço interno pode escrever.
- Verificar todos os escritores de `valido_ate`, a fase de pagamento e
  a consistência com UTC/fuso de cobrança e com a virada de data do banco.
- Política comercial vigente precisa definir a revisão e atuação quando
  a data operacional está prestes a expirar **sem** recibo confirmado.
  O vigia deve avisar antes disso. Sem esse procedimento aprovado e
  testado, o caminho legado pode cortar na virada da data de revisão.
  Não ligar o fluxo real nem afirmar que a proteção é indefinida.
- Homologar em ambiente exclusivo com canal de QA capaz de provar
  entrega. SQLite comprova a transação candidata, não a produção.
