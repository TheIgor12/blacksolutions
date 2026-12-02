# OS 007: evidências e operação

## Trilha de prontuário
Antes da mudança, produção tinha 0 linhas na trilha, 0 prontuários relacionais e 0 profissionais ativos nessa tabela, embora o cadastro de pacientes legado existisse. O código anterior só registrava pelos três caminhos relacionais com fichas UUID; a tela normal de pacientes usa o identificador próprio de `registros`. Em homologação havia 35 linhas e fichas/profissionais relacionais, confirmando a diferença. A trilha do LexMandato é separada e não foi alterada.

A trilha não leva notas, fotos, senhas, tokens ou PDFs. Sugestão inicial: 365 dias para a janela de consulta em `bs_config.prontuario_auditoria_dias`; permite apurar incidentes e reduz exposição operacional. Não confundir configuração da janela com descarte físico. A tabela atual é imutável. O desenho para descarte controlado é particionar por mês e aplicar retenção mediante desanexação de partições já vencidas, sem permitir mudanças/exclusões individuais. Requer plano de migração, aprovação da política de retenção e prova de restauração própria. Verificar fluxo separado para documentos não vinculados a uma ficha, exportações coletivas e apps/robôs.

## Validação do catálogo
Usar a resposta em JSON com o formato resultante desta consulta. Não enviar documentos, credenciais ou dados de pessoas.
```sql
select oid::regprocedure::text as assinatura,
 has_function_privilege('anon',oid,'EXECUTE') as anonimo,
 has_function_privilege('authenticated',oid,'EXECUTE') as conectado
from pg_proc
where pronamespace='public'::regnamespace
and proname in ('criar_clinica','bs_cfg','bs_painel','bs_painel_contas','bs_conectados',
 'bs_pagamentos_pendentes','bs_auditoria','lm_mestre_escritorios','bs_promocao_painel','bs_vagas_campanha','bs_teste_dias');
```

## Backup externo: implantação e restauração
Ainda não há destino empresarial verificado. Não transferir fotos reais para conta pessoal, ambiente de ensaio ou automação de consulta. Não desligar o cofre atual; nunca remover arquivos para preparar o primeiro backup.

- Usar um runner restrito e volume de trabalho criptografado. Em variáveis do serviço, configurar o perfil PostgreSQL e as credenciais de leitura dos objetos do Supabase. Não gravar credenciais de produção neste repositório.
- Provisionar remoto externo dedicado, em conta/provedor distinto. No runner, configurar rclone com remote do tipo `crypt`, incluindo criptografia de nomes. Manter senha e segunda senha exclusivamente no gestor de segredos da empresa, fora da conta de armazenamento. Habilitar retenção e imutabilidade compatíveis no provedor.
- Preparar ponto verificável: inventário dos buckets, baixar objetos em suas versões inventariadas para volume criptografado, e criar dump lógico (pg_dump no formato custom, TLS, sem imprimir DSN). Se os metadados mudarem durante a coleta, não declarar o ponto pronto. Executar `python3 ops/backup-externo-os007.py --destino <remote-crypt>:blackflow copiar --origem <storage-local> --dump <arquivo-dump>`. A cópia usa SHA-256 dos bytes e um manifesto por ponto. Nomes e conteúdo não aparecem na listagem subjacente.
- Para arquivo único, executar `restaurar --ponto <manifesto> --saida <diretório-vazio> --arquivo storage/<bucket>/<caminho>`. Para conjunto inteiro, omitir `--arquivo`, conferir todos os hashes, executar pg_restore primeiro em banco isolado, conferir consistência aplicação/objetos e não restaurar sobre produção. A rotina não sobrescreve arquivo local.
- Depois de comprovar restauração real para bucket de teste, ligar agendamento diário com trava para evitar concorrência. Integrar o resultado ao mesmo Vigia e atestar entrega de aviso de sucesso e falha, sem nomes de arquivos, identificação de pacientes ou clínica. O teste local criptografado é evidência do algoritmo, não do destino real.

## Deduplicação
Bucket `fotos` é o usado pela aplicação. O cofre é uma cópia de recuperação, não um bucket alternativo do aplicativo. Pares são candidatos por inventário de metadados, a serem confirmados por SHA-256 antes de qualquer exclusão. Em produção: 2.918 pares, 410.137.282 bytes candidatos (391,14 MiB), dois objetos sem par no cofre (1.181.544 bytes). Arquivos liberados: zero. Não remover as duas cópias sem par. Não desativar o job antes do backup externo e do teste de restauração.
