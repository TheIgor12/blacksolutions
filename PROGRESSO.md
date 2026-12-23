# OS 001: andamento

22/12/2026

## Decisões do Igor
- Banco: opção A. Um banco só, cada perfil vê apenas o que é dele.
- Um perfil por documento, CNPJ ou CPF.
- Cada fase só é publicada depois da autorização dele.

## Feito
- Fase 0: medidas da 1.74.0 nos seis segmentos, em 390 e 1440 pixels. O aplicativo único carregava 46 módulos para todos.
- Fases 2 e 4 a 8, montagem: um aplicativo por segmento em `segmentos/`, copiado da 1.74.0 sem mudar o comportamento. A Área do assinante e o BlackPay ficam em `segmentos/compartilhado/`.
- Cada aplicativo tem versão, cache e lista de novidades próprios.
- Conta de outro segmento é levada ao aplicativo dela.
- A busca do alto deixou de oferecer telas que não existem no menu do segmento.

## Medido em 22/12/2026, com dados fictícios
- 316 telas comparadas com a 1.74.0: nenhuma diferença de texto, nenhum erro e nenhuma sobra lateral.
- Nenhum aplicativo pediu módulo de outro segmento.
- Atualizar a Barbearia não mudou o cache da Podologia nem o da Estética.

## 1.74.1: entrada única
- A pessoa entra no BlackFlow e segue para o aplicativo do segmento dela se o segmento ou o perfil estiver em `segmentos/liberacao.json`. O perfil é guardado como marca embaralhada, sem nome nem documento.
- Tirar da lista traz a pessoa de volta para a entrada atual no próximo acesso.
- O acesso mestre troca o segmento dentro do aplicativo separado.
- Liberado: somente o perfil BlackFlow Mestre, que não tem dados.
- Testado com nuvem falsa: 13 situações, entre elas volta, lista fora do ar, sem internet e registro ainda não enviado.
- Vazamento entre perfis conferido no banco, só leitura: nenhum perfil comum leu linha de outro.

## Falta
- Conferir com login real no perfil BlackFlow Mestre: sincronização, câmera, impressão, WhatsApp e modelos 3D.
- Liberar um segmento por vez, cada um com autorização. HappyFEET por último.
