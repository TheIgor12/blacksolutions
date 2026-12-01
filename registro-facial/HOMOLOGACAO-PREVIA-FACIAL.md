# Prévia facial, candidata à homologação
- Simulação visual localizada de lábios, mento, maçãs, testa, glabela e sulcos em uma cópia local. Sem dose, previsão de resultado, escrita na ficha ou envio da prévia.
- O visualizador mostra somente os ângulos fotografados, não uma reconstrução 3D em 360°.
- A integração usa somente os bytes já disponíveis ao Registro Facial do paciente, com a mesma autorização e validade da clínica e ficha. Abrir/fechar a prévia não grava ou altera os originais.
- Este ramo não modifica a câmera clínica, o formato BFRF, as funções de borda, o esquema Supabase ou o QR clínico. O protótipo privado mostrou integração com sete fotos; os endpoints clínicos existentes ainda exigem onze medições válidas e não transportam a série de sete.
- Antes de implantação: homologar fluxo clínico com contas descartáveis e permissões separadas, testar captura e pareamento de sete sem quebrar a leitura dos registros antigos, e conferir no Safari em iPhone físico.
