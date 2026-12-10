#!/usr/bin/env bash
# Confere se as cópias do motor de regras (backend e site) são idênticas ao que o código de rules/src gera.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz/rules"
npm install --silent
npx tsc -p .
falhou=0
for destino in "$raiz/backend/supabase/functions/_shared/regras" "$raiz/web/src/regras"; do
  for f in dist/src/*.js dist/src/*.d.ts; do
    if ! cmp -s "$f" "$destino/$(basename "$f")"; then
      echo "Desatualizado: $destino/$(basename "$f")"
      falhou=1
    fi
  done
done
if [ "$falhou" -ne 0 ]; then
  echo "Rode: bash scripts/sincronizar-regras.sh"
  exit 1
fi
echo "As cópias do motor de regras estão em dia."
