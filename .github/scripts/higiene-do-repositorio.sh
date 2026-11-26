#!/usr/bin/env bash
# Validações do repositório que nenhum teste do app enxerga.
#
# ---------- por que um script, e não seis passos no YAML ----------
# Roda igual no CI e na máquina de quem quiser conferir antes do push:
#
#   bash .github/scripts/higiene-do-repositorio.sh
#
# Só usa `git`, `grep`, `awk` e `sort`: nada para instalar, nada para
# baixar. Ele lê o que está VERSIONADO (o índice do git), e não a pasta —
# um `node_modules/` local não é problema de ninguém; um `node_modules/`
# commitado é.
#
# Cada verificação imprime `::error` (a aba de Actions mostra em
# vermelho no topo do run) e o script só sai com 1 no fim, depois de
# rodar TODAS: um PR com dois problemas deve ver os dois de uma vez, e
# não um por push.

set -uo pipefail

cd "$(git rev-parse --show-toplevel)"

falhas=0
falhar() {
  echo "::error title=$1::$2"
  falhas=$((falhas + 1))
}
ok() { echo "  ok  $1"; }

# ---------- 1. marcador de conflito esquecido ----------
# O merge resolvido pela metade compila em JSON nenhum, mas num `.md` ou
# num `.sql` passa calado até alguém rodar o arquivo. `-I` pula binário.
marcadores=$(git grep -nIE '^(<<<<<<<|>>>>>>>)( |$)|^=======$' -- . || true)
if [ -n "$marcadores" ]; then
  falhar "Marcador de conflito" "sobrou marcador de merge em arquivo versionado:"
  echo "$marcadores"
else
  ok "nenhum marcador de conflito"
fi

# ---------- 2. segredo com cara de segredo ----------
# Lista CURTA e de propósito: só formatos que não aparecem por acaso.
# Um JWT de exemplo num teste, por exemplo, NÃO entra — a chave `anon`
# do Supabase é um JWT público e viaja dentro do bundle. O que entra é
# o que dá acesso de verdade: chave privada, a `sb_secret_` (a
# service_role nova do Supabase), token do GitHub, chave da AWS e chave
# de produção do Stripe.
padrao_segredo='-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{20,}'
segredos=$(git grep -nIE -e "$padrao_segredo" -- . ':!.github/scripts/higiene-do-repositorio.sh' || true)

# A `service_role` ANTIGA do Supabase não tem prefixo: é um JWT, igual
# na forma à chave `anon`, que é pública. O que separa as duas é a
# reivindicação `role` dentro do JWT — então cada JWT versionado é
# decodificado e só o que diz `"role":"service_role"` acusa. É ela que
# passa por cima da RLS; a `anon` pode continuar aparecendo à vontade.
while IFS=: read -r arquivo linha token; do
  [ -n "$token" ] || continue
  carga=$(printf %s "$token" | cut -d. -f2 | tr '_-' '/+')
  while [ $((${#carga} % 4)) -ne 0 ]; do carga="$carga="; done
  if printf %s "$carga" | base64 -d 2>/dev/null | grep -qE '"role"[[:space:]]*:[[:space:]]*"service_role"'; then
    segredos+=$'\n'"$arquivo:$linha (JWT com role service_role)"
  fi
done < <(git grep -noIE 'eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*' -- . || true)
segredos=$(printf '%s\n' "$segredos" | sed '/^$/d')
if [ -n "$segredos" ]; then
  # Só o arquivo e a linha: imprimir o valor no log do CI seria vazar
  # de novo, agora num lugar que fica guardado.
  falhar "Possível segredo versionado" "revogue a credencial ANTES de apagar o arquivo — o histórico do git continua com ela:"
  echo "$segredos" | cut -d: -f1,2
else
  ok "nenhum segredo com formato conhecido"
fi

# ---------- 3. o que o .gitignore deveria ter barrado ----------
# `git add -f` passa por cima do .gitignore, e o `.env` é o caso que
# importa: ele carrega a chave de verdade. Os `.env.example` ficam.
proibidos=$(
  git ls-files | grep -E '(^|/)\.env(\.[^/]*)?$' | grep -vE '\.example$'
  git ls-files | grep -E '(^|/)(node_modules|dist|coverage|\.vitest-reports)/' | head -20
)
if [ -n "$proibidos" ]; then
  falhar "Arquivo que não devia estar versionado" "remova com 'git rm --cached' (o .gitignore já cobre):"
  echo "$proibidos"
else
  ok "nenhum .env, node_modules, dist ou coverage versionado"
fi

# ---------- 4. arquivo grande ----------
# O maior arquivo versionado hoje é um package-lock de ~800 kB. Um
# arquivo de vários MB num repositório de código é quase sempre engano
# (um vídeo de tela, um dump do banco, um build) — e uma vez no
# histórico, ele pesa em todo clone para sempre.
limite_kb=3072
grandes=$(git ls-files -z | xargs -0 -r stat -c '%s %n' 2>/dev/null \
  | awk -v lim=$((limite_kb * 1024)) '$1 > lim { printf "%.1f MB  %s\n", $1/1048576, substr($0, index($0, " ") + 1) }')
if [ -n "$grandes" ]; then
  falhar "Arquivo grande" "acima de ${limite_kb} kB — se for de propósito, suba o limite neste script com o motivo no commit:"
  echo "$grandes"
else
  ok "nenhum arquivo acima de ${limite_kb} kB"
fi

# ---------- 5. nomes que colidem sem diferença de caixa ----------
# `Card.jsx` e `card.jsx` convivem no Linux do CI e no Linux do runner,
# e viram UM arquivo só no Windows e no macOS: o clone de lá sai com
# alteração fantasma que ninguém fez.
colisoes=$(git ls-files | sort -f | uniq -di || true)
if [ -n "$colisoes" ]; then
  falhar "Nomes que só diferem na caixa" "quebram o clone no Windows e no macOS:"
  echo "$colisoes"
else
  ok "nenhum nome colidindo por maiúscula/minúscula"
fi

# ---------- 6. toda Edge Function aparece no botão de publicar ----------
# A `buscar-trakt` existiu no repositório sem existir no menu do
# `publicar-funcoes.yml` — e uma função que não está no menu só se
# publica pelo CLI, que é exatamente o caminho que aquele fluxo existe
# para evitar. Cada pasta com `index.ts` é uma função publicável.
fluxo=.github/workflows/publicar-funcoes.yml
if [ -f "$fluxo" ]; then
  faltando=""
  for indice in supabase/functions/*/index.ts; do
    [ -e "$indice" ] || continue
    nome=$(basename "$(dirname "$indice")")
    grep -qE "^[[:space:]]*-[[:space:]]*${nome}[[:space:]]*$" "$fluxo" || faltando="$faltando $nome"
  done
  if [ -n "$faltando" ]; then
    falhar "Função fora do botão de publicar" "acrescente em 'options' no $fluxo:$faltando"
  else
    ok "toda Edge Function está no menu de publicação"
  fi
fi

echo
if [ "$falhas" -gt 0 ]; then
  echo "$falhas verificação(ões) falharam."
  exit 1
fi
echo "Tudo certo."
