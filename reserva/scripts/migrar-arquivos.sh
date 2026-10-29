#!/usr/bin/env bash
# Baixa os baldes do Supabase (avatars, capas, posts) e põe no volume da reserva.
#
#   SUPABASE_URL=https://REF.supabase.co SERVICE_ROLE=eyJ... reserva/scripts/migrar-arquivos.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${SUPABASE_URL:?defina SUPABASE_URL}"; : "${SERVICE_ROLE:?defina SERVICE_ROLE (chave service_role do Supabase)}"
DESTINO="$PWD/.backups/arquivos"
mkdir -p "$DESTINO"
( cd ../app-react && [ -d node_modules/@supabase ] || npm ci --ignore-scripts --no-audit --no-fund )
( cd ../app-react && DESTINO="$DESTINO" node ../supabase/backup/baixar-storage.mjs )
docker compose run --rm ferramentas /repo/reserva/scripts/interno/copiar-arquivos.sh
