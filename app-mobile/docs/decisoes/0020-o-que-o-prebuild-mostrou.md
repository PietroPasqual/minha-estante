# 0020 — O que o prebuild mostrou

Data: 2026-09-15
Situação: aceita

## Contexto

O ADR 0005 diz que `expo prebuild` só passa a ser **necessário** quando
chegarem Live Activity e widgets. Isso continua valendo para o fluxo de
trabalho — mas rodá-lo como **leitura** é outra coisa, e devia ter sido feito
antes: ele gera o `AndroidManifest.xml` e o `Info.plist` de verdade, e ali
está o que o app vai pedir à pessoa e à revisão da loja. `expo export` não
mostra nada disso.

Rodei, li, corrigi, e apaguei os diretórios (os dois estão no `.gitignore`).

## Três defeitos que só o manifesto mostrou

### 1. Quatro permissões do Android que o app não usa

Sem configuração, o manifesto gerado pedia cinco:

| permissão | usada? |
| --- | --- |
| `INTERNET` | sim |
| `VIBRATE` | sim — `expo-haptics` |
| `READ_EXTERNAL_STORAGE` | **não** |
| `WRITE_EXTERNAL_STORAGE` | **não** |
| `SYSTEM_ALERT_WINDOW` | **não** |

As três últimas são padrão do React Native (a de janela é o menu de
desenvolvimento). Nenhuma é usada: o app não lê galeria, não escreve
arquivo, não desenha sobre nada.

`SYSTEM_ALERT_WINDOW` é "desenhar sobre outros apps". Ela aparece na
listagem da Play Store e é exatamente o tipo de coisa que faz alguém
desinstalar antes de abrir — para um app de estante, é indefensável.

`android.blockedPermissions` resolve: as três passam a sair com
`tools:node="remove"`, e o mesclador de manifesto as retira no build.
Conferido relendo o manifesto gerado depois da mudança.

### 2. Uma frase de Face ID para uma capacidade que não existe

O `expo-secure-store` escreve `NSFaceIDUsageDescription` por padrão, com o
texto genérico *"Allow $(PRODUCT_NAME) to access your Face ID biometric
data."*

O app nunca passa `requireAuthentication` — a sessão mora no keystore
(ADR 0006) sem prompt biométrico. A frase descreveria algo que não acontece,
e a revisão da Apple lê essas frases. `faceIDPermission: false` no plugin
tira a chave; conferido no `Info.plist` gerado depois.

### 3. `edgeToEdgeEnabled` é chave morta

O prebuild avisa: o Android 16 torna edge-to-edge obrigatório e a chave não é
mais aceita. Uma chave morta no `app.json` é pior que nenhuma — parece
configuração.

## Duas coisas que eu li errado antes de ler certo

Registradas porque o erro é de método, e é o mesmo que já me pegou três
vezes nesta sessão.

**ATS.** Meu primeiro teste procurou a *string* `NSAllowsArbitraryLoads` no
`Info.plist` e concluiu "ATS desativado". A chave está lá com valor
`<false/>` — ATS está **ligado**, e só `NSAllowsLocalNetworking` é `true`,
que é o servidor de desenvolvimento. Procurar o nome de uma chave não é ler
o valor dela.

**`userInterfaceStyle`.** O prebuild avisa que ele precisa de
`expo-system-ui`, e eu quase removi a chave achando que era no-op. Não é: no
iOS o `UIUserInterfaceStyle: Automatic` foi escrito corretamente, e no
Android o tema gerado já é `Theme.AppCompat.DayNight.NoActionBar`. O aviso é
sobre um terceiro mecanismo (a cor de fundo da view raiz), não sobre o
seguimento do tema. A chave fica, e `expo-system-ui` não entra — dependência
nova precisa de justificativa (regra 10), e a que eu tinha era imaginária.

## O que os testes passam a garantir

`src/testes/empacotamento.test.ts` lê o `app.json`, o `eas.json` e os PNGs:

- **o ícone do iOS é RGB sem alfa** (a App Store recusa com alfa) e **o
  primeiro plano do adaptativo é RGBA com alfa** (sem transparência, a
  máscara desenha um quadrado dentro do círculo). São exigências opostas, e é
  por isso que são dois arquivos;
- os dois são 1024×1024, e nenhum é arquivo vazio disfarçado;
- as três permissões seguem bloqueadas, e `INTERNET`/`VIBRATE` não;
- nenhum plugin declarado está fora do `package.json`;
- iOS 16 e API 26, que é a decisão do dono no Passo 1;
- o identificador é o mesmo nas duas lojas;
- **produção não é development client** — um build de loja com o cliente de
  desenvolvimento embutido leva o menu de dev e o carregador remoto para
  dentro do app publicado;
- cada perfil tem canal próprio, para um preview não receber o bundle de
  produção.

Três mutações derrubam esses testes: destravar as permissões (3 falhas), pôr
`developmentClient` em produção (1), e usar o ícone com alfa no iOS (1).

## O que fica pendente, e é do dono

O `bundleIdentifier` e o `package` estão como `br.com.estanty.app`. **Eu
inventei esse valor**, e ele só vale quando houver conta de desenvolvedor nas
duas lojas — decisão 1 do Passo 1. Trocar depois de publicar é impossível na
Apple e cria um app novo na Play.

O `splash.png` tem 512×512. Com `resizeMode: contain` e um logo centralizado
isso serve, mas é o menor dos três arquivos e não foi visto em tela nenhuma.
