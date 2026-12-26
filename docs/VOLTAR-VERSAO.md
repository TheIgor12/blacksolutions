# Voltar o BlackFlow para uma versão anterior

1. No GitHub, abra Actions, "BlackFlow | Voltar a versao anterior", Run workflow.
2. Escreva o número da versão boa, por exemplo 1.74.9.
3. O fluxo monta uma versão nova com aquele conteúdo, testa e deixa num ramo. Ele não publica.
4. O resumo do fluxo mostra o endereço para abrir o pedido. Juntar o pedido publica, e isso pede o sim do Igor.

O número da versão sobe sempre, porque é ele que faz o aparelho da clínica trocar os arquivos. Nenhum registro de cliente é tocado.

## O que não volta
- O banco. Por isso, toda mudança de banco precisa funcionar com a versão nova e com a anterior: acrescentar primeiro, retirar só uma versão depois.
- As funções do Supabase, como `bf-whatsapp`. O código anterior está no ramo, mas é preciso publicar à parte.
- A lista `segmentos/liberacao.json`, que fica como está hoje.

## Limite
Só dá para voltar a uma versão que tenha etiqueta. As etiquetas começam na 1.74.9.
