#!/usr/bin/env bash
# Copia os DADOS do Supabase para a reserva e confere linha por linha.
# Só LÊ da origem. Rode depois de instalar-banco.sh, com o banco novo vazio.
#
#   ORIGEM_DB_URL='postgresql://postgres:SENHA@db.REF.supabase.co:5432/postgres' \
#     reserva/scripts/migrar-dados.sh
#
# Em rede só-IPv4 use o pooler em modo sessão (Painel → Connect).
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ORIGEM_DB_URL:?defina ORIGEM_DB_URL (string de conexão do Supabase)}"
mkdir -p .backups
docker compose run --rm -e ORIGEM_DB_URL ferramentas /repo/reserva/scripts/interno/migrar-dados.sh
