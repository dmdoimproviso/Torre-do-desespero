#!/usr/bin/env bash
# Compila o motor de regras e copia o resultado para o backend e para o site.
# Rode sempre que mudar algo em rules/src.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz/rules"
npm install
npx tsc -p .
cp dist/src/*.js dist/src/*.d.ts "$raiz/backend/supabase/functions/_shared/regras/"
cp dist/src/*.js dist/src/*.d.ts "$raiz/web/src/regras/"
echo "Motor de regras copiado para o backend e para o site."
