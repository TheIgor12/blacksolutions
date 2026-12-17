# Auditoria 1.72.0: identidade visual premium

Data: 17/12/2026. Pedido do Igor: aplicar em todo o sistema a nova imagem premium (azul-marinho, off-white, dourado champanhe, cantos suaves, títulos elegantes, ícones lineares), com variação por especialidade, e um visual espartano e masculino para a barbearia.

## O que mudou

- `bf-identidade-172.css` (novo): só aparência. Fundo off-white, menu e topo azul-marinho, item ativo do menu em champanhe, cartões com cantos de 14 px e filete champanhe nos indicadores, títulos com fonte serifada, faixa de boas-vindas do Início em azul-marinho com detalhe dourado.
- Variação por especialidade (cor de destaque e fundo): Biomedicina azul-marinho e lavanda; Estética e Salão nude e rosé; Podologia azul clínico; Odontologia azul claro; Gestão azul profundo e verde discreto.
- Barbearia: grafite, osso e latão, cantos retos, títulos e menu em caixa alta, sem sombras.
- `bf-identidade-172.js` (novo): marca a especialidade na página, troca a cor de destaque só quando a clínica está na cor padrão de fábrica (a cor própria escolhida em Configurações continua valendo) e coloca a data e uma frase na faixa do Início.
- Nenhuma regra, dado, campo ou permissão foi alterado.

## Testes (dados inventados, servidor local)

| Caso | Resultado |
|---|---|
| Biomedicina, Estética, Salão, Podologia, Odontologia, Barbearia e Gestão, todas as telas do menu, 1440 px | nenhum erro, nenhuma rolagem lateral |
| As mesmas, 390 px | nenhum erro, nenhuma rolagem lateral |
| Cor de destaque por especialidade | #1c2756, #9c6a63, #9c6a63, #1f6fb2, #2a7cbd, #1a1a1a, #1c2756 |
| Clínica com cor própria (#0a7d4f) | cor mantida |
| Início | faixa azul-marinho com data e frase; barbearia em grafite e latão |
