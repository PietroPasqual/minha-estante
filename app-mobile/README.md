# Estanty — app nativo

> 📱 **Mobile — iOS e Android, ainda não publicado.** Nada aqui entra no
> deploy do site: o Cloudflare só constrói o [`../app-react/`](../app-react/README.md).
> O CI desta pasta é o `.github/workflows/mobile.yml` (ver
> [`../.github/FLUXOS.md`](../.github/FLUXOS.md)), e os documentos do app
> ficam em [`docs/`](docs/) aqui dentro.

iOS e Android, mesma conta e mesmo banco do `app-react/`. Expo SDK 57, Nova
Arquitetura, TypeScript estrito, Expo Router.

## Onde este app está (26/11/2026)

**Ainda não foi publicado em loja nenhuma.** Ele foi construído numa
branch própria entre 11/09 e 08/10/2026 e entrou na `main` em 26/11/2026
**só como esta pasta**, separada do site: nada aqui é importado pelo
`app-react/`, e o deploy do site não muda com ela.

O que veio junto, por ser do app e não do site:

- `supabase/push-nativo.sql` — a tabela dos tokens de push nativo. Está
  no repositório e na `ordem.txt` da instalação, mas **não foi rodada em
  produção** (conferido em 26/11/2026: a tabela não existe lá).
- `.github/workflows/mobile.yml` — o CI do app (lint, tipos, testes,
  orçamento), que só roda quando muda algo que o app lê.
- `.github/workflows/apk-de-teste.yml` — gera um APK de teste **sob
  pedido** (Actions → Run workflow). Precisa dos segredos
  `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` cadastrados no GitHub.

O que a branch também mexia **no site** e ficou de fora, para esta pasta
não mudar nada do que está no ar: as páginas públicas que as lojas exigem
(`privacidade.html`, `termos.html`, `suporte.html`, `excluir-conta.html`),
os arquivos de vínculo de app (`assetlinks.json`,
`apple-app-site-association`), ajustes no `_headers`, em telas de conta e
grupo, na `apagar-conta` e na sonda de RLS. Tudo isso continua guardado
na tag `arquivo/ccr-d8d2df78-10bwtl` — vai precisar voltar antes de
publicar nas lojas:

```bash
git fetch origin 'refs/tags/arquivo/*:refs/tags/arquivo/*'
git diff main...arquivo/ccr-d8d2df78-10bwtl -- app-react supabase
```

Conferido ao entrar: `npm run lint`, `tsc` e os 3.588 testes verdes. Um
deles (o contrato de colunas com o SQL) acusou `grupos.obra_nome`, que a
web ganhou depois que esta branch parou, e o `src/dados/esquema.ts` foi
atualizado.

Para retomar o trabalho, comece por `docs/CONTINUAR-AQUI.md`.

## Rodar

```
nvm use                 # Node 22, do .nvmrc
npm ci
cp .env.example .env    # e preencha as duas variáveis
npm start               # development build, não Expo Go
```

O primeiro `npm run android` ou `npm run ios` gera as pastas nativas pelo
`prebuild`. Elas não são versionadas — ver
`docs/decisoes/0005-quando-o-prebuild-passa-a-ser-necessario.md`.

Sem as variáveis o app abre numa tela que **nomeia cada uma que falta**, em
vez de falhar em branco.

## Conferir

```
npm run conferir        # lint, formatação, tipo e testes, nesta ordem
```

O `npm run conferir` é o mesmo portão que o CI roda. Ele não substitui
rodar em aparelho: simulador e emulador são a única prova de que a tela
aparece.

## Onde as coisas ficam

| pasta | o que mora ali |
|---|---|
| `app/` | rotas do Expo Router |
| `src/design/` | tokens e tema |
| `src/componentes/` | o que é compartilhado entre recursos |
| `src/recursos/` | um diretório por domínio: pilha, estante, ler, descobrir |
| `src/dados/` | Supabase e SQLite |
| `src/sync/` | fila offline |
| `src/nucleo/` | lógica pura portada do `app-react/src/lib/` |
| `src/seguranca/` | logger com redação, armazenamento cifrado |
| `src/testes/` | suíte e preparação |
| `e2e/` | fluxos do Maestro |

## Regras que o código segue

Sem comentário no código — a justificativa de cada decisão está em
`docs/decisoes/`. Nada de `service_role`, nada de segredo no Git, e nenhum
token, e-mail ou conteúdo de mensagem em log: o `src/seguranca/logger.ts`
redige antes de escrever, e há teste que prova.
