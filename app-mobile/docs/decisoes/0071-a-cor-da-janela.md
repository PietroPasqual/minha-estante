# 0071 — A cor da janela: o `expo-system-ui`

Data: 2026-12-05
Situação: aceita no código; falta o aparelho (regra 11)
Contexto do passo: Passo 16u. O dono decidiu a pendência do ADR 0055:
"pode instalar o expo-system-ui".
Muda: ADR 0020 (o `expo-system-ui` não entrava) e ADR 0055 (a pendência).

## O que o pacote resolve, e o que não resolvia antes

O tema já funcionava sem ele (ADR 0020): o tema nativo é o
`Theme.AppCompat.DayNight`, que segue o sistema, e a escolha da Aparência
chega ao Android pelo `Appearance.setColorScheme`, que o React Native
liga ao `AppCompatDelegate.setDefaultNightMode` (`AppearanceModule.kt`).

O que faltava era a **cor da janela nativa**, atrás das telas: sem o
pacote, o `userInterfaceStyle` e o `backgroundColor` do `app.json` não
chegam ao Android, e a janela fica no branco (claro) ou no cinza (escuro)
do sistema. Ela aparece entre a abertura e a primeira pintura, numa
transição e atrás do teclado.

## O que mudou

- **`app.json`: `backgroundColor: "#181410"`**, a cor da abertura. O
  plugin do pacote a põe no `android:windowBackground` do tema e na view
  raiz do iOS. É uma cor só para os dois temas (o plugin não escreve uma
  variante noturna), e a da abertura é a que não pisca: a abertura já é
  escura nos dois temas.
- **`ProvedorDeTema`** chama `SystemUI.setBackgroundColorAsync` com o
  papel do tema a cada troca. A falha vai para o log (regra 5) e não
  impede o tema.

Conferido num `prebuild` de rascunho (gerado, lido e apagado): o aviso
"Install expo-system-ui" sumiu; `colors.xml` tem `activityBackground` =
`#181410`, o `AppTheme` usa essa cor de `windowBackground`, e `strings.xml`
tem `expo_system_ui_user_interface_style` = `automatic`. As permissões não
mudaram (só `INTERNET` e `VIBRATE`; as três indesejadas, removidas).

## A regra 10

- **Peso:** o JavaScript cresceu 2,9 KiB por plataforma (folga do
  orçamento: 171 KiB). No binário entra um módulo Kotlin e um Swift
  pequenos; o orçamento não mede o nativo.
- **Manutenção:** é da Expo, versionado com o SDK (`~57.0.4`, o que o
  `expo install` escolheu), sem dependência transitiva nova no lock.
- **Licença:** MIT.
- **Permissões:** nenhuma (o manifesto do pacote é vazio).

## O que fica

- **Na abertura, antes de o código carregar, a escolha guardada ainda não
  vale.** Com o celular no claro e a Aparência em "Escuro", o Android
  abre a janela no escuro (a cor do `app.json`), mas o tema nativo segue
  o sistema até o código ler a escolha. Resolver de vez pede guardar a
  escolha do lado nativo; não foi feito.
- **A cada abertura da atividade o pacote volta o modo noturno a "seguir
  o sistema"** (`automatic`), e o `ProvedorDeTema` reaplica a escolha
  logo depois. A atividade declara `uiMode` em `configChanges`, então
  trocar o tema não a recria, e não há laço. Conferir no aparelho: sair
  pelo "voltar" e reabrir mantém a escolha.
- **A prévia web** precisa ser montada de novo (`montar.sh`): a cópia de
  rascunho instala as dependências do `package.json` do dia em que foi
  montada.

## Medido nesta execução

- `npm run conferir`: 144 suítes, 3.762 testes, linhas 95,18%.
- `npm run audit`: nenhum aviso alto fora das exceções.
- `expo install --check`: em dia.
- Orçamento: iOS 5 486 118 bytes, Android 6 752 982; folga 171 KiB.

## Rollback

`npm uninstall expo-system-ui`, tirar `backgroundColor` do `app.json` e o
efeito do `tema.tsx`, e gerar um APK novo.
