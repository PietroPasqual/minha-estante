# 0042 — Exportar a estante (Dados e backup)

Data: 2026-10-02
Situação: aceita
Contexto do passo: Passo 12f do prompt mestre ("Dados e backup": exportar
estante)

## O que a web faz

O "Exportar estante" do `BackupCard` grava um `.json` (`exportarObras`). O
arquivo tem a forma `{app: "Estanty", versao: 1, exportado_em, total,
obras}`.

- **Quais obras:** todas as da loja, inclusive as arquivadas.
- **Que campos:** cada obra passa por `limparObra`, uma lista de aceite de
  20 campos de `lib/backup.js` que inclui a anotação (`notes`) e deixa de
  fora a marca de publicar, o id, o dono e as datas.
- **A Precavido:** a web marca `achv:backup` no navegador.

A importação da web lê `dados.obras` (até 20 MB, versão ≤ 1).

## O recorte

Uma tela nova, **Dados e backup** (`app/dados.tsx`), aberta pela Conta
("Exportar a estante (backup)"). Ela diz quantas obras saem e avisa que o
arquivo leva as anotações privadas em texto, sem a marca de publicar.

- **No Android**, a pessoa escolhe a pasta.
- **No iOS**, o arquivo vai pela folha do sistema ("Salvar em Arquivos",
  AirDrop, e-mail).

Ficaram para depois, e a tela diz que ainda são pela web:

- **importar um backup**, com validação e prévia;
- **exportar todos os dados**, o arquivo de LGPD com perfil, leituras,
  mensagens e o resto.

## Decisões

### O arquivo é o da web, por vetor e com ida e volta

`gerar-backup.mjs` (25 geradores) grava os campos, a versão, o limite e o
`limparObra` de cinco obras na forma da loja da web (linha de `obras` com
`notes` e `notes_publica` juntados). O teste do app faz o caminho dele:
desce a linha (`peneirarObras` + `juntarNotas`) e exporta. O resultado tem
de ser **o mesmo `limparObra`, na mesma ordem de campos**.

Um mapa de volumes vazio vira `null`, como no banco. O nome do arquivo e a
indentação são os da web: `estanty-AAAA-MM-DD.json`, com a data em UTC.

### Sai do aparelho, e não do servidor

O arquivo leva a estante inteira **deste aparelho**:

- as arquivadas, com a tag junto;
- as que ainda não subiram;
- as anotações.

O backup precisa conter o que a pessoa vê, inclusive o que a rede ainda não
levou. E assim ele funciona sem internet.

### "Salvo" só com a confirmação do sistema (regra 5)

- **Android:** é "salvo" depois que o arquivo é gravado na pasta escolhida.
  Desistir do seletor (`PickerCancelledException`) é "Nada foi salvo", e
  não falha.
- **iOS:** é "salvo" quando a folha fecha com uma ação (`sharedAction`).
  Fechar sem escolher é "Nada foi salvo".
- **Estante vazia:** é "Nada para exportar ainda.", como na web, e não abre
  o seletor.

### A Precavido

Abre quando o arquivo foi salvo **neste aparelho**: uma marca por conta
(`conquistas:backup:<id>`), que a faxina da conta leva. O backup feito na
web é do navegador e não chega aqui.

Por isso o estado "web" da conquista (ADR 0038) continua para quem não
exportou pelo app, agora dizendo como abrir ("Exporte a estante para
abrir"). A regra do ADR 0039 também continua: a Precavido escolhida na web
não é apagada pelo app.

### `expo-file-system` declarado (regra 10)

| Critério | O que vale |
| --- | --- |
| Peso nativo | Nenhum novo: o pacote **já vinha dentro do Expo** como dependência do `expo`, e o autolinking já o compilava. Agora ele está declarado em `package.json`, na versão do SDK (~57.0.7, a mesma). |
| Licença | MIT. |
| Manutenção | Expo. |
| Permissões | Nenhuma: o cache do app é do app, e a pasta do Android é escolhida pela pessoa a cada vez (Storage Access Framework), sem acesso amplo ao armazenamento. |

O `expo install` não rodou (a rede deste ambiente recusa `api.expo.dev`).
O `npm` instalou a mesma faixa que o `expo` declara, e o `expo install
--check` confirma o alinhamento.

Não entrou o `expo-sharing`. O `Share` do React Native manda o arquivo no
iOS, e no Android a pasta escolhida substitui a folha.

O mesmo pacote tem `File.pickFileAsync`, que serve à importação de um
backup e à do MyAnimeList (ADR 0035) **sem** o `expo-document-picker`.

## Custo

Bundle **+64,6 KiB** (iOS +66.135 bytes, Android +66.034): iOS 5.026.280
bytes, Android 6.293.096, numa cópia limpa. **Folga de 83 KiB nas duas.**

Uns 55 KiB são o JavaScript do `expo-file-system`, que antes não entrava no
bundle (só o nativo vinha). O pacote expõe só a entrada inteira: o mapa de
`exports` fecha o caminho para importar partes. **A folga está acabando**,
e o próximo passo com tela nova pode precisar de uma decisão do dono sobre o
teto (ADR 0026), como em 02/10.

## Mutações

**Dezoito mutantes, 18 pegos na primeira rodada.** Eles cobriram:

- o arquivo: campos, volumes, anotação, estante vazia, nome, versão e
  total;
- a entrega nas duas plataformas, incluindo cancelar, o arquivo velho e a
  ação da folha;
- a Precavido: só com salvo, a marca e a faxina;
- a trava da tela.

## Riscos

- **Nada disto rodou num aparelho.** O seletor de pasta do Android e a folha
  do iOS com um arquivo grande só se provam lá.
- O arquivo leva as anotações privadas em texto. A tela avisa, mas onde a
  pessoa o guarda é escolha dela.
- No iOS, o arquivo fica no cache do app até o sistema limpar. Um novo
  export com o mesmo nome apaga o anterior antes.
