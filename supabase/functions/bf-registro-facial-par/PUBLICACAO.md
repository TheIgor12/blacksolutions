# Publicacao da funcao bf-registro-facial-par

Publicada em producao em 30/11/2026, projeto blszdbjpxgtloblxlusr (HappyFEET /
happyfeet-gestao / branch main), pelo painel do Supabase.

## Tres arquivos, lado a lado

O painel nao cria pastas: os arquivos ficam todos no mesmo nivel. Por isso a
copia publicada tem UMA diferenca em relacao ao repositorio, e so uma:

    repositorio: import {TAM_MAX,separar} from '../../../registro-facial/arquivo.mjs';
    publicado:   import {TAM_MAX,separar} from './arquivo.mjs';

Nada mais muda. O arquivo `arquivo.mjs` publicado e copia exata de
`registro-facial/arquivo.mjs`, o mesmo que o navegador usa para empacotar as
onze fotografias. Empacotar e separar tem que ser o mesmo codigo nos dois
lados; se um dia divergirem, o pacote passa a ser recusado na borda.

Ordem no painel: Functions > Deploy a new function > via Editor.
  index.ts     (serve o handler e le as variaveis do ambiente)
  handler.mjs  (com o import achatado acima)
  arquivo.mjs  (copia de registro-facial/arquivo.mjs)

## Verify JWT with legacy secret: DESLIGADO

Obrigatorio, e nao por comodidade. Este projeto usa chave publicavel
(`sb_publishable_...`), que nao e um JWT assinado pelo segredo antigo: com a
trava ligada, o Supabase recusa a chamada em 401 antes de o codigo rodar, tanto
no celular quanto no computador.

A autorizacao nao sumiu, mudou de lugar: ela esta dentro da funcao.
  parear, cancelar  exigem token de usuario conferido em /auth/v1/user, e a
                    regra de acesso e a ja existente, public.bf_rf_operar
                    ('autorizar'), que esta funcao nao reescreve.
  resgatar, gravar  valem por codigo e bilhete de uso unico, com prazo, porque
                    o celular que leu o QR nao tem sessao do BlackFlow e nao
                    deve ter.
  origem            so https://blackflow.app.br (BF_REGISTRO_FACIAL_ORIGEM).
  clinica, ficha, paciente e operador vem do banco (op 'conferir'), nunca do
                    cabecalho enviado pelo aparelho.
A funcao nao le registro, nao devolve foto antiga, nao exclui e nao lista.

## Conferencia feita no ar, em 30/11/2026

Quatro chamadas a partir de https://blackflow.app.br, sem tocar em paciente:
  acao desconhecida      400  "Acao nao reconhecida."
  parear sem sessao      401  "Entre no BlackFlow."
  resgatar codigo falso  404  "Este codigo expirou ou ja foi usado."
  gravar bilhete falso   404  idem
Os dois 404 nascem dentro do SQL (P0002), o que prova que a cadeia
borda -> bf_rf_par_operar -> bf_rf.pareamentos esta de pe.

## Como voltar atras

Desligar o QR nao exige mexer na funcao: basta tirar o botao
"Abrir no celular por QR Code" de bf-registro-facial-1520.js e republicar o
app. A funcao bf-registro-facial original e a captura pelo computador nao
dependem de nada daqui.
