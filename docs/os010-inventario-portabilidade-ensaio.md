# OS 010 — Inventário de portabilidade a partir do checkout

Verificação estática dos arquivos index.html e app/index.html do BlackFlow
1.52.7 e dos fontes SQL/Storage da mesma branch. Não foi executada consulta
ao Supabase, e não foram lidas fichas, fotos ou registros reais.

## Conjunto coberto no ensaio

A lista sincronizada no aplicativo (COLS) é idêntica nos dois pontos de
entrada. O teste trava se algum item entrar, sair ou mudar sem revisão.
As 28 coleções passam por uma exportação de clínica fictícia bloqueada
**explicitamente** por inadimplência, mantendo os IDs originais em cada
JSON. O nome de arquivo converte as letras maiúsculas em "_minúscula"
(por exemplo, contasPagar → dados/contas_pagar.json).

| Coleção | Coleção | Coleção | Coleção |
|---|---|---|---|
| orcamentos | receitasDocs | combos | vouchers |
| documentos | pacientes | lancamentos | tratamentos |
| anamneses | agendamentos | contasPagar | evolucoes |
| profissionais | importacoes | servicos | produtos |
| movEstoque | comandas | caixas | avaliacoes |
| fotos | contratos | termos | fichas |
| protocolos | equipamentos | pesMapas | registrosFaciais |

Config não faz parte de COLS: é persistido separadamente junto de registros.
O objeto bruto não foi exportado: configurações de negócio somente após
revisão em nível de campo e exclusão de chaves, credenciais ou segredos.
Registros apagados também não foram exportados. Essas são decisões de ensaio,
não uma definição final da política de portabilidade do produto.

## Fontes externas a revisar antes de qualquer liberação

| Grupo | Evidência no checkout | Condição para incluir |
|---|---|---|
| Agenda publicada | app/index.html: agenda_online | Decidir quais configurações e vínculos são portáveis, sem copiar índices globais ou dados de outra clínica. |
| Prontuário e trilha | sql/bf_acessos_prontuario_20261125.sql: bf_acessos_prontuario e referências a bf_prontuarios | Projetar apenas a clínica certa e campos autorizados; trilha de exportação é uma trilha separada. |
| Provas de consentimento | sql/bf_ciencia_termo_20261125.sql: bf_consentimento_privado.pedidos/provas | Conferir vínculo de pedido/prova e conteúdo assinado; excluir hashes de desafios, tokens reutilizáveis e segredos operacionais. |
| Registro facial e estética | sql/bf_registro_facial_os003.sql, *_pareamento_1511.sql e bf_estetmapa_registros_20261125.sql | Validar registros/consentimentos/ângulos, bytes e, separadamente, elegibilidade de trilhas. Pareamentos temporários e chaves não são conteúdo do pacote. |
| Mídia | app/index.html (fotos), app/bf-clinical.js e app/bf-odontomapa-149.js (bf-prontuarios), app/bf-receituario.js (bf-receituarios), app/bf-fiscal-advanced.js (bf-nfse-documentos), sql/bf_registro_facial_os003.sql (bf-registro-facial) | Obter versão/bytes apenas a partir de referências com tenant comprovado. Preparar prova camada a camada para mídia protegida. Não exportar espelho nem cofre de backup como dados do cliente. |
| Cobrança e fiscal | sql/bs_asaas.sql, bs_assinatura_interna.sql, bs_nfse_emissao.sql, bf_fiscal_token_por_clinica.sql e bf_cobranca_clinica_config_20261130.sql | Delimitar o histórico comercial e documentos que pertencem à conta. Tokens de integradores, configuração interna, flags, credenciais e leases não devem sair. |

Lista de referências conhecidas no código, não declaração de tabelas/buckets
instalados em produção. Antes de liberar, homologar o catálogo completo em
ambiente separado com metadados, acesso e campos permitidos documentados.
SQLite é a bancada transacional, não emulação de políticas do Supabase.

## Evidência da bancada

`node scripts/test-exportacao-sql-fixture-os010.mjs` (Node 24) criou SQLite
e arquivos descartáveis. Duas clínicas tinham o mesmo identificador de ficha,
mas o ZIP retornou somente as 28 linhas de uma clínica. Dois anexos (8 MiB)
foram lidos em blocos, verificados por SHA-256 e revalidados no pacote. A
trilha e o consumo do ticket usaram a mesma transação; falha da trilha
reverteu o consumo e não entregou bytes. Regularizar o bloqueio impediu o
download. Um arquivo esparso fictício de 409.993.216 bytes (391 MiB) foi
recusado antes de abrir o anexo, sem token e sem ZIP parcial.

O núcleo em memória tem limite de 64 MiB. Pacotes maiores e a cobertura
revisada das fontes externas ainda precisam de integração e homologação.
