#!/usr/bin/env bash
# Roda DENTRO do contêiner `ferramentas` (ver ../backup-reserva.sh). Recebe o carimbo.
set -euo pipefail
C="${1:?carimbo}"
pg_dump "postgres://postgres:${PGPASSWORD}@postgres:5432/postgres" -Fc -f "/backups/reserva-$C.dump"
tar czf "/backups/reserva-arquivos-$C.tar.gz" -C /dados arquivos
