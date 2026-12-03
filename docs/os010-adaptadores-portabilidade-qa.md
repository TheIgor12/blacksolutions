# OS 010 — mapa e adaptadores de portabilidade (candidato)

Preparação server-side para ligar o ensaio de ZIP em fluxo do PR #47 a uma
homologação separada. Não instala uma rota, não aplica SQL, não altera RLS
ou a função clinica_liberada, e não lê pacientes reais. Não é fechamento
da exportação de produção.

## Autoridade e entrega

1. O worker está fixado no domínio do projeto Supabase por configuração
   do servidor e não por parâmetro do cliente. Confere emissor, expiração,
   finalidade e formatos de claims. **Isso ainda não autoriza nada.**
2. Verifica o mesmo JWT com GET /auth/v1/user do projeto, usando chave
   publicável, sem seguir redirecionamentos. O usuário devolvido precisa
   coincidir com o claim sub. Sem resposta válida, a requisição fica negada.
3. Cruza auth.sessions com auth.users pela sessão e pelo usuário, considera
   not_after, inatividade, idade, anonimato, banimento e exclusão. Os
   limites de tempo são explícitos e precisam ser ajustados aos da instância.
4. O banco cruza public.membros (somente admin), public.clinicas (fora de
   teste) e a **visão privada da decisão oficial de corte**: motivo
   explicitamente financeiro, vigente e com revisão canônica. Uma clínica
   genericamente inativa ou com um boleto em atraso não satisfaz o requisito.
5. O contexto é por requisição. O host deve ligar forRequest ao request atual,
   mantendo o cofre/tickets do #47 numa instância separada, e não criar uma
   instância do cofre por chamada. A rota final, fila, consumo e trilha duráveis
   continuam responsabilidade da integração de produção.

Referências de plataforma: [GetUser no servidor](https://supabase.com/docs/reference/javascript/auth-getuser),
[vida e revogação de sessões](https://supabase.com/docs/guides/auth/sessions) e
[claims do JWT](https://supabase.com/docs/guides/auth/jwt-fields).
Antes de integrar, confira os campos e a política efetiva no Auth da instância
isolada. O ensaio simula a resposta do Auth, não verifica assinatura JWT real.

## Catálogo mínimo, não certificação de catálogo integral

- 28 coleções legadas do aplicativo, identificadas por COLECOES. O
  adaptador cruza contagens por clínica diretamente em public.registros,
  sem selecionar dados; uma nova coleção não prevista impede a emissão
  até revisão. Config e tombstones não são dados portáveis brutos.
- 8 conjuntos candidatos externos, todos obrigatórios no ensaio:
  agenda_online, prontuarios, anexos_clinicos, acessos_prontuario,
  consentimentos_e_provas, registro_facial, estetica_registros e
  documentos_fiscais. Deverão vir das projeções privadas revisadas, não de
  SELECT * sobre tabelas reais. Exemplos de fontes: public.agenda_online,
  public.bf_prontuarios, public.bf_anexos_clinicos, trilha
  public.bf_acessos_prontuario, provas/pedidos de bf_consentimento_privado,
  bf_rf.registros/angulos, public.bf_estetmapa_registros e documentação NFS-e.
  Ainda é necessário decidir outros históricos comerciais/segredos e como
  tratar mídias protegidas com seus controles, sem expor chaves globais.
- Versionar o mapa real e revisar todos os campos com os responsáveis,
  inclusive vínculo de posse indireto (por exemplo, prova por pedido da
  clínica, ângulos pelo registro pertencente à clínica), consolidação de
  fontes e tratamento de autorizações de exportação. Sem concordância,
  mantenha o recurso desligado, mesmo se os fixtures passarem.

## Contrato de relações privadas (a implementar/revisar antes do deploy)

| Relação privada | Contrato |
|---|---|
| cortes_vigentes | clinica_id, motivo, revisao, vigente, consumindo o único estado oficial coordenado com pagamento/corte; não manter segunda verdade. |
| cobertura | Uma linha por fonte/clinica_id: chave, esperado, preparado, revisado, restrito. Contagem do original distinta da projeção. Ausência, divergência ou restrição recusam o pacote antes de consultar conteúdo. |
| projecao_exportavel | clinica_id, fonte, id, dados, somente campos previamente aprovados. Ordenação estável C, sem tokens ou configurações brutas. O segundo guarda veta chaves de segredo conhecidas; não substitui a projeção da origem. |
| cobertura_arquivos | Contagem **independente** de todas as referências portáveis, já revisadas para a clínica; não derivar do número de linhas que sobraram no manifesto. |
| manifesto_arquivos | LEFT JOIN do vínculo referencial com o objeto versionado, sem omitir vínculo sem mídia. Um arquivo não permitido, faltante ou incoerente faz o pacote inteiro falhar. Requer hash SHA-256 medido no conteúdo, não inferido do ETag. |

Essas relações não devem ser expostas no Data API. Mapear grants mínimos
para conexão dedicada, com consultas parametrizadas e snapshot real
REPEATABLE READ READ ONLY. A versão candidata mede projeção antes de ler
conteúdo e limita a 4.096 registros/8 MiB de JSON; volume maior requer
cursores de snapshot com os mesmos controles. Mídia é separada e em fluxo,
compatível com o cofre do #47.

O inventário de mídia admite apenas os cinco buckets identificados no
checkout: fotos, bf-prontuarios, bf-receituarios, bf-nfse-documentos e
bf-registro-facial. Exige prefixo da clínica, identidade canônica do objeto,
versão forte e bytes. O caminho fica interno. A leitura segue só o origin
do projeto autenticado; resposta precisa respeitar versão e tamanho.
SHA-256 é recalculado enquanto a mídia é internamente copiada ao cofre.
Nunca soltar pacote parcial em caso de hash divergente. Sem incluir o
espelho/cofre operacional de backup.

## Prova automatizada e reteste externo

Node 24 + PGlite 0.3.14, comando:
`PGLITE_MODULE=/caminho/pglite/dist/index.js node scripts/test-adaptadores-portabilidade-pg-os010.mjs`.
PostgreSQL descartável, duas clínicas com IDs lógicos repetidos; 36 fontes
fictícias. Passaram sessão expirada, Auth que recusa ou devolve outro usuário,
tenant e papel trocados, suspensão genérica, nova coleção, escopo restrito,
contagem incompleta, objeto de outro tenant, segredo, ETag alterado ou conteúdo
adulterado com ETag igual. O caso autorizado confirma nova verificação durante
a leitura e só devolve a referência pública neutra, bytes e digest corretos.
Nem o Auth nem o Storage fictícios fazem uma conexão à internet.

**Reteste antes de qualquer liberação:** projeto e armazenamento separados
com duas clínicas sintéticas, cada uma com admin e equipe, sessão válida e
revogada, motivo oficial de corte/regularização, provas SQL de contagem por
fonte, escopo de cada objeto, ETag real/credencial e SHA medido. Validar consumo
e trilha compartilhados em transação, o cancelamento e expurgo do cofre, e
reexecutar o teste volumétrico do #47 pela rota real de homologação. Se faltar
qualquer fonte, decisão de escopo, camada de acesso ou mídia, não habilitar.
