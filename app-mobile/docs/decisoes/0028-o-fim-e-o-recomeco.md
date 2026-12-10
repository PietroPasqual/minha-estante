# 0028 — O fim e o recomeço

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9b do prompt mestre

## O recorte, e por que mudou

O 9b proposto era "o detalhe completo": anotação privada, resenha, nome e
tags, releituras e finalizações. O diagnóstico partiu em dois:

- **9b (este):** as regras de fim e recomeço, o Reler, o histórico das
  vezes que leu e a edição de nome e tags. Tudo mora na linha de `obras`.
- **9c (o próximo):** a anotação privada e a resenha. A anotação mora em
  outra tabela (`obras_notas`, RLS só do dono, com a marca `publica`) e
  pede tabela nova no aparelho e um tipo novo de operação na fila de sync —
  um passo próprio, com diagnóstico próprio.

O que decidiu a ordem foi o dado. Medido em produção (contagens agregadas):
**811 das 1.029 obras estão em "Finalizado"** (79%), e 773 delas sem data
de término. O app não tinha regra nenhuma de fim: o + passava do total
(o defeito que o dono relatou na web, "dá para subir o número
infinitamente"), bater no último capítulo não finalizava, obra finalizada
continuava mexendo no capítulo, e marcar "Finalizado" pelo app gravava a
obra sem a data e com o capítulo onde estava — dado incoerente, que a web
lê. Releituras: 7 obras em 6 contas. Resenhas: **zero** em produção.
Anotações: 59 em 12 contas, 34 delas públicas.

## Decisões

### A regra é a da web, portada e conferida por vetor

`src/nucleo/releitura.ts` porta `lib/releitura.js` inteiro menos o que é
do perfil (`totaisDeReleitura`, `maisRelidas`). O vetor
(`gerar-releitura.mjs`) cobre 13 obras escolhidas por guarda — no fim, a
um do fim, acima do total, finalizada à mão sem total, finalizada pelos
capítulos, saiu capítulo novo, começa no capítulo 5, listas no teto de
100, listas com lixo, backup restaurado (registro depois da releitura),
dorama (o verbo é "Rever") — e o caminho inteiro que o `mudarStatus` da
web faz. De quinze mutações no porte, três escaparam na primeira rodada:
duas ganharam casos no vetor (o empate exato entre registro e leitura, e a
ordem do histórico com duas releituras) e passaram a ser pegas; a terceira
é equivalente (sem total, `atual < 0` nunca é verdade). No repositório,
dez mutações, uma escapou (a coluna nova na segunda descida) até ganhar o
caso; nas telas, nove, todas pegas.

### O repositório é a porta única

A web aplica as regras no store (`mudarCap`, `mudarStatus`,
`finalizarSozinha`, `reler`), por onde todo caminho passa. No app o
equivalente é o repositório:

- `avancar` (as quatro telas com +: Estante, detalhe, Pilha, Ler) aplica a
  trava do capítulo, o teto do total e o fim automático — e o fim vai na
  MESMA gravação do capítulo, com a data. Devolve o que aconteceu
  (`ResultadoDoAvanco`) para a tela contar.
- `mudarCampos` com `status` aplica a trava do status, o carimbo e o
  `completarProgresso`, e devolve o desfazer quando o capítulo saltou.
- `reler` e `desfazer` são novos.

O fim e o salto NÃO mexem na meta nem nas leituras, como na web: marcar
"Finalizado" não é ler agora.

### Desfazer, e um a mais que a web

A web oferece desfazer por 5 segundos no fim automático (a API às vezes
erra o total — o caso do Lookism) e no salto ao marcar "Finalizado"
(depois dele a obra tranca). O app oferece os dois, e um terceiro que a
web não tem: o **Reler**. No celular o toque errado é muito mais provável
que o clique, e sem volta ele grava uma releitura falsa no histórico.

O aviso fica até a pessoa fechar ou agir de novo, em vez de sumir em 5 s:
prazo curto para desfazer não serve a quem usa leitor de tela, nem a quem
só percebe o engano na segunda olhada.

### As colunas novas

`first_chapter` (para onde o Reler volta), `releituras`, `finalizacoes`
(listas de datas, JSON no SQLite) e `created_at` (o início da 1ª leitura
no histórico) descem e entram no SQLite pela mesma migração do 9a
(`pragma table_info` + `alter table`). A peneira da descida só aceita
texto nas listas e só aceita `created_at` que seja data. Obra criada no
aparelho nasce com o carimbo de agora; o do servidor chega na descida.

### As telas

- O card e o detalhe trocam o −/+ pelo **Reler** quando a obra está
  finalizada, como o card da web. O verbo vem do tipo.
- Os chips de status ficam desligados quando a obra acabou os capítulos, e
  a frase da web diz por quê e qual é a saída.
- "Quantas vezes você já leu" (o `reTitulo` do tipo) aparece para quem
  releu, com as datas no dia local, "começou antes de" quando a data é só
  um teto, e "terminou em" quando se sabe.
- Selo "2ª vez" no card e no cabeçalho do detalhe.
- Editar nome e tags no detalhe. A tag reservada do arquivo não aparece no
  campo e não se perde ao salvar; digitá-la não arquiva.
- A Pilha e o Ler só registravam o erro do +; agora ele aparece (regra 5).

### Um auxiliar de teste compartilhado

`src/testes/banco-de-teste.ts`: o SQLite em memória com a transação do
app. Oito arquivos têm uma cópia; os novos importam daqui. Migrar os
antigos ficou de fora para não espalhar o diff.

## Custo

Bundle +35 KiB por plataforma (iOS 4.546.197 bytes no total do export,
Android 5.813.579), medido numa cópia limpa. **A folga do teto caiu para
43 KiB no iOS e 45 KiB no Android** — o 9c e o 9d não cabem nela. Subir o
teto é uma linha no `orcamento.json` com o motivo medido; a decisão fica
para o passo que precisar, com o número na mão.

## Riscos

- Na Pilha, a obra que finaliza sai da mesa no mesmo toque, e o desfazer
  a traz de volta. O fluxo está testado no repositório e nos componentes,
  não na tela montada; só se confere no aparelho.
- Uma obra com status desconhecido (de uma versão futura) que finaliza e é
  desfeita volta como "lendo", e não com o valor cru: o repositório lê o
  status já interpretado (ADR 0022). Caso de borda.

## Complemento: o extrato das leituras e o toque do Reler (Fase 4, passo 5, 10/12)

- **As vezes que leu ficam num `Cartao discreto`**, com a divisória de 1
  em `linha` entre as linhas. A de antes, em `surface2`, quase sumia no
  tema claro.
- **A leitura em andamento diz isso por escrito**: "EM ANDAMENTO" em
  vermelho, no `rotulo` (11), embaixo de "2ª leitura". A proposta pedia
  um ponto vermelho de 6, que falaria só pela cor. A marca vale para a
  primeira linha (a mais recente) quando ela não tem fim e a obra está em
  "lendo"; uma obra finalizada sem a data do fim não fica em andamento. A
  coluna do rótulo passou de 92 para 104, para a marca caber sem
  desalinhar as datas.
- **O Reler responde ao toque numa `View` de dentro**; o `Pressable`
  guarda o 72×44, a borda e o canto. Vale nos quatro lugares em que ele
  aparece.

### Testes

`fim-tela.test.tsx`: o cartão discreto e as divisórias, a marca só na
leitura em andamento e em nenhuma da obra finalizada, e o Reler com 72×44
e o fundo na peça de dentro.
