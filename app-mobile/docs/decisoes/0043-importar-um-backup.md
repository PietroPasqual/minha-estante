# 0043 — Importar um backup (Dados e backup)

Data: 2026-10-02
Situação: aceita
Contexto do passo: Passo 12g do prompt mestre ("Dados e backup": importar
um backup, com validação e prévia)

## O que a web faz

O "Importar estante" do `BackupCard` lê um `.json` (`importarObras`) e
grava **na hora**, sem prévia:

1. **Tamanho primeiro:** acima de 20 MB, recusa antes de ler.
2. **O arquivo:** JSON válido, com a lista de obras, de uma versão ≤ 1. A
   forma antiga, um array solto, também entra.
3. **Cada obra:** `problemaNaObra` (nome, capítulo, etiquetas, status).
4. **A partilha:** `repartir` separa as novas, as repetidas (pelo nome, sem
   caixa e sem espaço, contra a estante **e** dentro do arquivo) e as
   inválidas, com a linha e o motivo.
5. **A gravação:** `criarObra` em blocos de 10. O que o **banco** recusa
   vira "falha", depois de tentar.
6. **O fim:** a frase do `resumo` ("2 não entraram, 5 importadas, 1 já
   estava aqui.") e um relatório para baixar (`relatorio`).

A anotação entra **privada**: o arquivo não leva a marca de publicar (ADR
0042).

## O recorte

Uma seção nova na tela **Dados e backup** (`app/dados.tsx`): **Importar um
backup**. O fluxo é: escolher o arquivo, ver a **prévia**, importar com o
andamento e ver o que aconteceu. Nada é gravado antes de a pessoa ver a
prévia e mandar.

"Exportar todos os seus dados" (o arquivo de LGPD) continua na web, e a tela
diz isso.

## Decisões

### As regras da web, por vetor

`gerar-backup.mjs` (o mesmo gerador do 12f) grava também a importação:

- **sete tamanhos** (incluindo o limite exato, `undefined` e NaN);
- **30 arquivos**: 15 formas, cada uma em dois tamanhos;
- **21 obras** problemáticas;
- **a partilha** com estante, sem estante e sem lista;
- **oito resumos** e **quatro relatórios**.

`src/nucleo/backup.ts` porta `problemaNoTamanho`, `problemaNoArquivo`,
`problemaNaObra`, `limparObra`, `repartir`, `resumo` e `relatorio`, e o teste
exige as **mesmas mensagens, palavra por palavra**.

### A prévia: o que o banco recusaria aparece antes

Na web, uma obra que passa pelo `repartir` mas fere um limite do banco (nota
11, 31 etiquetas, resenha longa) vai ao `insert` e volta como falha. No app,
a gravação é local e sobe pela fila, onde essa recusa viraria **quarentena
silenciosa** (ADR 0035).

Por isso `paraImportada` confere os **mesmos limites** antes (`limites.ts`,
`LIMITE_RESENHA`, até 100 datas por lista). A obra recusada aparece **na
prévia**, com o motivo, junto das inválidas.

A tela mostra:

- quantas entram;
- quantas já estavam aqui;
- o que não entra, com a linha, o nome e o motivo.

A prévia só abre depois da **primeira descida** da estante (a mesma trava do
ADR 0035). Antes dela, o que está no servidor ainda não está no aparelho,
tudo pareceria novo e entraria repetido.

### A gravação é a da importação do AniList

`repo.importar` (Passo 9i) grava no aparelho e na fila, em blocos de 50, e o
backup **entra mesmo sem internet**. O 12g acrescentou o resto da obra que o
backup traz: link, favorita, capítulo inicial, pasta, temporada, volumes,
releituras, finalizações e resenha com spoiler.

Só sobe para a fila o que difere do padrão do banco. Assim, a obra vinda do
AniList sobe o **mesmo insert de antes** (o teste do 9i continua igual).

O repositório agora diz **quais** posições não entraram, e não só quantas.

**A volta inteira é testada:** as cinco linhas do vetor da web entram num
aparelho vazio e saem pelo `obraParaBackup` **iguais**. Exportar e importar
não perdem nada.

### O que não entrou: do arquivo ou do aparelho

O fim separa dois montes, porque o conselho é diferente:

- **o que o arquivo trouxe errado** (inválidas e recusadas): fica listado, e
  o relatório da web (`relatorio`) vai pela folha do sistema, "Compartilhar
  o relatório", que é o "Baixar relatório" de lá;
- **o que o aparelho não conseguiu gravar** (um bloco que voltou atrás):
  "Importe o mesmo arquivo de novo: o que já entrou não entra repetido". A
  repetição pelo nome é o que torna isso seguro.

O relatório da web põe a falha sob "o servidor recusou". Aqui não foi o
servidor, então a falha do aparelho não vai para o relatório.

A tela mostra as **20 primeiras** de cada lista. Um arquivo com milhares de
linhas quebradas não trava um Android fraco, e o relatório leva todas. O
relatório só tem linha, nome e motivo, **nunca a anotação** (regra 7).

### Ler e entender são falhas diferentes

Na web, `JSON.parse(await file.text())` faz de um erro de **leitura** um
"Arquivo não é um JSON válido.". Aqui o arquivo vem de um provedor do sistema
(nuvem, cartão), e ler pode falhar sem o arquivo estar quebrado. O erro de
leitura sobe como erro: vai ao registro, sem o conteúdo, e a tela diz "Não
deu para abrir o arquivo. Nada foi importado.".

### O seletor não distingue desistir de falhar

O `File.pickFileAsync` do `expo-file-system` devolve `canceled: true` para
**qualquer** falha do seletor nativo (o `catch` do `File.ts` do pacote). A
tela diz "Nada foi importado." nos dois casos, e nunca fica muda (regra 5).

### Diferenças deliberadas da web

- **`null` em tipo e status vale o padrão do banco** (`manga`, `lendo`).
  Na web, o `null` vai ao insert e falha (`not null`). Um arquivo exportado
  nunca traz esses nulos; só um editado à mão.
- **O capítulo nulo vira 0**, como na descida (`peneirarObras`). O banco
  aceita o nulo, mas o app não tem obra sem capítulo.
- **A capa que não é https entra sem capa**, como na importação do AniList:
  o iOS e o Android não mostram imagem por http.
- **Etiqueta que não é texto sai**, e as outras ficam. A web manda a lista
  ao banco como veio.

### Sem dependência nova (regra 10)

O seletor é o `File.pickFileAsync` do `expo-file-system` que o 12f declarou.
Não entra o `expo-document-picker`.

## Custo

Bundle **+24,9 KiB** (iOS +25.450 bytes, Android +25.498): iOS 5.051.730
bytes, Android 6.318.594, medidos numa cópia limpa. **A folga é de 58 KiB nas
duas.**

O seletor não custou nada novo: o JavaScript do `expo-file-system` já
entrava desde o 12f. O custo é a tela, o porte das regras e a conversão.
Mais um passo com tela nova provavelmente passa do teto. **Rever o teto é
decisão do dono** (ADR 0026), como em 02/10.

## Mutações

**Quarenta e dois mutantes, 41 pegos na primeira rodada.** Eles cobriram:

- as regras portadas: os limites, a versão, a forma antiga, o array que não
  é obra, a repetida dentro do arquivo e a frase vazia;
- a conversão: o tipo, o número vazio, as 100 datas, os volumes, a pasta, a
  resenha, a favorita e a anotação;
- a recusada na prévia;
- o leitor: o tamanho antes de ler, o `size` ausente, o cancelado sem
  arquivo, os tipos do seletor e a leitura separada do JSON;
- o repositório: o link aparado, a favorita, as listas vazias que não sobem
  e a volta inteira;
- a tela: a trava da descida, o cancelado, o problema do arquivo, as duas
  travas, a sincronização, a recontagem, as 20 primeiras, o relatório e a
  folha que falha.

**O que escapou:** a trava por referência de "Escolher o arquivo". O teste
apertava duas vezes, mas o primeiro toque redesenhava o botão como ocupado
(desativado), e o segundo nem chegava ao código. Agora os dois toques caem
no mesmo ato, antes de redesenhar, como um dedo rápido. **Pego na
reexecução: 42 de 42.**

## Riscos

- **Nada disto rodou num aparelho.** O seletor de arquivos com um provedor
  de nuvem (Google Drive, iCloud) e um arquivo de vários MB só se provam
  lá. O `text()` lê o arquivo inteiro na memória; o teto de 20 MB é o da
  web.
- O arquivo é de quem o escolheu. Um backup de **outra** pessoa entra como
  da conta aberta, como na web.
- A situação da publicação ausente fica nula no aparelho e sobe sem o campo.
  O banco põe o padrão (`lancamento`), e a próxima descida traz esse valor.
  É o mesmo comportamento do 9i.
