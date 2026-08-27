#!/usr/bin/env bash
# ============================================================
#  Monta este banco do zero num Postgres qualquer.
#
#      supabase/instalacao/instalar.sh "postgres://..."
#
#  Serve para DUAS coisas:
#
#    1. conferir que o repositório sozinho monta o banco — é o que o
#       `instalacao-limpa.test.js` faz, num Postgres descartável;
#    2. montar um ambiente de desenvolvimento de verdade.
#
#  NÃO aponte para produção. O prelúdio cria stubs de `auth` e `storage`
#  que no Supabase já existem — de verdade, e melhores.
#
#  Pare no primeiro erro: uma instalação limpa que segue depois de um
#  arquivo falhar não é uma instalação limpa.
# ============================================================
set -euo pipefail

URL="${1:?uso: instalar.sh <url-do-postgres> [--sem-preludio]}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
SQL="$(dirname "$AQUI")"
PRELUDIO=1
[ "${2:-}" = "--sem-preludio" ] && PRELUDIO=0

rodar() {
  echo "  → $(basename "$1")"
  psql "$URL" -v ON_ERROR_STOP=1 -q -f "$1"
}

if [ "$PRELUDIO" = "1" ]; then
  echo "Prelúdio (o que o Supabase já traz):"
  rodar "$AQUI/00-preludio.sql"
fi

echo "Instalação:"
# Ignora comentário e linha vazia; a ordem do arquivo É a ordem.
grep -vE '^\s*(#|$)' "$AQUI/ordem.txt" | while read -r arquivo; do
  rodar "$SQL/$arquivo"
done

echo "Pronto."
