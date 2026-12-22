# OS 001: andamento

22/12/2026

## Decisões do Igor
- Banco: opção A. Um banco só, cada perfil vê apenas o que é dele.
- Um perfil por documento, CNPJ ou CPF.
- Cada fase só é publicada depois da autorização dele.

## Feito nesta ramificação, sem publicar
- Fase 0: medidas da 1.74.0 nos seis segmentos, em 390 e 1440 pixels. O aplicativo único carregava 46 módulos para todos.
- Fases 2 e 4 a 8, montagem: um aplicativo por segmento em `segmentos/`, copiado da 1.74.0 sem mudar o comportamento. A Área do assinante e o BlackPay ficam em `segmentos/compartilhado/`.
- Cada aplicativo tem versão, cache e lista de novidades próprios.
- Conta de outro segmento é levada ao aplicativo dela.
- A busca do alto deixou de oferecer telas que não existem no menu do segmento.

## Medido em 22/12/2026, com dados fictícios
- 316 telas comparadas com a 1.74.0: nenhuma diferença de texto, nenhum erro e nenhuma sobra lateral.
- Nenhum aplicativo pediu módulo de outro segmento.
- Atualizar a Barbearia não mudou o cache da Podologia nem o da Estética.

## Falta
- Ligar a entrada do sistema aos aplicativos novos, um segmento por vez, com autorização.
- Liberar uma versão primeiro para um perfil só.
- Teste de vazamento entre perfis nas tabelas do banco.
- Conferir com clínica de teste conectada: sincronização, câmera, impressão e WhatsApp.