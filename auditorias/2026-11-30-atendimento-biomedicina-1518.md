Auditoria 1.50.18 — 30/11 UTC

- Biomedicina / Mapa estético / Iniciar atendimento: paciente, foto privada com visor automático, evolução, aplicação efetivamente realizada e anamnese; prontuário só abre na conclusão. Mesmas tabelas, sem migração. Aberturas identificadas pela auditoria existente. Recepção bloqueada.
- Chromium 390 /app/ (profissional) e 1440 / (administrador): fluxo integral, reutilização e criação de ficha, ausência de rolagem horizontal e de erros JavaScript; teste sintético distinto entre dispositivos também passou. Sem teste físico ou dados reais.
- Testes de regressão de retorno, orçamento, pacote, importação, sincronização, módulos clínicos, RLS de auditoria, foto privada e integridade passaram. Sincronização do espelho: 52 arquivos e sete em vendor. Diff sem dados reais. CI visual e publicação devem passar antes do merge.
