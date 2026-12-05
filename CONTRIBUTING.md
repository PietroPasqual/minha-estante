# Como trabalhar neste repositório

Este arquivo responde a "onde eu faço a mudança, como ela chega no ar e
como o GitHub fica arrumado depois". O que o app faz e como rodá-lo está
no [README](README.md); o que está parado esperando alguém, no
[PENDENTE](PENDENTE.md).

## A `main` é o que está no ar

O Cloudflare Pages publica a `main` a cada push. Por isso **ninguém
escreve direto nela**: toda mudança chega por pull request, com o CI
verde (`.github/workflows/ci.yml`: lint, formatação, tipos, testes com
cobertura, build e orçamento do bundle).

O app nativo (`app-mobile/`) tem o CI dele, `.github/workflows/mobile.yml`,
que só roda quando a mudança toca algo que o app lê (`app-mobile/`,
`supabase/`, `app-react/src/lib` e `src/store`). Ele não é publicado
junto com o site.

Onde fica cada coisa (web, mobile, banco, legado) está no
[mapa do README](README.md#mapa-do-repositório), e qual fluxo do Actions
cuida de qual pasta, no [`.github/FLUXOS.md`](.github/FLUXOS.md).

PR em **rascunho** não aluga runner. Marcar como "pronto para revisão"
dispara o CI inteiro de uma vez.

## Branches

Uma branch por assunto, criada a partir da `main` atualizada. O nome diz
quem abriu, e o prefixo é só isso — não muda regra nenhuma:

| prefixo | quem cria |
|---|---|
| `claude/…`, `ccr-…` | sessões do Claude Code |
| `codex/…`, `agent/…`, `dot/…` | outros assistentes |
| `dependabot/…` | o Dependabot (ver abaixo) |
| qualquer outro | você |

Duas regras que mantêm a lista curta:

1. **Branch mergeada é branch apagada.** O GitHub faz isso sozinho se
   estiver ligado em *Settings → General → Pull Requests →
   Automatically delete head branches*. Ligue — é o que evita que a lista
   volte a passar de cem.
2. **Trabalho que não vai entrar não fica pendurado como branch.** Ou vira
   PR, ou vira tag de arquivo (próxima seção).

## A faxina de branches

Para o que já acumulou, há um botão:
**Actions → "Faxina de branches" → Run workflow**
(`.github/workflows/faxina-branches.yml`).

1. Rode em **`simular`** (o padrão). A aba *Summary* da execução lista
   cada branch com a decisão e o motivo. Nada é apagado.
2. Conferiu? Rode em **`apagar`**.

O que ele decide, na ordem:

| situação | o que acontece |
|---|---|
| `main` | nunca é tocada |
| tem PR aberto | fica |
| mexida há menos de 7 dias (ajustável) | fica — pode ser trabalho em andamento |
| o último commit já está na `main` | apaga |
| o PR dela foi mergeado nesse mesmo commit (squash) | apaga |
| mesclar na `main` não mudaria nenhum arquivo | apaga |
| tem commits que **não** estão na `main` | vira a tag `arquivo/<nome>` e **depois** apaga |

A última linha é o que torna a faxina segura: nenhum commit se perde.
Para ver o que foi arquivado e recuperar uma branch:

```bash
git fetch origin 'refs/tags/arquivo/*:refs/tags/arquivo/*'
git tag -l 'arquivo/*'                                    # o que existe
git log --oneline main..arquivo/<nome>                    # o que ela tinha
git push origin refs/tags/arquivo/<nome>:refs/heads/<nome> # recria a branch
```

Se preferir só listar o que tem trabalho de fora, rode com
`arquivar = nao`: essas branches ficam onde estão.

## Commits

Mensagem em português, dizendo **o que mudou para quem usa** ou **o que
estava errado** — o histórico daqui é lido como diário. Exemplos reais:

- `design: filtro rápido de mídia vira Tudo / Ler / Assistir`
- `fix: grade de insígnias estourava a largura e os selecionados ficavam tortos`
- `As tabelas de backup ficavam legíveis por qualquer pessoa logada`

O prefixo (`design:`, `fix:`, `docs:`…) é opcional. O corpo explica o
porquê quando ele não é óbvio pelo diff.

## Dependabot

Toda segunda às 07:00 (horário de Brasília) ele abre PRs de dependência
do `app-react/` e das Actions. Pares que só instalam juntos (`react` com
`react-dom`, `vitest` com `@vitest/coverage-v8`, `vite` com o plugin…)
chegam agrupados — o motivo está escrito no `.github/dependabot.yml`.

Um PR do Dependabot com CI verde pode ser mergeado como qualquer outro.
Um que fica vermelho precisa de alguém olhando: não feche só para sumir
da lista, porque ele volta na semana seguinte.

## Segredos

Nada de chave, token, senha, `.env` preenchido ou dado de usuário entra
no repositório. A lista completa e o que fazer se algo escapar está no
[SECURITY.md](SECURITY.md).
