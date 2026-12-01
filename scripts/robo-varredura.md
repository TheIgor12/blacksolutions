# OS 004 — Varredura funcional do BlackFlow

Use um checkout limpo, com **Playwright e Chromium já instalados**. Depois da OS
005 em funcionamento e da entrega separada da relação de fotos, execute, antes
de publicar e após alterar telas:

```sh
node scripts/robo-varredura.mjs
```

Para validação estática, sem abrir o navegador:

```sh
node scripts/robo-varredura.mjs --somente-validar
```

Não é chamado pelo `auditar-release.mjs`. A execução serve o checkout só em
127.0.0.1, sem credenciais, sessão real, acesso externo, câmera ou arquivo de
paciente. A fixture é construída após os scripts do aplicativo carregarem, com
uma clínica/usuário/paciente/profissional fictícios e o produto de seis
segmentos, dois planos, quatro perfis e três larguras. Cada contexto descartável
é eliminado ao fechar; não há locatário Supabase criado. O botão de segmento,
o bloqueio de Só Agenda (menu, busca e navegação interna), o clique no fundo e
o orçamento pago precisam obter sua cobertura esperada para a saída ser 0.

O diretório `relatorios-os004/` (ou o caminho definido em
`OS004_RELATORIOS`) contém uma pasta por execução, com Markdown, JSON e PNGs.
O JSON também conserva as ações em janelas que não produziram falha, sem os
valores digitados. A baseline monotônica compara identificadores por combinação,
não só os totais. Saída 1 indica falha ou impedimento; zero encontrado em uma
cobertura incompleta não qualifica como entrega. Falhas de infraestrutura sem
página não têm screenshot; a ausência permanece explícita.

**Limites a homologar.** Este candidato não comprova autenticação, criação
ou exclusão de clínica em um Supabase de homologação. A rota interna é exercitada
pelo roteador do BlackFlow, não por uma URL de produção. A interação genérica
só descobre formulários modais abertos por botões convencionais e gravações com
rótulo identificável; não cobre todos os subfluxos, abas ou controles inline.
Os erros de rede são observados na origem isolada, sem integrações externas.
A captura automática de imagens e o envio de mensagens não fazem parte desta
rotina. Estes limites impedem declarar aceite literal da OS 004.
