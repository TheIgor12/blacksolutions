# OS 010 — Exportação grande em fluxo, ensaio sem produção

Complementa o ensaio de 28 coleções e a API candidata anterior; nenhum dos
dois ativa rota no BlackFlow. Fonte, controle de acesso e trilha são
adaptadores de bancada. O cofre é um diretório local descartável.

## Resultado reproduzido

- Anexo físico exclusivamente sintético: **409.993.216 bytes (391 MiB)**.
- ZIP recebido via HTTP loopback: **409.994.483 bytes**.
- Arquivo temporário cifrado no servidor: **410.044.569 bytes**, com permissão
  0600 no Unix e diretório 0700. Nenhum ZIP em claro foi escrito pelo servidor.
- SHA-256 do anexo:
  add03e344be2484bcfbf561d55a9fe81018d02c57584f83807d4a11bb6dc5ba7.
- SHA-256 do ZIP no fio:
  53e7ab1ee02db27d60aac803b2b61efa41b1bdafaeb0d06839a42f2b1dc61e44.
- Pico de RSS no **processo Node que serviu e recebeu**: 118,5 MiB, com
  heap V8 configurado em 96 MiB. A montagem, download e auditoria independente
  do arquivo levaram 4,11 s nesta execução. O pico não mede memória total do
  sistema, cache de arquivos ou subprocessos.
- Python zipfile leu 100% dos anexos e conjuntos em blocos, verificou o CRC
  do ZIP e comparou nomes, tamanhos e SHA-256 com o manifesto. O ZIP foi escrito
  em claro apenas pelo **cliente de teste** em seu diretório descartável, tal
  como aconteceria em um download; todos os dados eram inventados.
- O teste também interrompeu outra entrega de 391 MiB logo após o primeiro
  bloco. O cofre foi limpo; o bilhete ficou consumido e não foi reutilizável.

## Como repetir

Na raiz desta branch, com Node 24 e Python 3 no PATH, execute:
`node --max-old-space-size=96 scripts/test-exportacao-fluxo-os010.mjs`.
Precisa de cerca de 1,2 GiB de espaço temporário para entrada, cofre e download
do fixture. Só escuta em 127.0.0.1, porta aleatória. Nenhuma dependência externa
além de Node e Python; nenhum cliente Supabase, conta real ou rede externa.
A compilação em fluxo utiliza o crc32 nativo de Node. Pode exigir ajustes
nas ferramentas de execução no Windows; a evidência de volume é do Linux.

## Controles do candidato

- Montagem ZIP32 em fluxo com data descriptors, CRC32, SHA-256 por entrada,
  SHA-256 de todo o pacote, manifesto final e linhas NDJSON ordenadas. Anexos
  em blocos de 256 KiB; cada linha do conjunto limitada a 1 MiB. Recusa
  arquivos inválidos, hash divergente, truncamento ou entidade de outro tenant.
- Limite configurável do pacote, até 2 GiB. O ensaio de volume usou 512 MiB
  e recusou um manifesto maior que o teto **antes de abrir o arquivo**. A
  capacidade de 2 GiB não foi medida neste ensaio.
- Cofre cifrado em blocos AES-256-GCM, com autenticação por tenant, administrador,
  sessão, arquivo e posição. Chave aleatória efêmera, só em memória.
  O servidor valida completamente a integridade antes de iniciar a entrega,
  e só libera cada bloco após autenticação. Mantém contagem e SHA ao transmitir.
- Entrega via POST autenticado, sem link público, sem ticket na URL, sem cache.
  Bilhete aleatório ligado ao escopo; validade de 10 min antes do uso.
  Uso único mesmo com pedidos simultâneos no processo de ensaio. Quando
  o download começa, seu tempo máximo é 10 min. Desconexão, falha e expiração
  levam à limpeza local; um pedido simultâneo é recusado para a mesma clínica.
- A clínica precisa estar suspensa **expressamente** por inadimplência.
  Administrador, tenant, sessão e estado são conferidos na geração e na
  entrega. A trilha registra o início, antes de soltar os bytes. Não afirma
  que o cliente salvou o arquivo. Conteúdo da trilha sem nomes de pacientes.

## Ainda não é aceite de produção

1. Mapear e aprovar todos os dados portáveis, inclusive as fontes externas
   ao catálogo de 28 coleções, e fornecer adaptadores de snapshot e mídia
   versionada, com projeção sem credenciais e contagem por entidade.
2. Ligar a autorização ao motivo oficial de suspensão e à sessão efetiva,
   usando credenciais de serviço só no servidor. Não afrouxar registros RLS.
3. Transferir uso único e trilha para uma transação durável, compartilhada
   entre réplicas. O cofre e o registro de bilhetes locais demonstram o
   fluxo, não persistência distribuída. Usar disco/armazenamento privado
   regulamentado e limitar o espaço global de todas as réplicas.
4. Preparar fila de geração, expurgo por falha de processo/reinício e
   monitoramento. Se o processo degradar antes de limpar, a chave efêmera
   já não é recuperável, mas os bytes **cifrados** ainda precisam ser
   expurgados no prazo. Medir e configurar timeout, largura de banda, limites
   de volume, retenção, redundância e política regional. Não acoplar a
   infraestrutura a uma Edge Function sem capacidade de disco/tempo.
5. Homologar a rota e a tela de bloqueio pagante em staging separado, com
   tenant e mídias sintéticos. Provar download, trilha durável, expiração,
   desligamento de acesso após regularização e nenhuma passagem para outro
   tenant. Não anunciar venda como liberada por causa deste ensaio.
