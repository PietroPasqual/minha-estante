# Estanty — app nativo

iOS e Android, mesma conta e mesmo banco do `app-react/`. Expo SDK 57, Nova
Arquitetura, TypeScript estrito, Expo Router.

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
