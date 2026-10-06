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
de ambiente, e não no Git (regra 2). A chave anônima é pública por desenho,
mas fica fora do repositório como as outras configurações.

**O build de teste fala com o Supabase de produção**, que é o único. O
roteiro (`docs/ROTEIRO-DE-VALIDACAO.md`) pede uma conta criada só para a
validação.

## Como gerar

Três caminhos, e nenhum depende de decisão de produto:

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

## Riscos

- **O APK de teste assinado com a chave de depuração não atualiza um app
  da loja**, e vice-versa. Para trocar, é desinstalar e instalar.
- **Os dados da validação são reais.** Uma conta de teste evita misturar
  com a estante de uso.
