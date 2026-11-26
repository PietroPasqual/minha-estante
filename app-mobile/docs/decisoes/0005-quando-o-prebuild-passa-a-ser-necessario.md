# 0005 — Quando o `prebuild` e os módulos nativos passam a ser necessários

Data: 2026-09-11
Estado: aceita
Contexto do passo: Passo 3 — fundação técnica

## O estado de hoje

`app-mobile/` não tem `android/` nem `ios/` versionados. A configuração
nativa inteira mora em `app.json`, e `expo prebuild` a gera quando alguém
roda `expo run:android` ou `expo run:ios`. As duas pastas estão no
`.gitignore`.

Isso se chama fluxo gerenciado (*continuous native generation*), e enquanto
ele valer, mudar um ícone, um identificador, um SDK mínimo ou um plugin é
editar uma linha de JSON — não é mexer em Gradle e em Xcode.

## O que o encerra

Este projeto sai do fluxo gerenciado quando precisar de algo que nenhum
config plugin alcance. Três gatilhos previstos, com o passo em que cada um
aparece:

| gatilho | passo | por que ele obriga |
|---|---|---|
| **Live Activity / Dynamic Island** | 10 | É um *app extension* com alvo próprio no Xcode, código Swift e um `.entitlements`. Existem config plugins de terceiros; nenhum evita o alvo. |
| **Widget de tela inicial** | 13 (extras) | Mesmo motivo, dos dois lados. |
| **Um módulo nativo que só exista como código** | — | Nenhum previsto. Se aparecer, entra aqui com nome. |

Notificação agendada, SQLite, SecureStore, hápticas, SVG, fontes e
armazenamento cifrado **não** são gatilho: todos têm módulo Expo publicado e
config plugin. A sessão de leitura do Passo 10 funciona inteira sem
`prebuild` — só a Live Activity não.

## A decisão

Ficar no fluxo gerenciado até um gatilho da tabela chegar, e então
**comitar** `android/` e `ios/` no mesmo PR que traz a extensão — nunca
antes, e nunca só uma das duas.

O motivo de comitar em vez de continuar gerando: a partir do momento em que
existe código nativo escrito à mão, `prebuild --clean` passa a ser uma
operação que apaga trabalho. Pasta nativa versionada e `prebuild` contínuo
são estados excludentes, e o pior lugar para descobrir isso é no meio de uma
correção com a loja esperando.

## A consequência que o PR do gatilho carrega

Ele deixa de ser "adicionar a Live Activity" e passa a ser também:

1. Gerar as duas pastas uma vez, conferir que `run:ios` e `run:android`
   continuam subindo, e comitar.
2. Tirar `android/` e `ios/` do `.gitignore`.
3. Registrar no README que, dali em diante, mudança em `app.json` que afete
   o nativo **não** tem mais efeito sozinha.

Três passos pequenos, e eles precisam estar no PR — não numa conversa.
