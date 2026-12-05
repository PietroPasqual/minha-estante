# Os fluxos do GitHub Actions

Qual fluxo cuida de qual parte do repositório, quando ele roda e o que
fazer quando fica vermelho. O detalhe de cada passo está comentado no
próprio `.yml`.

> **O deploy do site não é um fluxo daqui.** O Cloudflare Pages observa a
> `main` sozinho e constrói a pasta `app-react/` (diretório raiz
> `app-react`, build `npm run build`, saída `dist`, configurados no
> painel da Cloudflare). Nenhum `.yml` desta pasta publica o site, e
> nenhum pode quebrar essa publicação. O que o CI faz é avisar, no PR,
> se o build ia quebrar.

## Por parte do repositório

| parte | pasta | fluxos |
|---|---|---|
| **Web** (o site no ar) | `app-react/` | `ci.yml`, `e2e-fila.yml`, `varredura.yml` |
| **Mobile** (app nativo, ainda não publicado) | `app-mobile/` | `mobile.yml`, `apk-de-teste.yml` |
| **Banco** (compartilhado) | `supabase/` | `publicar-funcoes.yml`; a sonda de RLS e o `deno check` dentro do `ci.yml` |
| **Repositório** | tudo | `faxina-branches.yml`; a higiene e o `actionlint` dentro do `ci.yml` |
| **Legado** | `legacy/` | nenhum — é código congelado |

## Fluxo a fluxo

| arquivo | nome na aba Actions | quando roda | o que faz |
|---|---|---|---|
| [`ci.yml`](workflows/ci.yml) | CI | PR para a `main` (fora de rascunho) e push na `main` | higiene do repositório, `actionlint`, lint, formatação, tipos, build e orçamento do bundle do site; testes em três fatias com cobertura; sonda de RLS; `deno check` das Edge Functions |
| [`e2e-fila.yml`](workflows/e2e-fila.yml) | E2E — a fila offline | PR para a `main` e push na `main` | abre o site num Chromium e prova que a fila de escrita offline sobe quando a rede volta (`docs/web/telas/e2e-fila.mjs`) |
| [`varredura.yml`](workflows/varredura.yml) | Varredura de layout | toda segunda às 06:00 UTC, ou sob pedido | percorre o site em várias larguras procurando transbordo e corte (`docs/web/telas/varredura.mjs`) |
| [`mobile.yml`](workflows/mobile.yml) | CI do app | PR e push na `main` **só** quando muda `app-mobile/`, `supabase/` ou o que o app lê de `app-react/src/lib` e `src/store`; e toda segunda | lint, tipos, testes e orçamento do app nativo, e confere se os vetores gerados a partir da web estão em dia |
| [`apk-de-teste.yml`](workflows/apk-de-teste.yml) | APK de teste | só sob pedido (Run workflow) | gera um APK Android de teste para instalar no aparelho |
| [`publicar-funcoes.yml`](workflows/publicar-funcoes.yml) | Publicar Edge Function | só sob pedido, escolhendo a função | publica uma Edge Function de `supabase/functions/` no Supabase |
| [`faxina-branches.yml`](workflows/faxina-branches.yml) | Faxina de branches | só sob pedido (`simular` ou `apagar`) | apaga branches já mergeadas e arquiva como tag `arquivo/<nome>` as que têm trabalho de fora — ver o [CONTRIBUTING](../CONTRIBUTING.md) |

## Outros arquivos desta pasta

| arquivo | o que é |
|---|---|
| [`dependabot.yml`](dependabot.yml) | PRs semanais de dependência do `app-react/` e das Actions, com os pares que só instalam juntos agrupados |
| [`scripts/higiene-do-repositorio.sh`](scripts/higiene-do-repositorio.sh) | as validações que nenhum teste enxerga (segredo commitado, `.env`, marcador de conflito…). Roda igual na sua máquina: `bash .github/scripts/higiene-do-repositorio.sh` |
| [`scripts/faxina-branches.sh`](scripts/faxina-branches.sh) | a lógica da faxina de branches |

## Se você mover uma pasta

Os fluxos apontam para caminhos fixos. Antes de mover qualquer coisa,
procure o caminho aqui dentro (`grep -rn "<caminho>" .github/`):

- `app-react/` — além dos fluxos, é o **diretório raiz do projeto no
  Cloudflare Pages**. Renomear esta pasta derruba o deploy até alguém
  trocar o campo no painel da Cloudflare.
- `app-mobile/` — `mobile.yml` e `apk-de-teste.yml`.
- `supabase/` — `ci.yml`, `mobile.yml` (gatilho `paths`) e
  `publicar-funcoes.yml`; vários testes também leem os `.sql` pelo
  caminho.
- `docs/web/telas/` — `e2e-fila.yml` e `varredura.yml`.
