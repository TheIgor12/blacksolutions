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

## 1.74.2: cadastro novo e exclusão
- Achado no primeiro teste com login real, na Podologia: a ficha de quem acabou de ser cadastrado mostrava aviso de erro, e o que era apagado logo depois de criar voltava. As duas falhas já existiam na entrada de todos.
- Corrigido na entrada e nos seis aplicativos. O teste `test-paciente-novo.mjs` falha na 1.74.1 e passa na 1.74.2.
- Podologia conferida com login real: telas, cadastro, agenda, foto, leitura em aparelho novo, link do WhatsApp e modelo 3D.

## 1.74.3: atalhos da ficha e nota fiscal
- Os outros cinco segmentos foram conferidos com login real no perfil Mestre, em 1440 e 390 pixels.
- Achado e corrigido: a ficha mostrava atalhos para abas que o segmento não tem (Barbearia, Clínica Integrada e Estética), e a nota fiscal falava de podologia em todos.
- O teste `test-atalhos-segmentos.mjs` falha na 1.74.2 e passa na 1.74.3.

## Liberação por segmento
- 23/12/2026: Barbearia liberada, com o sim do Igor. O perfil BlackFlow Mestre continua liberado. Os outros segmentos seguiram na entrada atual.
- 23/12/2026: Estética liberada, com o sim do Igor.
- 23/12/2026: Clínica Integrada (chave `beleza`) liberada, com o sim do Igor.
- 23/12/2026: Odontologia liberada, com o sim do Igor.
- 23/12/2026: Biomedicina liberada, com o sim do Igor.
- Podologia: preparada e testada; só entra no ar com um sim próprio do Igor, com a clínica fechada.
- Para voltar atrás, tirar o segmento de `segmentos/liberacao.json`.

## Falta
- Conferir a câmera de um celular e uma impressão em papel.
- Liberar um segmento por vez, cada um com autorização. HappyFEET por último.
