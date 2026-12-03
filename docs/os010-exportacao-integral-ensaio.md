# OS 010 — Portabilidade enquanto o acesso está suspenso por inadimplência

## Estado

Candidato de segurança e empacotamento, sem rota inscrita no BlackFlow, sem RPC
pública, sem alteração em RLS de registros ou em clinica_liberada. Não é um backup,
não foi executado em clínica real e não valida produção. A exportação anterior
do PR 45 é parcial; este candidato contém o fluxo de anexos e usa um catálogo
contratual explícito. A cobertura integral real depende de inventário aprovado e
da vinculação de adaptadores em ambiente isolado.

## Fluxo demonstrado

* Gerar: POST autenticado; o servidor confirma sessão, administração da mesma
  clínica e motivo explícito de inadimplência. Lê um corte coerente. Divergência
  de tenant, ausência de conjunto/arquivo, erro de contagem, truncamento, hash
  e tamanho divergentes ou falha de cofre recusam todo o pedido. A verificação
  de acesso se repete antes de emitir o ticket.
* O pacote ZIP contém os JSONs por conjunto, manifesto com corte, contagens,
  identificador lógico do anexo, bytes e SHA-256, e os próprios anexos.
  Os nomes internos são genéricos; não há nomes de pacientes em caminho ZIP.
* Baixar: POST autenticado, sem ticket na URL, sem cache e sem URL assinada.
  Ticket aleatório com 10 minutos, ligado a clínica, usuário e ID da sessão;
  uma tentativa bem-sucedida. Cofre recebe apenas o hash do código.
  Revalidação, trilha durável e consumo atômico são obrigatórios no adaptador.
  A trilha descreve **início da entrega**, nunca afirma gravação no computador.
* No ensaio, o cofre em memória usa AES-GCM com vínculo ao escopo e
  remover/expirar descarta o conteúdo. Prova de autorização e integridade do
  fixture não equivale a cofre durável, isolamento Postgres ou operação em
  produção.

## Condições para ligar ao sistema

1. Inventariar, com metadados de esquema e fixtures, as tabelas/coleções
   efetivamente portáveis no BlackFlow e as fontes de anexos. Registrar
   decisões de inclusão/exclusão campo a campo, inclusive outros bancos/tabelas,
   mídia de módulos e documentos. Nunca exportar credenciais de integração,
   segredos internos ou conteúdo da clínica vizinha. Não presumir que a lista
   do fixture representa o catálogo real.
2. Usar adaptador estritamente server-side: validar a sessão com Auth e revalidar
   membro administrador e **motivo persistido oficial** do bloqueio. Não
   equiparar negativa genérica de acesso, cancelamento, suspensão de segurança,
   fim de teste ou indicação do navegador a inadimplência.
3. Produzir snapshot estável e enumerado da clínica, com contagem de cada
   conjunto, prova de integridade, referências de anexos ligadas ao mesmo
   tenant, versão imutável e SHA-256 medido. Ler apenas objetos das referências
   autorizadas do inventário. Não confiar em um caminho informado pelo cliente.
4. Implementar armazenamento privado e cifrado com chave administrada fora do
   pacote, prazo real e expurgo periódico. Materializar o pacote antes da
   entrega e validar seu hash. A transação de consumo deve bloquear o ticket,
   verificar escopo e duração com relógio do banco, gravar só metadados e marcar
   consumido, ou não entregar bytes. Chaves, token e dados clínicos nunca
   entram em logs. Aplicar limites por clínica e plano para arquivos maiores;
   acima do limite atual de 64 MiB retorna 413 sem pacote parcial.
5. Só depois expor ação privada na tela de bloqueio por inadimplência e testar
   em duas clínicas fictícias independentes. Testar download pela UI, acesso
   negado por outros motivos, sessão revogada, prazo e concorrência, desligar
   a liberação quando a dívida for regularizada, e provar que os dados originais
   permanecem intactos. Não usar equipe, paciente, clínica ou cobrança real
   para homologação inicial.

## Prova

`node scripts/test-exportacao-integral-os010.mjs` passa no Windows IgorNot
(Nó 24.22.2). O leitor ZIP padrão do Windows abriu 3 conjuntos e 2 anexos;
cinco hashes e contagens de bytes conferidos contra o manifesto. O teste
automatizado passou para papel incorreto, clínica alheia, suspensão de
segurança/cancelamento, sessão diferente ou revogada, prazo expirado, ticket
usado em paralelo, falha de trilha, perda/adulteração de mídia, inventário
incompleto e limites. Também está registrado em auditar-release.mjs.
