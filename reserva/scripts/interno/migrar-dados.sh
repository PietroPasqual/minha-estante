#!/usr/bin/env bash
# Roda DENTRO do contêiner `ferramentas` (ver ../migrar-dados.sh).
# Variáveis: ORIGEM_DB_URL, PGPASSWORD (senha do banco novo).
set -euo pipefail
DEST="${DEST:-postgres://postgres:${PGPASSWORD}@postgres:5432/postgres}"
PASTA="${PASTA:-/backups/migracao-$(date +%F-%H%M)}"
mkdir -p "$PASTA"; cd "$PASTA"

# Tabelas de produção que NÃO migram: cópias de faxina (*_backup).
FILTRO="table_schema = 'public' and table_type = 'BASE TABLE' and table_name not like '%\_backup'"
TABELAS="select table_name from information_schema.tables where $FILTRO order by 1"
CONTAGEM="select table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text::bigint from information_schema.tables where $FILTRO order by 1"
USUARIOS="select 'auth.users', count(*) from auth.users"

echo "1/5 Conferindo se o banco novo tem todas as tabelas da origem…"
psql "$ORIGEM_DB_URL" -At -c "$TABELAS" | sort > tabelas.origem
psql "$DEST"          -At -c "$TABELAS" | sort > tabelas.destino
FALTAM="$(comm -23 tabelas.origem tabelas.destino || true)"
if [ -n "$FALTAM" ]; then
  echo "ERRO: tabelas que existem no Supabase e NÃO no banco novo:" >&2
  echo "$FALTAM" >&2
  echo "O repositório (supabase/instalacao/ordem.txt) está atrás da produção. Corrija antes de migrar." >&2
  exit 1
fi

echo "2/5 Exportando usuários (auth.users, com os hashes de senha)…"
COLS="id,email,encrypted_password,email_confirmed_at,raw_user_meta_data,raw_app_meta_data,created_at,updated_at,last_sign_in_at,confirmed_at"
psql "$ORIGEM_DB_URL" -c "\\copy (select $COLS from auth.users) to stdout with csv" > users.csv

echo "3/5 Exportando dados do schema public…"
pg_dump "$ORIGEM_DB_URL" --data-only --schema=public --exclude-table='public.*_backup' \
  --no-owner --no-privileges -Fc -f public.dump

echo "4/5 Carregando no banco novo (usuários primeiro, por causa das chaves estrangeiras)…"
psql "$DEST" -v ON_ERROR_STOP=1 -c "\\copy auth.users ($COLS) from stdin with csv" < users.csv
pg_restore --data-only --disable-triggers --no-owner --exit-on-error -d "$DEST" public.dump

echo "5/5 Conferindo as contagens, tabela por tabela…"
{ psql "$ORIGEM_DB_URL" -At -c "$CONTAGEM"; psql "$ORIGEM_DB_URL" -At -c "$USUARIOS"; } | sort > contagem.origem
{ psql "$DEST"          -At -c "$CONTAGEM"; psql "$DEST"          -At -c "$USUARIOS"; } | sort > contagem.destino
if diff -u contagem.origem contagem.destino; then
  echo "OK — todas as contagens batem ($(wc -l < contagem.destino) linhas de conferência). Arquivos: $PASTA"
else
  echo "ERRO: contagens diferentes (acima). NÃO vire o tráfego." >&2
  exit 1
fi
