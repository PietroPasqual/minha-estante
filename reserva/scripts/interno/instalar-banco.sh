#!/usr/bin/env bash
# Roda DENTRO do contêiner `ferramentas` (ver ../instalar-banco.sh).
set -euo pipefail
URL="postgres://postgres:${PGPASSWORD}@postgres:5432/postgres"
/repo/supabase/instalacao/instalar.sh "$URL"
psql "$URL" -v ON_ERROR_STOP=1 -q -v authenticator_senha="$AUTHENTICATOR_SENHA" -f /repo/reserva/sql/10-compat.sql
psql "$URL" -v ON_ERROR_STOP=1 -q -f /repo/reserva/sql/20-realtime.sql
echo "Banco montado."
