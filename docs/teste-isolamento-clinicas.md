# Regressão local: isolamento de clínicas

Executar em banco descartável PGlite, **sem rede e sem dados de produção**:

```sh
BF_PGLITE=/caminho/para/@electric-sql/pglite node scripts/audit-isolamento-clinicas.cjs
BF_PGLITE=/caminho/para/@electric-sql/pglite node scripts/bio-rls-149.cjs
```

O ensaio usa identificadores, contas, arquivos e prontuários fictícios. A fixture JSON contém apenas expressões de políticas/RLS pertinentes ao ensaio e implementações dos cinco predicados públicos necessários. Não contém registros de pacientes, configuração real, senhas ou endereços de infraestrutura. A base e o serviço Auth são mínimos. A fixture do emitente de receita cobre apenas o caso do profissional ativo em Biomedicina; não substitui homologação de CRM ou Podologia.

O teste troca identidades JWT sintéticas na mesma conexão SQL (visitante, recepção, profissional, admin e outro tenant). Confere a projeção administrativa, que histórico clínico, documentos e fotos da outra clínica não são listados, e que áreas de cofre, restauro e foto facial são fechadas a usuários comuns. Também confere que remover o perfil legado tira acesso a campos clínicos legados e às fotos de perfil, enquanto desativar o cadastro profissional nativo tira acesso aos prontuários e arquivos nativos. São controles independentes. O ensaio não altera essa arquitetura: a clínica suspensa segue a política existente de cada camada, que precisa de decisão própria sobre acesso assistencial e exportação.

**Limites deste ensaio.** Não troca contas na interface, não abre ou assina URLs reais, não faz requisições ao Storage ou a Edge Functions. Na implementação versionada de `bfOpenFile`, o cliente rejeita clínica divergente, exige ficha e executa verificação de leitura quando disponível; a URL privada é assinada para uma janela de 60 segundos e depende da política do Storage para emissão. Uma URL já emitida não deve ser tratada como revogada instantaneamente pela troca de sessão. O Edge de foto valida a sessão no Auth, usa o identificador autenticado e exige autorização da RPC antes do upload administrativo. Para Registro Facial, o Edge aguarda confirmação da RPC — e do log na leitura — antes de acessar o objeto com privilégio de serviço. A correspondência dessas funções com as revisões hospedadas e os testes HTTP de troca de conta, emissão/expiração de URL e autorização de Edge permanecem fora da cobertura deste teste local.
