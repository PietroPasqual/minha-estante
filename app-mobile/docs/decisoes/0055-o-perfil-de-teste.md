# 0055 — O perfil de teste, para validar no aparelho

Data: 2026-10-06
Situação: aceita
Contexto do passo: pedido do dono, em 06/10, de uma versão testável para
validar no aparelho (regra 11)

## O que havia

- **Os perfis internos** (`local` e `preview`) são _development client_:
  o app instalado procura o Metro num computador para carregar o
  JavaScript. Não servem para o dono validar sozinho.
- **O perfil `producao`** vai para a loja.
- **O projeto não está ligado a uma conta EAS:** o `app.json` não tem
  `projectId`.

## A decisão: o perfil `teste`

```json
"teste": { "distribution": "internal", "channel": "teste",
           "android": { "buildType": "apk" } }
```

- **Um APK que roda sozinho**, com o JavaScript embutido, para instalar
  direto no Android, sem loja.
- **Não é development client.** O `expo-dev-client` só entra nos builds
  de depuração.
- **Tem canal próprio**, como os outros. O `empacotamento.test.ts` fixa as
  três coisas.

**A configuração do Supabase** (`EXPO_PUBLIC_SUPABASE_URL` e
`EXPO_PUBLIC_SUPABASE_ANON_KEY`) entra **na hora do build**, como variável
de ambiente.

**Ela não é segredo**, e a regra 2 continua cumprida:

- a chave `publishable` é feita para ir ao cliente;
- ela já viaja no bundle que o site publica;
- ela já está no repositório (`legacy/app-atual/app.js`);
- quem protege os dados é a RLS (regra 6).

A `service_role` nunca passa por aqui (regra 1). Em 06/10, a consulta ao
Supabase (só leitura) confirmou que essa chave é a atual e está ativa.

**O build de teste fala com o Supabase de produção**, que é o único. O
roteiro (`docs/ROTEIRO-DE-VALIDACAO.md`) pede uma conta criada só para a
validação.

## Como gerar

**O caminho escolhido: o GitHub Actions** (`.github/workflows/apk-de-teste.yml`).
O dono estava só com o celular, e a máquina do GitHub já traz o Android
SDK.

- O APK sai do `expo prebuild` e do `gradlew assembleRelease`, com o Java
  17, só para as duas arquiteturas de celular (64 e 32 bits).
- É **assinado com a chave de depuração:** instala direto, sem loja.
- A URL e a chave vêm dos segredos que o `ci.yml` já usa
  (`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`), se estiverem
  cadastrados. **O primeiro run mostrou que não estão**; por isso o build
  cai nos valores públicos acima, que são os mesmos.
- O APK fica nos **artefatos do run**, por 14 dias. O repositório é
  privado: só quem tem acesso baixa.
- **Roda só quando o arquivo do workflow muda**, e só no branch de
  trabalho do app. Um build leva uns 31 minutos de runner (medido no primeiro APK, em 06/10; a estimativa era 20), e o repositório
  privado gasta a cota do Actions. Para um APK novo, muda-se a linha
  "pedido" do arquivo.

Os outros três caminhos continuam valendo:

1. **Daqui, numa sessão do Claude:** falta um domínio na rede do ambiente.
   O Android SDK, o NDK e as bibliotecas Android do Google vêm de
   `dl.google.com`, que a política de rede bloqueia (403). O Gradle, o
   Maven Central e o portal de plugins estão abertos. Com `dl.google.com`
   liberado, o APK sai de `expo prebuild` e `gradlew assembleRelease`,
   assinado com a chave de depuração.
2. **Pela conta Expo do dono**, no computador dele: `npx eas-cli login`,
   `npx eas-cli init` (liga o projeto) e
   `npx eas-cli build -p android --profile teste`. As duas variáveis do
   Supabase vão nas variáveis de ambiente do projeto, no expo.dev. A Expo
   devolve um link para instalar.
3. **Com o Android Studio**, no computador dele:
   `npx expo run:android --variant release`.

**O iPhone não sai de nenhum desses caminhos sem a conta de desenvolvedor
Apple.** Ela já é a primeira pendência do dono.

## De passagem: o tema no Android

O `expo prebuild` avisa: "userInterfaceStyle: Install expo-system-ui in
your project to enable this feature". Sem o `expo-system-ui`, o Android
pode ignorar o `userInterfaceStyle: automatic`. O tema "do sistema"
(ADR 0045) talvez não acompanhe, ou haja um clarão branco na abertura.

Instalar seria **dependência nova** (regra 10), decisão do dono. O roteiro
pede para conferir isso no aparelho primeiro.

**Atualização (05/12, ADR 0071):** o dono decidiu instalar. O tema já
seguia sem o pacote; o que faltava era a cor da janela nativa.

## Riscos

- **O APK de teste assinado com a chave de depuração não atualiza um app
  da loja**, e vice-versa. Para trocar, é desinstalar e instalar.
- **Os dados da validação são reais.** Uma conta de teste evita misturar
  com a estante de uso.
