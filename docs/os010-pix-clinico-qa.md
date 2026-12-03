# OS 010: QR Pix de Biomedicina e Odontologia na área Assinante

Candidato de homologação: R$ 104,90 para Biomedicina e R$ 114,90 para Odontologia. Só anuncia Pix quando habilitado pelo servidor em ambiente Asaas Sandbox estrito, com chave de teste, configuração clínica de webhook e lista explícita de clínicas sintéticas. Piloto só cartão, pausa, produção e clientes fora do lote não exibem o Pix clínico nem iniciam cobrança Pix por essa rota. Não modifica contratos, não usa QR estático e não altera preços.

O checkout verifica se o plano é do segmento da clínica, usa o preço do servidor, exige cobrança Pix canônica e singular em aberto e não entrega QR incompleto, expirado ou com checksum inválido. O próprio Assinante exibe QR e Copia e Cola. A emissão não libera acesso. Consulta e webhook autenticado só liberam após receber confirmação canônica da cobrança Pix do vínculo clínico; não prolongam duas vezes a vigência em reentrega.

Com dados fictícios e sem rede externa:

- node scripts/test-cobranca-clinica-guard.mjs
- BF_PLAYWRIGHT=/caminho/playwright BF_CHROMIUM=/caminho/chromium node scripts/test-assinante-unico.cjs

A emissão dos QR Pix dos dois segmentos já foi observada diretamente no Asaas Sandbox anteriormente, mas não pela implantação deste candidato. Antes de qualquer produção: implantar somente em projeto isolado com clín. fictícias e segredos Sandbox, confirmar o ciclo completo por um pagador de teste, entrega do webhook e reconciliação de atraso/expiração, estorno e renovação. Não aceitar leitura ou simulação da API como prova de pagamento pelo QR. Nenhuma implantação, aviso externo ou dinheiro real neste PR.
