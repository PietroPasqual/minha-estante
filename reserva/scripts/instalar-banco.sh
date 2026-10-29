#!/usr/bin/env bash
# Sobe o Postgres da reserva e monta o banco do zero com o PRÓPRIO
# repositório (supabase/instalacao/instalar.sh) + a camada de compatibilidade.
#   reserva/scripts/instalar-banco.sh
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Falta o .env — rode: node scripts/gerar-chaves.mjs" >&2; exit 1; }
mkdir -p .backups
docker compose up -d postgres
echo "Esperando o Postgres…"
for _ in $(seq 1 60); do
  [ "$(docker compose ps postgres --format '{{.Health}}')" = "healthy" ] && break
  sleep 2
done
docker compose run --rm ferramentas /repo/reserva/scripts/interno/instalar-banco.sh
