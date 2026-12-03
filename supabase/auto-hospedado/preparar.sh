#!/usr/bin/env bash
# ============================================================
#  Monta a pasta de um Supabase auto-hospedado para o Estanty.
#
#      supabase/auto-hospedado/preparar.sh [pasta-de-destino]
#
#  1. baixa a instalação OFICIAL do Supabase, na versão fixada abaixo
#     (só a pasta docker/ do repositório supabase/supabase);
#  2. põe ao lado o docker-compose.estanty.yml (os ajustes medidos) e as
#     Edge Functions deste repositório;
#  3. na primeira vez, cria o .env com segredos NOVOS.
#
#  Não sobe nada e não fala com produção. Rodar de novo numa pasta que
#  já existe atualiza os arquivos e NÃO troca o .env.
#
#  Depois: ver supabase/auto-hospedado/README.md.
# ============================================================
set -euo pipefail

# A versão que foi medida (03/12/2026). Trocar é decisão: ler o
# CHANGELOG.md do oficial e refazer o teste de carga.
VERSAO="self-hosted/v0.8.6"

AQUI="$(cd "$(dirname "$0")" && pwd)"
FUNCOES="$(dirname "$AQUI")/functions"
DESTINO="${1:-supabase-estanty}"

command -v git >/dev/null || { echo "precisa do git"; exit 1; }
command -v openssl >/dev/null || { echo "precisa do openssl (gera os segredos)"; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Baixando a instalação oficial ($VERSAO)…"
git -C "$TMP" init -q
git -C "$TMP" remote add origin https://github.com/supabase/supabase
git -C "$TMP" config core.sparseCheckout true
echo "docker/" > "$TMP/.git/info/sparse-checkout"
git -C "$TMP" fetch -q --depth 1 origin "refs/tags/$VERSAO:refs/tags/$VERSAO"
git -C "$TMP" checkout -q "$VERSAO"

mkdir -p "$DESTINO"
# Copia por cima, mas nunca o .env nem os dados do banco
( cd "$TMP/docker" && tar --exclude=.env --exclude=volumes/db/data -cf - . ) | ( cd "$DESTINO" && tar -xf - )
echo "$VERSAO" > "$DESTINO/VERSAO-OFICIAL"

cp "$AQUI/docker-compose.estanty.yml" "$DESTINO/"

echo "Copiando as Edge Functions do Estanty…"
# `main` é o roteador do oficial; as do Estanty vão ao lado dele, cada
# uma na pasta com o nome pelo qual o app a chama (/functions/v1/<nome>).
for f in "$FUNCOES"/*/; do
  nome="$(basename "$f")"
  rm -rf "$DESTINO/volumes/functions/$nome"
  cp -r "$f" "$DESTINO/volumes/functions/$nome"
done
# Os testes das funções não vão para o servidor
find "$DESTINO/volumes/functions" -name '*.test.ts' -delete

if [ ! -f "$DESTINO/.env" ]; then
  echo "Primeira vez: criando o .env com segredos novos…"
  cp "$DESTINO/.env.example" "$DESTINO/.env"
  ( cd "$DESTINO" && sh utils/generate-keys.sh --update-env >/dev/null && rm -f .env.old )
  cat >> "$DESTINO/.env" <<'EOF'

############
# Estanty
############
# O compose lê os dois arquivos, nesta ordem.
COMPOSE_FILE=docker-compose.yml:docker-compose.estanty.yml

# Segredos das Edge Functions — os mesmos valores de
# "Edge Functions › Secrets" no painel do Supabase atual.
TMDB_KEY=
TRAKT_CLIENT_ID=
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=
CRON_SECRET=
EOF
  chmod 600 "$DESTINO/.env"
  echo
  echo "  O .env tem SEGREDOS NOVOS. Antes de subir, ajuste nele:"
  echo "    SUPABASE_PUBLIC_URL / API_EXTERNAL_URL / SITE_URL  (os endereços de verdade)"
  echo "    SMTP_*                                           (e-mail de cadastro e de senha)"
  echo "    os segredos das Edge Functions, no fim do arquivo"
  echo "  Na troca, todo mundo precisa entrar de novo uma vez: as sessões do"
  echo "  Supabase gerenciado não valem aqui (ver 'A troca' no README)."
else
  echo ".env já existe: mantido como está."
fi

echo
echo "Pronto em $DESTINO. Próximo passo: README.md, seção 'Subir'."
