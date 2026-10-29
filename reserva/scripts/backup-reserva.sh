#!/usr/bin/env bash
# Backup da PRÓPRIA reserva (banco + arquivos). Rode por cron no servidor.
# Com AGE_RECIPIENT (chave pública do `age`) o resultado sai criptografado.
#   AGE_RECIPIENT=age1... reserva/scripts/backup-reserva.sh
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .backups
CARIMBO="$(date +%F-%H%M)"
docker compose run --rm ferramentas /repo/reserva/scripts/interno/backup-reserva.sh "$CARIMBO"
if [ -n "${AGE_RECIPIENT:-}" ]; then
  for f in .backups/reserva-$CARIMBO.dump .backups/reserva-arquivos-$CARIMBO.tar.gz; do
    age -r "$AGE_RECIPIENT" -o "$f.age" "$f" && rm -f "$f"
  done
  echo "Criptografado em .backups/ (*.age)"
else
  echo "AVISO: sem AGE_RECIPIENT — backup EM CLARO (tem e-mails e hashes de senha)." >&2
fi
# mantém os 14 mais recentes de cada tipo
ls -1t .backups/reserva-2* 2>/dev/null | tail -n +15 | xargs -r rm -f
ls -1t .backups/reserva-arquivos-* 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "Pronto: reserva/.backups/"
