# 0026 — O app tem CI

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 15 do prompt mestre

## Antes

O `npm run conferir` só rodava na máquina de quem lembrava de rodar, e a
regra dos vetores (ADR 0007) só valia enquanto alguém regenerava à mão
depois de mudar a web. O ci.yml cuida apenas do `app-react/`.

## O fluxo

`.github/workflows/mobile.yml`, nas convenções do ci.yml: PR pronto para
revisão, push na main, `workflow_dispatch`, PR em rascunho não aluga
runner, `permissions: contents: read`, Node do `.nvmrc`. Mais uma ronda
semanal (segunda, 07:23 em São Paulo).

| Passo | O que reprova |
|---|---|
| `npm audit --omit=dev --audit-level=high` | aviso `high` numa dependência de produção |
| `npm run lint` | erro, ou mais de 5 avisos (catraca) |
| `npm run format:check` | arquivo fora do Prettier, `scripts/` incluído |
| `npm run typecheck` | `tsc` |
| `npm run test:cobertura` | teste vermelho, ou cobertura abaixo do piso |
| `npm run sdk` | módulo do Expo fora da versão que o SDK instalado pede |
| `expo export` + `npm run orcamento` | export acima do teto de tamanho |
| job `vetores` | vetor regenerado com conteúdo diferente do gravado |

Os `paths` restringem o fluxo ao que pode quebrar o app: `app-mobile/`,
`supabase/` (o oráculo de colunas, ADR 0009), `app-react/src/lib` e
`src/store` (as fontes dos vetores) e o próprio arquivo. O recorte da web
foi medido com o metafile do esbuild: os pacotes dos 11 geradores puxam 22
arquivos de `src/lib` e o `src/store/sessaoLeituraSlice.js`, e nenhum
pacote do npm.

Medido numa cópia limpa (worktree novo, sem os pacotes em `/tmp`):
`verificar` passou em ~2 min com o cache do npm quente (`npm ci` 44 s,
testes 18 s, export 35 s); `vetores` em ~20 s (`npm ci` da web 14 s,
geradores 6 s). Cada portão novo foi provado com controle negativo: 5
avisos contra `--max-warnings 4` reprova; tirar o `progressos.test.ts`
derruba o piso do núcleo; uma versão `56.0.0` falsa num `expo-clipboard`
instalado faz o `sdk` sair com 1; trocar "Ação" por "Acao" no
`generos.js` da web faz a deriva acusar só o `generos.json`. Nove mutações
nos dois scripts foram todas pegas pelos testes.

## Decisões

### O lockfile do `npm audit fix`

Medido antes: 15 avisos, 1 `high` (brace-expansion, três GHSA), vindo do
ferramental de build que o pacote `expo` traz como dependência de
produção. O `npm audit fix --omit=dev` resolveu sem sair do SDK 57, com
patches irmãos: `expo` 57.0.22 → 57.0.26, `expo-router` 57.0.21 → 57.0.24,
`expo-modules-core` 57.0.18 → 57.0.20, `@expo/cli` 57.0.24 → 57.0.27,
`babel-preset-expo` 57.0.11 → 57.0.13, e oito patches do mesmo tipo
(`expo-linking`, `expo-glass-effect`, `expo-modules-jsi`, `expo-asset`,
`@expo/ui`, `@expo/metro-runtime`, `@expo/router-server`, `source-map-js`).
O `package.json` não mudou para isso: todos cabem nas faixas `~57.0.x`.
Provado com a suíte, o export dos dois bundles e o `sdk` verdes; o bundle
encolheu 1 KiB no iOS e 3 KiB no Android. Sobram 14 `moderate`, abaixo
do nível da trava, pelo mesmo raciocínio do ci.yml.

Atenção: `npm audit fix --omit=dev` REMOVE as dependências de
desenvolvimento do `node_modules` (o lockfile fica completo). Depois dele,
`npm ci`.

### `eslint-config-expo` 10.0.0 → ~57.0.2

O `expo install --check` acusou: o SDK 57 pede ~57.0.2, e o projeto
estava no 10.0.0 desde o Passo 3. A versão nova traz o
`eslint-plugin-react-hooks` 7, cuja regra `set-state-in-effect` acusou
cinco efeitos (quatro com `setState` síncrono num caminho de borda, um
falso positivo depois de `await`). Fica como **aviso**, a mesma decisão
da web, e o `--max-warnings 5` do script `lint` é a catraca: a dívida não
cresce. Consertar é derivar o estado em cinco telas, tarefa própria.

