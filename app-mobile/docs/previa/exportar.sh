#!/bin/bash
# Copia o código atual do app para a prévia e exporta para a web.
# Uso: docs/previa/exportar.sh <pasta-de-rascunho>
set -euo pipefail
RASCUNHO="${1:?diga a pasta de rascunho}"
APP="$(cd "$(dirname "$0")/../.." && pwd)"
DESTINO="$RASCUNHO/app"
# As peças de mentira (app/_layout.tsx, metro.config.js, vitrine/) ficam;
# o resto do app e do src vem do repositório.
cp "$DESTINO/app/_layout.tsx" "$RASCUNHO/_layout.previa.tsx"
rm -rf "$DESTINO/src" "$DESTINO/app"
cp -a "$APP/app" "$DESTINO/app" && cp -a "$APP/src" "$DESTINO/src"
cp "$RASCUNHO/_layout.previa.tsx" "$DESTINO/app/_layout.tsx"
cd "$DESTINO" && rm -rf dist-web
EXPO_PUBLIC_SUPABASE_URL=https://previa.invalid EXPO_PUBLIC_SUPABASE_ANON_KEY=previa npx expo export --platform web --output-dir dist-web
