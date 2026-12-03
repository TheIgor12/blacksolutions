# OS010 — fila e comprovante de aviso em PostgreSQL

Candidato, **não aplicado**. Não altera tabela de clínicas, vigência,
acesso, RLS existente, preço, cobrança ou assinatura. Não envia avisos,
não instala agendador, não escolhe prazo e não oferece rota pública.

## Decisões verificadas

- Esquema privado. PUBLIC, anon e authenticated não têm acesso. O
  service_role só tem uso do esquema e execução das rotinas; não lê
  nem escreve diretamente a fila/trilha. Usar conexão interna restrita;
  não adicionar o esquema à lista de esquemas da API pública.
- Uma fila por clínica+cobrança. Inserir a mesma solicitação devolve o
  mesmo ID, mas tentativa de trocar prazo, destinatário ou vínculo não
  reescreve a fila. A assinatura deve estar vinculada à clínica ativa.
- Claim transacional com FOR UPDATE SKIP LOCKED, UUID de correlação e
  lease técnico. O compare-and-set exige token correto. Lease vencido
  vira incerto: pode ser consultado após reinício, sem token de envio
  e sem voltar automaticamente à fila.
- O futuro adaptador revalida cobrança e contato antes do envio, passa o
  UUID de correlação ao canal e consulta o recibo de forma autenticada.
  Não guardar conteúdo, dados de contato ou chaves na fila; o
  destinatário deve ter impressão protegida no adaptador. Prova exige
  vínculo com o mesmo canal/destino, data plausível e referência única.
  Aceite sem recibo não equivale a entrega; recibo tardio tampouco
  gera prova no prazo.
- Mudança e trilha persistem juntas. Repetir o mesmo recibo não cria
  nova trilha, e o mesmo comprovante não pode valer para outra cobrança.

## Ensaio reproduzível

```sh
BF_OS010_PGLITE=/caminho/qa/pglite/dist/index.js \
  node scripts/test-fila-aviso-postgresql-os010.mjs
```

PGlite 0.3.14, Node 24. Verifica grants, alternância de papel, restrições,
duas solicitações concorrentes no motor, claim único, rollback,
comprovante inválido/tardio e persistência após dump/reabertura. As linhas
das clínicas permanecem iguais. PGlite serializa a conexão: o teste
cobre a disputa e a política de idempotência; validar o comportamento
SKIP LOCKED com duas conexões PostgreSQL reais em QA separado antes
de implantar.

## O que falta

1. Adaptador interno com fonte canônica da cobrança e resolução do
   destinatário verificado; confirmar de novo vínculo/pagamento antes de
   falar com o provedor.
2. Canal de QA que permita deduplicação ou conciliação por UUID do aviso
   e que prove entrega ao destino, não só aceite. Agendador privado e
   falha visível para operações, sem reenvio às cegas.
3. Definir prazos comerciais, retenção e limite da trilha conforme a
   política aprovada. Recibo no prazo é só um fato auditável, não uma
   autorização de corte.
4. Só ligar qualquer controle de acesso após homologar, com canal
   isolado, ausência de corte sem comprovante mesmo em queda/virada.
