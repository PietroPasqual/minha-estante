#!/usr/bin/env bash
# Faxina de branches: decide, branch a branch, o que sai e o que fica.
#
# Chamado pelo .github/workflows/faxina-branches.yml. Dá para rodar na
# sua máquina também (precisa de `git` >= 2.38 e do `gh` logado):
#
#   MODO=simular .github/scripts/faxina-branches.sh
#
# ---------- as regras, em ordem ----------
#   1. `main` nunca é tocada.
#   2. Branch com PR ABERTO fica (inclusive as do Dependabot).
#   3. Branch mexida há menos de DIAS dias fica (pode ser trabalho em
#      andamento de uma sessão que ainda não abriu PR).
#   4. Branch cujo último commit já está na main         -> apaga.
#   5. Branch cujo PR foi mergeado NESTE MESMO commit     -> apaga
#      (cobre o "squash and merge", que não deixa ancestralidade).
#   6. Branch que, mesclada na main, não muda nenhum arquivo -> apaga
#      (o conteúdo já entrou por outro caminho).
#   7. O resto tem trabalho que NÃO está na main. Ele nunca é apagado
#      sem antes virar a tag `arquivo/<nome-da-branch>` — o commit fica
#      guardado e dá para recriar a branch a qualquer momento:
#
#        git push origin refs/tags/arquivo/<nome>:refs/heads/<nome>
#
#      Com ARQUIVAR=nao, essas branches só aparecem na lista e ficam.
#
# MODO=simular (o padrão) não apaga nem cria nada: só escreve a tabela.

set -euo pipefail

MODO="${MODO:-simular}"
ARQUIVAR="${ARQUIVAR:-sim}"
DIAS="${DIAS:-7}"
PRINCIPAL="${PRINCIPAL:-main}"
RESUMO="${GITHUB_STEP_SUMMARY:-/dev/stdout}"

case "$MODO" in simular | apagar) ;; *) echo "MODO deve ser simular ou apagar" >&2; exit 2 ;; esac
case "$ARQUIVAR" in sim | nao) ;; *) echo "ARQUIVAR deve ser sim ou nao" >&2; exit 2 ;; esac

git fetch --quiet --prune origin "+refs/heads/*:refs/remotes/origin/*"

arvore_principal=$(git rev-parse "origin/$PRINCIPAL^{tree}")
limite=$(($(date +%s) - DIAS * 86400))

# Listas de PR (podem vir prontas pelo ambiente, para testar sem rede).
if [ -z "${PRS_ABERTOS+x}" ]; then
  PRS_ABERTOS=$(gh pr list --state open --limit 500 --json headRefName --jq '.[].headRefName')
fi
if [ -z "${PRS_MERGEADOS+x}" ]; then
  PRS_MERGEADOS=$(gh pr list --state merged --limit 2000 --json headRefOid --jq '.[].headRefOid')
fi

apagar=()
arquivar=()
linhas=()

anotar() { linhas+=("| \`$1\` | $2 | $3 |"); }

while read -r nome; do
  [ "$nome" = "$PRINCIPAL" ] && continue
  [ "$nome" = "HEAD" ] && continue

  sha=$(git rev-parse "origin/$nome")
  quando=$(git log -1 --format=%ct "$sha")
  data=$(git log -1 --format=%cs "$sha")

  if grep -qxF -- "$nome" <<<"$PRS_ABERTOS"; then
    anotar "$nome" "fica" "tem PR aberto"
  elif [ "$quando" -gt "$limite" ]; then
    anotar "$nome" "fica" "mexida em $data (menos de $DIAS dias)"
  elif git merge-base --is-ancestor "$sha" "origin/$PRINCIPAL"; then
    apagar+=("$nome")
    anotar "$nome" "apaga" "já está na $PRINCIPAL"
  elif grep -qxF -- "$sha" <<<"$PRS_MERGEADOS"; then
    apagar+=("$nome")
    anotar "$nome" "apaga" "PR mergeado neste mesmo commit"
  elif [ "$(git merge-tree --write-tree "origin/$PRINCIPAL" "$sha" 2>/dev/null | head -1 || true)" = "$arvore_principal" ]; then
    apagar+=("$nome")
    anotar "$nome" "apaga" "o conteúdo já entrou na $PRINCIPAL"
  elif [ "$ARQUIVAR" = "sim" ]; then
    arquivar+=("$nome")
    so_dela=$(git rev-list --count --no-merges "origin/$PRINCIPAL..$sha")
    anotar "$nome" "arquiva" "$so_dela commit(s) fora da $PRINCIPAL, último em $data → tag \`arquivo/$nome\`"
  else
    anotar "$nome" "fica" "tem trabalho fora da $PRINCIPAL (ARQUIVAR=nao)"
  fi
done < <(git for-each-ref --format='%(refname:strip=3)' refs/remotes/origin)

{
  echo "## Faxina de branches — modo: $MODO"
  echo
  echo "Apagar: ${#apagar[@]} · Arquivar como tag e apagar: ${#arquivar[@]}"
  echo
  echo "| branch | decisão | por quê |"
  echo "|---|---|---|"
  printf '%s\n' "${linhas[@]}" | sort -t'|' -k3,3 -k2,2
} >>"$RESUMO"

[ "$MODO" = "simular" ] && exit 0

# Empurra em lotes, para não montar uma linha de comando gigante.
empurrar_em_lotes() {
  local refs=("$@") i
  for ((i = 0; i < ${#refs[@]}; i += 40)); do
    git push --quiet origin "${refs[@]:i:40}"
  done
}

if [ "${#arquivar[@]}" -gt 0 ]; then
  tags=()
  for nome in "${arquivar[@]}"; do
    git tag -f "arquivo/$nome" "origin/$nome"
    tags+=("refs/tags/arquivo/$nome:refs/tags/arquivo/$nome")
  done
  # As tags sobem ANTES de qualquer branch sumir.
  empurrar_em_lotes "${tags[@]}"
  apagar+=("${arquivar[@]}")
fi

if [ "${#apagar[@]}" -gt 0 ]; then
  refs=()
  for nome in "${apagar[@]}"; do refs+=(":refs/heads/$nome"); done
  empurrar_em_lotes "${refs[@]}"
fi

echo >>"$RESUMO"
echo "Feito: ${#apagar[@]} branch(es) removida(s)." >>"$RESUMO"
