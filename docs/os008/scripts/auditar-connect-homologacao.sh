#!/usr/bin/env bash
# Executa a trilha local; não substitui o auditar-release.mjs de produção.
set -euo pipefail
cd "$(dirname "$0")/.."
export CONNECT_QA_DEPS="${CONNECT_QA_DEPS:-/tmp/connectqa}"
export PGLITE_MODULE="${PGLITE_MODULE:-$CONNECT_QA_DEPS/node_modules/@electric-sql/pglite/dist/index.js}"
if [[ "${CONNECT_SKIP_PORTAL_MAIN:-0}" != 1 ]]; then node portal-fase1/scripts/verificar-fase-1.mjs; fi
node catalogo-homologacao/test.mjs
node fase2/test-perfil.mjs
node fase4/test-origem.mjs
node fase4/test-gateway-homologacao.mjs
node scripts/test-connect-origem-integrada.mjs
node fase5/test-avisos-avaliacoes.mjs
echo 'PASSOU: homologação local selecionada. Não atesta provedor, celulares físicos ou publicação.'