### Pisos de cobertura

Medido: `src/nucleo` (o porte das regras da web) 98,92% linhas / 97,59%
comandos / 87,06% ramos / 98,31% funções; o resto de `src` 68,32 / 68,62 /
73,21 / 61,02. Os pisos ficam logo abaixo: núcleo 98/97/86/98, global
67/67/72/60. O núcleo tem o piso alto de propósito: é código puro,
verificado contra vetores, e uma função nova sem teste ali é o defeito
que o resto da arquitetura existe para impedir. O `conferir` passou a
rodar com cobertura, para o portão local ser o mesmo do CI.

### O teto de tamanho cobra bundle + assets, cru, por plataforma

A régua da web (gzip da entrada) não serve aqui. O pacote viaja uma vez,
dentro da loja, e quem comprime é a loja; e não existe "pedaço adiado"
que só desce para quem abre uma tela, porque tudo vai no binário. O número
que custa é o que ocupa o aparelho: o `.hbc` mais os assets.

Os assets entram no teto por causa de um defeito que esta medição achou:
o `_layout.tsx` importava as fontes do índice do `@expo-google-fonts/archivo`,
que faz `require` dos 18 pesos, e o Metro empacota todo `.ttf` requerido.
Iam 19 fontes no binário para 5 desenhadas. Corrigido com um caminho por
peso: −14 arquivos, −1.795.180 bytes (1.753 KiB) em cada plataforma, e o
bundle encolheu 8 KiB junto. Uma trava só sobre o `.hbc` não teria visto.

Teto: iOS 4.590.000, Android 5.860.000 bytes, uns 100 KiB acima do
medido. Cabe tela; não cabe dependência nativa média (o Passo 10 custou
~148 KiB), que já pede justificativa pela regra 10. Subir o teto é uma
linha no `orcamento.json` com o motivo medido ao lado.

### Versões do SDK conferidas offline

`EXPO_OFFLINE=1 expo install --check` compara com o
`bundledNativeModules.json` do `expo` instalado, que o lockfile fixa. A
consulta online usaria a API da Expo, que muda de resposta sem o
repositório mudar — o CI ficaria vermelho num PR que não tocou em nada.

### A deriva dos vetores

`scripts/vetores.js` roda o comando do cabeçalho de cada gerador e compara
o conteúdo dos `.json`, ignorando `gerado_em`. Quando só o carimbo mudou,
o arquivo volta ao texto anterior. Reprova se algum vetor mudou, sumiu ou
apareceu, e deixa os regenerados na cópia para o diff. O `geradores.test.ts`
passou a usar o mesmo leitor de cabeçalho, para os dois não divergirem.

Isto liga a web ao app de propósito: um PR da web que muda uma regra
portada fica vermelho até alguém regenerar o vetor e portar a mudança.
Não é check obrigatório (ver abaixo), então avisa sem travar o merge.

### Sem Dependabot no app-mobile

Os pacotes do Expo andam juntos, na versão que o SDK fixa. Um PR do
Dependabot subindo um `expo-*` sozinho reprovaria no passo `sdk`, e
agrupá-los todos é o `npx expo install --fix`, que o Dependabot não roda.
A ronda semanal cobre o que o Dependabot daria de útil aqui: um aviso de
segurança novo deixa o fluxo vermelho sem ninguém ter mexido no app.

## O que ficou de fora, e é do dono

- **Build nativo** (EAS Build, ou um runner macOS para o iOS): precisa de
  conta da Expo, credenciais de assinatura e decisão de custo.
- **E2E no aparelho** (Maestro): depende do build nativo.
- **Check obrigatório**: tornar `Testes, lint e tamanho` e `Deriva dos
  vetores` obrigatórios na proteção da main. Atenção ao combinar com os
  `paths`: um check obrigatório que não roda num PR fica "esperando" para
  sempre. O jeito comum é um job que sempre roda e decide por dentro.

## Achados que não couberam neste passo

- O `react-native-reanimated` está no `package.json` desde o Passo 3 e
  nada o importa; o `expo-router` o declara como opcional. Ele traz o
  `react-native-worklets` como peer instalado automaticamente, hoje na
  0.10.4, enquanto o SDK pede a 0.10.1 — o `sdk` não vê porque o
  worklets não é dependência direta. Remover os dois muda o build nativo
  (e o `babel.config.js`), então vai como recomendação.
- No Android, o export leva os 944 KiB do Material Symbols, que o
  `expo-router` traz pelo `expo-symbols`. Não há como tirar do lado do
  app sem remendar o router.
