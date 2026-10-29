#!/usr/bin/env bash
# Backup completo do Estanty para FORA do Supabase.
# Uso:  DB_URL=postgresql://... SUPABASE_URL=https://REF.supabase.co \
#       SERVICE_ROLE=... [AGE_RECIPIENT=age1...] supabase/backup/backup.sh [destino]
# Gera: papeis.sql, estrutura.sql, dados.sql (inclui auth.users), arquivos/ e
#       contagens.txt. Com AGE_RECIPIENT, empacota e criptografa tudo.
# Saia do repositório: o destino padrão é ~/backups-estanty/<data>.
set -euo pipefail
: "${DB_URL:?defina DB_URL}"
DEST="${1:-$HOME/backups-estanty/$(date +%F)}"
mkdir -p "$DEST"; cd "$DEST"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

npx supabase db dump --db-url "$DB_URL" -f papeis.sql --role-only
npx supabase db dump --db-url "$DB_URL" -f estrutura.sql
npx supabase db dump --db-url "$DB_URL" -f dados.sql --data-only --use-copy
# auth.users precisa estar no dump; se o dump só trouxe `public`, gera à parte.
if ! grep -q "^COPY auth.users" dados.sql; then
  npx supabase db dump --db-url "$DB_URL" -f dados-auth.sql --data-only --use-copy --schema auth
fi

# Contagens de produção, para comparar depois da restauração.
psql "$DB_URL" -At -F ' ' -c "select table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text::bigint from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1" > contagens.txt
psql "$DB_URL" -At -c "select 'auth.users', count(*) from auth.users" >> contagens.txt

if [[ -n "${SUPABASE_URL:-}" && -n "${SERVICE_ROLE:-}" ]]; then
  (cd "$AQUI/../../app-react" && DESTINO="$DEST/arquivos" node "$AQUI/baixar-storage.mjs")
else
  echo "AVISO: sem SUPABASE_URL/SERVICE_ROLE — arquivos do Storage NÃO foram salvos." >&2
fi

test -s estrutura.sql && test -s dados.sql || { echo "ERRO: dump vazio" >&2; exit 1; }
grep -c "^COPY public\." dados.sql | sed 's/^/tabelas public no dump: /'

if [[ -n "${AGE_RECIPIENT:-}" ]]; then
  cd "$(dirname "$DEST")"
  tar czf - "$(basename "$DEST")" | age -r "$AGE_RECIPIENT" > "$(basename "$DEST").tar.gz.age"
  echo "Criptografado: $(dirname "$DEST")/$(basename "$DEST").tar.gz.age (apague a pasta em claro depois de copiar)"
else
  echo "AVISO: sem AGE_RECIPIENT — o backup tem e-mails de usuários e está EM CLARO." >&2
fi
echo "Pronto: $DEST"
